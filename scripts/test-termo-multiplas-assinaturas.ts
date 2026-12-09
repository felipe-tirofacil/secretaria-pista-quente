// Teste: o termo com VARIAS assinaturas (5 instrutores + 1 do clube)
// continua em 1 pagina A4, com o nome de cada instrutor e o rotulo do
// clube no PDF — e o termo com 0 assinaturas extras continua igual.
// Uso: bun scripts/test-termo-multiplas-assinaturas.ts
import { gerarPdfTermo, gerarPdfTermoComAnexo } from "../client/src/icpSign.ts";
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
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
const cincoInstrutores = ["Felipe Cruz", "Ana Souza", "Bruno Lima", "Carla Mendes", "Diego Rocha"]
  .map((nome) => ({ nome, url: sig }));

// 1. Caso máximo: 5 instrutores + clube + aluno.
const bytesMax = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturasInstrutores: cincoInstrutores,
  assinaturaClube: { rotulo: "Assinatura do clube", url: sig },
});
const pdfMax = await PDFDocument.load(bytesMax);
check("5 instrutores + clube: 1 página A4", pdfMax.getPageCount() === 1, `${pdfMax.getPageCount()} página(s)`);
const pgMax = pdfMax.getPage(0);
check("5 instrutores + clube: página é A4", Math.round(pgMax.getWidth()) === 595 && Math.round(pgMax.getHeight()) === 842, `${pgMax.getWidth().toFixed(0)}x${pgMax.getHeight().toFixed(0)} pt`);
const textoMax = await textoPdf(bytesMax);
for (const nome of ["Felipe Cruz", "Ana Souza", "Bruno Lima", "Carla Mendes", "Diego Rocha"]) {
  check(`PDF traz o nome do instrutor "${nome}"`, textoMax.includes(nome));
}
check("PDF traz 'Assinatura do instrutor'", textoMax.includes("Assinatura do instrutor"));
check("PDF traz 'Assinatura do clube'", textoMax.includes("Assinatura do clube"));
check("PDF traz 'Assinatura do(a) aluno(a)'", textoMax.includes("Assinatura do(a) aluno(a)"));

// 2. Caso máximo + documento anexado: continua 1 página.
const resAnexo = await gerarPdfTermoComAnexo(
  {
    ...base,
    assinaturaAlunoUrl: sig,
    assinaturasInstrutores: cincoInstrutores,
    assinaturaClube: { rotulo: "Assinatura do clube", url: sig },
  },
  { bytes: new Uint8Array(Buffer.from(sig.split(",")[1] ?? "", "base64")), tipo: "image/png", nome: "documento.png" },
);
const pdfAnexo = await PDFDocument.load(resAnexo.bytes);
check("5 + clube + documento anexado: 1 página A4", pdfAnexo.getPageCount() === 1, `${pdfAnexo.getPageCount()} página(s)`);
check("documento anexado incluído (1 página)", resAnexo.paginasAnexo === 1, `${resAnexo.paginasAnexo} página(s)`);

// 3. Compatibilidade: só a assinatura única antiga (1º instrutor).
const bytesLegado = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturaInstrutorUrl: sig,
});
const pdfLegado = await PDFDocument.load(bytesLegado);
check("assinatura única antiga: 1 página A4", pdfLegado.getPageCount() === 1, `${pdfLegado.getPageCount()} página(s)`);
const textoLegado = await textoPdf(bytesLegado);
check("assinatura única antiga: traz 'Instrutor responsável'", textoLegado.includes("Instrutor responsável"));

// 4. Zero assinaturas extras: só aluno, linha do instrutor em branco.
const bytesZero = await gerarPdfTermo({ ...base, assinaturaAlunoUrl: sig });
const pdfZero = await PDFDocument.load(bytesZero);
check("0 assinaturas extras: 1 página A4", pdfZero.getPageCount() === 1, `${pdfZero.getPageCount()} página(s)`);

// 5. Só o clube, sem instrutor: o clube ocupa a 2ª coluna da 1ª linha.
const bytesClube = await gerarPdfTermo({
  ...base,
  assinaturaAlunoUrl: sig,
  assinaturaClube: { rotulo: "Assinatura do clube", url: sig },
});
const pdfClube = await PDFDocument.load(bytesClube);
check("só o clube: 1 página A4", pdfClube.getPageCount() === 1, `${pdfClube.getPageCount()} página(s)`);
const textoClube = await textoPdf(bytesClube);
check("só o clube: traz 'Assinatura do clube'", textoClube.includes("Assinatura do clube"));

if (fail) { console.log("RESULTADO: FALHOU"); process.exit(1); }
console.log("RESULTADO: múltiplas assinaturas em 1 página A4 OK");
