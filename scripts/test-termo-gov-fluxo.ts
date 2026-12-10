// Smoke test local do fluxo novo do Termo gov.br (sem tocar no banco
// real): sobe o servidor com DATA_DIR temporário, cria um assinante
// de teste direto no banco, faz login e percorre o fluxo inteiro —
// fixar despachante + salvar assinatura, criar termo por WhatsApp,
// abrir o link público, enviar assinado pelo cliente, conferir uso
// único e o painel do despachante.
// Uso: bun scripts/test-termo-gov-fluxo.ts
// (o script sobe o servidor na porta 3123 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { deflateSync } from "node:zlib";
import { rmSync } from "node:fs";

process.env.DATA_DIR = "/tmp/gov-smoke-data";
process.env.PORT = "3123";
process.env.KIWIFY_WEBHOOK_TOKEN = "teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/gov-smoke-data", { recursive: true, force: true });

const BASE = "http://localhost:3123";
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

// Sobe o servidor (importa o index, que chama Bun.serve).
await import("../server/src/index.ts");
await new Promise((r) => setTimeout(r, 800));

try {
  // Assinante de teste direto no banco.
  const db = getDb();
  const senhaHash = await hashPassword("Teste123!");
  await db.insert(schema.subscribers).values({
    email: "teste-gov@exemplo.com", nome: "Despachante Teste",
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

  // Login (o cookie vem no Set-Cookie da resposta).
  const loginRes = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-gov@exemplo.com", password: "Teste123!" }),
  });
  const sc = loginRes.headers.get("set-cookie");
  if (sc) jar.push(sc.split(";")[0]!);
  const loginData = await loginRes.json() as any;
  check("login ok", loginData.ok === true, loginData.status ?? "");

  // 1. Sem despachante fixado, criar termo ainda funciona (nome vazio).
  // 2. Fixar nome do despachante.
  const fixo = await call("/api/dispatcher/terms/settings", { despachante: "Despachante Teste" });
  check("fixar nome do despachante", fixo.data.ok === true && fixo.data.despachante === "Despachante Teste");
  const settingsGet = await call("/api/dispatcher/terms/settings", undefined, "GET");
  check("ler configurações do termo", settingsGet.data.ok === true && settingsGet.data.despachante === "Despachante Teste");

  // 3. Salvar a assinatura do despachante uma vez só.
  const pngB64 = pngAssinatura().toString("base64");
  const sig = await call("/api/dispatcher/terms/settings/assinatura", { dataBase64: pngB64 });
  check("salvar assinatura do despachante", sig.data.ok === true && typeof sig.data.assinaturaUrl === "string" && sig.data.assinaturaUrl.startsWith("/api/uploads/"));

  // 4. Criar termo com WhatsApp inválido -> 400; válido -> token 48.
  const ruim = await call("/api/dispatcher/terms", { whatsapp: "22" });
  check("WhatsApp inválido recusado", ruim.status === 400);
  const criado = await call("/api/dispatcher/terms", { whatsapp: "22 98888-7777" });
  check("criar termo por WhatsApp", criado.data.ok === true && typeof criado.data.token === "string" && criado.data.token.length === 48, `token=${String(criado.data.token ?? "").length} chars`);
  check("termo nasce com despachante fixado", criado.data.despachante === "Despachante Teste");
  const token = criado.data.token as string;
  const id = criado.data.id as number;

  // 5. Link público: pendente, com o despachante fixado.
  const pub = await fetch(`${BASE}/api/public/gov-term/${token}`);
  const pubData = await pub.json() as any;
  check("link público pendente", pubData.status === "pendente" && pubData.despachante === "Despachante Teste");
  const pubInvalido = await (await fetch(`${BASE}/api/public/gov-term/token-invalido`)).json() as any;
  check("token inválido -> invalido", pubInvalido.status === "invalido");

  // 6. Enviar sem assinatura -> 400; sem documento -> 400; com os
  // dois -> ok. Documento com foto (CNH ou identidade) é obrigatório,
  // igual ao Termo de Curso.
  const semAss = new FormData();
  semAss.append("nome", "Cliente Teste"); semAss.append("cpf", "123.456.789-00"); semAss.append("aceite", "true");
  semAss.append("documento", new File([pngAssinatura()], "cnh.png", { type: "image/png" }));
  const semAssRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: semAss });
  check("envio sem assinatura recusado", semAssRes.status === 400);
  const semDoc = new FormData();
  semDoc.append("nome", "Cliente Teste"); semDoc.append("cpf", "123.456.789-00"); semDoc.append("aceite", "true");
  semDoc.append("assinatura", new File([pngAssinatura()], "assinatura.png", { type: "image/png" }));
  const semDocRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: semDoc });
  check("envio sem documento recusado", semDocRes.status === 400);
  const form = new FormData();
  form.append("nome", "Cliente Teste");
  form.append("cpf", "123.456.789-00");
  form.append("aceite", "true");
  form.append("documento", new File([pngAssinatura()], "cnh.png", { type: "image/png" }));
  form.append("assinatura", new File([pngAssinatura()], "assinatura.png", { type: "image/png" }));
  const envioRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: form });
  const envio = await envioRes.json() as any;
  check("cliente envia termo assinado no celular", envioRes.status === 200 && envio.ok === true);

  // 7. Uso único: segundo envio recusado; link agora é preenchido.
  const form2 = new FormData();
  form2.append("nome", "Cliente Teste"); form2.append("cpf", "123.456.789-00");
  form2.append("aceite", "true");
  form2.append("documento", new File([pngAssinatura()], "cnh.png", { type: "image/png" }));
  form2.append("assinatura", new File([pngAssinatura()], "assinatura.png", { type: "image/png" }));
  const reenvio = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: form2 });
  check("link de uso único: segundo envio recusado", reenvio.status === 400);
  const pubDepois = await (await fetch(`${BASE}/api/public/gov-term/${token}`)).json() as any;
  check("link depois do envio -> preenchido", pubDepois.status === "preenchido");

  // 8. Painel do despachante: lista + detalhe com as duas assinaturas.
  const lista = await call("/api/dispatcher/terms", undefined, "GET");
  const item = (lista.data.terms as any[]).find((t: any) => t.id === id);
  check("painel lista o termo preenchido", !!item && item.status === "preenchido" && item.nomeCliente === "Cliente Teste");
  const detalhe = await call(`/api/dispatcher/terms/${id}`, undefined, "GET");
  check("detalhe traz assinatura do cliente", detalhe.data.ok === true && typeof detalhe.data.assinaturaUrl === "string" && detalhe.data.assinaturaUrl.startsWith("/api/uploads/"));
  check("detalhe traz assinatura salva do despachante", typeof detalhe.data.assinaturaDespachanteUrl === "string" && detalhe.data.assinaturaDespachanteUrl.startsWith("/api/uploads/"));
  check("detalhe traz documento com foto anexado", typeof detalhe.data.documentoUrl === "string" && detalhe.data.documentoUrl.startsWith("/api/uploads/"), String(detalhe.data.documentoUrl));
  check("detalhe traz data/hora do envio", typeof detalhe.data.submittedAt === "string" && detalhe.data.submittedAt.length > 0);
  // A assinatura salva baixa de verdade (200).
  const imgRes = await fetch(`${BASE}${detalhe.data.assinaturaUrl}`);
  check("PNG da assinatura do cliente baixa (200)", imgRes.status === 200);
  const docRes = await fetch(`${BASE}${detalhe.data.documentoUrl}`);
  check("documento com foto baixa (200)", docRes.status === 200);

  // 9. Encerrar link de termo pendente.
  const criado2 = await call("/api/dispatcher/terms", { whatsapp: "22 97777-6666" });
  const fechado = await call(`/api/dispatcher/terms/${criado2.data.id}/close`, {});
  check("encerrar link pendente", fechado.data.ok === true);
  const pubFechado = await (await fetch(`${BASE}/api/public/gov-term/${criado2.data.token}`)).json() as any;
  check("link encerrado -> expirado", pubFechado.status === "expirado");
} finally {
  rmSync("/tmp/gov-smoke-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: fluxo do termo gov.br de ponta a ponta");
process.exit(0);
