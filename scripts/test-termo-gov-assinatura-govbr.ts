// Smoke test local da opção "Assinar pelo gov.br" no Termo de
// autorização gov.br (sem tocar no banco real): sobe o servidor com
// DATA_DIR temporário, cria assinante de teste, cria um termo por
// WhatsApp e percorre o fluxo gov.br — PDF sem assinatura recusado,
// PDF com assinatura digital embutida aceito, uso único, painel com
// o PDF assinado e o tipo "govbr".
//
// Por que não há integração direta: a API de assinatura do gov.br só
// atende órgãos da administração pública (Login Único + credenciais
// liberadas pela SGD). Empresa privada não integra. O fluxo é baixar
// o PDF, assinar no Assinador oficial (assinador.iti.br, conta gov.br
// Prata ou Ouro) e devolver o PDF assinado aqui.
// Uso: bun scripts/test-termo-gov-assinatura-govbr.ts
// (o script sobe o servidor na porta 3124 e desliga no fim).
import { getDb } from "../server/src/db.ts";
import { hashPassword } from "../server/src/auth.ts";
import * as schema from "../server/src/schema.ts";
import { rmSync } from "node:fs";

process.env.DATA_DIR = "/tmp/govbr-smoke-data";
process.env.PORT = "3124";
process.env.KIWIFY_WEBHOOK_TOKEN = "teste";
process.env.EMAIL_PROVIDER = "log";
rmSync("/tmp/govbr-smoke-data", { recursive: true, force: true });

const BASE = "http://localhost:3124";
let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// PDF mínimo sem assinatura digital embutida.
function pdfSemAssinatura(): Buffer {
  return Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n%%EOF\n", "latin1");
}

// PDF mínimo COM assinatura digital embutida (dicionário /Sig com
// /ByteRange), como o Assinador gov.br produz.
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
    email: "teste-govbr@exemplo.com", nome: "Despachante Teste",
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
    body: JSON.stringify({ email: "teste-govbr@exemplo.com", password: "Teste123!" }),
  });
  const sc = loginRes.headers.get("set-cookie");
  if (sc) jar.push(sc.split(";")[0]!);
  check("login ok", (await loginRes.json() as any).ok === true);

  const criado = await call("/api/dispatcher/terms", { whatsapp: "22 98888-7777" });
  check("criar termo por WhatsApp", criado.data.ok === true && typeof criado.data.token === "string");
  const token = criado.data.token as string;
  const id = criado.data.id as number;

  const enviarGovBr = async (arquivo: File | null, documento?: File | null) => {
    const form = new FormData();
    form.append("nome", "Cliente Teste");
    form.append("cpf", "123.456.789-00");
    form.append("aceite", "true");
    if (arquivo) form.append("arquivo", arquivo);
    if (documento) form.append("documento", documento);
    const res = await fetch(`${BASE}/api/public/gov-term/${token}/submit-govbr`, { method: "POST", body: form });
    return { status: res.status, data: await res.json() as any };
  };

  // PNG 1x1 (documento com foto de teste).
  const pngDoc = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const docFile = () => new File([pngDoc], "cnh.png", { type: "image/png" });

  // 1. Sem arquivo -> 400.
  const semArquivo = await enviarGovBr(null, docFile());
  check("envio gov.br sem arquivo recusado", semArquivo.status === 400);
  // 1b. Sem documento com foto -> 400 (obrigatório, igual ao Termo de Curso).
  const semDocumento = await enviarGovBr(new File([pdfComAssinatura()], "termo-assinado.pdf", { type: "application/pdf" }));
  check("envio gov.br sem documento recusado", semDocumento.status === 400);
  // 2. PDF sem assinatura digital -> 400.
  const semAssinatura = await enviarGovBr(new File([pdfSemAssinatura()], "termo.pdf", { type: "application/pdf" }), docFile());
  check("PDF sem assinatura digital recusado", semAssinatura.status === 400);
  // 3. PDF com assinatura digital embutida -> 200.
  const comAssinatura = await enviarGovBr(new File([pdfComAssinatura()], "termo-assinado.pdf", { type: "application/pdf" }), docFile());
  check("PDF assinado pelo gov.br aceito", comAssinatura.status === 200 && comAssinatura.data.ok === true);
  // 4. Uso único: segundo envio recusado.
  const reenvio = await enviarGovBr(new File([pdfComAssinatura()], "termo-assinado.pdf", { type: "application/pdf" }), docFile());
  check("link de uso único: segundo envio gov.br recusado", reenvio.status === 400);
  // 5. Link agora é preenchido.
  const pubDepois = await (await fetch(`${BASE}/api/public/gov-term/${token}`)).json() as any;
  check("link depois do envio gov.br -> preenchido", pubDepois.status === "preenchido");
  // 6. Painel: detalhe traz o PDF assinado e o tipo govbr.
  const detalhe = await call(`/api/dispatcher/terms/${id}`, undefined, "GET");
  check("detalhe traz tipo de assinatura govbr", detalhe.data.assinaturaTipo === "govbr", String(detalhe.data.assinaturaTipo));
  check("detalhe traz URL do PDF assinado pelo gov.br", typeof detalhe.data.pdfAssinadoGovUrl === "string" && detalhe.data.pdfAssinadoGovUrl.startsWith("/api/uploads/"));
  check("detalhe traz documento com foto anexado", typeof detalhe.data.documentoUrl === "string" && detalhe.data.documentoUrl.startsWith("/api/uploads/"), String(detalhe.data.documentoUrl));
  const pdfRes = await fetch(`${BASE}${detalhe.data.pdfAssinadoGovUrl}`);
  check("PDF assinado pelo gov.br baixa (200)", pdfRes.status === 200);
  const docRes = await fetch(`${BASE}${detalhe.data.documentoUrl}`);
  check("documento com foto baixa (200)", docRes.status === 200);
} finally {
  rmSync("/tmp/govbr-smoke-data", { recursive: true, force: true });
}

if (fail) process.exit(1);
console.log("OK: assinatura do termo gov.br pelo gov.br");
process.exit(0);
