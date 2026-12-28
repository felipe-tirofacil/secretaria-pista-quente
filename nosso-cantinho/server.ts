// Nosso Cantinho — aplicativo privado do Felipe e da Joice.
// Servidor Bun sem dependências. Estado e fotos em DATA_DIR.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, statSync, createReadStream } from "node:fs";
import { join } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || join(import.meta.dir, "data");
const PHOTO_DIR = join(DATA_DIR, "photos");
const STATE_FILE = join(DATA_DIR, "state.json");
const AUTH_FILE = join(DATA_DIR, "auth.json");
const SECRET = process.env.SESSION_SECRET || "nosso-cantinho-segredo-local";
const INDEX_FILE = join(import.meta.dir, "public", "index.html");
const VERSION = "nosso-cantinho-video-album-20261227";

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
  customMissions: [] as any[],
  customMissionDone: {} as Record<string, any>,
  notes: [] as any[],
  album: [] as any[],
  deletedAlbumPhotoIds: [] as string[],
  coupons: [] as any[],
  customCoupons: [] as any[],
  votes: {} as Record<string, string[]>,
  quiz: {} as Record<string, any>,
  scores: { felipe: 0, joice: 0 },
  gameLog: [] as any[],
  cinemaNights: [] as any[],
  customDates: [] as any[],
  customDatesSeeded: false,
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


function ensureCinema() {
  if (!Array.isArray(state.cinemaNights)) state.cinemaNights = [];
  return state.cinemaNights;
}
function publicCinemaNight(night: any, me: Profile) {
  const other: Profile = me === "felipe" ? "joice" : "felipe";
  const revealed = Boolean(night.revealedAt);
  const clean = structuredClone(night);
  clean.myList = Array.isArray(night.lists?.[me]) ? night.lists[me] : [];
  clean.myReady = Boolean(night.ready?.[me]);
  clean.otherReady = Boolean(night.ready?.[other]);
  clean.otherName = state.settings?.names?.[other] || (other === "felipe" ? "Felipe" : "Joice");
  if (revealed) {
    clean.lists = {
      felipe: Array.isArray(night.lists?.felipe) ? night.lists.felipe : [],
      joice: Array.isArray(night.lists?.joice) ? night.lists.joice : [],
    };
  } else {
    // Privacidade de verdade: a lista do outro não sai do servidor antes da revelação.
    delete clean.lists;
  }
  clean.ready = { felipe: Boolean(night.ready?.felipe), joice: Boolean(night.ready?.joice) };
  clean.ratings = night.ratings || {};
  clean.ratingNotes = night.ratingNotes || {};
  return clean;
}
function ensureCustomDates() {
  if (!Array.isArray(state.customDates)) state.customDates = [];
  if (!state.customDatesSeeded) {
    const exists = state.customDates.some((d: any) => String(d?.title || "").trim().toLowerCase() === "banho juntinho");
    if (!exists) {
      state.customDates.unshift({
        id: "banho-juntinho",
        emoji: "🛁",
        title: "Banho Juntinho",
        desc: "Um banho juntinhos, sem pressa, só para aproveitar a companhia um do outro. 💕",
        date: "",
        createdBy: "joice",
        createdAt: new Date().toISOString(),
        votes: ["joice"],
      });
    }
    state.customDatesSeeded = true;
    saveState();
  }
  return state.customDates;
}
function cleanCustomDate(body: any) {
  const title = String(body?.title || "").trim().slice(0, 80);
  const desc = String(body?.desc || "").trim().slice(0, 300);
  const emoji = String(body?.emoji || "🌹").trim().slice(0, 8) || "🌹";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.date || "")) ? String(body.date) : "";
  if (!title) return null;
  return { title, desc, emoji, date };
}
function ensureDeletedAlbumPhotoIds() {
  if (!Array.isArray(state.deletedAlbumPhotoIds)) state.deletedAlbumPhotoIds = [];
  state.deletedAlbumPhotoIds = [...new Set(state.deletedAlbumPhotoIds.filter((id: any) => typeof id === "string" && id))].slice(-1000);
  return state.deletedAlbumPhotoIds as string[];
}
function mergeAlbumFromClient(incoming: any) {
  const deleted = new Set(ensureDeletedAlbumPhotoIds());
  const current = Array.isArray(state.album) ? state.album : [];
  const byId = new Map(current.filter((photo: any) => photo?.id && !deleted.has(photo.id)).map((photo: any) => [photo.id, photo]));
  const seen = new Set<string>();
  const merged: any[] = [];
  for (const photo of Array.isArray(incoming) ? incoming : []) {
    const id = String(photo?.id || "");
    if (!/^[a-zA-Z0-9]+\.(jpg|png|webp|mp4|mov|m4v|webm)$/.test(id) || deleted.has(id) || seen.has(id)) continue;
    seen.add(id);
    const existing = byId.get(id);
    if (existing) {
      // Foto já guardada é autoritativa no servidor: aparelho antigo não
      // desfaz legenda editada nem troca data/autor ao salvar outro estado.
      merged.push(existing);
    } else {
      const isVideo = /\.(mp4|mov|m4v|webm)$/.test(id);
      merged.push({
        id,
        kind: isVideo ? "video" : "photo",
        posterId: isVideo && /^[a-zA-Z0-9]+\.(jpg|png|webp)$/.test(String(photo?.posterId || "")) ? String(photo.posterId) : "",
        duration: isVideo ? Math.max(0, Math.min(86400, Number(photo?.duration) || 0)) : 0,
        caption: String(photo?.caption || "").trim().slice(0, 200),
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(photo?.date || "")) ? String(photo.date) : "",
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(photo?.time || "")) ? String(photo.time) : "",
        location: String(photo?.location || "").trim().slice(0, 120),
        from: PROFILES.includes(photo?.from) ? photo.from : "felipe",
      });
    }
  }
  // Se um aparelho antigo salvar sem conhecer uma foto nova, ela não some.
  for (const photo of current) {
    if (photo?.id && !deleted.has(photo.id) && !seen.has(photo.id)) merged.push(photo);
  }
  return merged;
}
function publicState(me: Profile) {
  const clean = structuredClone(state);
  const deleted = new Set(ensureDeletedAlbumPhotoIds());
  if (Array.isArray(clean.album)) clean.album = clean.album.filter((photo: any) => !deleted.has(photo?.id));
  delete clean.deletedAlbumPhotoIds;
  clean.cinemaNights = ensureCinema().map((night: any) => publicCinemaNight(night, me));
  clean.customDates = structuredClone(ensureCustomDates());
  return clean;
}
function cleanCinemaItems(value: any) {
  if (!Array.isArray(value)) return null;
  const items = value.slice(0, 20).map((item: any) => {
    const name = String(item?.name ?? item ?? "").trim().slice(0, 80);
    const note = String(item?.note || "").trim().slice(0, 120);
    const rawPrice = Number(String(item?.price ?? "").replace(",", "."));
    const price = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.min(100000, Math.round(rawPrice * 100) / 100) : null;
    return name ? { name, note, price } : null;
  }).filter(Boolean);
  return items;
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

      if (path === "/api/state" && req.method === "GET") return json({ me, state: publicState(me) });
      if (path === "/api/state" && req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Dados inválidos." }, 400);
        // O casal compartilha o mesmo estado; configurações só pelo painel do Felipe.
        const { settings, cinemaNights: _cinemaIgnorado, customDates: _encontrosIgnorados, customDatesSeeded: _encontrosSeedIgnorado, deletedAlbumPhotoIds: _fotosApagadasIgnoradas, ...rest } = body;
        const cinemaNights = ensureCinema();
        const customDates = ensureCustomDates();
        const customDatesSeeded = state.customDatesSeeded;
        const deletedAlbumPhotoIds = ensureDeletedAlbumPhotoIds();
        if (Array.isArray(rest.album)) rest.album = mergeAlbumFromClient(rest.album);
        state = { ...state, ...rest, cinemaNights, customDates, customDatesSeeded, deletedAlbumPhotoIds };
        if (settings && me === "felipe") state.settings = { ...state.settings, ...settings };
        saveState();
        return json({ ok: true, state: publicState(me) });
      }

      if (path === "/api/custom-missions" || path.startsWith("/api/custom-missions/")) {
        if (me !== "felipe") return json({ error: "Só o Felipe adiciona missões pelo painel." }, 403);
        if (!Array.isArray(state.customMissions)) state.customMissions = [];
        if (!state.customMissionDone || typeof state.customMissionDone !== "object") state.customMissionDone = {};
        const cleanMission = (body: any) => {
          const title = String(body?.title || "").trim().slice(0, 80);
          const desc = String(body?.desc || "").trim().slice(0, 240);
          const emoji = String(body?.emoji || "💌").trim().slice(0, 8) || "💌";
          const target = ["ambos", "felipe", "joice"].includes(body?.target) ? body.target : "ambos";
          const hearts = Math.max(1, Math.min(100, Math.round(Number(body?.hearts) || 10)));
          if (!title) return null;
          return { title, desc, emoji, target, hearts };
        };
        if (path === "/api/custom-missions" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanMission(body);
          if (!clean) return json({ error: "Dê um título para a missão." }, 400);
          const mission = { id: Date.now().toString(36) + randomBytes(4).toString("hex"), ...clean, createdBy: me, createdAt: new Date().toISOString() };
          state.customMissions.unshift(mission);
          saveState();
          return json({ ok: true, mission, state: publicState(me) });
        }
        const id = decodeURIComponent(path.slice("/api/custom-missions/".length));
        const idx = state.customMissions.findIndex((m: any) => m.id === id);
        if (idx < 0) return json({ error: "Missão não encontrada." }, 404);
        if (req.method === "PUT") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanMission(body);
          if (!clean) return json({ error: "Dê um título para a missão." }, 400);
          state.customMissions[idx] = { ...state.customMissions[idx], ...clean, updatedAt: new Date().toISOString() };
          saveState();
          return json({ ok: true, mission: state.customMissions[idx], state: publicState(me) });
        }
        if (req.method === "DELETE") {
          state.customMissions.splice(idx, 1);
          delete state.customMissionDone[id];
          saveState();
          return json({ ok: true, state: publicState(me) });
        }
        return json({ error: "Método não permitido." }, 405);
      }
      if (path === "/api/custom-dates" || path.startsWith("/api/custom-dates/")) {
        const dates = ensureCustomDates();
        if (path === "/api/custom-dates" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanCustomDate(body);
          if (!clean) return json({ error: "Dê um título para o encontro." }, 400);
          const date = { id: Date.now().toString(36) + randomBytes(4).toString("hex"), ...clean, createdBy: me, createdAt: new Date().toISOString(), votes: [me] };
          dates.unshift(date);
          saveState();
          return json({ ok: true, date, state: publicState(me) });
        }
        const parts = path.split("/").filter(Boolean);
        const id = decodeURIComponent(parts[2] || "");
        const action = parts[3] || "";
        const idx = dates.findIndex((d: any) => d.id === id);
        if (idx < 0) return json({ error: "Encontro não encontrado." }, 404);
        const item = dates[idx];
        if (!Array.isArray(item.votes)) item.votes = [];
        if (action === "vote" && req.method === "POST") {
          item.votes = item.votes.includes(me) ? item.votes.filter((v: string) => v !== me) : [...item.votes, me];
          item.updatedAt = new Date().toISOString();
          saveState();
          return json({ ok: true, date: item, state: publicState(me) });
        }
        if (item.createdBy !== me) return json({ error: "Só quem criou pode editar ou excluir este encontro." }, 403);
        if (!action && req.method === "PUT") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanCustomDate(body);
          if (!clean) return json({ error: "Dê um título para o encontro." }, 400);
          dates[idx] = { ...item, ...clean, updatedAt: new Date().toISOString() };
          saveState();
          return json({ ok: true, date: dates[idx], state: publicState(me) });
        }
        if (!action && req.method === "DELETE") {
          dates.splice(idx, 1);
          saveState();
          return json({ ok: true, state: publicState(me) });
        }
        return json({ error: "Método não permitido." }, 405);
      }
      if (path === "/api/cinema" || path.startsWith("/api/cinema/")) {
        const nights = ensureCinema();
        if (path === "/api/cinema" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const film = String(body.film || "").trim().slice(0, 120);
          const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || "")) ? String(body.date) : "";
          const rawBudget = Number(String(body.budget ?? "").replace(",", "."));
          const budget = Number.isFinite(rawBudget) && rawBudget >= 0 ? Math.min(100000, Math.round(rawBudget * 100) / 100) : 0;
          if (!film) return json({ error: "Escolham o filme primeiro." }, 400);
          const night = {
            id: Date.now().toString(36) + randomBytes(4).toString("hex"),
            film, date, budget,
            createdBy: me, createdAt: new Date().toISOString(),
            lists: { felipe: [], joice: [] },
            ready: { felipe: false, joice: false },
            revealedAt: "", completedAt: "", cancelledAt: "",
            ratings: {}, ratingNotes: {},
          };
          nights.unshift(night);
          saveState();
          return json({ ok: true, night: publicCinemaNight(night, me), state: publicState(me) });
        }
        const parts = path.split("/").filter(Boolean); // api, cinema, id, action?
        const id = decodeURIComponent(parts[2] || "");
        const action = parts[3] || "";
        const idx = nights.findIndex((n: any) => n.id === id);
        if (idx < 0) return json({ error: "Encontro não encontrado." }, 404);
        const night = nights[idx];
        night.lists = night.lists || { felipe: [], joice: [] };
        night.ready = night.ready || { felipe: false, joice: false };
        night.ratings = night.ratings || {};
        night.ratingNotes = night.ratingNotes || {};
        if (action === "list" && req.method === "PUT") {
          if (night.revealedAt || night.completedAt || night.cancelledAt) return json({ error: "Este encontro já foi revelado e a lista não muda mais." }, 409);
          const body = await req.json().catch(() => ({}));
          const items = cleanCinemaItems(body.items);
          if (!items) return json({ error: "Lista inválida." }, 400);
          night.lists[me] = items;
          night.ready[me] = false;
          night.updatedAt = new Date().toISOString();
          saveState();
          return json({ ok: true, night: publicCinemaNight(night, me), state: publicState(me) });
        }
        if (action === "ready" && req.method === "POST") {
          if (night.revealedAt || night.completedAt || night.cancelledAt) return json({ error: "Este encontro já foi revelado." }, 409);
          const body = await req.json().catch(() => ({}));
          const ready = body.ready !== false;
          if (ready && !(night.lists[me] || []).length) return json({ error: "Monte sua lista secreta antes de marcar que terminou." }, 400);
          night.ready[me] = ready;
          night.updatedAt = new Date().toISOString();
          saveState();
          return json({ ok: true, night: publicCinemaNight(night, me), state: publicState(me) });
        }
        if (action === "reveal" && req.method === "POST") {
          if (night.cancelledAt) return json({ error: "Este encontro foi cancelado." }, 409);
          if (!night.ready.felipe || !night.ready.joice) return json({ error: "Os dois precisam marcar que terminaram de comprar." }, 409);
          if (!night.revealedAt) night.revealedAt = new Date().toISOString();
          saveState();
          return json({ ok: true, night: publicCinemaNight(night, me), state: publicState(me) });
        }
        if (action === "complete" && req.method === "POST") {
          if (!night.revealedAt) return json({ error: "Revelem as surpresas antes de avaliar a noite." }, 409);
          const body = await req.json().catch(() => ({}));
          const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 0)));
          if (!rating) return json({ error: "Escolha de 1 a 5 corações." }, 400);
          night.ratings[me] = rating;
          night.ratingNotes[me] = String(body.note || "").trim().slice(0, 300);
          if (night.ratings.felipe && night.ratings.joice && !night.completedAt) night.completedAt = new Date().toISOString();
          saveState();
          return json({ ok: true, night: publicCinemaNight(night, me), state: publicState(me) });
        }
        if (!action && req.method === "DELETE") {
          if (night.revealedAt || night.completedAt) return json({ error: "Encontro revelado fica guardado no histórico." }, 409);
          if (night.createdBy !== me && me !== "felipe") return json({ error: "Só quem criou pode cancelar este encontro." }, 403);
          nights.splice(idx, 1);
          saveState();
          return json({ ok: true, state: publicState(me) });
        }
        return json({ error: "Método não permitido." }, 405);
      }
      if (path === "/api/reverse-geocode" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const lat = Number(body.lat), lon = Number(body.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          return json({ error: "Localização inválida." }, 400);
        }
        try {
          // Coordenada é usada só nesta consulta e não é salva nem registrada.
          // A resposta guarda apenas bairro/cidade, nunca endereço exato.
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1&accept-language=pt-BR`;
          const resp = await fetch(url, { headers: { "User-Agent": "NossoCantinho/1.0 (tirofacil.com.br)", "Accept-Language": "pt-BR" }, signal: AbortSignal.timeout(6000) });
          if (!resp.ok) return json({ ok: true, location: "" });
          const data: any = await resp.json().catch(() => ({}));
          const a = data.address || {};
          const bairro = a.suburb || a.neighbourhood || a.quarter || a.city_district || "";
          const cidade = a.city || a.town || a.village || a.municipality || a.county || "";
          const uf = String(a["ISO3166-2-lvl4"] || "").replace(/^BR-/, "");
          const estado = uf && uf.length === 2 ? uf : (a.state || "");
          const location = [bairro, cidade].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(", ") + (estado && cidade ? ` - ${estado}` : "");
          return json({ ok: true, location: location.slice(0, 120) });
        } catch {
          return json({ ok: true, location: "" });
        }
      }
      if (path.startsWith("/api/album/") && (req.method === "PATCH" || req.method === "PUT")) {
        const id = decodeURIComponent(path.slice("/api/album/".length));
        if (!/^[a-zA-Z0-9]+\.(jpg|png|webp|mp4|mov|m4v|webm)$/.test(id)) return json({ error: "Foto ou vídeo inválido." }, 400);
        if (!Array.isArray(state.album)) state.album = [];
        const photo = state.album.find((item: any) => item?.id === id);
        if (!photo || ensureDeletedAlbumPhotoIds().includes(id)) return json({ error: "Foto não encontrada no álbum." }, 404);
        const body = await req.json().catch(() => null);
        if (!body || typeof body.caption !== "string") return json({ error: "Escreva a descrição da foto." }, 400);
        // O álbum é do casal: Felipe e Joice, já autenticados, podem editar.
        // Descrição, data, hora e localização são editáveis; arquivo, autor
        // e jogo da memória ficam iguais. GPS exato nunca é guardado.
        photo.caption = body.caption.trim().slice(0, 200);
        if (typeof body.date === "string") photo.date = /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : "";
        if (typeof body.time === "string") photo.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(body.time) ? body.time : "";
        if (typeof body.location === "string") photo.location = body.location.trim().slice(0, 120);
        photo.captionUpdatedAt = new Date().toISOString();
        photo.captionUpdatedBy = me;
        saveState();
        return json({ ok: true, photo: structuredClone(photo), state: publicState(me) });
      }
      if (path.startsWith("/api/album/") && req.method === "DELETE") {
        const id = decodeURIComponent(path.slice("/api/album/".length));
        if (!/^[a-zA-Z0-9]+\.(jpg|png|webp|mp4|mov|m4v|webm)$/.test(id)) return json({ error: "Foto ou vídeo inválido." }, 400);
        if (!Array.isArray(state.album)) state.album = [];
        const idx = state.album.findIndex((photo: any) => photo?.id === id);
        if (idx < 0) return json({ error: "Foto não encontrada no álbum." }, 404);
        // O álbum é do casal: Felipe e Joice, já autenticados, podem apagar.
        const removedItem = state.album[idx];
        state.album = state.album.filter((photo: any) => photo?.id !== id);
        const deletedAlbumPhotoIds = ensureDeletedAlbumPhotoIds();
        if (!deletedAlbumPhotoIds.includes(id)) deletedAlbumPhotoIds.push(id);
        state.deletedAlbumPhotoIds = deletedAlbumPhotoIds.slice(-1000);
        const removed = removedItem;
        const stillUsed = state.settings?.couplePhoto === id;
        if (!stillUsed) {
          try { unlinkSync(join(PHOTO_DIR, id)); } catch {}
        }
        if (removed?.posterId && state.settings?.couplePhoto !== removed.posterId) {
          try { unlinkSync(join(PHOTO_DIR, removed.posterId)); } catch {}
        }
        saveState();
        return json({ ok: true, state: publicState(me) });
      }
      if (path === "/api/video" && req.method === "POST") {
        const type = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
        const extByType: Record<string,string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/x-m4v": "m4v", "video/webm": "webm" };
        const ext = extByType[type];
        if (!ext) return json({ error: "Formato de vídeo não aceito. Use MP4, MOV, M4V ou WEBM." }, 400);
        const declared = Number(req.headers.get("content-length") || 0);
        const MAX_VIDEO = 50 * 1024 * 1024;
        if (declared > MAX_VIDEO) return json({ error: "Vídeo muito grande. O limite é 50 MB." }, 413);
        const buf = Buffer.from(await req.arrayBuffer());
        if (!buf.length) return json({ error: "Vídeo vazio." }, 400);
        if (buf.length > MAX_VIDEO) return json({ error: "Vídeo muito grande. O limite é 50 MB." }, 413);
        const id = Date.now().toString(36) + randomBytes(4).toString("hex") + "." + ext;
        writeFileSync(join(PHOTO_DIR, id), buf);
        return json({ ok: true, id });
      }
      if (path.startsWith("/api/video/") && req.method === "GET") {
        const id = path.slice("/api/video/".length).replace(/[^a-zA-Z0-9.]/g, "");
        if (!/^[a-zA-Z0-9]+\.(mp4|mov|m4v|webm)$/.test(id)) return json({ error: "Vídeo inválido." }, 400);
        const file = join(PHOTO_DIR, id);
        if (!existsSync(file)) return json({ error: "Vídeo não encontrado." }, 404);
        const size = statSync(file).size;
        const type = id.endsWith(".mov") ? "video/quicktime" : id.endsWith(".webm") ? "video/webm" : id.endsWith(".m4v") ? "video/x-m4v" : "video/mp4";
        const range = req.headers.get("range") || "";
        const m = range.match(/^bytes=(\d*)-(\d*)$/);
        if (m) {
          let start = m[1] ? Number(m[1]) : 0;
          let end = m[2] ? Number(m[2]) : size - 1;
          if (!m[1] && m[2]) { start = Math.max(0, size - Number(m[2])); end = size - 1; }
          if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
            return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
          }
          end = Math.min(end, size - 1);
          const chunk = readFileSync(file).subarray(start, end + 1);
          return new Response(chunk, { status: 206, headers: {
            "Content-Type": type, "Content-Length": String(chunk.length),
            "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes",
            "Cache-Control": "private, max-age=3600",
          }});
        }
        return new Response(readFileSync(file), { headers: {
          "Content-Type": type, "Content-Length": String(size), "Accept-Ranges": "bytes",
          "Cache-Control": "private, max-age=3600",
        }});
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
