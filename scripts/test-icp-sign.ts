// Teste das funções de assinatura ICP do cliente (client/src/icpSign.ts),
// sem servidor e sem navegador: gera o PDF do termo, assina com um
// certificado A1 de TESTE (.p12 gerado por openssl no script shell) e
// verifica a assinatura com @qlever-llc/verify-pdf.
// Uso: bun scripts/test-icp-sign.ts /tmp/spq-icp-test/test.p12 teste123
import { readFile, writeFile } from "node:fs/promises";
import { assinarPdfComA1, extrairNomeCertificado, gerarPdfTermo } from "../client/src/icpSign";
import { verifyPDF } from "@qlever-llc/verify-pdf";

const [p12Path, senha] = process.argv.slice(2);
if (!p12Path || !senha) {
  console.error("Uso: bun scripts/test-icp-sign.ts <test.p12> <senha>");
  process.exit(2);
}
let fail = 0;
const check = (nome: string, ok: boolean) => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}`);
  if (!ok) fail = 1;
};

// PNG 1x1 branco (assinatura desenhada não é necessária neste teste).
const png1x1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0, 0x90, 0x77, 0x53, 0xde, 0, 0, 0, 0x0c, 0x49,
  0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xff, 0xff, 0x3f, 0, 0x05, 0xfe, 0x02, 0xfe,
  0xa7, 0x81, 0x84, 0x8d, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

// O gerarPdfTermo busca as imagens por URL; neste teste sem servidor,
// passamos URLs inválidas e o gerador segue sem as imagens.
const pdf = await gerarPdfTermo({
  nome: "Cliente Teste ICP",
  cpf: "123.456.789-09",
  whatsapp: "22988887777",
  clube: "Clube de Tiro 7.62",
  clubeCnpj: "12.345.678/0001-90",
  clubeCr: "123456",
  submittedAt: new Date().toISOString(),
  clausulas: [
    "Participarei do Curso de Fundamentos Práticos de Tiro ministrado pelo clube, com parte teórica e prática em estande.",
    "Cumprirei todas as regras de segurança do estande e os comandos do instrutor.",
  ],
  assinaturaAlunoUrl: "https://invalido.local/assinatura.png",
  assinaturaInstrutorUrl: "https://invalido.local/instrutor.png",
  clubeLogoUrl: "https://invalido.local/logo.png",
});
void png1x1;
check("PDF do termo gerado (>1 KB)", pdf.length > 1024);
await writeFile("/tmp/spq-icp-test/termo-sem-assinar.pdf", pdf);

const p12 = new Uint8Array(await readFile(p12Path));

// Senha errada tem que recusar — sem vazar nada além da mensagem.
let recusouSenhaErrada = false;
try {
  await assinarPdfComA1(pdf, p12, "senha-errada");
} catch {
  recusouSenhaErrada = true;
}
check("senha errada do .p12 é recusada", recusouSenhaErrada);

const { bytes, signerName } = await assinarPdfComA1(pdf, p12, senha);
check("PDF assinado gerado (>1 KB)", bytes.length > 1024);
check("nome do titular lido do certificado", signerName === "Felipe Cruz Teste ICP");
await writeFile("/tmp/spq-icp-test/termo-assinado.pdf", bytes);

// O CN também pode ser lido direto do DER, sem assinar.
const { P12Signer } = await import("@libpdf/core");
const signer = await P12Signer.create(p12, senha);
check("CN extraído do certificado DER", extrairNomeCertificado(new Uint8Array(signer.certificate)) === "Felipe Cruz Teste ICP");

// Verificação criptográfica independente: integridade tem que ser true.
// (Autenticidade é false aqui porque o certificado de teste é autoassinado;
// com um certificado ICP-Brasil de verdade, a cadeia confia.)
const verificado: any = await verifyPDF(Buffer.from(bytes));
check("assinatura íntegra (verify-pdf integrity=true)", verificado?.integrity === true);
check("assinatura presente no PDF", Array.isArray(verificado?.signatures) && verificado.signatures.length === 1);
console.log("verify-pdf:", JSON.stringify({ integrity: verificado?.integrity, authenticity: verificado?.authenticity, expired: verificado?.expired }));

if (fail) {
  console.log("FIM — HOUVE FALHA(S).");
  process.exit(1);
}
console.log("FIM — todos os passos passaram.");
