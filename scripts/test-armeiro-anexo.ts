// Teste do "Anexar Manual" da guia do Armeiro (pedido do Felipe,
// 11/12/2026): o assinante anexa o PDF do manual de uma arma que ainda
// não está na guia; o arquivo vai para revisão e NÃO publica nada
// direto — a arma só entra na lista depois de conferida. Uso:
// bun scripts/test-armeiro-anexo.ts
// (o script sobe o servidor na porta 3125 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

process.env.DATA_DIR = "/tmp/armeiro-anexo-smoke-data";
process.env.PORT = "3125";
process.env.KIWIFY_WEBHOOK_TOKEN = "test-token";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/armeiro-anexo-smoke-data", { recursive: true, force: true });

const BASE = "http://localhost:3125";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

const PDF_MINIMO = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0x25, 0x45, 0x4f, 0x46, 0x0a]);

try {
  // Sobe o servidor (importa o index, que chama Bun.serve).
  await import("../server/src/index.ts");
  const db = getDb();
  const senhaHash = await hashPassword("Teste123!");
  await db.insert(schema.subscribers).values({
    email: "teste-armeiro@exemplo.com", nome: "Instrutor Teste",
    status: "ativa", senhaHash, plano: "mensal",
  });

  const loginRes = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "teste-armeiro@exemplo.com", password: "Teste123!" }),
  });
  const sc = loginRes.headers.get("set-cookie");
  const cookie = sc ? sc.split(";")[0]! : "";
  const loginData = await loginRes.json() as any;
  check("login ok", loginData.ok === true, loginData.status ?? "");

  const postManual = async (form: FormData, comCookie = true) => {
    const res = await fetch(`${BASE}/api/armeiro/manual`, {
      method: "POST",
      headers: comCookie && cookie ? { Cookie: cookie } : {},
      body: form,
    });
    return { status: res.status, data: await res.json() as any };
  };

  // Sem login -> 401.
  const semAuthForm = new FormData();
  semAuthForm.append("manual", new File([PDF_MINIMO], "manual.pdf", { type: "application/pdf" }));
  const semAuth = await postManual(semAuthForm, false);
  check("sem login -> 401", semAuth.status === 401);

  // Sem arquivo -> 400.
  const semArquivo = await postManual(new FormData());
  check("sem arquivo -> 400", semArquivo.status === 400);

  // Arquivo que não é PDF -> 400.
  const naoPdf = new FormData();
  naoPdf.append("manual", new File([new Uint8Array([1, 2, 3, 4])], "manual.txt", { type: "text/plain" }));
  const rNaoPdf = await postManual(naoPdf);
  check("não-PDF recusado", rNaoPdf.status === 400 && String(rNaoPdf.data.message ?? "").includes("PDF"));

  // PDF válido, com nome da arma -> ok, e nada é publicado.
  const ok = new FormData();
  ok.append("manual", new File([PDF_MINIMO], "manual-gx4.pdf", { type: "application/pdf" }));
  ok.append("nomeArma", "Taurus GX4");
  const rOk = await postManual(ok);
  check("PDF válido aceito", rOk.status === 200 && rOk.data.ok === true, rOk.data.message ?? "");
  check("mensagem fala em revisão", String(rOk.data.message ?? "").includes("revisão"));

  // O arquivo ficou salvo e o pedido registrado para revisão.
  const dir = join("/tmp/armeiro-anexo-smoke-data", "uploads", "armeiro-manuais");
  const arquivos = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".pdf")) : [];
  check("PDF salvo no servidor", arquivos.length === 1, `${arquivos.length} pdf(s)`);
  if (arquivos.length === 1) {
    const salvo = readFileSync(join(dir, arquivos[0]!));
    check("PDF salvo é o enviado", salvo[0] === 0x25 && salvo[1] === 0x50 && salvo[2] === 0x44 && salvo[3] === 0x46);
  }
  const log = join(dir, "pendentes.jsonl");
  const linhas = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  check("pedido registrado em pendentes.jsonl", linhas.length === 1);
  if (linhas.length === 1) {
    const reg = JSON.parse(linhas[0]!);
    check("registro traz e-mail, nome da arma e arquivo", reg.email === "teste-armeiro@exemplo.com" && reg.nomeArma === "Taurus GX4" && typeof reg.arquivo === "string" && reg.arquivo.endsWith(".pdf"));
  }
} finally {
  rmSync("/tmp/armeiro-anexo-smoke-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: Anexar Manual do Armeiro — vai para revisão, não publica");
process.exit(0);
