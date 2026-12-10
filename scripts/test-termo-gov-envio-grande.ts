// Teste de regressão: envio do termo gov.br com foto grande de celular
// ("Failed to fetch" ao enviar, 10/12/2026). A câmera do celular entrega
// 3–12 MB e o upload grande no 4G caía no meio; o cliente passou a
// comprimir a foto antes de enviar, e o servidor passou a devolver JSON
// 500 em vez de derrubar a conexão num erro inesperado.
// Uso: bun scripts/test-termo-gov-envio-grande.ts
// (sobe o servidor na porta 3125 com DATA_DIR temporário e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { rmSync } from "node:fs";

process.env.DATA_DIR = "/tmp/gov-grande-teste-data";
process.env.PORT = "3125";
process.env.KIWIFY_WEBHOOK_TOKEN = "teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/gov-grande-teste-data", { recursive: true, force: true });

const BASE = "http://localhost:3125";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

await import("../server/src/index.ts");
await new Promise((r) => setTimeout(r, 800));

try {
  const db = getDb();
  await db.insert(schema.subscribers).values({
    email: "teste-grande@exemplo.com", nome: "Despachante Teste",
    status: "ativa", senhaHash: await hashPassword("Teste123!"), plano: "mensal",
  });
  const loginRes = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-grande@exemplo.com", password: "Teste123!" }),
  });
  const cookie = loginRes.headers.get("set-cookie")!.split(";")[0]!;
  const criado: any = await (await fetch(`${BASE}/api/dispatcher/terms`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ whatsapp: "22 98888-7777" }),
  })).json();
  check("termo criado", criado.ok === true && typeof criado.token === "string");
  const token = criado.token as string;

  // Assinatura PNG pequena (só o magic + padding, o servidor só confere o tipo).
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(5000, 0)]);
  // Foto de CNH de 6 MB, como sai da câmera do celular (magic JPEG + padding).
  const jpg6mb = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(6 * 1024 * 1024, 0x11)]);
  const form = new FormData();
  form.append("nome", "Cliente Teste");
  form.append("cpf", "123.456.789-00");
  form.append("aceite", "true");
  form.append("documento", new File([jpg6mb], "cnh.jpg", { type: "image/jpeg" }));
  form.append("assinatura", new File([png], "assinatura.png", { type: "image/png" }));
  let envioRes: Response | null = null;
  try {
    envioRes = await fetch(`${BASE}/api/public/gov-term/${token}/submit`, { method: "POST", body: form });
  } catch (e: any) {
    check("envio com foto de 6 MB não derruba a conexão (sem Failed to fetch)", false, e?.message ?? "");
  }
  if (envioRes) {
    const envio: any = await envioRes.json().catch(() => null);
    check("envio com foto de 6 MB devolve JSON 200 ok", envioRes.status === 200 && envio?.ok === true, `HTTP ${envioRes.status}`);
    const detalhe: any = await (await fetch(`${BASE}/api/dispatcher/terms/${criado.id}`, {
      headers: { Cookie: cookie },
    })).json();
    check("documento grande foi guardado e aparece no painel", typeof detalhe?.documentoUrl === "string" && detalhe.documentoUrl.startsWith("/api/uploads/"));
  }

  // Erro do servidor continua sendo JSON (nunca conexão derrubada):
  // token inválido com arquivo grande devolve 400 JSON, não "Failed to fetch".
  const formRuim = new FormData();
  formRuim.append("nome", "Cliente Teste");
  formRuim.append("cpf", "123.456.789-00");
  formRuim.append("aceite", "true");
  formRuim.append("documento", new File([jpg6mb], "cnh.jpg", { type: "image/jpeg" }));
  formRuim.append("assinatura", new File([png], "assinatura.png", { type: "image/png" }));
  const ruimRes = await fetch(`${BASE}/api/public/gov-term/token-invalido/submit`, { method: "POST", body: formRuim });
  const ruim: any = await ruimRes.json().catch(() => null);
  check("token inválido com foto grande devolve JSON 400", ruimRes.status === 400 && ruim?.ok === false);
} finally {
  rmSync("/tmp/gov-grande-teste-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: envio do termo gov.br com foto grande");
process.exit(0);
