// Teste: Termo de autorização gov.br da guia Despachante — MESMO
// fluxo do Termo de Curso do clube (pedido do Felipe, 10/12/2026 às
// 12:32): o despachante informa só o WhatsApp do cliente, o termo vai
// pelo WhatsApp, o cliente assina no celular e o termo preenchido
// volta para o painel; a assinatura do(a) despachante fica salva uma
// vez só. As 5 cláusulas aprovadas não mudam.
// Uso: bun scripts/test-termo-autorizacao-gov.ts
import {
  formatarIdentDespachante,
  gerarPdfTermoAutorizacaoGov,
  gerarPdfTermoAutorizacaoGovComAnexo,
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

// 2b. Identificação de quem assina (CPF/CNPJ + CR do clube) e
// rótulo "Despachante / Clube de Tiro" no PDF.
check("formatar CPF", formatarIdentDespachante("cpf", "12345678900", "") === "CPF 123.456.789-00", formatarIdentDespachante("cpf", "12345678900", ""));
check("formatar CNPJ + CR", formatarIdentDespachante("cnpj", "12345678000190", "123456") === "CNPJ 12.345.678/0001-90 — CR 123456", formatarIdentDespachante("cnpj", "12345678000190", "123456"));
check("formatar sem número", formatarIdentDespachante("cpf", "", "") === "");
const bytesIdent = await gerarPdfTermoAutorizacaoGov({
  nome: "Maria da Silva",
  cpf: "123.456.789-00",
  despachante: "Clube de Tiro 7.62",
  data: "10 de dezembro de 2026",
  assinaturaClienteUrl: null,
  assinaturaDespachanteUrl: null,
  tiroFacilLogoUrl: null,
  logoUrl: null,
  despachanteIdent: "CNPJ 12.345.678/0001-90 — CR 123456",
});
const pdfIdent = await PDFDocument.load(bytesIdent);
check("PDF com identificação: 1 página", pdfIdent.getPageCount() === 1, `${pdfIdent.getPageCount()} página(s)`);

// 2c. Termo + documento com foto na mesma folha A4 (igual ao Termo
// de Curso): PNG 1x1 como documento de teste.
const pngDoc = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const comAnexo = await gerarPdfTermoAutorizacaoGovComAnexo(
  {
    nome: "Maria da Silva", cpf: "123.456.789-00", despachante: "João Despachante",
    data: "10 de dezembro de 2026", assinaturaClienteUrl: null, assinaturaDespachanteUrl: null,
    tiroFacilLogoUrl: null, logoUrl: null, despachanteIdent: "CPF 123.456.789-00",
  },
  { bytes: new Uint8Array(pngDoc), tipo: "image/png", nome: "cnh.png" },
);
const pdfAnexo = await PDFDocument.load(comAnexo.bytes);
check("PDF termo + documento: 1 página A4", pdfAnexo.getPageCount() === 1, `${pdfAnexo.getPageCount()} página(s)`);
check("PDF termo + documento: anexo incluído", comAnexo.paginasAnexo === 1 && comAnexo.aviso === null, `páginas=${comAnexo.paginasAnexo}`);
const semAnexo = await gerarPdfTermoAutorizacaoGovComAnexo(
  {
    nome: "Maria da Silva", cpf: "123.456.789-00", despachante: "João Despachante",
    data: "10 de dezembro de 2026", assinaturaClienteUrl: null, assinaturaDespachanteUrl: null,
    tiroFacilLogoUrl: null,
  },
  null,
);
check("PDF sem anexo: 1 página", (await PDFDocument.load(semAnexo.bytes)).getPageCount() === 1);

// 2d. Código do PDF traz o rótulo novo e a logo.
const icp = await Bun.file("client/src/icpSign.ts").text();
for (const txt of ["Despachante / Clube de Tiro", "despachanteIdent", "logoUrl", "gerarPdfTermoAutorizacaoGovComAnexo", "formatarIdentDespachante"]) {
  check(`icpSign tem "${txt}"`, icp.includes(txt));
}

// 3. Nome do arquivo.
check(
  "nome do arquivo do PDF",
  nomeArquivoTermoAutorizacaoGov("Maria da Silva") === "termo-autorizacao-gov-br-maria-da-silva.pdf",
  nomeArquivoTermoAutorizacaoGov("Maria da Silva"),
);

// 4. Servidor: tabelas novas + rotas do fluxo (criar por WhatsApp,
// link único 72h, envio público com assinatura, painel do despachante).
const schema = await Bun.file("server/src/schema.ts").text();
for (const txt of ["dispatcherSettings", "govTerms", "despachante_nome", "gov_terms_token_unique", "logoPath", "identTipo", "identNumero", "clubeCr", "documentoPath", "pdfAssinadoIcpPath"]) {
  check(`schema tem "${txt}"`, schema.includes(txt));
}
const db = await Bun.file("server/src/db.ts").text();
for (const txt of ["dispatcher_settings", "gov_terms", "documento_path", "pdf_assinado_icp_path", "logo_path", "ident_numero", "clube_cr"]) {
  check(`migração cria "${txt}"`, db.includes(txt));
}
const routes = await Bun.file("server/src/routes.ts").text();
for (const txt of [
  "/api/dispatcher/terms/settings",
  "/api/dispatcher/terms/settings/assinatura",
  "/api/dispatcher/terms/settings/logo",
  "/api/dispatcher/terms",
  "pdf-assinado-icp",
  "handlePublicGovTerm",
  "/api/public/gov-term/",
  "randomToken(24)",
  "assinaturaPath",
  "documentoPath",
]) {
  check(`rotas têm "${txt}"`, routes.includes(txt));
}
const index = await Bun.file("server/src/index.ts").text();
check("index monta /api/public/gov-term/", index.includes("/api/public/gov-term/") && index.includes("handlePublicGovTerm"));

// 5. Cliente: painel do despachante no mesmo molde do termo do clube
// (nome fixo + assinatura salva uma vez só, WhatsApp, link único,
// painel de termos, PDF de volta) e página pública do cliente
// (?termo-gov=) com nome, CPF, assinatura com o dedo e aceite.
const app = await Bun.file("client/src/App.tsx").text();
for (const txt of [
  "TermoAutorizacaoGovView",
  "PublicGovTermView",
  "Contrato / Termo de autorização",
  "termo-gov",
  "termoGovLinkPara",
  "Nome do(a) despachante (fixo no termo)",
  "Assinatura do(a) despachante / clube de tiro — salve uma vez só",
  "Criar termo de autorização",
  "Enviar termo pelo WhatsApp",
  "Painel de termos",
  "Ver termo e baixar o PDF",
  "Baixar PDF do termo + documento",
  "Ver como o cliente vê",
  "TERMO_AUTORIZACAO_GOV_CLAUSULAS",
  "Documento com foto",
  "CNH ou identidade",
  "Logo do(a) despachante / clube de tiro / instrutor",
  "CR do clube de tiro",
  "Assinatura digital ICP-Brasil do clube de tiro",
]) {
  check(`tela do termo tem "${txt}"`, app.includes(txt));
}
check("página pública não pede data ao cliente", app.includes("Você não precisa informar o despachante, a data nem a hora"));
const api = await Bun.file("client/src/api.ts").text();
for (const txt of [
  "getGovTermSettings",
  "saveGovTermSettings",
  "saveGovTermSignature",
  "uploadGovTermLogo",
  "uploadGovTermPdfAssinadoIcp",
  "createGovTerm",
  "listGovTerms",
  "getGovTermDetail",
  "getPublicGovTerm",
  "submitPublicGovTerm",
  "/api/dispatcher/terms",
  "/api/public/gov-term/",
]) {
  check(`api tem "${txt}"`, api.includes(txt));
}

if (fail) process.exit(1);
console.log("OK: termo de autorização gov.br no fluxo do termo do curso");
