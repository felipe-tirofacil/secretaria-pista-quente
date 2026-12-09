// ---------------------------------------------------------------------------
// Secretaria Pista Quente — servidor Bun (Railway)
//  - Serve o cliente React estatico (client/dist, quando existir)
//  - API REST em /api/* (server/src/routes.ts)
//  - Webhook da Kiwify em POST /webhooks/kiwify (HMAC-SHA1, idempotente)
//  - Paginas geradas em /paginas/<slug>/ e uploads em /api/uploads/*
// ---------------------------------------------------------------------------
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { getDb, dataDir } from "./db";
import { handleApi, handlePublicTerm, json } from "./routes";
import { handleKiwifyEvent, isValidSignature, parseKiwifyPayload } from "./kiwify";
import { scheduleBackups } from "./backup";
import { uploadPath } from "./storage";

const PORT = Number(process.env.PORT ?? 3000);
const CLIENT_DIST = join(import.meta.dir, "../../client/dist");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
};

function serveFile(file: string): Response | null {
  if (!existsSync(file)) return null;
  const ext = file.slice(file.lastIndexOf("."));
  return new Response(readFileSync(file), {
    headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" },
  });
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/healthz") return json({ ok: true, service: "secretaria-pista-quente" });

    // --- Webhook Kiwify (corpo cru, para validar o HMAC-SHA1) --------------
    if (path === "/webhooks/kiwify" && req.method === "POST") {
      const token = process.env.KIWIFY_WEBHOOK_TOKEN ?? "";
      if (!token) {
        console.error("[webhook] KIWIFY_WEBHOOK_TOKEN nao configurado — webhook recusado");
        return json({ ok: false, message: "Webhook nao configurado no servidor." }, 500);
      }
      const raw = await req.text();
      const signature = url.searchParams.get("signature") ?? req.headers.get("x-kiwify-signature");
      if (!isValidSignature(raw, signature, token)) {
        console.warn("[webhook] assinatura invalida — webhook recusado");
        return json({ ok: false, message: "Assinatura do webhook invalida." }, 401);
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return json({ ok: false, message: "Corpo do webhook nao e JSON." }, 400);
      }
      const payload = parseKiwifyPayload(parsed);
      if (!payload) return json({ ok: false, message: "Webhook sem e-mail ou evento." }, 400);
      const result = await handleKiwifyEvent(payload);
      return json(result, result.ok ? 200 : 400);
    }

    // --- Pagina publica do termo do curso (link unico, sem login) --------
    if (path.startsWith("/api/public/term/")) {
      const res = await handlePublicTerm(req, url);
      if (res) return res;
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- API -----------------------------------------------------------------
    if (path.startsWith("/api/")) {
      // Uploads de fotos (chave aleatoria; arquivo publico por design, como
      // na pagina do instrutor). Circulares NAO passam por aqui.
      if (path.startsWith("/api/uploads/") && req.method === "GET") {
        const rel = decodeURIComponent(path.slice("/api/uploads/".length));
        if (rel.includes("..") || rel.startsWith("/")) return new Response("Not found", { status: 404 });
        if (rel.startsWith("circulares/")) return new Response("Not found", { status: 404 });
        const file = serveFile(uploadPath(rel));
        return file ?? new Response("Not found", { status: 404 });
      }
      const res = await handleApi(req, url);
      if (res) return res;
      return json({ ok: false, message: "Rota não encontrada." }, 404);
    }

    // --- Paginas geradas do instrutor ---------------------------------------
    if (path.startsWith("/paginas/")) {
      const slug = path.split("/")[2] ?? "";
      const file = serveFile(join(dataDir(), "pages", slug, "index.html"));
      return file ?? new Response("Página não encontrada.", { status: 404 });
    }

    // --- Cliente React --------------------------------------------------------
    if (existsSync(CLIENT_DIST)) {
      if (path === "/" || !path.includes(".")) {
        const index = serveFile(join(CLIENT_DIST, "index.html"));
        if (index) return index;
      }
      const file = serveFile(join(CLIENT_DIST, path));
      if (file) return file;
      const index = serveFile(join(CLIENT_DIST, "index.html"));
      if (index) return index;
    }

    return new Response(
      "Secretaria Pista Quente — servidor no ar, mas o cliente React ainda não foi colocado em client/dist. Veja client/README.md.",
      { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  },
});

// Garante que o banco/migracao roda na subida.
getDb();
// Backup automatico do banco: 1x na subida (apos 1 min) e a cada 24h.
// Sem custo extra: usa o proprio SQLite (VACUUM INTO) no volume /data.
scheduleBackups();
console.log(`Secretaria Pista Quente no ar em http://localhost:${server.port}`);
console.log(`DATA_DIR=${dataDir()} | EMAIL_PROVIDER=${process.env.EMAIL_PROVIDER ?? "log"} | KIWIFY_WEBHOOK=${process.env.KIWIFY_WEBHOOK_TOKEN ? "configurado" : "FALTA CONFIGURAR"}`);
