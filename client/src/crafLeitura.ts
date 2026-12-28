// Leitura de documentos do atleta no aparelho (28/12/2026): CRAF, CR e
// guia de trânsito. PDF digital: extrai itens com coordenadas (pdfjs) e
// casa rótulo -> valor pela posição (colunas do cartão), porque juntar
// tudo em linhas mistura as duas colunas e os campos vêm em branco.
// Foto frente/verso ou PDF escaneado: OCR em português (Tesseract.js,
// servido pela própria Secretaria) usando as caixas das palavras como
// coordenadas. Se o PDF tem texto mas faltam campos essenciais, o OCR
// entra como reserva e completa. A foto não sai do aparelho para a
// leitura; nada é salvo sem a tela de conferência editável.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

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

// Célula de texto com posição na página (y cresce para cima, como no PDF;
// no OCR convertemos para o mesmo sentido).
export type Celula = { texto: string; x: number; y: number; largura: number; altura: number; pagina: number };

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const limpar = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:;|_-]+|[\s:;|_-]+$/g, "").trim();
// OCR troca letras por dígitos parecidos nos rótulos (SÉRIE -> SER1E,
// CALIBRE -> CAL1BRE, Nº -> N9): normaliza só para reconhecer rótulo.
const normRotulo = (s: string) => semAcento(s).toUpperCase()
  .replace(/1/g, "I").replace(/0/g, "O").replace(/5/g, "S")
  .replace(/N[9°º]/g, "NO").replace(/º/g, "O").replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export function dataIsoDoc(raw: string): string {
  const m = raw.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/) ?? raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  if (m[1].length === 4) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = Number(m[1]), mes = Number(m[2]), ano = Number(m[3]);
  if (d < 1 || d > 31 || mes < 1 || mes > 12 || ano < 1950 || ano > 2100) return "";
  return `${ano}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Rótulos por campo, já normalizados (sem acento, maiúsculas). Variantes
// dos layouts reais: CRAF digital do SisGCorp/SINARM (grade de colunas),
// CR e guia de trânsito.
export type RotuloCampo = { campo: string; rotulos: string[] };
export const ROTULOS_CRAF: RotuloCampo[] = [
  { campo: "validadeCraf", rotulos: ["VALIDADE", "VALIDADE DO CRAF", "VALIDO ATE", "DATA DE VALIDADE", "VENCIMENTO", "DATA DE VENCIMENTO"] },
  { campo: "dataExpedicaoCraf", rotulos: ["DATA DE EXPEDICAO", "EXPEDICAO", "DATA DE EMISSAO", "EMISSAO", "EXPEDIDO EM", "DATA DA EXPEDICAO"] },
  { campo: "numeroSigmaSinarm", rotulos: ["NO SIGMA", "N SIGMA", "NUMERO SIGMA", "SIGMA", "NO SINARM", "N SINARM", "NUMERO SINARM", "SINARM", "CADASTRO SIGMA", "CADASTRO SINARM", "NO SIGMA SINARM", "SIGMA SINARM"] },
  { campo: "numeroSerie", rotulos: ["NO SERIE", "N SERIE", "NO DE SERIE", "N DE SERIE", "NUMERO DE SERIE", "NUMERO SERIE", "SERIE", "SERIAL", "SERIE NO", "NO DA ARMA"] },
  { campo: "numeroRegistro", rotulos: ["REGISTRO", "NO REGISTRO", "N REGISTRO", "NO DO REGISTRO", "NUMERO DO REGISTRO", "NO CRAF", "N CRAF", "NO DO CRAF", "NO CERTIFICADO"] },
  { campo: "tipoArma", rotulos: ["TIPO", "ESPECIE", "TIPO DE ARMA", "ESPECIE DE ARMA"] },
  { campo: "marca", rotulos: ["MARCA", "FABRICANTE", "MARCA DO FABRICANTE", "MARCA FABRICANTE"] },
  { campo: "modelo", rotulos: ["MODELO"] },
  { campo: "calibre", rotulos: ["CALIBRE", "CALIBRE NOMINAL", "CAL"] },
  { campo: "amparoLegal", rotulos: ["AMPARO LEGAL", "AMPARO"] },
  { campo: "sistemaRegistro", rotulos: ["SISTEMA", "ORGAO EXPEDIDOR", "SISTEMA DE REGISTRO"] },
];

const LIXO = /^(REPUBLICA FEDERATIVA|MINISTERIO|CERTIFICADO DE REGISTRO|NAO E VALIDO|OBRIGATORIA A APRESENTACAO|DOCUMENTO ASSINADO|QR CODE|AUTENTICIDADE|VALIDO EM TODO|POLICIA FEDERAL|EXERCITO BRASILEIRO|DEPARTAMENTO DE POLICIA|GUIA DE TRANSITO|CERTIFICADO DE REGISTRO DE ARMA)/;

// Casa o começo da célula com um rótulo conhecido; devolve campo e o
// resto da célula (valor colado no mesmo item, ex.: "MARCA: CBC").
function casarRotulo(texto: string, rotulos: RotuloCampo[]): { campo: string; resto: string } | null {
  const norm = normRotulo(texto);
  let melhor: { campo: string; tam: number } | null = null;
  for (const { campo, rotulos: lista } of rotulos)
    for (const r of lista)
      if ((norm === r || norm.startsWith(r + " ")) && (!melhor || r.length > melhor.tam))
        melhor = { campo, tam: r.length };
  if (!melhor) return null;
  // Resto no texto original: pula as palavras do rótulo.
  const palavrasRotulo = norm.slice(0, melhor.tam).split(" ").length;
  const resto = limpar(texto.split(/\s+/).slice(palavrasRotulo).join(" "));
  return { campo: melhor.campo, resto: casarRotulo(resto, rotulos) && !resto.match(/\d/) ? "" : resto };
}
const ehCelulaRotulo = (texto: string, rotulos: RotuloCampo[]) => {
  const c = casarRotulo(texto, rotulos);
  return !!c && !c.resto;
};

// Junta itens vizinhos da mesma linha com vão pequeno (palavras do mesmo
// valor/rótulo), sem fundir colunas distantes.
export function agruparCelulas(itens: Celula[]): Celula[] {
  const ordenadas = [...itens].filter((c) => limpar(c.texto))
    .sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x);
  const saida: Celula[] = [];
  for (const item of ordenadas) {
    const ultima = saida[saida.length - 1];
    const mesmaLinha = ultima && ultima.pagina === item.pagina &&
      Math.abs(ultima.y - item.y) <= Math.max(ultima.altura, item.altura) * 0.6;
    const vao = ultima ? item.x - (ultima.x + ultima.largura) : 999;
    if (mesmaLinha && vao >= -2 && vao <= Math.max(10, item.altura * 0.9)) {
      ultima.texto = limpar(`${ultima.texto} ${item.texto}`);
      ultima.largura = item.x + item.largura - ultima.x;
      ultima.altura = Math.max(ultima.altura, item.altura);
    } else saida.push({ ...item, texto: limpar(item.texto) });
  }
  return saida;
}

// Extrai campo -> valor casando rótulo e valor pelas coordenadas:
// valor à direita na mesma linha (formulário) ou abaixo na mesma
// coluna (grade do cartão CRAF/CR). Outra célula-rótulo nunca é valor.
export function extrairPorCelulas(celulasBrutas: Celula[], rotulos: RotuloCampo[]): Record<string, string> {
  const celulas = agruparCelulas(celulasBrutas);
  const achados: Record<string, string> = {};
  for (const celula of celulas) {
    const casa = casarRotulo(celula.texto, rotulos);
    if (!casa || achados[casa.campo]) continue;
    if (casa.resto && !LIXO.test(normRotulo(casa.resto))) { achados[casa.campo] = casa.resto; continue; }
    const altura = Math.max(celula.altura, 8);
    const candidatas = celulas.filter((c) => c !== celula && c.pagina === celula.pagina &&
      !ehCelulaRotulo(c.texto, rotulos) && !LIXO.test(normRotulo(c.texto)));
    // À direita, mesma linha.
    const direita = candidatas
      .filter((c) => Math.abs(c.y - celula.y) <= altura * 0.7 && c.x >= celula.x + celula.largura - 2)
      .sort((a, b) => a.x - b.x)[0];
    // Abaixo, mesma coluna (x sobreposto ou alinhado à esquerda).
    const abaixo = candidatas
      .filter((c) => celula.y - c.y > altura * 0.5 && celula.y - c.y < altura * 4.5 &&
        c.x < celula.x + celula.largura + 30 && c.x + c.largura > celula.x - 10)
      .sort((a, b) => (celula.y - a.y) - (celula.y - b.y) || Math.abs(a.x - celula.x) - Math.abs(b.x - celula.x))[0];
    // Na grade de colunas, à direita costuma ser o rótulo vizinho (já
    // filtrado) ou valor da outra coluna longe: abaixo alinhado vence
    // quando o da direita está muito distante.
    let valor = "";
    if (abaixo && (!direita || direita.x - (celula.x + celula.largura) > 90)) valor = abaixo.texto;
    else if (direita) valor = direita.texto;
    else if (abaixo) valor = abaixo.texto;
    if (valor) achados[casa.campo] = limpar(valor);
  }
  return achados;
}

export function categoriaDoTipo(tipo: string): string {
  const t = semAcento(tipo).toLowerCase();
  if (/revolver/.test(t)) return "revolver";
  if (/espingarda|shotgun/.test(t)) return "espingarda";
  if (/carabina|fuzil|rifle/.test(t)) return "carabina-fuzil";
  return "pistola";
}

function montarLeituraCraf(valores: Record<string, string>, texto: string, fonte: "pdf" | "ocr"): LeituraCraf {
  const dados: DadosCraf = { ...DADOS_CRAF_VAZIOS };
  for (const campo of Object.keys(DADOS_CRAF_VAZIOS) as (keyof DadosCraf)[]) {
    const v = valores[campo];
    if (!v) continue;
    if (campo === "validadeCraf" || campo === "dataExpedicaoCraf") dados[campo] = dataIsoDoc(v) || dados[campo];
    else if (campo !== "categoria" && campo !== "especificacao")
      dados[campo] = limpar(v).slice(0, campo === "amparoLegal" || campo === "numeroRegistro" ? 220 : 120);
  }
  const tudo = normRotulo(texto);
  if (!dados.sistemaRegistro) {
    if (/\bSINARM\b/.test(tudo)) dados.sistemaRegistro = "SINARM";
    else if (/\b(SIGMA|SISGCORP|EXERCITO)\b/.test(tudo)) dados.sistemaRegistro = "SIGMA";
  }
  if (!dados.tipoArma) {
    const tipo = ["PISTOLA", "REVOLVER", "ESPINGARDA", "CARABINA", "FUZIL"].find((t) => new RegExp(`\\b${t}\\b`).test(tudo));
    if (tipo) dados.tipoArma = tipo === "REVOLVER" ? "Revólver" : tipo.charAt(0) + tipo.slice(1).toLowerCase();
  }
  dados.categoria = categoriaDoTipo(dados.tipoArma);
  dados.especificacao = [dados.marca, dados.modelo].filter(Boolean).join(" ").trim() || dados.tipoArma;
  const obrigatorios: (keyof DadosCraf)[] = ["categoria", "especificacao", "tipoArma", "marca", "calibre", "numeroSerie", "validadeCraf"];
  const incertos = new Set<keyof DadosCraf>();
  for (const campo of obrigatorios) if (!String(dados[campo]).trim()) incertos.add(campo);
  if (fonte === "ocr") {
    for (const campo of ["numeroSerie", "numeroSigmaSinarm", "calibre", "validadeCraf", "dataExpedicaoCraf"] as const)
      if (dados[campo]) incertos.add(campo);
    if (!dados.modelo) incertos.add("modelo");
  }
  if (dados.numeroSerie && dados.numeroSerie.replace(/[^A-Za-z0-9]/g, "").length < 4) incertos.add("numeroSerie");
  if (dados.calibre && !/\d/.test(dados.calibre)) incertos.add("calibre");
  return { dados, incertos: [...incertos], fonte, texto };
}

// Texto corrido (reserva): rótulo e valor na mesma linha ou valor na
// linha seguinte; também grade de duas colunas achatada em linhas
// ("TIPO MARCA" / "CARABINA CBC") repartindo os valores pelos rótulos.
export function interpretarTextoCraf(texto: string, fonte: "pdf" | "ocr"): LeituraCraf {
  const linhas = texto.split(/\r?\n/).map(limpar).filter(Boolean);
  const valores: Record<string, string> = {};
  const rotulosDaLinha = (linha: string) => {
    const norm = normRotulo(linha);
    const achados: { campo: string; inicio: number; fim: number }[] = [];
    for (const { campo, rotulos } of ROTULOS_CRAF)
      for (const r of rotulos) {
        const idx = norm.indexOf(r);
        if (idx >= 0 && (idx === 0 || norm[idx - 1] === " ") &&
          !achados.some((a) => idx >= a.inicio && idx < a.fim))
          achados.push({ campo, inicio: idx, fim: idx + r.length });
      }
    return achados.sort((a, b) => a.inicio - b.inicio);
  };
  for (let i = 0; i < linhas.length; i++) {
    const rotulos = rotulosDaLinha(linhas[i]);
    if (!rotulos.length) continue;
    const norm = normRotulo(linhas[i]);
    if (rotulos.length >= 2 && rotulos.every((r) => !norm.slice(r.fim, rotulos[rotulos.indexOf(r) + 1]?.inicio ?? norm.length).trim())) {
      // Linha só de rótulos (grade): valores na linha seguinte, na ordem.
      const seguinte = linhas[i + 1] ?? "";
      if (seguinte && !rotulosDaLinha(seguinte).length && !LIXO.test(normRotulo(seguinte))) {
        const tokens = seguinte.split(/\s+/);
        if (tokens.length === rotulos.length)
          rotulos.forEach((r, k) => { if (!valores[r.campo]) valores[r.campo] = tokens[k]; });
        else if (tokens.length > rotulos.length) {
          // Último valor pode ter várias palavras (ex.: .38 SPL).
          rotulos.forEach((r, k) => {
            if (!valores[r.campo])
              valores[r.campo] = k === rotulos.length - 1 ? tokens.slice(k).join(" ") : tokens[k];
          });
        }
      }
      continue;
    }
    const casa = casarRotulo(linhas[i], ROTULOS_CRAF);
    if (!casa || valores[casa.campo]) continue;
    let valor = casa.resto;
    if (!valor) {
      for (let j = i + 1; j < Math.min(i + 3, linhas.length); j++) {
        if (ehCelulaRotulo(linhas[j], ROTULOS_CRAF) || LIXO.test(normRotulo(linhas[j]))) continue;
        valor = linhas[j];
        break;
      }
    }
    if (valor && !LIXO.test(normRotulo(valor))) valores[casa.campo] = valor;
  }
  return montarLeituraCraf(valores, texto, fonte);
}

export function interpretarCelulasCraf(celulas: Celula[], fonte: "pdf" | "ocr"): LeituraCraf {
  const texto = agruparCelulas(celulas).map((c) => c.texto).join("\n");
  const valores = extrairPorCelulas(celulas, ROTULOS_CRAF);
  const leitura = montarLeituraCraf(valores, texto, fonte);
  // Completa o que as coordenadas não acharam com o texto corrido.
  const reserva = interpretarTextoCraf(texto, fonte);
  for (const campo of Object.keys(DADOS_CRAF_VAZIOS) as (keyof DadosCraf)[])
    if (!leitura.dados[campo] && reserva.dados[campo]) leitura.dados[campo] = reserva.dados[campo];
  leitura.dados.categoria = categoriaDoTipo(leitura.dados.tipoArma);
  leitura.dados.especificacao = [leitura.dados.marca, leitura.dados.modelo].filter(Boolean).join(" ").trim() || leitura.dados.tipoArma;
  return montarLeituraCraf({ ...leitura.dados }, texto, fonte);
}

const essenciaisFaltando = (l: LeituraCraf) =>
  !l.dados.marca || !l.dados.calibre || !l.dados.numeroSerie || !l.dados.validadeCraf;

export async function celulasDoPdf(arquivo: File): Promise<{
  celulas: Celula[]; texto: string; renderizar: () => Promise<HTMLCanvasElement[]>;
}> {
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: dados } as never).promise;
  const celulas: Celula[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
    const page = await doc.getPage(n);
    const conteudo = await page.getTextContent();
    for (const item of conteudo.items as { str: string; transform: number[]; width?: number; height?: number }[]) {
      if (!item.str?.trim()) continue;
      celulas.push({
        texto: item.str,
        x: item.transform?.[4] ?? 0,
        y: item.transform?.[5] ?? 0,
        largura: item.width ?? item.str.length * 5,
        altura: item.height ?? Math.abs(item.transform?.[3] ?? 10) ?? 10,
        pagina: n,
      });
    }
  }
  const renderizar = async () => {
    const paginas: HTMLCanvasElement[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 4); n++) {
      try {
        const page = await doc.getPage(n);
        const viewport = page.getViewport({ scale: 3.2 });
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
  return { celulas, texto: agruparCelulas(celulas).map((c) => c.texto).join("\n"), renderizar };
}

// Pré-processamento da foto para OCR (28/12/2026, CR antigo
// escaneado): escala para largura legível, fundo branco, cinza e
// contraste. Se a leitura vem fraca, tenta limiar (preto/branco),
// recorte central com contraste forte e rotações de 90/270 graus,
// ficando com a variante de melhor pontuação (rótulos + datas).
async function canvasDaImagem(imagem: File | HTMLCanvasElement): Promise<HTMLCanvasElement> {
  if (imagem instanceof HTMLCanvasElement) return imagem;
  const bitmap = await createImageBitmap(imagem);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  return canvas;
}
function varianteCanvas(origem: HTMLCanvasElement, op: {
  recorte?: number; contraste?: number; limiar?: number; girar?: number;
}): HTMLCanvasElement {
  const rec = op.recorte ?? 0;
  const sx = origem.width * rec, sy = origem.height * rec;
  const sw = origem.width * (1 - rec * 2), sh = origem.height * (1 - rec * 2);
  const escala = Math.min(2800 / Math.max(sw, 1), Math.max(1, 2000 / Math.max(sw, 1)));
  const girar = op.girar ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((girar ? sh : sw) * escala);
  canvas.height = Math.round((girar ? sw : sh) * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) return origem;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = `grayscale(1) contrast(${op.contraste ?? 1.25}) brightness(1.03)`;
  ctx.imageSmoothingEnabled = true;
  if (girar) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((girar * Math.PI) / 180);
    ctx.drawImage(origem, sx, sy, sw, sh, -canvas.height / 2, -canvas.width / 2, canvas.height, canvas.width);
  } else {
    ctx.drawImage(origem, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  }
  ctx.filter = "none";
  if (op.limiar) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i] > op.limiar ? 255 : 0;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
  }
  return canvas;
}
const pontuarOcr = (texto: string) => {
  const t = normRotulo(texto);
  const rotulos = ["VALIDADE", "NOME", "NUMERO", "EXPEDICAO", "CERTIFICADO", "GUIA", "MARCA", "MODELO", "CALIBRE", "SERIE", "TITULAR", "REGISTRO", "DESTINO", "ORIGEM"]
    .filter((r) => t.includes(r)).length;
  const datas = (texto.match(/\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{4}/g) ?? []).length;
  const numeroLongo = /\b\d{5,}\b/.test(texto) ? 3 : 0;
  const extenso = /\d{1,2}\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+\d{4}/i.test(semAcento(texto)) ? 3 : 0;
  return rotulos * 2 + datas * 3 + numeroLongo + extenso + Math.min(4, texto.trim().split(/\s+/).length / 40);
};

// OCR com caixas das palavras -> células com coordenadas (y invertido
// para o mesmo sentido do PDF). Tesseract.js v7 só devolve blocos/
// palavras quando pedidos em `output`; sem isso as células vinham
// vazias e nenhum campo era preenchido pela foto.
export async function ocrCelulas(
  imagens: (File | HTMLCanvasElement)[], progresso?: (msg: string) => void,
): Promise<{ celulas: Celula[]; texto: string }> {
  progresso?.("Lendo a foto do documento… isso pode levar alguns segundos.");
  const worker = await createWorker("por", 1, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/core",
    langPath: "/ocr/lang",
    gzip: true,
  });
  type Palavra = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } };
  const reconhecer = async (canvas: HTMLCanvasElement) => {
    const { data } = await worker.recognize(canvas as never, {}, { text: true, blocks: true } as never);
    const palavras: Palavra[] = [];
    const blocos = (data as { blocks?: { paragraphs?: { lines?: { words?: Palavra[] }[] }[] }[] }).blocks ?? [];
    for (const b of blocos) for (const par of b.paragraphs ?? [])
      for (const linha of par.lines ?? []) palavras.push(...(linha.words ?? []));
    if (!palavras.length)
      palavras.push(...(((data as { words?: Palavra[] }).words) ?? []));
    return { texto: data.text ?? "", palavras };
  };
  try {
    await worker.setParameters({ preserve_interword_spaces: "1" });
    const celulas: Celula[] = [];
    const textos: string[] = [];
    for (let p = 0; p < imagens.length; p++) {
      const origem = await canvasDaImagem(imagens[p]);
      let melhor = await reconhecer(varianteCanvas(origem, {}));
      let melhorNota = pontuarOcr(melhor.texto);
      if (melhorNota < 10) {
        progresso?.("A foto está difícil de ler: tentando contraste, recorte e rotação…");
        for (const op of [
          { contraste: 1.7 },
          { contraste: 1.4, limiar: 165 },
          { recorte: 0.04, contraste: 1.6 },
          { girar: 90 }, { girar: 270 },
        ]) {
          const tentativa = await reconhecer(varianteCanvas(origem, op));
          const nota = pontuarOcr(tentativa.texto);
          if (nota > melhorNota) { melhor = tentativa; melhorNota = nota; }
          if (melhorNota >= 14) break;
        }
      }
      textos.push(melhor.texto);
      for (const w of melhor.palavras) {
        if (!w.text?.trim()) continue;
        celulas.push({
          texto: w.text, x: w.bbox.x0, y: -w.bbox.y1,
          largura: w.bbox.x1 - w.bbox.x0, altura: Math.max(w.bbox.y1 - w.bbox.y0, 8),
          pagina: p + 1,
        });
      }
    }
    return { celulas, texto: textos.join("\n") };
  } finally {
    await worker.terminate();
  }
}

export async function lerCraf(arquivos: File[], progresso?: (msg: string) => void): Promise<LeituraCraf> {
  const pdf = arquivos.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
  if (pdf) {
    progresso?.("Lendo o PDF do CRAF…");
    const { celulas, texto, renderizar } = await celulasDoPdf(pdf);
    const leitura = interpretarCelulasCraf(celulas, "pdf");
    if (!essenciaisFaltando(leitura)) return leitura;
    // PDF escaneado ou grade que o texto não resolveu: OCR de reserva
    // completa os campos essenciais que faltaram.
    const paginas = await renderizar();
    if (paginas.length) {
      progresso?.("Conferindo o CRAF pela imagem para completar os campos…");
      const ocr = await ocrCelulas(paginas, progresso);
      const leituraOcr = interpretarCelulasCraf(ocr.celulas, "ocr");
      const mesclada = montarLeituraCraf(
        { ...leituraOcr.dados, ...Object.fromEntries(Object.entries(leitura.dados).filter(([, v]) => v)) },
        `${texto}\n${ocr.texto}`, "ocr",
      );
      return mesclada;
    }
    return leitura;
  }
  const ocr = await ocrCelulas(arquivos, progresso);
  const leitura = interpretarCelulasCraf(ocr.celulas, "ocr");
  if (essenciaisFaltando(leitura)) {
    const reserva = interpretarTextoCraf(ocr.texto, "ocr");
    return montarLeituraCraf(
      { ...reserva.dados, ...Object.fromEntries(Object.entries(leitura.dados).filter(([, v]) => v)) },
      ocr.texto, "ocr",
    );
  }
  return leitura;
}

// Frente + verso viram um PDF único privado. Uma foto só vai como está.
export async function arquivoCrafParaGuardar(arquivos: File[]): Promise<File> {
  if (arquivos.length <= 1) return arquivos[0];
  const pdf = await PDFDocument.create();
  for (const arquivo of arquivos) {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    let imagem;
    if (arquivo.type === "image/png" || /\.png$/i.test(arquivo.name)) imagem = await pdf.embedPng(bytes);
    else if (arquivo.type === "image/jpeg" || /\.jpe?g$/i.test(arquivo.name)) imagem = await pdf.embedJpg(bytes);
    else {
      const bitmap = await createImageBitmap(arquivo);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width; canvas.height = bitmap.height;
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
      if (!blob) throw new Error("Não foi possível juntar as fotos do documento.");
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
  return new File([bytes as BlobPart], "documento-frente-e-verso.pdf", { type: "application/pdf" });
}
