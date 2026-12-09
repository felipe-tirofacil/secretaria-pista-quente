// Teste: o termo cabe em 1 página A4 (PDF gerado pelo gerador ICP, com as
// cláusulas reais lidas de client/src/App.tsx) e o pdfjs-dist consegue
// abrir um PDF e contar as páginas (base do anexo do documento em PDF).
// Uso: bun scripts/test-termo-1-pagina-a4.ts
import { gerarPdfTermo } from "../client/src/icpSign.ts";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// Cláusulas reais do termo, lidas do código-fonte (não copiadas aqui).
const app = await Bun.file("client/src/App.tsx").text();
const bloco = app.split("const TERMO_CLAUSULAS = [")[1]?.split("];")[0] ?? "";
const clausulas = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
check("5 cláusulas lidas de App.tsx", clausulas.length === 5, `${clausulas.length} cláusulas`);
check("cláusulas enxutas (nenhuma com mais de 340 caracteres)", clausulas.every((c) => c.length <= 340), `maior: ${Math.max(...clausulas.map((c) => c.length))} caracteres`);

const bytes = await gerarPdfTermo({
  nome: "Fernando Henrique de Salles Abreu Romero",
  cpf: "123.456.789-00",
  whatsapp: "22999998888",
  clube: "Clube de Tiro 7.62",
  clubeCnpj: "12.345.678/0001-90",
  clubeCr: "123456",
  submittedAt: new Date().toISOString(),
  clausulas,
  assinaturaAlunoUrl: null,
  assinaturaInstrutorUrl: null,
  clubeLogoUrl: null,
});
const pdf = await PDFDocument.load(bytes);
check("PDF do termo tem 1 página A4", pdf.getPageCount() === 1, `${pdf.getPageCount()} página(s)`);
const pg = pdf.getPage(0);
check("página é A4 (595x842 pt)", Math.round(pg.getWidth()) === 595 && Math.round(pg.getHeight()) === 842, `${pg.getWidth().toFixed(0)}x${pg.getHeight().toFixed(0)} pt`);

// pdfjs-dist: abre o PDF de exemplo e conta as páginas.
const oficio = await Bun.file("client/src/assets/oficio-circular-27-2026.pdf").arrayBuffer();
const doc = await pdfjsLib.getDocument({ data: new Uint8Array(oficio), disableWorker: true }).promise;
check("pdfjs-dist abre PDF e conta páginas", doc.numPages >= 1, `${doc.numPages} página(s)`);
await doc.destroy();

// CSS compilado: regras de impressão A4 presentes no bundle.
const cssFiles = [...new Bun.Glob("client/dist/*.css").scanSync(".")];
let css = "";
for (const f of cssFiles) css += await Bun.file(f).text();
check("CSS compilado tem @page A4", css.includes("size:A4"));
check("CSS compilado tem largura útil 190mm", css.includes("190mm"));
check("CSS compilado tem fonte de impressão 10.5pt", css.includes("10.5pt"));
check("CSS compilado tem .termo-anexo (anexo em página nova)", css.includes("termo-anexo"));

if (fail) { console.log("RESULTADO: FALHOU"); process.exit(1); }
console.log("RESULTADO: 1 página A4 OK");
