// Páginas de um PDF do documento anexado, renderizadas como imagens
// (JPEG) no navegador, para o anexo sair impresso junto com o termo.
// O window.print() do iOS não imprime as páginas de um <iframe> de PDF:
// por isso cada página vira uma <img> dentro da área de impressão
// (.termo-anexo), uma por página A4. Usa pdfjs-dist sem worker
// (disableWorker: true) para não depender de arquivo de worker no
// build; um documento de identidade tem poucas páginas, então renderizar
// na thread principal é aceitável. No máximo 10 páginas.
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

export async function renderPdfPagesToImages(src: string, maxPages = 10): Promise<string[]> {
  const doc = await pdfjsLib.getDocument({ url: src, disableWorker: true } as any).promise;
  try {
    const total = Math.min(doc.numPages, maxPages);
    const out: string[] = [];
    for (let i = 1; i <= total; i++) {
      const page = await doc.getPage(i);
      try {
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        out.push(canvas.toDataURL("image/jpeg", 0.85));
      } finally {
        page.cleanup();
      }
    }
    return out;
  } finally {
    await doc.destroy();
  }
}
