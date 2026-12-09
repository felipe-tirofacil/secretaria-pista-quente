// Teste: o nome do instrutor embaixo da assinatura dele no termo.
// Pedido do Felipe (09/12/2026): a assinatura do instrutor estava ok,
// mas embaixo dela só aparecia "Instrutor responsável", sem o nome dele
// — embaixo da do aluno aparece o nome do aluno.
// Regra: nome cadastrado na assinatura vale; sem nome (ou só o genérico
// "Instrutor responsável" da migração da assinatura única antiga), usa
// o nome real do instrutor logado (campo nomeInstrutor, vindo da Minha
// página / do cadastro); sem nome conhecido, mantém o genérico.
// Uso: bun scripts/test-termo-nome-instrutor.ts
import { gerarPdfTermo } from "../client/src/icpSign.ts";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { deflateSync } from "node:zlib";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// PNG valido (100x40, fundo branco com um traco preto — imita a assinatura).
function pngAssinatura(): string {
  const w = 100;
  const h = 40;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    for (let x = 0; x < w; x++) {
      const tinta = y === 20 + (x % 7) - 3 && x >= 10 && x < 90;
      const o = y * (1 + w * 3) + 1 + x * 3;
      raw[o] = tinta ? 0 : 255;
      raw[o + 1] = tinta ? 0 : 255;
      raw[o + 2] = tinta ? 0 : 255;
    }
  }
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (tipo: string, dados: Buffer) => {
    const t = Buffer.from(tipo);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(dados.length);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc(Buffer.concat([t, dados])));
    return Buffer.concat([len, t, dados, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

const app = await Bun.file("client/src/App.tsx").text();
const bloco = app.split("const TERMO_CLAUSULAS = [")[1]?.split("];")[0] ?? "";
const clausulas = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
check("5 cláusulas lidas de App.tsx", clausulas.length === 5, `${clausulas.length} cláusulas`);

const base = {
  nome: "Fernando Henrique de Salles Abreu Romero",
  cpf: "123.456.789-00",
  whatsapp: "22999998888",
  clube: "Clube de Tiro 7.62",
  clubeCnpj: "12.345.678/0001-90",
  clubeCr: "123456",
  submittedAt: new Date().toISOString(),
  clausulas,
  clubeLogoUrl: null,
};

async function textoPdf(bytes: Uint8Array): Promise<string> {
  const doc = await pdfjsLib.getDocument({ data: bytes, disableWorker: true }).promise;
  let texto = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    texto += content.items.map((i: any) => i.str ?? "").join(" ") + "\n";
  }
  await doc.destroy();
  return texto;
}

const sig = pngAssinatura();

// 1. Assinatura migrada (nome genérico) + nome real do instrutor:
//    embaixo da assinatura sai "Felipe Cruz", não o genérico.
const bytes1 = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturasInstrutores: [{ nome: "Instrutor responsável", url: sig }],
  nomeInstrutor: "Felipe Cruz",
});
check("genérico + nome real: 1 página A4", (await PDFDocument.load(bytes1)).getPageCount() === 1);
const texto1 = await textoPdf(bytes1);
check("genérico + nome real: traz 'Felipe Cruz'", texto1.includes("Felipe Cruz"));
check("genérico + nome real: não traz 'Instrutor responsável' como nome", !texto1.includes("Instrutor responsável"));

// 2. Assinatura única antiga (só a URL) + nome real: mesmo resultado.
const bytes2 = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturaInstrutorUrl: sig,
  nomeInstrutor: "Felipe Cruz",
});
check("única antiga + nome real: 1 página A4", (await PDFDocument.load(bytes2)).getPageCount() === 1);
const texto2 = await textoPdf(bytes2);
check("única antiga + nome real: traz 'Felipe Cruz'", texto2.includes("Felipe Cruz"));
check("única antiga + nome real: não traz 'Instrutor responsável' como nome", !texto2.includes("Instrutor responsável"));

// 3. Nome próprio cadastrado não é sobrescrito pelo nome do logado.
const bytes3 = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturasInstrutores: [
    { nome: "Ana Souza", url: sig },
    { nome: "Instrutor responsável", url: sig },
  ],
  nomeInstrutor: "Felipe Cruz",
});
const texto3 = await textoPdf(bytes3);
check("nome próprio mantido: traz 'Ana Souza'", texto3.includes("Ana Souza"));
check("nome próprio mantido: 2º instrutor genérico vira 'Felipe Cruz'", texto3.includes("Felipe Cruz"));
check("nome próprio mantido: não traz 'Instrutor responsável' como nome", !texto3.includes("Instrutor responsável"));

// 4. Sem assinatura cadastrada: a linha em branco do instrutor já sai
//    com o nome real embaixo, para assinar no papel.
const bytes4 = await gerarPdfTermo({ ...base, assinaturaAlunoUrl: sig, nomeInstrutor: "Felipe Cruz" });
const texto4 = await textoPdf(bytes4);
check("linha em branco: traz 'Felipe Cruz'", texto4.includes("Felipe Cruz"));

// 5. Sem nome conhecido em lugar nenhum: mantém o genérico (compat).
const bytes5 = await gerarPdfTermo({ ...base, assinaturaAlunoUrl: sig, assinaturaInstrutorUrl: sig });
const texto5 = await textoPdf(bytes5);
check("sem nome conhecido: mantém 'Instrutor responsável'", texto5.includes("Instrutor responsável"));

if (fail) { console.log("RESULTADO: FALHOU"); process.exit(1); }
console.log("RESULTADO: nome do instrutor embaixo da assinatura OK");
