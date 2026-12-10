// Teste: Termo de autorização gov.br da guia Despachante (pedido do
// Felipe, 10/12/2026) — o cliente autoriza o uso da senha gov.br pelo
// despachante e dá ciência de que o prazo depende pura e exclusivamente
// da Polícia Federal, após o despachante dar entrada e protocolar.
// Uso: bun scripts/test-termo-autorizacao-gov.ts
import {
  gerarPdfTermoAutorizacaoGov,
  nomeArquivoTermoAutorizacaoGov,
  TERMO_AUTORIZACAO_GOV_CLAUSULAS,
} from "../client/src/icpSign.ts";
import { PDFDocument } from "pdf-lib";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// 1. Cláusulas: 5, com os dois pontos do pedido do Felipe.
check("termo tem 5 cláusulas", TERMO_AUTORIZACAO_GOV_CLAUSULAS.length === 5, `${TERMO_AUTORIZACAO_GOV_CLAUSULAS.length}`);
const texto = TERMO_AUTORIZACAO_GOV_CLAUSULAS.join(" ");
check("cláusula autoriza o uso da senha gov.br", texto.includes("senha") && texto.includes("gov.br"));
check("cláusula diz que o prazo depende pura e exclusivamente da PF", texto.includes("pura e exclusivamente da Polícia Federal"));
check("cláusula diz que é após dar entrada e protocolar", texto.includes("dar entrada") && texto.includes("protocolar"));
check("cláusula não promete prazo nem resultado", texto.includes("não pode garantir prazo"));

// 2. PDF: 1 página A4, com título.
const bytes = await gerarPdfTermoAutorizacaoGov({
  nome: "Maria da Silva",
  cpf: "123.456.789-00",
  despachante: "João Despachante",
  data: "10 de dezembro de 2026",
  assinaturaClienteUrl: null,
  assinaturaDespachanteUrl: null,
  tiroFacilLogoUrl: null,
});
const pdf = await PDFDocument.load(bytes);
check("PDF do termo: 1 página", pdf.getPageCount() === 1, `${pdf.getPageCount()} página(s)`);
const pagina = pdf.getPage(0)!;
check("PDF do termo: página A4", Math.round(pagina.getWidth()) === 595 && Math.round(pagina.getHeight()) === 842);
check("PDF do termo: título certo", (pdf.getTitle() ?? "").includes("Autorização"));

// 3. Nome do arquivo.
check(
  "nome do arquivo do PDF",
  nomeArquivoTermoAutorizacaoGov("Maria da Silva") === "termo-autorizacao-gov-br-maria-da-silva.pdf",
  nomeArquivoTermoAutorizacaoGov("Maria da Silva"),
);

// 4. A tela existe na guia Despachante, ao lado da consulta.
const app = await Bun.file("client/src/App.tsx").text();
for (const txt of [
  "TermoAutorizacaoGovView",
  "Contrato / Termo de autorização",
  "Baixar PDF do termo",
  "Assinatura do(a) cliente",
  "Voltar para Despachante",
]) {
  check(`tela do termo tem "${txt}"`, app.includes(txt));
}
check("tela do termo usa as cláusulas do PDF (fonte única)", app.includes("TERMO_AUTORIZACAO_GOV_CLAUSULAS"));
check("tela do termo usa o SignaturePad (dedo)", app.includes("assinaturaClienteRef"));

if (fail) process.exit(1);
console.log("OK: termo de autorização gov.br");
