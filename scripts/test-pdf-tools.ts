// Teste das ferramentas de PDF do despachante — "Juntar PDFs" e
// "Compactar PDFs" (pedido do Felipe, 11/12/2026): tudo no navegador,
// sem enviar nada ao servidor. Uso: bun scripts/test-pdf-tools.ts
// O nível leve e o juntar rodam aqui no bun (pdf-lib puro). Os níveis
// médio e forte redesenham as páginas num <canvas> — só existem no
// navegador — então aqui só se testa que, fora do navegador, eles
// recusam com a mensagem em português (o caminho com canvas é o mesmo
// já usado em produção em pdfPages.ts, para o anexo do termo).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  compactarPdf,
  formatarTamanho,
  juntarPdfs,
  lerInfoArquivo,
  lerInfoPdf,
  PDF_TOOLS_LIMITES,
} from "../client/src/pdfTools.ts";
import { deflateSync, inflateSync } from "node:zlib";
import { readFileSync } from "node:fs";

const results: [string, boolean][] = [];
function check(nome: string, ok: boolean) {
  results.push([nome, ok]);
  console.log(`${ok ? "PASS" : "FAIL"} — ${nome}`);
}

async function pdfComTexto(textos: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  for (const texto of textos) {
    const pagina = doc.addPage([595, 842]);
    pagina.drawText(texto, { x: 50, y: 750, size: 24, font: fonte, color: rgb(0, 0, 0) });
  }
  return await doc.save();
}

// O pdf-lib comprime os streams (Flate): infla antes de procurar o texto.
function textoDoPdf(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  const partes: string[] = [];
  let pos = 0;
  while (true) {
    const i = buf.indexOf(Buffer.from("stream"), pos);
    if (i < 0) break;
    let inicio = i + 6;
    if (buf[inicio] === 0x0d && buf[inicio + 1] === 0x0a) inicio += 2;
    else if (buf[inicio] === 0x0a) inicio += 1;
    const j = buf.indexOf(Buffer.from("endstream"), inicio);
    if (j < 0) break;
    try {
      partes.push(inflateSync(buf.subarray(inicio, j)).toString("latin1"));
    } catch {
      partes.push(buf.subarray(inicio, j).toString("latin1"));
    }
    pos = j + 9;
  }
  return partes
    .join("\n")
    .replace(/<([0-9A-Fa-f\s]+)>/g, (_m, hex: string) => {
      const limpo = hex.replace(/\s+/g, "");
      if (limpo.length % 2 !== 0) return "";
      return Buffer.from(limpo, "hex").toString("latin1");
    });
}

function arquivo(nome: string, bytes: Uint8Array): File {
  return new File([bytes as unknown as BlobPart], nome, { type: "application/pdf" });
}

// --- formatarTamanho ---
check("formatarTamanho: 500 B", formatarTamanho(500) === "500 B");
check("formatarTamanho: 2048 -> 2 KB", formatarTamanho(2048) === "2 KB");
check("formatarTamanho: 2,5 MB", formatarTamanho(2.5 * 1024 * 1024) === "2.5 MB");

// --- Juntar ---
const a = arquivo("a.pdf", await pdfComTexto(["PRIMEIRO"]));
const b = arquivo("b.pdf", await pdfComTexto(["SEGUNDO", "SEGUNDO-2"]));
const c = arquivo("c.pdf", await pdfComTexto(["TERCEIRO"]));
const infoA = await lerInfoPdf(a);
check("lerInfoPdf: 1 página", infoA.paginas === 1 && infoA.nome === "a.pdf");
const infoB = await lerInfoPdf(b);
check("lerInfoPdf: 2 páginas", infoB.paginas === 2);

const junto = await juntarPdfs([a, b, c]);
check("juntar: 4 páginas somadas", junto.paginas === 4);
check("juntar: nome termina em -juntado.pdf", junto.nome.endsWith("-juntado.pdf"));
const textoJunto = textoDoPdf(junto.bytes);
check(
  "juntar: ordem mantida (PRIMEIRO < SEGUNDO < TERCEIRO)",
  textoJunto.indexOf("PRIMEIRO") > -1 &&
    textoJunto.indexOf("PRIMEIRO") < textoJunto.indexOf("SEGUNDO") &&
    textoJunto.indexOf("SEGUNDO") < textoJunto.indexOf("TERCEIRO"),
);
const juntoInvertido = await juntarPdfs([c, a]);
check(
  "juntar: inverter a ordem inverte o resultado",
  textoDoPdf(juntoInvertido.bytes).indexOf("TERCEIRO") <
    textoDoPdf(juntoInvertido.bytes).indexOf("PRIMEIRO"),
);
const juntoDoc = await PDFDocument.load(junto.bytes);
check("juntar: PDF único é válido e tem 4 páginas", juntoDoc.getPageCount() === 4);

let erro = "";
try {
  await juntarPdfs([a]);
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check("juntar: 1 arquivo só é recusado em português", erro.includes("pelo menos 2 arquivos"));

// --- Juntar com JPEG (pedido do Felipe, 11/12/2026) ---
const jpegBytes = new Uint8Array(readFileSync(new URL("./fixtures/foto-teste.jpg", import.meta.url)));
const foto = new File([jpegBytes as unknown as BlobPart], "foto.jpg", { type: "image/jpeg" });
const foto2 = new File([jpegBytes as unknown as BlobPart], "foto2.jpeg", { type: "image/jpeg" });
const infoFoto = await lerInfoArquivo(foto);
check("lerInfoArquivo JPEG: 1 página", infoFoto.paginas === 1 && infoFoto.nome === "foto.jpg");
const juntoComFoto = await juntarPdfs([a, foto, b]);
check("juntar PDF+JPEG: 4 páginas (1+1+2)", juntoComFoto.paginas === 4);
const juntoComFotoDoc = await PDFDocument.load(juntoComFoto.bytes);
check("juntar PDF+JPEG: PDF único válido com 4 páginas", juntoComFotoDoc.getPageCount() === 4);
const textoComFoto = textoDoPdf(juntoComFoto.bytes);
check(
  "juntar PDF+JPEG: ordem mantida (PRIMEIRO < SEGUNDO)",
  textoComFoto.indexOf("PRIMEIRO") > -1 && textoComFoto.indexOf("PRIMEIRO") < textoComFoto.indexOf("SEGUNDO"),
);
const soFotos = await juntarPdfs([foto, foto2]);
check("juntar só JPEGs: 2 páginas", soFotos.paginas === 2);
check("juntar só JPEGs: nome termina em -juntado.pdf", soFotos.nome.endsWith("-juntado.pdf"));

erro = "";
try {
  await lerInfoArquivo(new File(["não é jpeg"], "x.jpg", { type: "image/jpeg" }));
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check("lerInfoArquivo: JPEG inválido recusado em português", erro.includes("não parece ser uma foto JPEG"));

erro = "";
try {
  const onze: File[] = [];
  for (let i = 0; i < 11; i++) onze.push(arquivo(`f${i}.pdf`, await pdfComTexto(["X"])));
  await juntarPdfs(onze);
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check("juntar: 11 arquivos recusados (limite 10)", erro.includes("no máximo 10"));

erro = "";
try {
  await lerInfoPdf(new File(["não é pdf"], "x.pdf", { type: "application/pdf" }));
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check("lerInfoPdf: arquivo inválido recusado em português", erro.includes("não parece ser um PDF"));

// --- Compactar: nível leve (pdf-lib, sem perda) ---
const grande = arquivo("grande.pdf", await pdfComTexto(["UM", "DOIS", "TRES", "QUATRO", "CINCO"]));
const leve = await compactarPdf(grande, "leve");
check("compactar leve: 5 páginas", leve.paginas === 5);
check("compactar leve: redução >= 0%", leve.reducaoPct >= 0);
check(
  "compactar leve: tamanho depois <= antes",
  leve.tamanhoDepois <= leve.tamanhoAntes,
);
check("compactar leve: nome termina em -compactado.pdf", leve.nome.endsWith("-compactado.pdf"));
const leveDoc = await PDFDocument.load(leve.bytes);
check("compactar leve: PDF resultante é válido", leveDoc.getPageCount() === 5);

// --- Compactar: médio/forte fora do navegador ---
erro = "";
try {
  await compactarPdf(grande, "medio");
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check(
  "compactar médio fora do navegador: recusa com mensagem em português",
  erro.includes("só funciona no navegador"),
);
erro = "";
try {
  await compactarPdf(grande, "forte");
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check(
  "compactar forte fora do navegador: recusa com mensagem em português",
  erro.includes("só funciona no navegador"),
);

// --- Compactar: arquivo acima do limite ---
const fakeGrande = new File(
  [new Uint8Array(PDF_TOOLS_LIMITES.maxBytesCompactar + 1)],
  "gigante.pdf",
  { type: "application/pdf" },
);
erro = "";
try {
  await compactarPdf(fakeGrande, "leve");
} catch (e) {
  erro = e instanceof Error ? e.message : "";
}
check("compactar: arquivo acima de 50 MB recusado", erro.includes("limite para compactar"));

const falhas = results.filter(([, ok]) => !ok);
console.log(falhas.length === 0 ? "TODOS OS TESTES PASSARAM" : `${falhas.length} FALHA(S)`);
process.exit(falhas.length === 0 ? 0 : 1);
