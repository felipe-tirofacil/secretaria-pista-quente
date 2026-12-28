// Leitura do CRAF no aparelho do atleta (28/12/2026).
// PDF digital: extrai o texto com pdfjs. Foto frente/verso ou PDF
// escaneado: OCR em português com Tesseract.js, com worker/core/idioma
// servidos pela própria Secretaria (/ocr/...). A foto não sai do
// aparelho para a leitura; só o arquivo conferido é guardado na conta.
// Nada é salvo sem a tela de conferência: todos os campos são
// editáveis e os incertos ficam destacados.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

// Worker do pdfjs servido pela própria Secretaria (copiado no build):
// sem ele, o pdfjs atual recusa abrir o PDF no navegador.
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
import { createWorker } from "tesseract.js";
import { PDFDocument } from "pdf-lib";

export type DadosCraf = {
  categoria: string;
  especificacao: string;
  tipoArma: string;
  marca: string;
  modelo: string;
  calibre: string;
  numeroSerie: string;
  numeroSigmaSinarm: string;
  numeroRegistro: string;
  sistemaRegistro: string;
  amparoLegal: string;
  dataExpedicaoCraf: string;
  validadeCraf: string;
};

export type LeituraCraf = {
  dados: DadosCraf;
  incertos: (keyof DadosCraf)[];
  fonte: "pdf" | "ocr";
  texto: string;
};

export const DADOS_CRAF_VAZIOS: DadosCraf = {
  categoria: "pistola", especificacao: "", tipoArma: "", marca: "", modelo: "",
  calibre: "", numeroSerie: "", numeroSigmaSinarm: "", numeroRegistro: "",
  sistemaRegistro: "", amparoLegal: "", dataExpedicaoCraf: "", validadeCraf: "",
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const limpar = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:;|_-]+|[\s:;|_-]+$/g, "").trim();

function dataIso(raw: string): string {
  const m = raw.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/) ?? raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  if (m[1].length === 4) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = Number(m[1]), mes = Number(m[2]), ano = Number(m[3]);
  if (d < 1 || d > 31 || mes < 1 || mes > 12 || ano < 1950 || ano > 2100) return "";
  return `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

type Campo = Exclude<keyof DadosCraf, "categoria" | "especificacao">;
const ROTULOS: { campo: Campo; padroes: RegExp[] }[] = [
  { campo: "validadeCraf", padroes: [/^validade\b/i, /^valido ate\b/i, /^vencimento\b/i] },
  { campo: "dataExpedicaoCraf", padroes: [/^data de expedicao\b/i, /^expedicao\b/i, /^data de emissao\b/i, /^emissao\b/i] },
  { campo: "numeroSigmaSinarm", padroes: [/^(?:n[ºo°.]?|numero)\s*(?:sigma|sinarm)\b/i, /^(?:sigma|sinarm)\b/i, /^cadastro\s*(?:sigma|sinarm)\b/i] },
  { campo: "numeroSerie", padroes: [/^(?:n[ºo°.]?|numero)\s*(?:de\s*)?serie\b/i, /^serie\b/i, /^serial\b/i] },
  { campo: "numeroRegistro", padroes: [/^registro\b/i, /^(?:n[ºo°.]?|numero)\s*(?:do\s*)?(?:registro|craf|certificado)\b/i] },
  { campo: "tipoArma", padroes: [/^tipo\b/i, /^especie\b/i] },
  { campo: "marca", padroes: [/^marca\b/i, /^fabricante\b/i] },
  { campo: "modelo", padroes: [/^modelo\b/i] },
  { campo: "calibre", padroes: [/^calibre\b/i] },
  { campo: "amparoLegal", padroes: [/^amparo legal\b/i] },
  { campo: "sistemaRegistro", padroes: [/^sistema\b/i, /^orgao expedidor\b/i] },
];
const ehRotulo = (linhaNorm: string) => ROTULOS.some((r) => r.padroes.some((p) => p.test(linhaNorm)));
const LIXO = /^(republica federativa|ministerio|certificado de registro|nao e valido|obrigatoria a apresentacao|documento assinado|qr code|autenticidade|valido em todo|policia federal|exercito brasileiro|departamento de policia)/i;

function valorAposRotulo(linha: string, linhaNorm: string, padrao: RegExp): string {
  const m = linhaNorm.match(padrao);
  if (!m) return "";
  // Remove o rótulo do começo da linha original (mesmo comprimento
  // aproximado; acentos não mudam o tamanho na maioria dos casos).
  let resto = linha.slice(m[0].length);
  resto = resto.replace(/^[\s:;|_-]+/, "");
  // Se o resto ainda começa com outro rótulo colado, não é valor.
  if (ehRotulo(semAcento(resto))) return "";
  return limpar(resto);
}

export function categoriaDoTipo(tipo: string): string {
  const t = semAcento(tipo).toLowerCase();
  if (/revolver/.test(t)) return "revolver";
  if (/espingarda|shotgun/.test(t)) return "espingarda";
  if (/carabina|fuzil|rifle/.test(t)) return "carabina-fuzil";
  return "pistola";
}

export function interpretarTextoCraf(texto: string, fonte: "pdf" | "ocr"): LeituraCraf {
  const dados: DadosCraf = { ...DADOS_CRAF_VAZIOS };
  const linhas = texto.split(/\r?\n/).map((l) => limpar(l)).filter(Boolean);
  const normas = linhas.map((l) => semAcento(l));
  const achados = new Set<Campo>();

  for (let i = 0; i < linhas.length; i++) {
    for (const { campo, padroes } of ROTULOS) {
      if (achados.has(campo)) continue;
      const padrao = padroes.find((p) => p.test(normas[i]));
      if (!padrao) continue;
      let valor = valorAposRotulo(linhas[i], normas[i], padrao);
      if (!valor) {
        // Valor na linha seguinte (layout frente/verso do CRAF digital).
        for (let j = i + 1; j < Math.min(i + 3, linhas.length); j++) {
          if (ehRotulo(normas[j]) || LIXO.test(normas[j])) continue;
          valor = linhas[j];
          break;
        }
      }
      if (!valor || LIXO.test(semAcento(valor))) continue;
      if (campo === "validadeCraf" || campo === "dataExpedicaoCraf") {
        const iso = dataIso(valor);
        if (!iso) continue;
        dados[campo] = iso;
      } else {
        dados[campo] = limpar(valor).slice(0, campo === "amparoLegal" || campo === "numeroRegistro" ? 220 : 120);
      }
      achados.add(campo);
    }
  }

  // Validade/expedição também aparecem soltas perto do rótulo em OCR.
  if (!dados.validadeCraf) {
    const idx = normas.findIndex((l) => /validade|valido ate/.test(l));
    if (idx >= 0) {
      const perto = linhas.slice(idx, idx + 3).join(" ");
      dados.validadeCraf = dataIso(perto);
      if (dados.validadeCraf) achados.add("validadeCraf");
    }
  }
  if (!dados.dataExpedicaoCraf) {
    const idx = normas.findIndex((l) => /expedicao|emissao/.test(l));
    if (idx >= 0) {
      const perto = linhas.slice(idx, idx + 3).join(" ");
      dados.dataExpedicaoCraf = dataIso(perto);
      if (dados.dataExpedicaoCraf) achados.add("dataExpedicaoCraf");
    }
  }

  const tudo = semAcento(texto).toUpperCase();
  if (!dados.sistemaRegistro) {
    if (/SINARM/.test(tudo)) dados.sistemaRegistro = "SINARM";
    else if (/SIGMA|SISGCORP|EXERCITO/.test(tudo)) dados.sistemaRegistro = "SIGMA";
  }
  if (!dados.tipoArma) {
    const tipo = ["PISTOLA", "REVOLVER", "ESPINGARDA", "CARABINA", "FUZIL"].find((t) => new RegExp(`\\b${t}\\b`).test(tudo));
    if (tipo) dados.tipoArma = tipo === "REVOLVER" ? "Revólver" : tipo.charAt(0) + tipo.slice(1).toLowerCase();
  }
  dados.categoria = categoriaDoTipo(dados.tipoArma);
  dados.especificacao = [dados.marca, dados.modelo].filter(Boolean).join(" ").trim() || dados.tipoArma;

  const obrigatorios: (keyof DadosCraf)[] = [
    "categoria", "especificacao", "tipoArma", "marca", "calibre",
    "numeroSerie", "validadeCraf",
  ];
  const incertos = new Set<keyof DadosCraf>();
  for (const campo of obrigatorios) if (!String(dados[campo]).trim()) incertos.add(campo);
  if (fonte === "ocr") {
    // OCR erra justamente nos campos que identificam a arma: destacar
    // para conferência mesmo quando algo foi lido.
    for (const campo of ["numeroSerie", "numeroSigmaSinarm", "calibre", "validadeCraf", "dataExpedicaoCraf"] as const)
      if (dados[campo]) incertos.add(campo);
    if (!dados.modelo) incertos.add("modelo");
  }
  if (dados.numeroSerie && dados.numeroSerie.replace(/[^A-Za-z0-9]/g, "").length < 4) incertos.add("numeroSerie");
  if (dados.calibre && !/\d/.test(dados.calibre)) incertos.add("calibre");

  return { dados, incertos: [...incertos], fonte, texto };
}

async function textoDoPdf(arquivo: File): Promise<{ texto: string; renderizar: () => Promise<HTMLCanvasElement[]> }> {
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: dados } as never).promise;
  const partes: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
    const page = await doc.getPage(n);
    const conteudo = await page.getTextContent();
    let linha = "";
    let ultimoY: number | null = null;
    for (const item of conteudo.items as { str: string; transform: number[]; hasEOL?: boolean }[]) {
      const y = Math.round(item.transform?.[5] ?? 0);
      if (ultimoY !== null && Math.abs(y - ultimoY) > 2) { partes.push(linha); linha = ""; }
      linha += (linha && !linha.endsWith(" ") ? " " : "") + item.str;
      ultimoY = y;
      if (item.hasEOL) { partes.push(linha); linha = ""; ultimoY = null; }
    }
    if (linha) partes.push(linha);
  }
  // Renderizar só se o PDF for escaneado (sem texto): se a renderização
  // falhar num aparelho, o texto já extraído não se perde.
  const renderizar = async () => {
    const paginas: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
      try {
        const page = await doc.getPage(n);
        const viewport = page.getViewport({ scale: 2.2 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport } as never).promise;
        paginas.push(canvas);
      } catch { /* página ilegível: segue para a próxima */ }
    }
    return paginas;
  };
  return { texto: partes.join("\n"), renderizar };
}

async function ocrImagens(imagens: (File | HTMLCanvasElement)[], progresso?: (msg: string) => void): Promise<string> {
  progresso?.("Lendo a foto do CRAF… isso pode levar alguns segundos.");
  const worker = await createWorker("por", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/core",
    langPath: "/ocr/lang",
    gzip: true,
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: "1" });
    const textos: string[] = [];
    for (const imagem of imagens) {
      const { data } = await worker.recognize(imagem as never);
      textos.push(data.text);
    }
    return textos.join("\n");
  } finally {
    await worker.terminate();
  }
}

export async function lerCraf(arquivos: File[], progresso?: (msg: string) => void): Promise<LeituraCraf> {
  const pdf = arquivos.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
  if (pdf) {
    progresso?.("Lendo o texto do PDF do CRAF…");
    const { texto, renderizar } = await textoDoPdf(pdf);
    const leitura = interpretarTextoCraf(texto, "pdf");
    const achouArma = leitura.dados.tipoArma || leitura.dados.marca || leitura.dados.numeroSerie;
    if (texto.replace(/\s/g, "").length >= 80 && achouArma) return leitura;
    // PDF escaneado (só imagem): OCR das páginas renderizadas.
    const paginas = await renderizar();
    if (paginas.length) {
      const textoOcr = await ocrImagens(paginas, progresso);
      const leituraOcr = interpretarTextoCraf(`${texto}\n${textoOcr}`, "ocr");
      return leituraOcr;
    }
    return leitura;
  }
  const texto = await ocrImagens(arquivos, progresso);
  return interpretarTextoCraf(texto, "ocr");
}

// Frente + verso viram um PDF único privado, para o documento guardado
// ser o CRAF completo. Uma foto só é guardada como está.
export async function arquivoCrafParaGuardar(arquivos: File[]): Promise<File> {
  if (arquivos.length <= 1) return arquivos[0];
  const pdf = await PDFDocument.create();
  for (const arquivo of arquivos) {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    let imagem;
    if (arquivo.type === "image/png" || /\.png$/i.test(arquivo.name)) imagem = await pdf.embedPng(bytes);
    else if (arquivo.type === "image/jpeg" || /\.jpe?g$/i.test(arquivo.name)) imagem = await pdf.embedJpg(bytes);
    else {
      // WebP/outros: redesenha em JPEG pelo canvas.
      const bitmap = await createImageBitmap(arquivo);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
      if (!blob) throw new Error("Não foi possível juntar as fotos do CRAF.");
      imagem = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    }
    const escala = Math.min(595 / imagem.width, 842 / imagem.height, 1);
    const pagina = pdf.addPage([595, 842]);
    pagina.drawImage(imagem, {
      x: (595 - imagem.width * escala) / 2,
      y: (842 - imagem.height * escala) / 2,
      width: imagem.width * escala,
      height: imagem.height * escala,
    });
  }
  const bytes = await pdf.save();
  return new File([bytes as BlobPart], "craf-frente-e-verso.pdf", { type: "application/pdf" });
}
