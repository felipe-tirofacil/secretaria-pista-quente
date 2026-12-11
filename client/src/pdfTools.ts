// Ferramentas de PDF do despachante — "Juntar PDFs" e "Compactar PDFs"
// (pedido do Felipe, 11/12/2026): tudo acontece NO NAVEGADOR do
// despachante — nenhum arquivo é enviado ao servidor, então documentos
// de clientes (CPF, CNH, processos) não saem do aparelho dele.
// Juntar usa pdf-lib (copia as páginas na ordem escolhida). Aceita
// PDF e JPEG (.jpg/.jpeg — pedido do Felipe, 11/12/2026): cada foto
// JPEG vira uma página do PDF final, na ordem escolhida. Compactar
// tem 3 níveis: "leve" só reorganiza o arquivo com pdf-lib (sem perda
// nenhuma); "médio" e "forte" redesenham cada página como imagem JPEG
// (via pdfjs-dist, sem worker, como em pdfPages.ts) e remontam o PDF —
// é o que realmente encolhe PDF escaneado/fotografado, que é o caso
// mais comum nos documentos que vão para os sites da PF. Se o resultado
// ficar MAIOR que o original, devolve o original com aviso (nunca
// piora o arquivo). PDFs protegidos por senha não abrem: o pdf-lib
// recusa e a tela mostra a mensagem em português.
// O pdfjs-dist é importado estaticamente (mesmo módulo que pdfPages.ts
// já usa): o import dinâmico fazia o Bun incluir o caminho de canvas
// do Node do pdfjs (com `import.meta`) no bundle, o que quebra a
// avaliação do bundle como script clássico no teste DOM.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFDocument } from "pdf-lib";

export const PDF_TOOLS_LIMITES = {
  // Juntar: até 10 arquivos, cada um até 30 MB, total até 100 MB,
  // no máximo 500 páginas somadas.
  maxArquivosJuntar: 10,
  maxPaginasJuntar: 500,
  maxBytesArquivoJuntar: 30 * 1024 * 1024,
  maxBytesTotalJuntar: 100 * 1024 * 1024,
  // Compactar: um arquivo de até 50 MB; os níveis com imagem aceitam
  // até 50 páginas (renderizar página por página é pesado no celular).
  maxBytesCompactar: 50 * 1024 * 1024,
  maxPaginasCompactarImagem: 50,
};

export function formatarTamanho(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function erroPdf(e: unknown): Error {
  const msg = e instanceof Error ? e.message : "";
  if (/password|encrypted|senha/i.test(msg))
    return new Error(
      "Este PDF está protegido por senha e não pode ser aberto aqui. Tire a senha dele primeiro e tente de novo.",
    );
  if (/invalid|not a pdf|no pdf|header/i.test(msg))
    return new Error(
      "Este arquivo não parece ser um PDF válido. Confira o arquivo e tente de novo.",
    );
  return new Error("Não foi possível ler este PDF. Confira o arquivo e tente de novo.");
}

export function ehJpeg(arquivo: File): boolean {
  return (
    arquivo.type === "image/jpeg" ||
    /\.jpe?g$/i.test(arquivo.name)
  );
}

function ehPdf(arquivo: File): boolean {
  return (
    arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name)
  );
}

export type ArquivoPdfInfo = { nome: string; bytes: number; paginas: number };

export async function lerInfoPdf(arquivo: File): Promise<ArquivoPdfInfo> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let doc: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (e) {
    throw erroPdf(e);
  }
  return { nome: arquivo.name, bytes: arquivo.size, paginas: doc.getPageCount() };
}

// Info de um arquivo do Juntar: PDF conta as páginas dele; JPEG
// conta 1 página (a foto vira uma página do PDF final).
export async function lerInfoArquivo(arquivo: File): Promise<ArquivoPdfInfo> {
  if (ehJpeg(arquivo)) {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    try {
      const doc = await PDFDocument.create();
      await doc.embedJpg(bytes);
    } catch {
      throw new Error(
        "Este arquivo não parece ser uma foto JPEG válida. Confira o arquivo e tente de novo.",
      );
    }
    return { nome: arquivo.name, bytes: arquivo.size, paginas: 1 };
  }
  return lerInfoPdf(arquivo);
}

// --- Juntar PDFs -------------------------------------------------------
// Junta os arquivos na ordem da lista e devolve um PDF único.
// Aceita PDF e JPEG: cada foto JPEG vira uma página A4 do PDF final,
// centralizada e sem distorcer, na ordem escolhida.
export async function juntarPdfs(arquivos: File[]): Promise<{
  bytes: Uint8Array;
  paginas: number;
  nome: string;
}> {
  if (arquivos.length < 2)
    throw new Error("Escolha pelo menos 2 arquivos para juntar.");
  if (arquivos.length > PDF_TOOLS_LIMITES.maxArquivosJuntar)
    throw new Error(
      `Dá para juntar no máximo ${PDF_TOOLS_LIMITES.maxArquivosJuntar} arquivos por vez.`,
    );
  const total = arquivos.reduce((s, f) => s + f.size, 0);
  if (total > PDF_TOOLS_LIMITES.maxBytesTotalJuntar)
    throw new Error(
      `Os arquivos somam ${formatarTamanho(total)} — o limite para juntar é ${formatarTamanho(PDF_TOOLS_LIMITES.maxBytesTotalJuntar)}.`,
    );
  const saida = await PDFDocument.create();
  let paginas = 0;
  for (const arquivo of arquivos) {
    if (arquivo.size > PDF_TOOLS_LIMITES.maxBytesArquivoJuntar)
      throw new Error(
        `O arquivo "${arquivo.name}" tem ${formatarTamanho(arquivo.size)} — o limite por arquivo é ${formatarTamanho(PDF_TOOLS_LIMITES.maxBytesArquivoJuntar)}.`,
      );
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (ehJpeg(arquivo)) {
      let imagem: Awaited<ReturnType<typeof PDFDocument.prototype.embedJpg>>;
      try {
        imagem = await saida.embedJpg(bytes);
      } catch {
        throw new Error(
          `O arquivo "${arquivo.name}" não parece ser uma foto JPEG válida. Confira o arquivo e tente de novo.`,
        );
      }
      paginas += 1;
      if (paginas > PDF_TOOLS_LIMITES.maxPaginasJuntar)
        throw new Error(
          `Os arquivos somam mais de ${PDF_TOOLS_LIMITES.maxPaginasJuntar} páginas — junte em duas partes.`,
        );
      // Página A4, foto centralizada, sem distorcer e sem ampliar
      // foto pequena (só reduz foto grande para caber).
      const larguraPagina = 595;
      const alturaPagina = 842;
      const escala = Math.min(
        larguraPagina / imagem.width,
        alturaPagina / imagem.height,
        1,
      );
      const largura = imagem.width * escala;
      const altura = imagem.height * escala;
      const pagina = saida.addPage([larguraPagina, alturaPagina]);
      pagina.drawImage(imagem, {
        x: (larguraPagina - largura) / 2,
        y: (alturaPagina - altura) / 2,
        width: largura,
        height: altura,
      });
      continue;
    }
    if (!ehPdf(arquivo))
      throw new Error(
        `O arquivo "${arquivo.name}" não é PDF nem JPEG. Só entram PDFs e fotos .jpeg aqui.`,
      );
    let origem: Awaited<ReturnType<typeof PDFDocument.load>>;
    try {
      origem = await PDFDocument.load(bytes, { ignoreEncryption: false });
    } catch (e) {
      throw erroPdf(e);
    }
    const n = origem.getPageCount();
    paginas += n;
    if (paginas > PDF_TOOLS_LIMITES.maxPaginasJuntar)
      throw new Error(
        `Os arquivos somam mais de ${PDF_TOOLS_LIMITES.maxPaginasJuntar} páginas — junte em duas partes.`,
      );
    const copiadas = await saida.copyPages(origem, origem.getPageIndices());
    for (const pagina of copiadas) saida.addPage(pagina);
  }
  const bytes = await saida.save({ useObjectStreams: true });
  const base = arquivos[0].name.replace(/\.(pdf|jpe?g)$/i, "") || "documentos";
  return { bytes, paginas, nome: `${base}-juntado.pdf` };
}

// --- Compactar PDFs ----------------------------------------------------
export type NivelCompactacao = "leve" | "medio" | "forte";

export const NIVEIS_COMPACTACAO: Record<
  NivelCompactacao,
  { titulo: string; descricao: string }
> = {
  leve: {
    titulo: "Leve — sem perda",
    descricao:
      "Só reorganiza o arquivo. Não muda nada no conteúdo nem na qualidade. Redução pequena.",
  },
  medio: {
    titulo: "Médio — qualidade boa",
    descricao:
      "Redesenha as páginas em 150 DPI. Bom para subir nos sites da PF mantendo o texto legível.",
  },
  forte: {
    titulo: "Forte — menor tamanho",
    descricao:
      "Redesenha as páginas em 110 DPI. O menor arquivo; o texto continua legível, mas a imagem fica mais simples.",
  },
};

// Compacta com pdf-lib (nível leve): reorganiza os objetos do PDF.
// Não rebaixa imagem nenhuma — é o único nível sem perda.
async function compactarLeve(bytes: Uint8Array): Promise<Uint8Array> {
  let doc: Awaited<ReturnType<typeof PDFDocument.load>>;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (e) {
    throw erroPdf(e);
  }
  return await doc.save({ useObjectStreams: true });
}

// Compacta redesenhando cada página como imagem JPEG (níveis médio e
// forte): o que encolhe de verdade um PDF escaneado ou fotografado.
// Usa o mesmo pdfjs-dist sem worker de pdfPages.ts. Fora do navegador
// (ex.: nos testes do bun) não há `document`, e o caminho recusa com
// mensagem em português antes de tocar no pdfjs.
async function compactarComImagens(
  bytes: Uint8Array,
  nivel: "medio" | "forte",
): Promise<{ bytes: Uint8Array; paginas: number }> {
  if (typeof document === "undefined")
    throw new Error("A compactação média e forte só funciona no navegador.");
  const dpi = nivel === "medio" ? 150 : 110;
  const qualidade = nivel === "medio" ? 0.75 : 0.6;
  const escala = dpi / 72;
  // Mesmo padrão de pdfPages.ts (URL de blob, não `data`): o caminho
  // `data` fazia o Bun incluir o código de canvas do Node do pdfjs
  // (com `import.meta`) no bundle.
  const blobUrl = URL.createObjectURL(
    new Blob([bytes.slice()], { type: "application/pdf" }),
  );
  const doc = await pdfjsLib
    .getDocument({ url: blobUrl, disableWorker: true } as never)
    .promise;
  try {
    if (doc.numPages > PDF_TOOLS_LIMITES.maxPaginasCompactarImagem)
      throw new Error(
        `Este PDF tem ${doc.numPages} páginas — os níveis médio e forte aceitam até ${PDF_TOOLS_LIMITES.maxPaginasCompactarImagem} páginas. Use o nível leve ou divida o arquivo.`,
      );
    const saida = await PDFDocument.create();
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      try {
        const viewport = pagina.getViewport({ scale: escala });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Não foi possível desenhar a página do PDF.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await pagina.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", qualidade);
        const jpeg = await saida.embedJpg(dataUrl);
        const [largura, altura] = pagina.view
          ? [pagina.view[2] - pagina.view[0], pagina.view[3] - pagina.view[1]]
          : [595, 842];
        const nova = saida.addPage([largura, altura]);
        nova.drawImage(jpeg, { x: 0, y: 0, width: largura, height: altura });
      } finally {
        pagina.cleanup();
      }
    }
    return { bytes: await saida.save({ useObjectStreams: true }), paginas: doc.numPages };
  } finally {
    await doc.destroy();
    URL.revokeObjectURL(blobUrl);
  }
}

export async function compactarPdf(
  arquivo: File,
  nivel: NivelCompactacao,
): Promise<{
  bytes: Uint8Array;
  paginas: number;
  tamanhoAntes: number;
  tamanhoDepois: number;
  reducaoPct: number;
  // true quando o "compactado" saiu maior que o original — aí volta o
  // original, com aviso, em vez de entregar um arquivo pior.
  devolveuOriginal: boolean;
  nome: string;
}> {
  if (arquivo.size > PDF_TOOLS_LIMITES.maxBytesCompactar)
    throw new Error(
      `O arquivo tem ${formatarTamanho(arquivo.size)} — o limite para compactar é ${formatarTamanho(PDF_TOOLS_LIMITES.maxBytesCompactar)}.`,
    );
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  let saida: Uint8Array;
  let paginas: number;
  if (nivel === "leve") {
    saida = await compactarLeve(bytes);
    paginas = (await PDFDocument.load(bytes)).getPageCount();
  } else {
    const res = await compactarComImagens(bytes, nivel);
    saida = res.bytes;
    paginas = res.paginas;
  }
  const devolveuOriginal = saida.length >= bytes.length;
  const final = devolveuOriginal ? bytes : saida;
  const reducaoPct =
    bytes.length > 0 ? Math.max(0, Math.round((1 - final.length / bytes.length) * 100)) : 0;
  const base = arquivo.name.replace(/\.pdf$/i, "") || "documento";
  return {
    bytes: final,
    paginas,
    tamanhoAntes: bytes.length,
    tamanhoDepois: final.length,
    reducaoPct,
    devolveuOriginal,
    nome: `${base}-compactado.pdf`,
  };
}
