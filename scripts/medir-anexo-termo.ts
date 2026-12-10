// Medição rápida (não é teste de regressão): gera o termo do curso e o
// termo gov.br com a MESMA CNH digital (A4 retrato, conteúdo só no topo)
// e imprime o tamanho desenhado do anexo em cada um.
// Uso: bun scripts/medir-anexo-termo.ts
import { gerarPdfTermoComAnexo, gerarPdfTermoAutorizacaoGovComAnexo } from "../client/src/icpSign.ts";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { medirFormulariosDesenhados } from "./medir-anexo-pdf.ts";

const app = await Bun.file("client/src/App.tsx").text();
const bloco = app.split("const TERMO_CLAUSULAS = [")[1]?.split("];")[0] ?? "";
const clausulasCurso = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

async function cnhDigital(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pg = doc.addPage([595.28, 841.89]);
  const f = await doc.embedFont(StandardFonts.Helvetica);
  pg.drawRectangle({ x: 40, y: 380, width: 515, height: 420, borderColor: rgb(0, 0, 0), borderWidth: 2 });
  pg.drawText("CNH DIGITAL - conteudo no topo", { x: 50, y: 760, size: 18, font: f, color: rgb(0, 0, 0) });
  pg.drawText("foto + QR", { x: 50, y: 500, size: 14, font: f, color: rgb(0, 0, 0) });
  return doc.save();
}
const cnh = await cnhDigital();
const curso = await gerarPdfTermoComAnexo(
  { nome: "João José", cpf: "123.456.789-00", clube: "Clube de Tiro 7.62", clubeCnpj: "", clubeCr: "", submittedAt: new Date().toISOString(), clausulas: clausulasCurso, assinaturaAlunoUrl: null, assinaturaInstrutorUrl: null, clubeLogoUrl: null },
  { bytes: cnh, tipo: "application/pdf", nome: "CNH.pdf" },
);
const gov = await gerarPdfTermoAutorizacaoGovComAnexo(
  { nome: "João José", cpf: "123.456.789-00", despachante: "Clube de tiro IAT", despachanteIdent: "", data: "10 de dezembro de 2026", assinaturaClienteUrl: null, assinaturaDespachanteUrl: null, tiroFacilLogoUrl: null, logoUrl: null },
  { bytes: cnh, tipo: "application/pdf", nome: "CNH.pdf" },
);
await Bun.write("/tmp/medir-curso.pdf", curso.bytes);
await Bun.write("/tmp/medir-gov.pdf", gov.bytes);
console.log("CURSO:", JSON.stringify(await medirFormulariosDesenhados(curso.bytes)));
console.log("GOV:  ", JSON.stringify(await medirFormulariosDesenhados(gov.bytes)));
