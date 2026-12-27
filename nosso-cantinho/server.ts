// Nosso Cantinho — aplicativo privado do Felipe e da Joice.
// Servidor Bun sem dependências. Estado e fotos em DATA_DIR.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || join(import.meta.dir, "data");
const PHOTO_DIR = join(DATA_DIR, "photos");
const STATE_FILE = join(DATA_DIR, "state.json");
const AUTH_FILE = join(DATA_DIR, "auth.json");
const SECRET = process.env.SESSION_SECRET || "nosso-cantinho-segredo-local";
const INDEX_FILE = join(import.meta.dir, "public", "index.html");
const VERSION = "nosso-cantinho-logo-tela-inicial-20261226";

mkdirSync(PHOTO_DIR, { recursive: true });

type Profile = "felipe" | "joice";
const PROFILES: Profile[] = ["felipe", "joice"];

function hashCode(code: string, salt = randomBytes(16).toString("hex")) {
  return { salt, hash: scryptSync(code, salt, 32).toString("hex") };
}
function checkCode(code: string, rec: { salt: string; hash: string }) {
  const h = scryptSync(code, rec.salt, 32);
  const orig = Buffer.from(rec.hash, "hex");
  return h.length === orig.length && timingSafeEqual(h, orig);
}

function loadAuth(): Record<Profile, { salt: string; hash: string }> {
  if (existsSync(AUTH_FILE)) {
    try { return JSON.parse(readFileSync(AUTH_FILE, "utf8")); } catch {}
  }
  const auth = {
    felipe: hashCode(process.env.FELIPE_CODE || "703051"),
    joice: hashCode(process.env.JOICE_CODE || "164108"),
  };
  writeFileSync(AUTH_FILE, JSON.stringify(auth));
  return auth;
}
let auth = loadAuth();

const DEFAULT_STATE: any = {
  settings: {
    names: { felipe: "Felipe", joice: "Joice" },
    startDate: "",
    nextSpecial: { label: "", date: "" },
    couplePhoto: "",
    missionHearts: 10,
    bonusHearts: 20,
    sound: true,
  },
  hearts: 0,
  streak: { days: [] as string[], lastBoth: "" },
  seen: {} as Record<string, string[]>,
  missions: {} as Record<string, any>,
  notes: [] as any[],
  album: [] as any[],
  coupons: [] as any[],
  customCoupons: [] as any[],
  votes: {} as Record<string, string[]>,
  quiz: {} as Record<string, any>,
  scores: { felipe: 0, joice: 0 },
  gameLog: [] as any[],
};

function loadState(): any {
  if (existsSync(STATE_FILE)) {
    try {
      const s = JSON.parse(readFileSync(STATE_FILE, "utf8"));
      return { ...structuredClone(DEFAULT_STATE), ...s, settings: { ...DEFAULT_STATE.settings, ...(s.settings || {}) } };
    } catch {}
  }
  return structuredClone(DEFAULT_STATE);
}
let state = loadState();
function saveState() {
  const tmp = STATE_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, STATE_FILE);
}

function sign(profile: string) {
  const payload = Buffer.from(JSON.stringify({ p: profile, t: Date.now() })).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}
function session(req: Request): Profile | null {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/cantinho=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  const expect = createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (sig !== expect) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!PROFILES.includes(data.p)) return null;
    if (Date.now() - data.t > 1000 * 60 * 60 * 24 * 90) return null;
    return data.p;
  } catch { return null; }
}

function json(data: any, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
}

const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === "/health") return json({ ok: true, version: VERSION });
      if (path === "/" || path === "/index.html") {
        return new Response(readFileSync(INDEX_FILE), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" } });
      }
      if (path === "/manifest.webmanifest") {
        return new Response(JSON.stringify({ name: "Nosso Cantinho", short_name: "Nosso Cantinho", display: "standalone", start_url: "/", scope: "/", background_color: "#5b1026", theme_color: "#5b1026", icons: [
          { src: "/icon-192.png?v=logo-tela-inicial-20261226", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png?v=logo-tela-inicial-20261226", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-512.png?v=logo-tela-inicial-20261226", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ] }), { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "no-cache" } });
      }
      if (["/icon-180.png", "/icon-192.png", "/icon-512.png", "/favicon-32.png", "/logo-nosso-cantinho.png"].includes(path)) {
        const file = join(import.meta.dir, "public", path.slice(1));
        if (!existsSync(file)) return json({ error: "Ícone não encontrado." }, 404);
        return new Response(readFileSync(file), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
      }
      if (path === "/apple-touch-icon.png" || path === "/apple-touch-icon-precomposed.png") {
        const file = join(import.meta.dir, "public", "icon-180.png");
        return new Response(readFileSync(file), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
      }

      if (path === "/api/login" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const profile = body.profile as Profile;
        if (!PROFILES.includes(profile) || typeof body.code !== "string") return json({ error: "Escolha quem você é e digite o código." }, 400);
        if (!checkCode(body.code.trim(), auth[profile])) return json({ error: "Código não confere. Tente de novo com calma." }, 401);
        return json({ ok: true, profile }, 200, { "Set-Cookie": `cantinho=${sign(profile)}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 90}; SameSite=Lax` });
      }
      if (path === "/api/logout" && req.method === "POST") {
        return json({ ok: true }, 200, { "Set-Cookie": "cantinho=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax" });
      }

      const me = session(req);
      if (!me) return json({ error: "Entre com seu código para abrir o Nosso Cantinho." }, 401);

      if (path === "/api/state" && req.method === "GET") return json({ me, state });
      if (path === "/api/state" && req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Dados inválidos." }, 400);
        // O casal compartilha o mesmo estado; configurações só pelo painel do Felipe.
        const { settings, ...rest } = body;
        state = { ...state, ...rest };
        if (settings && me === "felipe") state.settings = { ...state.settings, ...settings };
        saveState();
        return json({ ok: true, state });
      }
      if (path === "/api/photo" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const data = String(body.data || "");
        const m = data.match(/^data:image\/(jpeg|png|webp);base64,(.+)$/);
        if (!m) return json({ error: "Foto inválida." }, 400);
        const buf = Buffer.from(m[2], "base64");
        if (buf.length > 3_000_000) return json({ error: "Foto muito grande." }, 400);
        const id = Date.now().toString(36) + randomBytes(4).toString("hex") + "." + (m[1] === "jpeg" ? "jpg" : m[1]);
        writeFileSync(join(PHOTO_DIR, id), buf);
        return json({ ok: true, id });
      }
      if (path.startsWith("/api/photo/") && req.method === "GET") {
        const id = path.slice("/api/photo/".length).replace(/[^a-zA-Z0-9.]/g, "");
        const file = join(PHOTO_DIR, id);
        if (!existsSync(file)) return json({ error: "Foto não encontrada." }, 404);
        const type = id.endsWith(".png") ? "image/png" : id.endsWith(".webp") ? "image/webp" : "image/jpeg";
        return new Response(readFileSync(file), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" } });
      }
      if (path === "/api/code" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const target = (body.profile || me) as Profile;
        if (!PROFILES.includes(target)) return json({ error: "Perfil inválido." }, 400);
        if (target !== me && me !== "felipe") return json({ error: "Só o Felipe troca o código do outro perfil." }, 403);
        const code = String(body.code || "").trim();
        if (code.length < 4) return json({ error: "O código novo precisa de pelo menos 4 caracteres." }, 400);
        auth[target] = hashCode(code);
        writeFileSync(AUTH_FILE, JSON.stringify(auth));
        return json({ ok: true });
      }
      return json({ error: "Não encontrado." }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: "Algo deu errado. Tente de novo." }, 500);
    }
  },
});
console.log(`Nosso Cantinho ${VERSION} na porta ${server.port}, dados em ${DATA_DIR}`);
