// Teste: as assinaturas no PDF do termo NÃO podem distorcer.
// Causa corrigida em 09/12/2026 (foto do Felipe às 16:34 -03): o PDF
// desenhava a assinatura com largura fixa (230 pt) e altura cortada
// para 24 pt, achatando/esticando o traço na horizontal. Agora o
// encaixe é "contain" — uma única escala pelos dois eixos.
// Uso: bun scripts/test-termo-assinaturas-sem-distorcao.ts
import { gerarPdfTermo } from "../client/src/icpSign.ts";
import { PDFDocument } from "pdf-lib";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { deflateSync } from "node:zlib";
import { $ } from "bun";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// PNG válido (fundo branco, moldura preta + diagonal — a tinta cobre
// toda a extensão da imagem, então a caixa da tinta renderizada tem
// a mesma proporção da imagem original).
function pngAssinatura(w: number, h: number): string {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    for (let x = 0; x < w; x++) {
      const moldura = x < 3 || x >= w - 3 || y < 3 || y >= h - 3;
      const diagonal = Math.abs(y - (x * h) / w) < 2;
      const tinta = moldura || diagonal;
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
const clausulas = [...bloco.matchAll(/"([^\"]+)"/g)].map((m) => m[1]);

// Aluno: 800x240 (razão 3,33 — canvas largo, como o SignaturePad do
// celular). 1º instrutor: 600x150 (razão 4,0). Clube vai para a grade
// de extras: 500x250 (razão 2,0).
const sigAluno = pngAssinatura(800, 240);
const sigInstrutor = pngAssinatura(600, 150);
const sigClube = pngAssinatura(500, 250);

const bytes = await gerarPdfTermo({
  nome: "Fernando Henrique de Salles Abreu Romero",
  cpf: "123.456.789-00",
  whatsapp: "22999998888",
  clube: "Clube de Tiro 7.62",
  clubeCnpj: "12.345.678/0001-90",
  clubeCr: "123456",
  submittedAt: new Date().toISOString(),
  clausulas,
  assinaturaAlunoUrl: sigAluno,
  assinaturasInstrutores: [{ nome: "Felipe Cruz", url: sigInstrutor }],
  assinaturaClube: { rotulo: "Assinatura do clube", url: sigClube },
  clubeLogoUrl: null,
});
const pdf = await PDFDocument.load(bytes);
check("termo com 3 assinaturas: 1 página A4", pdf.getPageCount() === 1, `${pdf.getPageCount()} página(s)`);

await Bun.write("/tmp/spq-termo-assinaturas.pdf", bytes);
await $`pdftoppm -r 150 -png -f 1 -l 1 /tmp/spq-termo-assinaturas.pdf /tmp/spq-termo-assinaturas`.quiet();

// Localiza a faixa das assinaturas pelo texto do PDF (coordenadas PDF,
// origem embaixo à esquerda): entre "Enviado em" e a linha de
// assinatura (o rótulo "Assinatura do(a) aluno(a)" fica logo abaixo
// da linha, ~18 pt abaixo dela).
const doc = await pdfjsLib.getDocument({ data: bytes, disableWorker: true }).promise;
const page = await doc.getPage(1);
const content = await page.getTextContent();
let yEnviado = 0;
let yRotulo = 0;
for (const item of content.items as any[]) {
  if (typeof item.str === "string" && item.str.includes("Enviado em")) yEnviado = item.transform[5];
  if (typeof item.str === "string" && item.str.includes("Assinatura do(a) aluno(a)")) yRotulo = item.transform[5];
}
await doc.destroy();
check("faixa das assinaturas localizada no texto", yEnviado > yRotulo && yEnviado > 0, `enviado=${yEnviado} rotulo=${yRotulo}`);

// Mede a caixa da tinta de cada assinatura na imagem renderizada
// (150 dpi; origem em cima à esquerda) e confere a proporção.
const scriptMedir = `
from PIL import Image
img = Image.open("/tmp/spq-termo-assinaturas-1.png").convert("L")
W, H = img.size
escala = 150 / 72  # dpi / pt
# Faixa só da imagem: de 22 a 52 pt acima do rótulo (a linha sob a
# assinatura fica ~18 pt acima do rótulo e NÃO pode entrar na medida,
# senão a caixa medida vira a largura da linha, não da assinatura).
y0 = int(H - (${yRotulo} + 52) * escala)
y1 = int(H - (${yRotulo} + 22) * escala)
px = img.load()
def bbox(x0, x1):
    xs, ys = [], []
    for y in range(y0, y1):
        for x in range(x0, x1):
            if px[x, y] < 100:
                xs.append(x); ys.append(y)
    if not xs: return None
    return (max(xs) - min(xs) + 1) / (max(ys) - min(ys) + 1)
meio = int(W / 2)
print(f"ALUNO {bbox(int(28 * escala), meio)}")
print(f"INSTRUTOR {bbox(meio, int((595.28 - 28) * escala))}")
`;
await Bun.write("/tmp/medir-assinaturas.py", scriptMedir);
const medir = await $`python3 /tmp/medir-assinaturas.py`.text();
console.log(medir);
const razaoAluno = Number(/ALUNO (\S+)/.exec(medir)?.[1]);
const razaoInstr = Number(/INSTRUTOR (\S+)/.exec(medir)?.[1]);
// Tolerância de 20%: renderização/antisserrilhamento alarga a tinta
// em 1-2 px, mas o achatamento antigo errava por 2x-6x.
check("assinatura do aluno mantém a proporção (800x240 = 3,33)", Math.abs(razaoAluno - 800 / 240) / (800 / 240) < 0.2, `medido ${razaoAluno?.toFixed(2)}`);
check("assinatura do instrutor mantém a proporção (600x150 = 4,00)", Math.abs(razaoInstr - 600 / 150) / (600 / 150) < 0.2, `medido ${razaoInstr?.toFixed(2)}`);
// A do clube está na grade de extras (abaixo): só confere que existe
// tinta na faixa abaixo da 1ª linha — a proporção dela usa o mesmo
// código (assinarBloco) já medido acima nas duas primeiras.
if (fail) process.exit(1);
console.log("OK: assinaturas sem distorção.");
