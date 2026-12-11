// Teste da Declaração de residência — guia Despachante (pedido do
// Felipe, 10/12/2026): mesmo fluxo do termo de autorização gov.br —
// o despachante informa só o WhatsApp do cliente, a declaração vai
// pelo WhatsApp, o cliente preenche no celular (quem declara, quem é
// declarado, endereço, vínculo e desde quando mora lá), anexa o
// documento DO DECLARANTE (CNH digital ou RG digital) e assina —
// com o dedo (os dois) ou pelo gov.br (os dois assinam o mesmo PDF,
// um depois do outro, no Assinador oficial) — e a declaração
// preenchida volta para o painel, pronta para imprimir.
// Uso: bun scripts/test-declaracao-residencia.ts
// (o script sobe o servidor na porta 3124 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import {
  gerarPdfDeclaracaoResidencia,
  gerarPdfDeclaracaoResidenciaComAnexo,
  nomeArquivoDeclaracaoResidencia,
} from "../client/src/icpSign.ts";
import { PDFDocument } from "pdf-lib";
import { deflateSync, inflateSync } from "node:zlib";
import { rmSync } from "node:fs";

// O pdf-lib comprime os streams de conteúdo (Flate), então o texto
// não aparece no PDF cru: infla os streams antes de procurar.
function extrairTextoPdf(bytes: Uint8Array): string {
  const partes: string[] = [];
  const marcador = Buffer.from("stream");
  const fim = Buffer.from("endstream");
  const buf = Buffer.from(bytes);
  let pos = 0;
  while (true) {
    const i = buf.indexOf(marcador, pos);
    if (i < 0) break;
    let inicio = i + marcador.length;
    if (buf[inicio] === 0x0d && buf[inicio + 1] === 0x0a) inicio += 2;
    else if (buf[inicio] === 0x0a) inicio += 1;
    const j = buf.indexOf(fim, inicio);
    if (j < 0) break;
    const dados = buf.subarray(inicio, j);
    try {
      partes.push(inflateSync(dados).toString("latin1"));
    } catch {
      partes.push(dados.toString("latin1"));
    }
    pos = j + fim.length;
  }
  // O pdf-lib grava o texto como strings hexadecimais (<4445...>
  // Tj): decodifica para latin1 antes de procurar as palavras.
  return partes.join("\n").replace(/<([0-9A-Fa-f\s]+)>/g, (_m, hex: string) => {
    const limpo = hex.replace(/\s+/g, "");
    if (limpo.length % 2 !== 0) return "";
    return Buffer.from(limpo, "hex").toString("latin1");
  });
}

process.env.DATA_DIR = "/tmp/residencia-smoke-data";
process.env.PORT = "3124";
process.env.KIWIFY_WEBHOOK_TOKEN = "teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/residencia-smoke-data", { recursive: true, force: true });

const BASE = "http://localhost:3124";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// PNG 200x60 com um traço preto (assinatura de teste), gerado à mão.
function pngAssinatura(): Buffer {
  const w = 200, h = 60;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (1 + w * 3) + 1 + x * 3;
      const traco = Math.abs(y - (30 + Math.round(10 * Math.sin(x / 25)))) < 2 && x > 10 && x < 190;
      raw[o] = traco ? 0 : 255; raw[o + 1] = traco ? 0 : 255; raw[o + 2] = traco ? 0 : 255;
    }
  }
  const crcTable: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c;
  }
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const cs = Buffer.alloc(4); cs.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, cs]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// PDF mínimo COM assinatura digital embutida (dicionário /Sig com
// /ByteRange), como o Assinador gov.br produz.
function pdfComAssinatura(): Buffer {
  return Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "2 0 obj\n<< /Type /Pages /Kids [4 0 R] /Count 1 >>\nendobj\n" +
    "3 0 obj\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 100 200 300] /Contents <abcd> >>\nendobj\n" +
    "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n" +
    "trailer\n<< /Root 1 0 R >>\n%%EOF\n",
    "latin1",
  );
}

const dadosPdf = {
  declaranteNome: "Maria da Silva", declaranteCpf: "123.456.789-00",
  declaranteRg: "12.345.678-9", declaranteCondicao: "proprietaria",
  declaradoNome: "João da Silva", declaradoCpf: "987.654.321-00",
  declaradoRg: "98.765.432-1", logradouro: "Rua das Flores", numero: "123",
  complemento: "Apto 201", bairro: "Centro", cidade: "São Pedro da Aldeia",
  uf: "RJ", cep: "28948-610", vinculo: "filho",
  data: "10 de dezembro de 2026", resideDesde: "2024-03-15",
  assinaturaDeclaranteUrl: null, assinaturaDeclaradoUrl: null,
  tiroFacilLogoUrl: null,
};

// 1. PDF: 1 página A4, com o texto exato do modelo aprovado.
const bytesPdf = await gerarPdfDeclaracaoResidencia(dadosPdf);
const pdfDoc = await PDFDocument.load(bytesPdf);
check("PDF da declaração tem 1 página A4", pdfDoc.getPageCount() === 1 && Math.round(pdfDoc.getPage(0)!.getWidth()) === 595);
const textoPdf = extrairTextoPdf(bytesPdf);
check("PDF traz DECLARAÇÃO DE RESIDÊNCIA", textoPdf.includes("DECLARA"));
check("PDF traz quem declara e quem é declarado", textoPdf.includes("Maria da Silva") && textoPdf.includes("Jo"));
check("PDF traz o endereço completo", textoPdf.includes("Rua das Flores") && textoPdf.includes("28948-610"));
check("PDF traz o vínculo e desde quando mora lá", textoPdf.includes("filho") && textoPdf.includes("15/03/2024"));
check("PDF traz art. 299 e Lei 7.115/83", textoPdf.includes("299") && textoPdf.includes("7.115"));
check("PDF traz proprietário(a)", textoPdf.includes("propriet"));
check("nome do arquivo do PDF", nomeArquivoDeclaracaoResidencia("João da Silva") === "declaracao-de-residencia-joao-da-silva.pdf");
const comAnexo = await gerarPdfDeclaracaoResidenciaComAnexo(dadosPdf, { bytes: new Uint8Array(pngAssinatura()), tipo: "image/png", nome: "cnh.png" });
check("PDF com anexo do declarante tem 1 página A4", (await PDFDocument.load(comAnexo.bytes)).getPageCount() === 1 && comAnexo.paginasAnexo === 1);

// PDF para assinar pelo gov.br (pedido do Felipe, 11/12/2026): sem
// assinatura de dedo e sem o espaço em branco dela — um quadrado
// "[ assinatura gov aqui ]" acima de cada linha, só linha, nome e
// CPF embaixo.
const bytesGov = await gerarPdfDeclaracaoResidencia({ ...dadosPdf, espacoGovBr: true });
const textoGov = extrairTextoPdf(bytesGov);
check("PDF gov.br traz o quadrado de assinatura 2 vezes", (textoGov.match(/assinatura gov aqui/g) || []).length === 2);
check("PDF gov.br traz só linha, nome e CPF (sem rótulo de assinatura)", !textoGov.includes("Assinatura do(a) declarante") && !textoGov.includes("Assinatura do(a) declarado") && textoGov.includes("Maria da Silva") && textoGov.includes("123.456.789-00"));
check("PDF gov.br tem 1 página A4", (await PDFDocument.load(bytesGov)).getPageCount() === 1);
check("PDF com o dedo não traz o quadrado do gov.br", !textoPdf.includes("assinatura gov aqui"));

// Sobe o servidor (importa o index, que chama Bun.serve).
await import("../server/src/index.ts");
await new Promise((r) => setTimeout(r, 800));

function camposBase(): FormData {
  const f = new FormData();
  f.append("declaranteNome", "Maria da Silva");
  f.append("declaranteCpf", "123.456.789-00");
  f.append("declaranteRg", "12.345.678-9");
  f.append("declaranteCondicao", "proprietaria");
  f.append("declaradoNome", "João da Silva");
  f.append("declaradoCpf", "987.654.321-00");
  f.append("declaradoRg", "98.765.432-1");
  f.append("logradouro", "Rua das Flores");
  f.append("numero", "123");
  f.append("complemento", "Apto 201");
  f.append("bairro", "Centro");
  f.append("cidade", "São Pedro da Aldeia");
  f.append("uf", "RJ");
  f.append("cep", "28948-610");
  f.append("vinculo", "filho");
  f.append("resideDesde", "2024-03-15");
  f.append("aceite", "true");
  f.append("documento", new File([pngAssinatura()], "cnh.png", { type: "image/png" }));
  return f;
}

try {
  const db = getDb();
  const senhaHash = await hashPassword("Teste123!");
  await db.insert(schema.subscribers).values({
    email: "teste-residencia@exemplo.com", nome: "Despachante Teste",
    status: "ativa", senhaHash, plano: "mensal",
  });

  const jar: string[] = [];
  const call = async (path: string, body?: unknown, method = "POST") => {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Cookie: jar.join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() as any };
  };

  check("healthz 200", (await (await fetch(`${BASE}/healthz`)).json() as any).ok === true);

  const loginRes = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-residencia@exemplo.com", password: "Teste123!" }),
  });
  const sc = loginRes.headers.get("set-cookie");
  if (sc) jar.push(sc.split(";")[0]!);
  const loginData = await loginRes.json() as any;
  check("login ok", loginData.ok === true, loginData.status ?? "");

  // Fixar o despachante (o mesmo do termo gov.br) e criar a declaração.
  const fixo = await call("/api/dispatcher/terms/settings", { despachante: "Despachante Teste" });
  check("fixar nome do despachante", fixo.data.ok === true);
  const ruim = await call("/api/dispatcher/residencia-terms", { whatsapp: "22" });
  check("WhatsApp inválido recusado", ruim.status === 400);
  const criado = await call("/api/dispatcher/residencia-terms", { whatsapp: "22 98888-7777" });
  check("criar declaração por WhatsApp", criado.data.ok === true && typeof criado.data.token === "string" && criado.data.token.length === 48, `token=${String(criado.data.token ?? "").length} chars`);
  check("declaração nasce com despachante fixado", criado.data.despachante === "Despachante Teste");
  const token = criado.data.token as string;
  const id = criado.data.id as number;

  // Link público: pendente, com o despachante fixado.
  const pub = await (await fetch(`${BASE}/api/public/residencia-term/${token}`)).json() as any;
  check("link público pendente", pub.status === "pendente" && pub.despachante === "Despachante Teste");
  const pubInvalido = await (await fetch(`${BASE}/api/public/residencia-term/token-invalido`)).json() as any;
  check("token inválido -> invalido", pubInvalido.status === "invalido");

  // Envio com o dedo: sem a assinatura do declarado -> 400; sem o
  // documento do declarante -> 400; sem o vínculo -> 400; completo -> ok.
  const semAssDeclarado = camposBase();
  semAssDeclarado.append("assinaturaDeclarante", new File([pngAssinatura()], "assinatura-declarante.png", { type: "image/png" }));
  const r1 = await fetch(`${BASE}/api/public/residencia-term/${token}/submit`, { method: "POST", body: semAssDeclarado });
  check("envio sem assinatura do declarado recusado", r1.status === 400);
  const semDoc = camposBase();
  semDoc.delete("documento");
  semDoc.append("assinaturaDeclarante", new File([pngAssinatura()], "assinatura-declarante.png", { type: "image/png" }));
  semDoc.append("assinaturaDeclarado", new File([pngAssinatura()], "assinatura-declarado.png", { type: "image/png" }));
  const r2 = await fetch(`${BASE}/api/public/residencia-term/${token}/submit`, { method: "POST", body: semDoc });
  check("envio sem documento do declarante recusado", r2.status === 400);
  const semVinculo = camposBase();
  semVinculo.set("vinculo", "");
  semVinculo.append("assinaturaDeclarante", new File([pngAssinatura()], "assinatura-declarante.png", { type: "image/png" }));
  semVinculo.append("assinaturaDeclarado", new File([pngAssinatura()], "assinatura-declarado.png", { type: "image/png" }));
  const r3 = await fetch(`${BASE}/api/public/residencia-term/${token}/submit`, { method: "POST", body: semVinculo });
  check("envio sem vínculo recusado", r3.status === 400);
  const form = camposBase();
  form.append("assinaturaDeclarante", new File([pngAssinatura()], "assinatura-declarante.png", { type: "image/png" }));
  form.append("assinaturaDeclarado", new File([pngAssinatura()], "assinatura-declarado.png", { type: "image/png" }));
  const envioRes = await fetch(`${BASE}/api/public/residencia-term/${token}/submit`, { method: "POST", body: form });
  const envio = await envioRes.json() as any;
  check("cliente envia declaração assinada pelos dois", envioRes.status === 200 && envio.ok === true);

  // Uso único: segundo envio recusado; link agora é preenchido.
  const form2 = camposBase();
  form2.append("assinaturaDeclarante", new File([pngAssinatura()], "assinatura-declarante.png", { type: "image/png" }));
  form2.append("assinaturaDeclarado", new File([pngAssinatura()], "assinatura-declarado.png", { type: "image/png" }));
  const reenvio = await fetch(`${BASE}/api/public/residencia-term/${token}/submit`, { method: "POST", body: form2 });
  check("link de uso único: segundo envio recusado", reenvio.status === 400);
  const pubDepois = await (await fetch(`${BASE}/api/public/residencia-term/${token}`)).json() as any;
  check("link depois do envio -> preenchido", pubDepois.status === "preenchido");

  // Painel do despachante: lista + detalhe com as duas assinaturas e
  // o documento do declarante.
  const lista = await call("/api/dispatcher/residencia-terms", undefined, "GET");
  const item = (lista.data.terms as any[]).find((t: any) => t.id === id);
  check("painel lista a declaração preenchida", !!item && item.status === "preenchido" && item.declaradoNome === "João da Silva" && item.declaranteNome === "Maria da Silva");
  const detalhe = await call(`/api/dispatcher/residencia-terms/${id}`, undefined, "GET");
  check("detalhe traz as duas assinaturas", typeof detalhe.data.assinaturaDeclaranteUrl === "string" && detalhe.data.assinaturaDeclaranteUrl.startsWith("/api/uploads/") && typeof detalhe.data.assinaturaDeclaradoUrl === "string" && detalhe.data.assinaturaDeclaradoUrl.startsWith("/api/uploads/"));
  check("detalhe traz documento do declarante", typeof detalhe.data.documentoUrl === "string" && detalhe.data.documentoUrl.startsWith("/api/uploads/"));
  check("detalhe traz dados (vínculo e endereço)", (() => { try { const d = JSON.parse(detalhe.data.dados ?? "{}"); return d.vinculo === "filho" && d.logradouro === "Rua das Flores" && d.resideDesde === "2024-03-15"; } catch { return false; } })());
  check("detalhe traz data/hora do envio", typeof detalhe.data.submittedAt === "string" && detalhe.data.submittedAt.length > 0);
  const imgRes = await fetch(`${BASE}${detalhe.data.assinaturaDeclaranteUrl}`);
  check("PNG da assinatura do declarante baixa (200)", imgRes.status === 200);
  const docRes = await fetch(`${BASE}${detalhe.data.documentoUrl}`);
  check("documento do declarante baixa (200)", docRes.status === 200);

  // Envio pelo gov.br: PDF sem assinatura digital -> 400; PDF
  // assinado + documento -> ok; detalhe traz o PDF e o tipo govbr.
  const criado2 = await call("/api/dispatcher/residencia-terms", { whatsapp: "22 97777-6666" });
  const token2 = criado2.data.token as string;
  const id2 = criado2.data.id as number;
  const semSig = camposBase();
  semSig.append("arquivo", new File([new TextEncoder().encode("%PDF-1.4 sem assinatura")], "termo.pdf", { type: "application/pdf" }));
  const r4 = await fetch(`${BASE}/api/public/residencia-term/${token2}/submit-govbr`, { method: "POST", body: semSig });
  check("PDF sem assinatura digital recusado", r4.status === 400);
  const comSig = camposBase();
  comSig.append("arquivo", new File([pdfComAssinatura()], "declaracao-assinada.pdf", { type: "application/pdf" }));
  const r5 = await fetch(`${BASE}/api/public/residencia-term/${token2}/submit-govbr`, { method: "POST", body: comSig });
  const envioGov = await r5.json() as any;
  check("PDF assinado pelo gov.br aceito", r5.status === 200 && envioGov.ok === true);
  const detalhe2 = await call(`/api/dispatcher/residencia-terms/${id2}`, undefined, "GET");
  check("detalhe gov.br traz PDF assinado e tipo govbr", detalhe2.data.assinaturaTipo === "govbr" && typeof detalhe2.data.pdfAssinadoGovUrl === "string" && detalhe2.data.pdfAssinadoGovUrl.startsWith("/api/uploads/"));
  const pdfRes = await fetch(`${BASE}${detalhe2.data.pdfAssinadoGovUrl}`);
  check("PDF assinado pelo gov.br baixa (200)", pdfRes.status === 200);

  // Encerrar link pendente.
  const criado3 = await call("/api/dispatcher/residencia-terms", { whatsapp: "22 96666-5555" });
  const fechado = await call(`/api/dispatcher/residencia-terms/${criado3.data.id}/close`, {});
  check("encerrar link pendente", fechado.data.ok === true);
  const pubFechado = await (await fetch(`${BASE}/api/public/residencia-term/${criado3.data.token}`)).json() as any;
  check("link encerrado -> expirado", pubFechado.status === "expirado");
} finally {
  rmSync("/tmp/residencia-smoke-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: Declaração de residência de ponta a ponta");
process.exit(0);
