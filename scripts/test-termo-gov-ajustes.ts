// Smoke test local dos ajustes do Termo de autorização gov.br
// (pedido do Felipe, 10/12/2026 às 12:57, com o detalhe das 12:58):
// documento com foto (CNH ou identidade) obrigatório, igual ao
// Termo de Curso; logo do(a) despachante / clube de tiro /
// instrutor; assinatura "Despachante / Clube de Tiro" com CPF ou
// CNPJ de quem assina + CR do clube; assinatura digital ICP-Brasil
// do clube (certificado A1), como no Termo de Curso.
// Uso: bun scripts/test-termo-gov-ajustes.ts
// (o script sobe o servidor na porta 3125 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { deflateSync } from "node:zlib";
import { rmSync } from "node:fs";

process.env.DATA_DIR = "/tmp/gov-ajustes-data";
process.env.PORT = "3125";
process.env.KIWIFY_WEBHOOK_TOKEN = "teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/gov-ajustes-data", { recursive: true, force: true });

const BASE = "http://localhost:3125";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// PNG 1x1 (logo e documento de teste).
const png1x1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

// PNG 200x60 com um traço preto (assinatura de teste).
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
    for (let b of buf) c = crcTable[(c ^ b) & 0xff]! ^ (c >>> 8);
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

// PDF mínimo sem assinatura digital embutida.
function pdfSemAssinatura(): Buffer {
  return Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n%%EOF\n", "latin1");
}

// PDF mínimo COM assinatura digital embutida (/Type /Sig + /ByteRange).
function pdfComAssinatura(): Buffer {
  return Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
    "3 0 obj\n<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /adbe.pkcs7.detached /ByteRange [0 100 200 300] /Contents <abcd> >>\nendobj\n%%EOF\n",
    "latin1",
  );
}

await import("../server/src/index.ts");
await new Promise((r) => setTimeout(r, 800));

try {
  const db = getDb();
  const senhaHash = await hashPassword("Teste123!");
  await db.insert(schema.subscribers).values({
    email: "teste-gov-ajustes@exemplo.com", nome: "Despachante Teste",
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

  const loginRes = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-gov-ajustes@exemplo.com", password: "Teste123!" }),
  });
  const sc = loginRes.headers.get("set-cookie");
  if (sc) jar.push(sc.split(";")[0]!);
  check("login ok", (await loginRes.json() as any).ok === true);

  // 1. Identificação inválida (CPF com 10 dígitos) -> 400; válida -> 200.
  const identRuim = await call("/api/dispatcher/terms/settings", {
    despachante: "Clube de Tiro 7.62", identTipo: "cpf", identNumero: "1234567890", clubeCr: "123456",
  });
  check("CPF com 10 dígitos recusado", identRuim.status === 400);
  const identOk = await call("/api/dispatcher/terms/settings", {
    despachante: "Clube de Tiro 7.62", identTipo: "cnpj", identNumero: "12345678000190", clubeCr: "123456",
  });
  check("CNPJ + CR salvos", identOk.data.ok === true && identOk.data.identNumero === "12345678000190" && identOk.data.clubeCr === "123456", JSON.stringify(identOk.data));
  const settings = await call("/api/dispatcher/terms/settings", undefined, "GET");
  check("configurações trazem CNPJ e CR", settings.data.identTipo === "cnpj" && settings.data.identNumero === "12345678000190" && settings.data.clubeCr === "123456");

  // 2. Logo: upload -> logoUrl; GET da configuração traz a logo.
  const logoForm = new FormData();
  logoForm.append("logo", new File([png1x1], "logo.png", { type: "image/png" }));
  const logoRes = await fetch(`${BASE}/api/dispatcher/terms/settings/logo`, {
    method: "POST", headers: { Cookie: jar.join("; ") }, body: logoForm,
  });
  const logoData = await logoRes.json() as any;
  check("upload da logo", logoRes.status === 200 && typeof logoData.logoUrl === "string" && logoData.logoUrl.startsWith("/api/uploads/"));
  const settingsLogo = await call("/api/dispatcher/terms/settings", undefined, "GET");
  check("configurações trazem a logo", typeof settingsLogo.data.logoUrl === "string" && settingsLogo.data.logoUrl.startsWith("/api/uploads/"));
  const logoBaixa = await fetch(`${BASE}${settingsLogo.data.logoUrl}`);
  check("logo baixa (200)", logoBaixa.status === 200);

  // 3. Criar termo; link público traz logo + identificação.
  const criado = await call("/api/dispatcher/terms", { whatsapp: "22 98888-7777" });
  check("criar termo por WhatsApp", criado.data.ok === true && typeof criado.data.token === "string");
  const token = criado.data.token as string;
  const id = criado.data.id as number;
  const pub = await (await fetch(`${BASE}/api/public/gov-term/${token}`)).json() as any;
  check("link público traz logo", typeof pub.logoUrl === "string" && pub.logoUrl.startsWith("/api/uploads/"));
  check("link público traz CNPJ e CR", pub.identTipo === "cnpj" && pub.identNumero === "12345678000190" && pub.clubeCr === "123456");

  // 4. Envio sem documento -> 400; com documento -> 200.
  const semDoc = new FormData();
  semDoc.append("nome", "Cliente Teste"); semDoc.append("cpf", "123.456.789-00"); semDoc.append("aceite", "true");
  semDoc.append("assinatura", new File([pngAssinatura()], "assinatura.png", { type: "image/png" }));
  const semDocRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: semDoc });
  check("envio sem documento recusado", semDocRes.status === 400);
  const form = new FormData();
  form.append("nome", "Cliente Teste");
  form.append("cpf", "123.456.789-00");
  form.append("aceite", "true");
  form.append("documento", new File([png1x1], "cnh.png", { type: "image/png" }));
  form.append("assinatura", new File([pngAssinatura()], "assinatura.png", { type: "image/png" }));
  const envioRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: form });
  check("envio com documento aceito", envioRes.status === 200 && (await envioRes.json() as any).ok === true);

  // 5. Detalhe: documento, logo, identificação.
  const detalhe = await call(`/api/dispatcher/terms/${id}`, undefined, "GET");
  check("detalhe traz documento com foto", typeof detalhe.data.documentoUrl === "string" && detalhe.data.documentoUrl.startsWith("/api/uploads/"));
  check("detalhe traz nome do documento", detalhe.data.documentoNome === "cnh.png", String(detalhe.data.documentoNome));
  check("detalhe traz logo", typeof detalhe.data.logoUrl === "string" && detalhe.data.logoUrl.startsWith("/api/uploads/"));
  check("detalhe traz CNPJ e CR", detalhe.data.identNumero === "12345678000190" && detalhe.data.clubeCr === "123456");
  const docBaixa = await fetch(`${BASE}${detalhe.data.documentoUrl}`);
  check("documento com foto baixa (200)", docBaixa.status === 200);

  // 6. ICP: PDF sem assinatura -> 400; termo pendente -> 400; PDF com
  // assinatura no termo preenchido -> 200; detalhe traz o PDF ICP.
  const criado2 = await call("/api/dispatcher/terms", { whatsapp: "22 97777-6666" });
  const icpPendenteForm = new FormData();
  icpPendenteForm.append("file", new File([pdfComAssinatura()], "termo.pdf", { type: "application/pdf" }));
  icpPendenteForm.append("signerName", "Clube de Tiro 7.62");
  const icpPendente = await fetch(`${BASE}/api/dispatcher/terms/${criado2.data.id}/pdf-assinado-icp`, {
    method: "POST", headers: { Cookie: jar.join("; ") }, body: icpPendenteForm,
  });
  check("ICP em termo pendente recusado", icpPendente.status === 400);
  const icpSemSigForm = new FormData();
  icpSemSigForm.append("file", new File([pdfSemAssinatura()], "termo.pdf", { type: "application/pdf" }));
  icpSemSigForm.append("signerName", "Clube de Tiro 7.62");
  const icpSemSig = await fetch(`${BASE}/api/dispatcher/terms/${id}/pdf-assinado-icp`, {
    method: "POST", headers: { Cookie: jar.join("; ") }, body: icpSemSigForm,
  });
  check("ICP sem assinatura digital recusado", icpSemSig.status === 400);
  const icpForm = new FormData();
  icpForm.append("file", new File([pdfComAssinatura()], "termo.pdf", { type: "application/pdf" }));
  icpForm.append("signerName", "Clube de Tiro 7.62");
  const icpRes = await fetch(`${BASE}/api/dispatcher/terms/${id}/pdf-assinado-icp`, {
    method: "POST", headers: { Cookie: jar.join("; ") }, body: icpForm,
  });
  const icpData = await icpRes.json() as any;
  check("PDF ICP aceito no termo preenchido", icpRes.status === 200 && icpData.ok === true && typeof icpData.pdfAssinadoIcpUrl === "string");
  const detalheIcp = await call(`/api/dispatcher/terms/${id}`, undefined, "GET");
  check("detalhe traz PDF com assinatura ICP", typeof detalheIcp.data.pdfAssinadoIcpUrl === "string" && detalheIcp.data.pdfAssinadoIcpUrl.startsWith("/api/uploads/"));
  check("detalhe traz nome do titular do certificado", detalheIcp.data.pdfAssinadoIcpNome === "Clube de Tiro 7.62", String(detalheIcp.data.pdfAssinadoIcpNome));
  const icpBaixa = await fetch(`${BASE}${detalheIcp.data.pdfAssinadoIcpUrl}`);
  check("PDF ICP baixa (200)", icpBaixa.status === 200);

  // 7. Remover a logo.
  const removerForm = new FormData();
  removerForm.append("remover", "1");
  const removerRes = await fetch(`${BASE}/api/dispatcher/terms/settings/logo`, {
    method: "POST", headers: { Cookie: jar.join("; ") }, body: removerForm,
  });
  const removerData = await removerRes.json() as any;
  check("remover a logo", removerRes.status === 200 && removerData.ok === true && removerData.logoUrl === null);
} finally {
  rmSync("/tmp/gov-ajustes-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: ajustes do termo gov.br (documento, logo, CPF/CNPJ + CR, ICP)");
process.exit(0);
