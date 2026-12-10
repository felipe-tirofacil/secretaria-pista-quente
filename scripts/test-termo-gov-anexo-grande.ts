// Teste de regressão: o documento com foto no PDF do termo de
// autorização gov.br tem que sair GRANDE, no mesmo padrão exato do
// Termo de Curso de Fundamentos Práticos — largura total da folha
// (539,28 pt, margem 28) e altura igual à do curso, não reduzido no
// meio da página como na foto impressa do Felipe (10/12/2026, CNH
// digital em PDF A4 retrato com conteúdo só no topo: saía com
// 258 pt de largura, ~91 mm, no meio da folha).
// Uso: bun scripts/test-termo-gov-anexo-grande.ts
import { gerarPdfTermoComAnexo, gerarPdfTermoAutorizacaoGovComAnexo } from "../client/src/icpSign.ts";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { medirFormulariosDesenhados } from "./medir-anexo-pdf.ts";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

const app = await Bun.file("client/src/App.tsx").text();
const bloco = app.split("const TERMO_CLAUSULAS = [")[1]?.split("];")[0] ?? "";
const clausulasCurso = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

// CNH digital do gov.br: folha A4 retrato, conteúdo só no topo
// (até ~55% da altura), resto em branco — igual à da foto do Felipe.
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
const medCurso = await medirFormulariosDesenhados(curso.bytes);
const medGov = await medirFormulariosDesenhados(gov.bytes);
check("curso: 1 página A4", (await PDFDocument.load(curso.bytes)).getPageCount() === 1);
check("gov: 1 página A4", (await PDFDocument.load(gov.bytes)).getPageCount() === 1);
check("curso: anexo desenhado na largura total (539,28 pt)", medCurso[0]?.largura === 539.28, `largura=${medCurso[0]?.largura}`);
check("gov: anexo desenhado na largura total (539,28 pt)", medGov[0]?.largura === 539.28, `largura=${medGov[0]?.largura}`);
check("gov: anexo começa na margem (x=28)", medGov[0]?.x === 28, `x=${medGov[0]?.x}`);
check("gov: anexo com a mesma altura do curso", Math.abs((medGov[0]?.altura ?? 0) - (medCurso[0]?.altura ?? 0)) < 1, `gov=${medGov[0]?.altura} curso=${medCurso[0]?.altura}`);
check("gov: anexo grande (altura >= 450 pt, legível ao imprimir)", (medGov[0]?.altura ?? 0) >= 450, `altura=${medGov[0]?.altura}`);
await Bun.write("/tmp/spq-termo-gov-anexo-grande.pdf", gov.bytes);

// Documento de 2 páginas no gov: as 2 lado a lado, cada uma com
// metade da largura total — mesmo padrão do curso.
const doc2p = await PDFDocument.create();
for (const rotulo of ["frente", "verso"]) {
  const pg = doc2p.addPage([595.28, 841.89]);
  pg.drawText(rotulo, { x: 50, y: 750, size: 18, font: await doc2p.embedFont(StandardFonts.Helvetica), color: rgb(0, 0, 0) });
}
const gov2p = await gerarPdfTermoAutorizacaoGovComAnexo(
  { nome: "João José", cpf: "123.456.789-00", despachante: "Clube de tiro IAT", despachanteIdent: "", data: "10 de dezembro de 2026", assinaturaClienteUrl: null, assinaturaDespachanteUrl: null, tiroFacilLogoUrl: null, logoUrl: null },
  { bytes: new Uint8Array(await doc2p.save()), tipo: "application/pdf", nome: "documento.pdf" },
);
const med2p = await medirFormulariosDesenhados(gov2p.bytes);
check("gov 2 páginas: 1 única folha", (await PDFDocument.load(gov2p.bytes)).getPageCount() === 1);
check("gov 2 páginas: 2 anexos lado a lado", med2p.length === 2, `${med2p.length}`);
check("gov 2 páginas: cada anexo com ~metade da largura total", med2p.every((m) => m.largura > 250 && m.largura < 275), JSON.stringify(med2p.map((m) => m.largura)));

if (fail) { console.log("RESULTADO: FALHOU"); process.exit(1); }
console.log("RESULTADO: anexo do termo gov.br no mesmo tamanho do curso OK");
