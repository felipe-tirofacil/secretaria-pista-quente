// Nosso Cantinho — aplicativo privado do Felipe e da Joice.
// Servidor Bun sem dependências. Estado e fotos em DATA_DIR.
import { createCipheriv, createECDH, createPrivateKey, createHash, createHmac, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, scryptSync, sign as cryptoSign, timingSafeEqual, verify as cryptoVerify } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, statSync, createReadStream, createWriteStream, readdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || join(import.meta.dir, "data");
const PHOTO_DIR = join(DATA_DIR, "photos");
const STATE_FILE = join(DATA_DIR, "state.json");
const AUTH_FILE = join(DATA_DIR, "auth.json");
const SECRET = process.env.SESSION_SECRET || "nosso-cantinho-segredo-local";
const INDEX_FILE = join(import.meta.dir, "public", "index.html");
const VERSION = "nosso-cantinho-notificacoes-desativar-20261230";

const UPLOAD_DIR = join(DATA_DIR, "video-uploads");
const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const VIDEO_CHUNK_BYTES = 4 * 1024 * 1024;
mkdirSync(PHOTO_DIR, { recursive: true });
mkdirSync(UPLOAD_DIR, { recursive: true });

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

function loadAuth(): any {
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
function saveAuth() {
  const tmp = AUTH_FILE + ".tmp";
  writeFileSync(tmp, JSON.stringify(auth));
  renameSync(tmp, AUTH_FILE);
}
function ensureSecurity(profile: Profile) {
  if (!auth.security || typeof auth.security !== "object") auth.security = {};
  if (!auth.security[profile] || typeof auth.security[profile] !== "object") auth.security[profile] = { devices: {} };
  if (!auth.security[profile].devices || typeof auth.security[profile].devices !== "object") auth.security[profile].devices = {};
  return auth.security[profile];
}
function validDeviceId(value: any) {
  const id = String(value || "");
  return /^[a-zA-Z0-9-]{16,80}$/.test(id) ? id : "";
}
function securityDevice(profile: Profile, deviceId: string, create = false) {
  const sec = ensureSecurity(profile);
  if (!sec.devices[deviceId] && create) sec.devices[deviceId] = { enabled: false, pin: null, passkeys: [], createdAt: new Date().toISOString() };
  const dev = sec.devices[deviceId];
  if (dev && !Array.isArray(dev.passkeys)) dev.passkeys = [];
  return dev || null;
}
function publicSecurity(profile: Profile, deviceId: string, locked = false) {
  const dev = deviceId ? securityDevice(profile, deviceId) : null;
  return {
    ok: true,
    profile,
    deviceId,
    enabled: Boolean(dev?.enabled),
    hasPin: Boolean(dev?.pin),
    hasPasskey: Boolean(dev?.passkeys?.length),
    passkeyCount: dev?.passkeys?.length || 0,
    locked,
  };
}
const pinAttempts = new Map<string, { count: number; blockedUntil: number }>();
function pinBlocked(key: string) {
  const rec = pinAttempts.get(key);
  return rec && rec.blockedUntil > Date.now() ? Math.ceil((rec.blockedUntil - Date.now()) / 1000) : 0;
}
function pinFailed(key: string) {
  const rec = pinAttempts.get(key) || { count: 0, blockedUntil: 0 };
  rec.count++;
  if (rec.count >= 5) { rec.blockedUntil = Date.now() + 60_000; rec.count = 0; }
  pinAttempts.set(key, rec);
}
const webauthnChallenges = new Map<string, { challenge: string; exp: number }>();
function makeChallenge(profile: Profile, deviceId: string, kind: string) {
  const challenge = randomBytes(32).toString("base64url");
  webauthnChallenges.set(`${profile}:${deviceId}:${kind}`, { challenge, exp: Date.now() + 5 * 60_000 });
  return challenge;
}
function takeChallenge(profile: Profile, deviceId: string, kind: string, supplied: string) {
  const key = `${profile}:${deviceId}:${kind}`;
  const rec = webauthnChallenges.get(key);
  webauthnChallenges.delete(key);
  return Boolean(rec && rec.exp > Date.now() && rec.challenge === supplied);
}
function b64urlToBuffer(value: any) {
  return Buffer.from(String(value || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
function decodeCbor(buf: Buffer, offset = 0): [any, number] {
  if (offset >= buf.length) throw new Error("CBOR incompleto");
  const first = buf[offset++];
  const major = first >> 5;
  let info = first & 31;
  let length: number;
  if (info < 24) length = info;
  else if (info === 24) length = buf[offset++];
  else if (info === 25) { length = buf.readUInt16BE(offset); offset += 2; }
  else if (info === 26) { length = buf.readUInt32BE(offset); offset += 4; }
  else if (info === 27) { const big = buf.readBigUInt64BE(offset); offset += 8; if (big > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("CBOR grande demais"); length = Number(big); }
  else throw new Error("CBOR não suportado");
  if (major === 0) return [length, offset];
  if (major === 1) return [-1 - length, offset];
  if (major === 2) { const end = offset + length; if (end > buf.length) throw new Error("CBOR incompleto"); return [buf.subarray(offset, end), end]; }
  if (major === 3) { const end = offset + length; if (end > buf.length) throw new Error("CBOR incompleto"); return [buf.subarray(offset, end).toString("utf8"), end]; }
  if (major === 4) { const arr: any[] = []; for (let i = 0; i < length; i++) { const [v, next] = decodeCbor(buf, offset); arr.push(v); offset = next; } return [arr, offset]; }
  if (major === 5) { const map = new Map<any, any>(); for (let i = 0; i < length; i++) { const [k, n1] = decodeCbor(buf, offset); const [v, n2] = decodeCbor(buf, n1); map.set(k, v); offset = n2; } return [map, offset]; }
  if (major === 7) {
    if (info === 20) return [false, offset];
    if (info === 21) return [true, offset];
    if (info === 22 || info === 23) return [null, offset];
  }
  throw new Error("CBOR não suportado");
}
function requestHost(req: Request) {
  return (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).split(",")[0].trim();
}
function verifyClientData(req: Request, raw: Buffer, expectedType: string, expectedChallenge: string) {
  const data = JSON.parse(raw.toString("utf8"));
  if (data.type !== expectedType || data.challenge !== expectedChallenge) return false;
  try { return new URL(data.origin).host === requestHost(req); } catch { return false; }
}
function parseAuthData(authData: Buffer) {
  if (authData.length < 37) throw new Error("Dados do autenticador inválidos");
  return {
    rpIdHash: authData.subarray(0, 32),
    flags: authData[32],
    signCount: authData.readUInt32BE(33),
    rest: authData.subarray(37),
  };
}
function verifyAuthDataBase(req: Request, authData: Buffer) {
  const parsed = parseAuthData(authData);
  const host = requestHost(req).split(":")[0];
  const expected = createHash("sha256").update(host).digest();
  if (!timingSafeEqual(parsed.rpIdHash, expected)) throw new Error("Origem da chave não confere");
  // UP (presença) + UV (Face ID/biometria/PIN do aparelho) obrigatórios.
  if ((parsed.flags & 0x01) === 0 || (parsed.flags & 0x04) === 0) throw new Error("Use Face ID ou a biometria do aparelho para continuar");
  return parsed;
}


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
  albumSeen: { felipe: [] as string[], joice: [] as string[] },
  albumSeenReady: false,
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
  countdownEvents: [] as any[],
  countdownSeeded: false,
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
ensureAlbumSeen();
saveState();


// Selo NOVO do álbum: visto por perfil, guardado no servidor.
// Na estreia, tudo que já estava no álbum conta como visto pelos dois,
// para só o que for postado daqui em diante nascer com selo para o outro.
function ensureAlbumSeen() {
  if (!state.albumSeen || typeof state.albumSeen !== "object") state.albumSeen = { felipe: [], joice: [] };
  for (const profile of ["felipe", "joice"] as Profile[]) {
    if (!Array.isArray(state.albumSeen[profile])) state.albumSeen[profile] = [];
    state.albumSeen[profile] = [...new Set(state.albumSeen[profile].filter((id: any) => typeof id === "string" && id))].slice(-2000);
  }
  if (!state.albumSeenReady) {
    const ids = (Array.isArray(state.album) ? state.album : []).map((a: any) => a?.id).filter((id: any) => typeof id === "string" && id);
    state.albumSeen.felipe = [...new Set([...state.albumSeen.felipe, ...ids])];
    state.albumSeen.joice = [...new Set([...state.albumSeen.joice, ...ids])];
    state.albumSeenReady = true;
  }
  return state.albumSeen;
}
function markAlbumSeen(profile: Profile, id: string) {
  const seen = ensureAlbumSeen();
  if (id && !seen[profile].includes(id)) seen[profile] = [...seen[profile], id].slice(-2000);
}
function albumDeepLink(id: string) { return "/?album=" + encodeURIComponent(id); }

// Notificações Web Push (recadinhos e fotos novas), sem dependências.
// Chaves VAPID e inscrições ficam só no servidor, em DATA_DIR/push.json.
const PUSH_FILE = join(DATA_DIR, "push.json");
function loadPush(): any {
  if (existsSync(PUSH_FILE)) { try { const p=JSON.parse(readFileSync(PUSH_FILE,"utf8")); if(p?.vapid?.publicKey&&p?.vapid?.privateJwk) return p; } catch {} }
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pubJwk:any = publicKey.export({ format:"jwk" });
  const raw = Buffer.concat([Buffer.from([4]), b64urlToBuffer(pubJwk.x), b64urlToBuffer(pubJwk.y)]);
  const p:any = { vapid:{ publicKey:raw.toString("base64url"), privateJwk:privateKey.export({format:"jwk"}) }, subscriptions:{ felipe:[], joice:[] } };
  writeFileSync(PUSH_FILE, JSON.stringify(p)); return p;
}
let pushData = loadPush();
function savePush(){ const tmp=PUSH_FILE+".tmp"; writeFileSync(tmp,JSON.stringify(pushData)); renameSync(tmp,PUSH_FILE); }
function hkdfExpand(prk:Buffer, info:Buffer, len:number){
  const out:Buffer[]=[]; let prev=Buffer.alloc(0);
  for(let i=1; Buffer.concat(out).length<len; i++){ prev=createHmac("sha256",prk).update(Buffer.concat([prev,info,Buffer.from([i])])).digest(); out.push(prev); }
  return Buffer.concat(out).subarray(0,len);
}
function encryptPush(sub:any, payload:string){
  const uaPublic=b64urlToBuffer(sub.keys.p256dh), auth=b64urlToBuffer(sub.keys.auth);
  const ecdh=createECDH("prime256v1"); const asPublic=ecdh.generateKeys();
  const secret=ecdh.computeSecret(uaPublic);
  const prkKey=createHmac("sha256",auth).update(secret).digest();
  const ikm=hkdfExpand(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"),uaPublic,asPublic]),32);
  const salt=randomBytes(16);
  const prk=createHmac("sha256",salt).update(ikm).digest();
  const cek=hkdfExpand(prk,Buffer.from("Content-Encoding: aes128gcm\0"),16);
  const nonce=hkdfExpand(prk,Buffer.from("Content-Encoding: nonce\0"),12);
  const cipher=createCipheriv("aes-128-gcm",cek,nonce);
  const encrypted=Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload),Buffer.from([2])])),cipher.final(),cipher.getAuthTag()]);
  const rs=Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt,rs,Buffer.from([asPublic.length]),asPublic,encrypted]);
}
function vapidAuth(endpoint:string){
  const aud=new URL(endpoint).origin;
  const header=Buffer.from(JSON.stringify({typ:"JWT",alg:"ES256"})).toString("base64url");
  const body=Buffer.from(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:"mailto:suporte@tirofacil.com.br"})).toString("base64url");
  const unsigned=header+"."+body;
  const sig=cryptoSign("sha256",Buffer.from(unsigned),{key:createPrivateKey({key:pushData.vapid.privateJwk,format:"jwk"}),dsaEncoding:"ieee-p1363"});
  return `vapid t=${unsigned}.${sig.toString("base64url")}, k=${pushData.vapid.publicKey}`;
}
async function notifyProfile(profile:Profile,title:string,body:string,url="/",tag="nosso-cantinho"){
  const subs=Array.isArray(pushData.subscriptions?.[profile])?pushData.subscriptions[profile]:[];
  if(!subs.length) return;
  const payload=JSON.stringify({title,body,url,tag,icon:"/icon-192.png",badge:"/favicon-32.png"});
  let changed=false;
  await Promise.all(subs.map(async(sub:any)=>{
    try{
      const resp=await fetch(sub.endpoint,{method:"POST",headers:{Authorization:vapidAuth(sub.endpoint),"Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream",TTL:"86400",Urgency:"high"},body:encryptPush(sub,payload),signal:AbortSignal.timeout(10000)});
      if(resp.status===404||resp.status===410){ sub.dead=true; changed=true; }
      else if(!resp.ok) console.warn(`[push] ${profile} status=${resp.status}`);
    }catch(e){ console.warn(`[push] ${profile} falhou`,String(e).slice(0,160)); }
  }));
  if(changed){ pushData.subscriptions[profile]=subs.filter((x:any)=>!x.dead); savePush(); }
}
function notifyOther(from:Profile,title:string,body:string,url="/",tag="nosso-cantinho"){
  const other:Profile=from==="felipe"?"joice":"felipe";
  void notifyProfile(other,title,body,url,tag);
}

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
function ensureCountdownEvents() {
  if (!Array.isArray(state.countdownEvents)) state.countdownEvents = [];
  if (!state.countdownSeeded) {
    const special = state.settings?.nextSpecial;
    if (special && /^\d{4}-\d{2}-\d{2}$/.test(String(special.date || ""))) {
      const exists = state.countdownEvents.some((e: any) => e?.date === special.date && String(e?.title || "").trim().toLowerCase() === String(special.label || "Data especial").trim().toLowerCase());
      if (!exists) {
        state.countdownEvents.push({
          id: "data-especial-anterior",
          emoji: "💖",
          title: String(special.label || "Data especial").trim().slice(0, 80) || "Data especial",
          date: String(special.date),
          time: "",
          createdBy: "felipe",
          createdAt: new Date().toISOString(),
        });
      }
    }
    state.countdownSeeded = true;
    saveState();
  }
  return state.countdownEvents;
}
function cleanCountdownEvent(body: any) {
  const title = String(body?.title || "").trim().slice(0, 80);
  const emoji = String(body?.emoji || "⏳").trim().slice(0, 8) || "⏳";
  const date = String(body?.date || "");
  const time = String(body?.time || "");
  if (!title) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(date + "T12:00:00Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  return { title, emoji, date, time };
}

// Upload de vídeo em partes: vídeo de iPhone passa fácil de 50 MB, então
// o arquivo sobe em pedaços pequenos, com retomada, e só depois é
// conferido/convertido no servidor. Nome, legenda e localização nunca
// entram nos registros de diagnóstico.
function videoExtension(type: any, name: any) {
  const byType: Record<string,string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/x-m4v": "m4v", "video/webm": "webm" };
  const cleanType = String(type || "").split(";")[0].trim().toLowerCase();
  if (byType[cleanType]) return byType[cleanType];
  const m = String(name || "").toLowerCase().match(/\.(mp4|mov|m4v|webm)$/);
  return m ? m[1] : "";
}
function validUploadId(value: any) {
  const id = String(value || "");
  return /^[a-zA-Z0-9-]{16,80}$/.test(id) ? id : "";
}
function uploadDir(id: string) { return join(UPLOAD_DIR, id); }
function loadUpload(id: string) {
  try { return JSON.parse(readFileSync(join(uploadDir(id), "meta.json"), "utf8")); } catch { return null; }
}
function saveUpload(meta: any) {
  mkdirSync(uploadDir(meta.id), { recursive: true });
  const tmp = join(uploadDir(meta.id), "meta.json.tmp");
  writeFileSync(tmp, JSON.stringify(meta));
  renameSync(tmp, join(uploadDir(meta.id), "meta.json"));
}
function receivedChunks(meta: any) {
  const got: number[] = [];
  for (let i = 0; i < meta.totalChunks; i++) {
    const file = join(uploadDir(meta.id), `chunk-${i}`);
    if (existsSync(file) && statSync(file).size > 0) got.push(i);
  }
  return got;
}
function cleanAlbumMetadata(body: any) {
  return {
    metadataManual: { date: Boolean(body?.metadataManual?.date), time: Boolean(body?.metadataManual?.time), location: Boolean(body?.metadataManual?.location) },
    caption: String(body?.caption || "").trim().slice(0, 200),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(body?.date || "")) ? String(body.date) : "",
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(body?.time || "")) ? String(body.time) : "",
    location: String(body?.location || "").trim().slice(0, 120),
  };
}
function runTool(command: string, args: string[], timeoutMs: number) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    const timer = setTimeout(() => { child.kill("SIGKILL"); reject(new Error(`${command} demorou demais`)); }, timeoutMs);
    child.stdout.on("data", d => { stdout = (stdout + d.toString()).slice(-2_000_000); });
    child.stderr.on("data", d => { stderr = (stderr + d.toString()).slice(-20_000); });
    child.on("error", err => { clearTimeout(timer); reject(err); });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${command} falhou (${code}): ${stderr.slice(-1200)}`));
    });
  });
}
async function probeVideo(file: string) {
  const { stdout } = await runTool("ffprobe", ["-v", "error", "-show_entries", "format=duration,size,format_name", "-show_entries", "stream=codec_type,codec_name,width,height,pix_fmt", "-of", "json", file], 60_000);
  const data = JSON.parse(stdout || "{}");
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const video = streams.find((x: any) => x.codec_type === "video") || {};
  const audio = streams.find((x: any) => x.codec_type === "audio") || null;
  return {
    duration: Math.max(0, Number(data.format?.duration) || 0),
    size: Number(data.format?.size) || statSync(file).size,
    codec: String(video.codec_name || ""),
    audioCodec: audio ? String(audio.codec_name || "") : "",
    width: Number(video.width) || 0,
    height: Number(video.height) || 0,
    pixFmt: String(video.pix_fmt || ""),
  };
}
async function makeServerPoster(source: string, duration: number) {
  const posterId = Date.now().toString(36) + randomBytes(4).toString("hex") + ".jpg";
  const posterFile = join(PHOTO_DIR, posterId);
  const at = Math.max(0, Math.min(1, duration / 2 || 0));
  try {
    await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(at), "-i", source, "-frames:v", "1", "-vf", "scale='min(640,iw)':-2", "-q:v", "4", posterFile], 120_000);
    if (existsSync(posterFile) && statSync(posterFile).size > 0) return posterId;
  } catch (err) {
    console.error("[video] capa não gerada", err instanceof Error ? err.message.slice(0, 300) : "erro");
  }
  try { unlinkSync(posterFile); } catch {}
  return "";
}
async function processVideoFile(source: string, ext: string) {
  const info = await probeVideo(source);
  if (!info.codec) throw new Error("Não reconheci imagem neste vídeo. Escolha o vídeo original da galeria e tente de novo.");
  const needsConversion = ext !== "mp4" || info.codec !== "h264" || (info.audioCodec && info.audioCodec !== "aac") ||
    Math.max(info.width, info.height) > 1920 || info.size > 80 * 1024 * 1024 || (info.pixFmt && info.pixFmt !== "yuv420p");
  let finalFile = source;
  let finalExt = ext;
  let converted = false;
  if (needsConversion) {
    const output = source + ".convertido.mp4";
    const timeout = Math.max(180_000, Math.min(30 * 60_000, Math.round((info.duration || 60) * 20_000)));
    console.info(`[video] convertendo ext=${ext} codec=${info.codec} tamanho=${Math.round(info.size / 1048576)}MB duracao=${Math.round(info.duration)}s`);
    await runTool("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y", "-i", source,
      "-map", "0:v:0", "-map", "0:a?", "-vf", "scale=w='if(gt(iw,ih),min(1920,iw),-2)':h='if(gt(iw,ih),-2,min(1920,ih))',fps=30",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-maxrate", "8M", "-bufsize", "16M",
      "-map_metadata", "0", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output,
    ], timeout);
    if (!existsSync(output) || !statSync(output).size) throw new Error("A conversão do vídeo não terminou. Toque em guardar de novo.");
    finalFile = output;
    finalExt = "mp4";
    converted = true;
  }
  const finalInfo = converted ? await probeVideo(finalFile) : info;
  const id = Date.now().toString(36) + randomBytes(4).toString("hex") + "." + finalExt;
  renameSync(finalFile, join(PHOTO_DIR, id));
  const posterId = await makeServerPoster(join(PHOTO_DIR, id), finalInfo.duration || info.duration);
  console.info(`[video] pronto ext=${finalExt} convertido=${converted ? "sim" : "nao"} tamanho=${Math.round(statSync(join(PHOTO_DIR, id)).size / 1048576)}MB`);
  return { id, posterId, duration: Math.round(finalInfo.duration || info.duration || 0), converted, size: statSync(join(PHOTO_DIR, id)).size };
}
const activeVideoJobs = new Set<string>();
async function finishVideoUpload(meta: any) {
  if (activeVideoJobs.has(meta.id)) return;
  activeVideoJobs.add(meta.id);
  try {
    meta = loadUpload(meta.id) || meta;
    if (meta.status === "done" && meta.itemId) return;
    meta.status = "processing"; meta.error = ""; saveUpload(meta);
    const source = join(uploadDir(meta.id), `original.${meta.ext}`);
    if (!existsSync(source) || statSync(source).size !== meta.size) {
      const tmp = source + ".tmp";
      const out = createWriteStream(tmp);
      for (let i = 0; i < meta.totalChunks; i++) {
        await pipeline(createReadStream(join(uploadDir(meta.id), `chunk-${i}`)), out, { end: false });
      }
      await new Promise<void>((resolve, reject) => { out.end(() => resolve()); out.on("error", reject); });
      if (statSync(tmp).size !== meta.size) throw new Error("O envio chegou incompleto. Toque em guardar de novo para continuar de onde parou.");
      renameSync(tmp, source);
    }
    const processed = await processVideoFile(source, meta.ext);
    if (!Array.isArray(state.album)) state.album = [];
    let item = state.album.find((x: any) => x?.id === processed.id);
    if (!item) {
      item = { id: processed.id, kind: "video", posterId: processed.posterId, duration: processed.duration, ...cleanAlbumMetadata(meta.metadata), from: meta.profile };
      state.album.unshift(item);
      markAlbumSeen(meta.profile, item.id);
      saveState();
      notifyOther(meta.profile,"🎬 Vídeo novo no Nosso Cantinho",`${state.settings?.names?.[meta.profile]||meta.profile} guardou um vídeo novo no álbum. Toque para ver.`,albumDeepLink(item.id),"album-"+item.id);
    }
    meta.status = "done"; meta.itemId = processed.id; meta.posterId = processed.posterId;
    meta.duration = processed.duration; meta.converted = processed.converted; meta.finalSize = processed.size; meta.error = "";
    saveUpload(meta);
    // Partes e original convertido já cumpriram o papel; meta fica para
    // o aparelho confirmar o resultado mesmo se fechar e abrir de novo.
    for (let i = 0; i < meta.totalChunks; i++) { try { unlinkSync(join(uploadDir(meta.id), `chunk-${i}`)); } catch {} }
    try { unlinkSync(source); } catch {}
  } catch (err) {
    const fresh = loadUpload(meta.id) || meta;
    fresh.status = "error";
    fresh.error = err instanceof Error ? err.message.slice(0, 500) : "Não consegui preparar o vídeo.";
    saveUpload(fresh);
    console.error(`[video] falha ext=${meta.ext} tamanho=${Math.round((meta.size || 0) / 1048576)}MB`, fresh.error.slice(0, 300));
  } finally {
    activeVideoJobs.delete(meta.id);
  }
}
function cleanupOldVideoUploads() {
  try {
    for (const name of readdirSync(UPLOAD_DIR)) {
      const meta = loadUpload(name);
      const created = Date.parse(meta?.createdAt || "");
      if (!meta || (Number.isFinite(created) && Date.now() - created > 7 * 24 * 60 * 60_000)) {
        rmSync(uploadDir(name), { recursive: true, force: true });
      }
    }
  } catch {}
}
cleanupOldVideoUploads();

// Reprocessa fotos/videos ja guardados: preenche data/hora/local faltantes
// ou data de upload errada, sem sobrescrever edicao manual. Coordenada
// exata nunca e guardada: so bairro/cidade.
function spParts(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t: string) => p.find(x => x.type === t)?.value || "";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}
function parseMetaDateTime(raw: string) {
  const v = String(raw || "").trim(); if (!v) return null;
  let m = v.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2})/);
  if (m && !/[zZ]|[+\-]\d{2}:?\d{2}$/.test(v)) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
  const d = new Date(v.replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3"));
  return Number.isNaN(d.getTime()) ? null : spParts(d);
}
function parseIso6709(raw: string) {
  const m = String(raw || "").match(/([+\-]\d+(?:\.\d+)?)([+\-]\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lat = Number(m[1]), lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon) ? { lat, lon } : null;
}
function parseExifBuffer(buf: Buffer) {
  const out: any = {};
  const text = buf.toString("latin1");
  const xmpDate = text.match(/(?:DateTimeOriginal|DateCreated|CreateDate)[^0-9]{0,30}(\d{4}[:\-]\d{2}[:\-]\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:[+\-]\d{2}:?\d{2}|Z)?)/);
  if (xmpDate) Object.assign(out, parseMetaDateTime(xmpDate[1]) || {});
  const gpsX = text.match(/GPSLatitude[^0-9\-]{0,20}([\d.]+),([\d.]+)([NS])/i);
  const gpsY = text.match(/GPSLongitude[^0-9\-]{0,20}([\d.]+),([\d.]+)([EW])/i);
  if (gpsX && gpsY) {
    out.lat = (Number(gpsX[1]) + Number(gpsX[2]) / 60) * (gpsX[3].toUpperCase() === "S" ? -1 : 1);
    out.lon = (Number(gpsY[1]) + Number(gpsY[2]) / 60) * (gpsY[3].toUpperCase() === "W" ? -1 : 1);
  }
  const ex = buf.indexOf(Buffer.from("Exif\0\0"));
  const t = ex >= 0 ? ex + 6 : (buf.subarray(0, 2).toString("latin1") === "II" || buf.subarray(0, 2).toString("latin1") === "MM" ? 0 : -1);
  if (t < 0 || t + 8 > buf.length) return out;
  const le = buf.subarray(t, t + 2).toString("latin1") === "II";
  const u16 = (o: number) => o + 2 <= buf.length ? (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o)) : 0;
  const u32 = (o: number) => o + 4 <= buf.length ? (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o)) : 0;
  const sizes: any = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const valOff = (e: number) => { const type = u16(e + 2), count = u32(e + 4); return (sizes[type] || 1) * count <= 4 ? e + 8 : t + u32(e + 8); };
  const ascii = (e: number) => { const o = valOff(e), n = Math.min(u32(e + 4), 64); return o >= 0 && o + n <= buf.length ? buf.subarray(o, o + n).toString("latin1").replace(/\0.*$/, "") : ""; };
  const rationals = (e: number) => { const o = valOff(e), n = Math.min(u32(e + 4), 4), r: number[] = []; for (let i = 0; i < n; i++) { const num = u32(o + i * 8), den = u32(o + i * 8 + 4); r.push(den ? num / den : 0); } return r; };
  const scan = (ifdOff: number, depth: number) => {
    const base = t + ifdOff; if (depth > 3 || base + 2 > buf.length) return;
    const n = Math.min(u16(base), 128);
    let gpsRef = "", gpsLat: number[] = [], gpsLonRef = "", gpsLon: number[] = [];
    for (let i = 0; i < n; i++) {
      const e = base + 2 + i * 12; if (e + 12 > buf.length) break;
      const tag = u16(e);
      if (tag === 0x9003 || tag === 0x9004 || (tag === 0x0132 && !out.date)) Object.assign(out, parseMetaDateTime(ascii(e)) || {});
      else if (tag === 0x8769 || tag === 0x8825) scan(u32(e + 8), depth + 1);
      else if (tag === 1) gpsRef = ascii(e);
      else if (tag === 2) gpsLat = rationals(e);
      else if (tag === 3) gpsLonRef = ascii(e);
      else if (tag === 4) gpsLon = rationals(e);
    }
    if (gpsLat.length >= 2 && gpsLon.length >= 2) {
      out.lat = (gpsLat[0] + gpsLat[1] / 60 + (gpsLat[2] || 0) / 3600) * (gpsRef === "S" ? -1 : 1);
      out.lon = (gpsLon[0] + gpsLon[1] / 60 + (gpsLon[2] || 0) / 3600) * (gpsLonRef === "W" ? -1 : 1);
    }
  };
  scan(u32(t + 4), 0);
  return out;
}
async function extractStoredMetadata(file: string) {
  const out: any = {};
  try {
    const { stdout } = await runTool("ffprobe", ["-v", "error", "-show_entries", "format_tags", "-show_entries", "stream_tags", "-of", "json", file], 60_000);
    const data = JSON.parse(stdout || "{}");
    const tags: any = { ...(data.format?.tags || {}) };
    for (const st of data.streams || []) Object.assign(tags, st.tags || {});
    const lower: any = {}; for (const [k, v] of Object.entries(tags)) lower[k.toLowerCase()] = v;
    const dt = parseMetaDateTime(lower["com.apple.quicktime.creationdate"] || lower.creation_time || lower.date || lower.datetimeoriginal || "");
    if (dt) Object.assign(out, dt);
    const gps = parseIso6709(lower["com.apple.quicktime.location.iso6709"] || lower.location || lower["location-eng"] || "");
    if (gps) Object.assign(out, gps);
  } catch {}
  try {
    const size = statSync(file).size;
    const fd = readFileSync(file);
    const buf = size > 8 * 1024 * 1024 ? Buffer.concat([fd.subarray(0, 4 * 1024 * 1024), fd.subarray(size - 4 * 1024 * 1024)]) : fd;
    const ex = parseExifBuffer(buf);
    if (!out.date && ex.date) { out.date = ex.date; out.time = ex.time; }
    if (out.lat === undefined && ex.lat !== undefined) { out.lat = ex.lat; out.lon = ex.lon; }
    if (!out.date) {
      const m = buf.toString("latin1").match(/(20\d{2})[:\-](\d{2})[:\-](\d{2})[T ](\d{2}):(\d{2})/);
      if (m) { out.date = `${m[1]}-${m[2]}-${m[3]}`; out.time = `${m[4]}:${m[5]}`; }
    }
  } catch {}
  return out;
}
async function reverseGeocodeServer(lat: number, lon: number) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=14&addressdetails=1&accept-language=pt-BR`;
    const resp = await fetch(url, { headers: { "User-Agent": "NossoCantinho/1.0 (tirofacil.com.br)", "Accept-Language": "pt-BR" }, signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return "";
    const data: any = await resp.json().catch(() => ({}));
    const a = data.address || {};
    const bairro = a.suburb || a.neighbourhood || a.quarter || a.city_district || "";
    const cidade = a.city || a.town || a.village || a.municipality || a.county || "";
    const uf = String(a["ISO3166-2-lvl4"] || "").replace(/^BR-/, "");
    const estado = uf && uf.length === 2 ? uf : (a.state || "");
    return ([bairro, cidade].filter(Boolean).filter((v, i, arr) => arr.indexOf(v) === i).join(", ") + (estado && cidade ? ` - ${estado}` : "")).slice(0, 120);
  } catch { return ""; }
}
let albumBackfillRunning = false;
async function backfillAlbumMetadata(force = false) {
  if (albumBackfillRunning) return state.albumMetadataBackfill || null;
  if (!force && state.albumMetadataBackfill?.version === VERSION) return state.albumMetadataBackfill;
  albumBackfillRunning = true;
  const report: any = { version: VERSION, at: new Date().toISOString(), total: 0, checked: 0, correctedItems: 0, dateFixed: 0, timeFixed: 0, locationFixed: 0, noMetadata: 0, skippedManual: 0, errors: 0 };
  try {
    const items = Array.isArray(state.album) ? state.album : [];
    report.total = items.length;
    for (const item of items) {
      try {
        const file = join(PHOTO_DIR, String(item.id || ""));
        if (!item.id || !existsSync(file)) { report.errors++; continue; }
        report.checked++;
        const meta = await extractStoredMetadata(file);
        if (!meta.date && meta.lat === undefined) { report.noMetadata++; continue; }
        const manual = item.metadataManual || {};
        const uploadMs = parseInt(String(item.id).replace(/\.[^.]+$/, "").slice(0, 8), 36);
        const uploadDate = Number.isFinite(uploadMs) && uploadMs > 1_500_000_000_000 ? spParts(new Date(uploadMs)).date : spParts(statSync(file).mtime).date;
        let changed = false;
        const wrongUploadDate = Boolean(meta.date && item.date && item.date === uploadDate && meta.date !== item.date);
        if (meta.date && !manual.date && (!item.date || wrongUploadDate)) {
          if (item.date !== meta.date) { item.date = meta.date; report.dateFixed++; changed = true; }
          if (meta.time && !manual.time && (!item.time || wrongUploadDate) && item.time !== meta.time) { item.time = meta.time; report.timeFixed++; changed = true; }
        } else if (meta.date && manual.date) report.skippedManual++;
        else if (meta.time && !item.time && !manual.time && item.date === meta.date) { item.time = meta.time; report.timeFixed++; changed = true; }
        if (!item.location && !manual.location && meta.lat !== undefined) {
          const loc = await reverseGeocodeServer(meta.lat, meta.lon);
          if (loc) { item.location = loc; report.locationFixed++; changed = true; }
          await new Promise(r => setTimeout(r, 1100));
        }
        if (changed) { report.correctedItems++; item.metadataAutoAt = new Date().toISOString(); }
      } catch { report.errors++; }
    }
    state.albumMetadataBackfill = report;
    saveState();
    console.info(`[album] reprocessamento total=${report.total} corrigidos=${report.correctedItems} data=${report.dateFixed} hora=${report.timeFixed} local=${report.locationFixed} sem-metadados=${report.noMetadata} manual-preservado=${report.skippedManual} erros=${report.errors}`);
    return report;
  } finally { albumBackfillRunning = false; }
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
        metadataManual: { date: Boolean(photo?.metadataManual?.date), time: Boolean(photo?.metadataManual?.time), location: Boolean(photo?.metadataManual?.location) },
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
  ensureAlbumSeen();
  const clean = structuredClone(state);
  const deleted = new Set(ensureDeletedAlbumPhotoIds());
  if (Array.isArray(clean.album)) clean.album = clean.album.filter((photo: any) => !deleted.has(photo?.id));
  delete clean.deletedAlbumPhotoIds;
  clean.cinemaNights = ensureCinema().map((night: any) => publicCinemaNight(night, me));
  clean.customDates = structuredClone(ensureCustomDates());
  clean.countdownEvents = structuredClone(ensureCountdownEvents());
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

function sign(profile: string, opts: { deviceId?: string; locked?: boolean } = {}) {
  const now = Date.now();
  const payload = Buffer.from(JSON.stringify({ p: profile, t: now, d: opts.deviceId || "", l: opts.locked ? 1 : 0, u: opts.locked ? 0 : now })).toString("base64url");
  const sig = createHmac("sha256", SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}
function sessionData(req: Request): { profile: Profile; deviceId: string; locked: boolean; issuedAt: number; unlockedAt: number } | null {
  const cookie = req.headers.get("cookie") || "";
  const m = cookie.match(/cantinho=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  const expect = createHmac("sha256", SECRET).update(payload).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!PROFILES.includes(data.p)) return null;
    if (Date.now() - data.t > 1000 * 60 * 60 * 24 * 90) return null;
    return { profile: data.p, deviceId: validDeviceId(data.d), locked: Boolean(data.l), issuedAt: Number(data.t) || 0, unlockedAt: Number(data.u) || 0 };
  } catch { return null; }
}
function session(req: Request): Profile | null { return sessionData(req)?.profile || null; }
function sessionCookie(req: Request, profile: Profile, opts: { deviceId?: string; locked?: boolean } = {}) {
  const proto = (req.headers.get("x-forwarded-proto") || new URL(req.url).protocol.replace(":", "")).split(",")[0].trim();
  const secure = proto === "https" ? "; Secure" : "";
  return `cantinho=${sign(profile, opts)}; HttpOnly; Path=/; Max-Age=${60 * 60 * 24 * 90}; SameSite=Lax${secure}`;
}

const UPDATE_HINT = "Toque em Atualizar (↻) no topo do aplicativo para pegar a versão nova, que envia o vídeo em partes e continua de onde parou. Depois escolha o vídeo de novo.";
function isConnectionAbort(e: any) {
  const m = String(e?.message || e || "");
  return e?.name === "AbortError" || /connection was closed|connection closed|aborted|socket.*closed|ECONNRESET|EPIPE/i.test(m);
}
// Grava o corpo da requisição direto no disco, sem carregar o vídeo na
// memória: a rota antiga aceita até 500 MB mesmo em aparelho velho.
async function streamBodyToFile(req: Request, file: string, maxBytes: number) {
  if (!req.body) return 0;
  const out = createWriteStream(file);
  let total = 0;
  try {
    for await (const chunk of req.body as any) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        const err: any = new Error("Este vídeo passa de 500 MB. Escolha um trecho menor ou reduza a qualidade na galeria e tente de novo.");
        err.status = 413;
        throw err;
      }
      if (!out.write(buf)) await new Promise<void>(resolve => out.once("drain", () => resolve()));
    }
    await new Promise<void>((resolve, reject) => { out.end(() => resolve()); out.on("error", reject); });
  } catch (e) {
    try { out.destroy(); } catch {}
    throw e;
  }
  return total;
}
function json(data: any, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Nosso-Cantinho-Version": VERSION, ...extra } });
}

const server = Bun.serve({
  port: PORT,
  // Vídeo antigo em envio único pode ter até 500 MB e demorar no 4G:
  // sem isto o padrão do Bun cortaria o corpo e a conexão ociosa.
  maxRequestBodySize: 1024 * 1024 * 1024, // acima de 500 MB quem recusa é o handler, com erro claro
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path === "/health") return json({ ok: true, version: VERSION, albumMetadataBackfill: state.albumMetadataBackfill || null });
      if (path === "/api/version" && req.method === "GET") {
        const clientVersion = String(url.searchParams.get("v") || req.headers.get("x-nosso-cantinho-version") || "");
        return json({ ok: true, version: VERSION, clientVersion, updateAvailable: Boolean(clientVersion && clientVersion !== VERSION) });
      }
      if (path === "/" || path === "/index.html") {
        return new Response(readFileSync(INDEX_FILE), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Nosso-Cantinho-Version": VERSION } });
      }
      if (path === "/sw.js") {
        const file = join(import.meta.dir, "public", "sw.js");
        if (!existsSync(file)) return json({ error: "Não encontrado." }, 404);
        return new Response(readFileSync(file), { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "Service-Worker-Allowed": "/", "X-Nosso-Cantinho-Version": VERSION } });
      }
      if (path === "/manifest.webmanifest") {
        return new Response(JSON.stringify({ name: "Nosso Cantinho", short_name: "Nosso Cantinho", display: "standalone", start_url: "/", scope: "/", background_color: "#5b1026", theme_color: "#5b1026", icons: [
          { src: "/icon-192.png?v=logo-tela-inicial-20261226", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png?v=logo-tela-inicial-20261226", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-512.png?v=logo-tela-inicial-20261226", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ] }), { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "no-store, no-cache, must-revalidate", "X-Nosso-Cantinho-Version": VERSION } });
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
        const deviceId = validDeviceId(body.deviceId);
        if (!PROFILES.includes(profile) || typeof body.code !== "string") return json({ error: "Escolha quem você é e digite o código." }, 400);
        if (!checkCode(body.code.trim(), auth[profile])) return json({ error: "Código não confere. Tente de novo com calma." }, 401);
        return json({ ok: true, profile, security: publicSecurity(profile, deviceId, false) }, 200, { "Set-Cookie": sessionCookie(req, profile, { deviceId, locked: false }) });
      }
      if (path === "/api/logout" && req.method === "POST") {
        return json({ ok: true }, 200, { "Set-Cookie": "cantinho=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax" });
      }

      const sess = sessionData(req);
      if (!sess) return json({ error: "Entre com seu código para abrir o Nosso Cantinho." }, 401);
      const me = sess.profile;

      if (path.startsWith("/api/security/")) {
        const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
        const deviceId = validDeviceId(url.searchParams.get("deviceId") || body.deviceId || sess.deviceId);
        if (!deviceId) return json({ error: "Aparelho não reconhecido. Atualize o aplicativo e tente de novo." }, 400);
        const dev = securityDevice(me, deviceId);
        const lockedNow = Boolean(sess.locked && sess.deviceId === deviceId);
        if (path === "/api/security/status" && req.method === "GET") {
          return json(publicSecurity(me, deviceId, lockedNow));
        }
        if (path === "/api/security/lock" && req.method === "POST") {
          if (!dev?.enabled) return json(publicSecurity(me, deviceId, false));
          return json(publicSecurity(me, deviceId, true), 200, { "Set-Cookie": sessionCookie(req, me, { deviceId, locked: true }) });
        }
        if (path === "/api/security/unlock/pin" && req.method === "POST") {
          if (!dev?.enabled || !dev.pin) return json({ error: "A trava por PIN não está ativada neste aparelho." }, 400);
          const key = `${me}:${deviceId}`;
          const wait = pinBlocked(key);
          if (wait) return json({ error: `Muitas tentativas. Aguarde ${wait} segundos e tente de novo.` }, 429);
          const pin = String(body.pin || "");
          if (!/^\d{4,6}$/.test(pin) || !checkCode(pin, dev.pin)) { pinFailed(key); return json({ error: "PIN não confere. Tente de novo com calma." }, 401); }
          pinAttempts.delete(key);
          return json(publicSecurity(me, deviceId, false), 200, { "Set-Cookie": sessionCookie(req, me, { deviceId, locked: false }) });
        }
        if (path === "/api/security/unlock/passkey/options" && req.method === "POST") {
          if (!dev?.enabled || !dev.passkeys?.length) return json({ error: "Face ID ainda não foi cadastrado neste aparelho." }, 400);
          const challenge = makeChallenge(me, deviceId, "unlock");
          return json({ ok: true, publicKey: {
            challenge,
            rpId: requestHost(req).split(":")[0],
            allowCredentials: dev.passkeys.map((k: any) => ({ type: "public-key", id: k.id, transports: k.transports || ["internal"] })),
            userVerification: "required",
            timeout: 60000,
          }});
        }
        if (path === "/api/security/unlock/passkey/verify" && req.method === "POST") {
          if (!dev?.enabled || !dev.passkeys?.length) return json({ error: "Face ID ainda não foi cadastrado neste aparelho." }, 400);
          const cred = body.credential || {};
          const stored = dev.passkeys.find((k: any) => k.id === cred.id);
          if (!stored) return json({ error: "Esta chave não pertence a este aparelho." }, 401);
          const clientData = b64urlToBuffer(cred.response?.clientDataJSON);
          const authData = b64urlToBuffer(cred.response?.authenticatorData);
          const signature = b64urlToBuffer(cred.response?.signature);
          const client = JSON.parse(clientData.toString("utf8"));
          if (!takeChallenge(me, deviceId, "unlock", String(client.challenge || ""))) return json({ error: "A confirmação expirou. Toque em Face ID de novo." }, 401);
          if (!verifyClientData(req, clientData, "webauthn.get", String(client.challenge || ""))) return json({ error: "Origem da confirmação não confere." }, 401);
          const parsed = verifyAuthDataBase(req, authData);
          const signed = Buffer.concat([authData, createHash("sha256").update(clientData).digest()]);
          const key = createPublicKey({ key: stored.publicKeyJwk, format: "jwk" });
          const ok = cryptoVerify("sha256", signed, { key, dsaEncoding: "der" }, signature);
          if (!ok) return json({ error: "Face ID não confere. Use o PIN ou tente de novo." }, 401);
          if (stored.signCount && parsed.signCount && parsed.signCount <= stored.signCount) return json({ error: "Confirmação repetida recusada. Use o PIN." }, 401);
          stored.signCount = parsed.signCount || stored.signCount || 0;
          stored.lastUsedAt = new Date().toISOString();
          saveAuth();
          return json(publicSecurity(me, deviceId, false), 200, { "Set-Cookie": sessionCookie(req, me, { deviceId, locked: false }) });
        }
        // Daqui para baixo só com o aplicativo já desbloqueado.
        if (lockedNow) return json({ error: "Desbloqueie o Nosso Cantinho primeiro.", locked: true, profile: me }, 423);
        if (path === "/api/security/enable" && req.method === "POST") {
          const pin = String(body.pin || "");
          if (!/^\d{4,6}$/.test(pin)) return json({ error: "Crie um PIN de 4 a 6 números." }, 400);
          const target = securityDevice(me, deviceId, true);
          if (target.enabled && target.pin) {
            const current = String(body.currentPin || "");
            const code = String(body.code || "");
            const okCurrent = /^\d{4,6}$/.test(current) && checkCode(current, target.pin);
            const okCode = code && checkCode(code.trim(), auth[me]);
            if (!okCurrent && !okCode) return json({ error: "Digite o PIN atual para trocar o PIN." }, 401);
          }
          target.pin = hashCode(pin);
          target.enabled = true;
          target.updatedAt = new Date().toISOString();
          saveAuth();
          return json(publicSecurity(me, deviceId, false), 200, { "Set-Cookie": sessionCookie(req, me, { deviceId, locked: false }) });
        }
        if (path === "/api/security/disable" && req.method === "POST") {
          const target = securityDevice(me, deviceId);
          if (!target?.enabled) return json(publicSecurity(me, deviceId, false));
          const pin = String(body.pin || "");
          const code = String(body.code || "");
          const okPin = target.pin && /^\d{4,6}$/.test(pin) && checkCode(pin, target.pin);
          const okCode = code && checkCode(code.trim(), auth[me]);
          if (!okPin && !okCode) return json({ error: "Digite o PIN atual para desativar a trava." }, 401);
          delete ensureSecurity(me).devices[deviceId];
          saveAuth();
          return json(publicSecurity(me, deviceId, false), 200, { "Set-Cookie": sessionCookie(req, me, { deviceId, locked: false }) });
        }
        if (path === "/api/security/passkey/register/options" && req.method === "POST") {
          const target = securityDevice(me, deviceId, true);
          const challenge = makeChallenge(me, deviceId, "register");
          const host = requestHost(req).split(":")[0];
          return json({ ok: true, publicKey: {
            challenge,
            rp: { name: "Nosso Cantinho", id: host },
            user: { id: Buffer.from(me).toString("base64url"), name: me, displayName: me === "felipe" ? "Felipe" : "Joice" },
            pubKeyCredParams: [{ type: "public-key", alg: -7 }],
            authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
            attestation: "none",
            excludeCredentials: (target.passkeys || []).map((k: any) => ({ type: "public-key", id: k.id, transports: k.transports || ["internal"] })),
            timeout: 60000,
          }});
        }
        if (path === "/api/security/passkey/register/verify" && req.method === "POST") {
          const target = securityDevice(me, deviceId, true);
          if (!target.enabled || !target.pin) return json({ error: "Ative primeiro a trava com PIN. O PIN é a alternativa se o Face ID falhar." }, 400);
          const cred = body.credential || {};
          const clientData = b64urlToBuffer(cred.response?.clientDataJSON);
          const attestation = b64urlToBuffer(cred.response?.attestationObject);
          const client = JSON.parse(clientData.toString("utf8"));
          if (!takeChallenge(me, deviceId, "register", String(client.challenge || ""))) return json({ error: "O cadastro expirou. Toque em cadastrar Face ID de novo." }, 401);
          if (!verifyClientData(req, clientData, "webauthn.create", String(client.challenge || ""))) return json({ error: "Origem do cadastro não confere." }, 401);
          const [attObj] = decodeCbor(attestation);
          if (!(attObj instanceof Map) || !Buffer.isBuffer(attObj.get("authData"))) return json({ error: "Cadastro do Face ID inválido." }, 400);
          const authData = attObj.get("authData") as Buffer;
          const parsed = verifyAuthDataBase(req, authData);
          if ((parsed.flags & 0x40) === 0) return json({ error: "O aparelho não enviou a chave do Face ID." }, 400);
          let offset = 16; // AAGUID
          const credIdLen = parsed.rest.readUInt16BE(offset); offset += 2;
          const credId = parsed.rest.subarray(offset, offset + credIdLen); offset += credIdLen;
          const [cose] = decodeCbor(parsed.rest, offset);
          if (!(cose instanceof Map) || cose.get(1) !== 2 || cose.get(3) !== -7 || cose.get(-1) !== 1 || !Buffer.isBuffer(cose.get(-2)) || !Buffer.isBuffer(cose.get(-3))) {
            return json({ error: "Este aparelho criou uma chave que o aplicativo ainda não reconhece. Use o PIN." }, 400);
          }
          const id = credId.toString("base64url");
          if (cred.id && cred.id !== id) return json({ error: "Chave do Face ID não confere." }, 400);
          const publicKeyJwk = { kty: "EC", crv: "P-256", x: cose.get(-2).toString("base64url"), y: cose.get(-3).toString("base64url") };
          target.passkeys = (target.passkeys || []).filter((k: any) => k.id !== id);
          target.passkeys.push({ id, publicKeyJwk, signCount: parsed.signCount || 0, transports: Array.isArray(cred.response?.transports) ? cred.response.transports.slice(0, 5) : ["internal"], createdAt: new Date().toISOString() });
          target.updatedAt = new Date().toISOString();
          saveAuth();
          return json(publicSecurity(me, deviceId, false));
        }
        return json({ error: "Segurança não encontrada." }, 404);
      }

      if (sess.locked) {
        return json({ error: "Desbloqueie o Nosso Cantinho primeiro.", locked: true, profile: me }, 423);
      }
      const lockedDevice = sess.deviceId ? securityDevice(me, sess.deviceId) : null;
      if (lockedDevice?.enabled && sess.unlockedAt && Date.now() - sess.unlockedAt > 12 * 60 * 60 * 1000) {
        return json({ error: "Desbloqueie o Nosso Cantinho primeiro.", locked: true, profile: me }, 423, { "Set-Cookie": sessionCookie(req, me, { deviceId: sess.deviceId, locked: true }) });
      }

      if (path === "/api/state" && req.method === "GET") return json({ me, state: publicState(me) });

      if (path === "/api/push/public-key" && req.method === "GET") return json({ ok:true, publicKey:pushData.vapid.publicKey });
      if (path === "/api/push/subscribe" && req.method === "POST") {
        const body=await req.json().catch(()=>({})); const sub=body.subscription||body;
        if(!sub?.endpoint||!sub?.keys?.p256dh||!sub?.keys?.auth) return json({error:"Notificação inválida neste aparelho."},400);
        try{ const u=new URL(sub.endpoint); if(u.protocol!=="https:") throw new Error(); }catch{ return json({error:"Notificação inválida neste aparelho."},400); }
        if(!pushData.subscriptions) pushData.subscriptions={felipe:[],joice:[]};
        const list=Array.isArray(pushData.subscriptions[me])?pushData.subscriptions[me]:[];
        pushData.subscriptions[me]=[...list.filter((x:any)=>x.endpoint!==sub.endpoint),{endpoint:String(sub.endpoint),keys:{p256dh:String(sub.keys.p256dh),auth:String(sub.keys.auth)},createdAt:new Date().toISOString()}].slice(-10);
        savePush(); return json({ok:true,subscribed:true});
      }
      if (path === "/api/push/subscribe" && req.method === "DELETE") {
        const body=await req.json().catch(()=>({})); const endpoint=String(body.endpoint||"");
        if(pushData.subscriptions?.[me]) pushData.subscriptions[me]=pushData.subscriptions[me].filter((x:any)=>x.endpoint!==endpoint);
        savePush(); return json({ok:true,subscribed:false});
      }
      if (path === "/api/push/test" && req.method === "POST") {
        await notifyProfile(me,"💕 Nosso Cantinho","Notificações ativadas neste aparelho. Recadinhos e fotos novas vão avisar aqui.","/");
        return json({ok:true});
      }

      if (path === "/api/state" && req.method === "POST") {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object") return json({ error: "Dados inválidos." }, 400);
        // O casal compartilha o mesmo estado; configurações pelo painel dos dois.
        const { settings, cinemaNights: _cinemaIgnorado, customDates: _encontrosIgnorados, customDatesSeeded: _encontrosSeedIgnorado, countdownEvents: _contagemIgnorada, countdownSeeded: _contagemSeedIgnorada, deletedAlbumPhotoIds: _fotosApagadasIgnoradas, albumSeen: _albumVistoIgnorado, albumSeenReady: _albumVistoProntoIgnorado, ...rest } = body;
        const cinemaNights = ensureCinema();
        const customDates = ensureCustomDates();
        const customDatesSeeded = state.customDatesSeeded;
        const countdownEvents = ensureCountdownEvents();
        const countdownSeeded = state.countdownSeeded;
        const deletedAlbumPhotoIds = ensureDeletedAlbumPhotoIds();
        const albumSeen = ensureAlbumSeen();
        const albumSeenReady = state.albumSeenReady;
        const oldNotes = new Set((Array.isArray(state.notes)?state.notes:[]).map((n:any)=>`${n.from}|${n.createdAt||n.when}|${n.text}`));
        const oldAlbum = new Set((Array.isArray(state.album)?state.album:[]).map((a:any)=>a.id));
        if (Array.isArray(rest.album)) rest.album = mergeAlbumFromClient(rest.album);
        state = { ...state, ...rest, cinemaNights, customDates, customDatesSeeded, countdownEvents, countdownSeeded, deletedAlbumPhotoIds, albumSeen, albumSeenReady };
        if (settings) state.settings = { ...state.settings, ...settings };
        saveState();
        const newNotes=(Array.isArray(state.notes)?state.notes:[]).filter((n:any)=>n.from===me&&!oldNotes.has(`${n.from}|${n.createdAt||n.when}|${n.text}`));
        if(newNotes.length) notifyOther(me,"💌 Recadinho novo no Nosso Cantinho",`${state.settings?.names?.[me]||me} deixou um recadinho para você.`,"/");
        const newAlbum=(Array.isArray(state.album)?state.album:[]).filter((a:any)=>!oldAlbum.has(a.id));
        for (const item of newAlbum) markAlbumSeen(me, item.id);
        if (newAlbum.length) saveState();
        if(newAlbum.length) notifyOther(me,newAlbum.some((a:any)=>a.kind==="video")?"🎬 Vídeo novo no Nosso Cantinho":"📸 Foto nova no Nosso Cantinho",`${state.settings?.names?.[me]||me} guardou ${newAlbum.length>1?newAlbum.length+" lembranças novas":"uma lembrança nova"} no álbum. Toque para ver.`,albumDeepLink(newAlbum[0].id),"album-"+newAlbum[0].id);
        return json({ ok: true, state: publicState(me) });
      }

      if (path === "/api/custom-missions" || path.startsWith("/api/custom-missions/")) {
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
      if (path === "/api/countdown-events" || path.startsWith("/api/countdown-events/")) {
        const events = ensureCountdownEvents();
        if (path === "/api/countdown-events" && req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanCountdownEvent(body);
          if (!clean) return json({ error: "Dê um título e escolha uma data válida para a contagem." }, 400);
          const event = { id: Date.now().toString(36) + randomBytes(4).toString("hex"), ...clean, createdBy: me, createdAt: new Date().toISOString() };
          events.push(event);
          saveState();
          return json({ ok: true, event, state: publicState(me) });
        }
        const id = decodeURIComponent(path.slice("/api/countdown-events/".length));
        const idx = events.findIndex((e: any) => e.id === id);
        if (idx < 0) return json({ error: "Evento não encontrado." }, 404);
        // A contagem é do casal: Felipe e Joice, já autenticados, podem
        // editar ou excluir qualquer evento, sem depender de quem criou.
        if (req.method === "PUT") {
          const body = await req.json().catch(() => ({}));
          const clean = cleanCountdownEvent(body);
          if (!clean) return json({ error: "Dê um título e escolha uma data válida para a contagem." }, 400);
          events[idx] = { ...events[idx], ...clean, updatedBy: me, updatedAt: new Date().toISOString() };
          saveState();
          return json({ ok: true, event: events[idx], state: publicState(me) });
        }
        if (req.method === "DELETE") {
          events.splice(idx, 1);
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
      if (path === "/api/album/reprocess" && req.method === "POST") {
        const report = await backfillAlbumMetadata(true);
        return json({ ok: true, report, state: publicState(me) });
      }
      if (path.startsWith("/api/album/") && path.endsWith("/seen") && req.method === "POST") {
        const id = decodeURIComponent(path.slice("/api/album/".length, -"/seen".length));
        const exists = Array.isArray(state.album) && state.album.some((item: any) => item?.id === id) && !ensureDeletedAlbumPhotoIds().includes(id);
        if (!exists) return json({ error: "Foto não encontrada no álbum." }, 404);
        markAlbumSeen(me, id);
        saveState();
        return json({ ok: true, albumSeen: ensureAlbumSeen() });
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
        photo.metadataManual = { date: true, time: true, location: true };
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
      if (path === "/api/video/uploads" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const ext = videoExtension(body.type, body.name);
        const size = Math.floor(Number(body.size) || 0);
        if (!ext) return json({ error: "Formato de vídeo não aceito. Escolha um vídeo MP4 ou MOV da galeria." }, 400);
        if (!size) return json({ error: "Vídeo vazio. Escolha outro vídeo." }, 400);
        if (size > MAX_VIDEO_BYTES) return json({ error: "Este vídeo passa de 500 MB. Escolha um trecho menor ou reduza a qualidade na galeria e tente de novo." }, 413);
        const totalChunks = Math.ceil(size / VIDEO_CHUNK_BYTES);
        const meta = {
          id: randomBytes(16).toString("hex"), profile: me, ext, size, totalChunks,
          chunkSize: VIDEO_CHUNK_BYTES, status: "uploading", error: "", metadata: null,
          itemId: "", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        saveUpload(meta);
        console.info(`[video] envio iniciado perfil=${me} ext=${ext} tamanho=${Math.round(size / 1048576)}MB partes=${totalChunks}`);
        return json({ ok: true, uploadId: meta.id, chunkSize: VIDEO_CHUNK_BYTES, totalChunks, maxBytes: MAX_VIDEO_BYTES });
      }
      const uploadMatch = path.match(/^\/api\/video\/uploads\/([a-zA-Z0-9-]{16,80})(?:\/(chunks\/(\d+)|complete))?$/);
      if (uploadMatch) {
        const uploadId = validUploadId(uploadMatch[1]);
        const meta = uploadId ? loadUpload(uploadId) : null;
        if (!meta) return json({ error: "Este envio expirou. Toque em guardar de novo para recomeçar." }, 404);
        if (meta.profile !== me) return json({ error: "Este envio pertence ao outro perfil." }, 403);
        const action = uploadMatch[2] || "";
        if (!action && req.method === "GET") {
          if (meta.status === "processing" && !activeVideoJobs.has(meta.id)) void finishVideoUpload(meta);
          const received = meta.status === "done" ? Array.from({ length: meta.totalChunks }, (_, i) => i) : receivedChunks(meta);
          const item = meta.itemId && Array.isArray(state.album) ? state.album.find((x: any) => x?.id === meta.itemId) : null;
          return json({ ok: true, uploadId: meta.id, status: meta.status, error: meta.error || "", received, totalChunks: meta.totalChunks, chunkSize: meta.chunkSize, item, state: meta.status === "done" ? publicState(me) : undefined });
        }
        if (!action && req.method === "DELETE") {
          if (meta.status === "done") return json({ error: "Vídeo já guardado no álbum." }, 409);
          rmSync(uploadDir(meta.id), { recursive: true, force: true });
          return json({ ok: true });
        }
        if (action.startsWith("chunks/") && req.method === "PUT") {
          const index = Number(uploadMatch[3]);
          if (!Number.isInteger(index) || index < 0 || index >= meta.totalChunks) return json({ error: "Parte do vídeo inválida." }, 400);
          const expected = index === meta.totalChunks - 1 ? meta.size - index * meta.chunkSize : meta.chunkSize;
          const declared = Number(req.headers.get("content-length") || 0);
          if (declared && declared !== expected) return json({ error: "Uma parte do vídeo chegou incompleta. Vou tentar de novo." }, 400);
          const file = join(uploadDir(meta.id), `chunk-${index}`);
          const tmp = file + ".tmp-" + randomBytes(3).toString("hex");
          let receivedBytes = 0;
          try {
            receivedBytes = await streamBodyToFile(req, tmp, expected);
          } catch (e: any) {
            try { unlinkSync(tmp); } catch {}
            if (isConnectionAbort(e)) {
              console.warn(`[video] parte ${index + 1}/${meta.totalChunks} interrompida pela conexão; o aparelho tenta de novo`);
              return json({ error: "A internet caiu no meio desta parte. Vou tentar de novo e continuo de onde parou." }, 400);
            }
            if (e?.status === 413) return json({ error: "Uma parte do vídeo chegou maior que o esperado. Vou tentar de novo." }, 400);
            throw e;
          }
          if (receivedBytes !== expected) {
            try { unlinkSync(tmp); } catch {}
            return json({ error: "Uma parte do vídeo chegou incompleta. Vou tentar de novo." }, 400);
          }
          renameSync(tmp, file);
          meta.updatedAt = new Date().toISOString();
          if (meta.status === "error") { meta.status = "uploading"; meta.error = ""; }
          saveUpload(meta);
          return json({ ok: true, received: receivedChunks(meta), totalChunks: meta.totalChunks });
        }
        if (action === "complete" && req.method === "POST") {
          if (meta.status === "done" && meta.itemId) {
            const item = Array.isArray(state.album) ? state.album.find((x: any) => x?.id === meta.itemId) : null;
            return json({ ok: true, status: "done", item, state: publicState(me) });
          }
          const received = receivedChunks(meta);
          if (received.length !== meta.totalChunks) {
            return json({ error: "Ainda faltam partes do vídeo. Toque em guardar de novo para continuar de onde parou.", received, totalChunks: meta.totalChunks }, 409);
          }
          const body = await req.json().catch(() => ({}));
          meta.metadata = cleanAlbumMetadata(body);
          meta.status = "processing"; meta.error = ""; meta.updatedAt = new Date().toISOString();
          saveUpload(meta);
          void finishVideoUpload(meta);
          return json({ ok: true, status: "processing", uploadId: meta.id }, 202);
        }
        return json({ error: "Método não permitido." }, 405);
      }
      if (path === "/api/video" && req.method === "POST") {
        // Rota antiga, mantida só para aparelho com versão velha aberta.
        // Aceita até 500 MB gravando direto no disco (sem estourar a
        // memória) e avisa, na resposta que o cliente velho já lê, que
        // existe versão nova com envio em partes e retomada.
        const ext = videoExtension(req.headers.get("content-type"), req.headers.get("x-file-name"));
        if (!ext) return json({ error: `Formato de vídeo não aceito. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 400);
        const declared = Number(req.headers.get("content-length") || 0);
        if (declared > MAX_VIDEO_BYTES) return json({ error: `Este vídeo passa de 500 MB. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 413);
        const source = join(UPLOAD_DIR, `legado-${randomBytes(8).toString("hex")}.${ext}`);
        let receivedBytes = 0;
        try {
          receivedBytes = await streamBodyToFile(req, source, MAX_VIDEO_BYTES);
        } catch (e: any) {
          try { unlinkSync(source); } catch {}
          if (isConnectionAbort(e)) {
            console.warn(`[video-legado] envio único interrompido pela conexão ext=${ext} declarado=${Math.round(declared / 1048576)}MB`);
            return json({ error: `A internet caiu no meio do envio e o vídeo não chegou inteiro. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 400);
          }
          if (e?.status === 413) return json({ error: `${e.message} ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 413);
          throw e;
        }
        if (!receivedBytes) { try { unlinkSync(source); } catch {} return json({ error: `Vídeo vazio. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 400); }
        if (declared && receivedBytes !== declared) {
          try { unlinkSync(source); } catch {}
          console.warn(`[video-legado] envio único incompleto ext=${ext} recebido=${Math.round(receivedBytes / 1048576)}MB declarado=${Math.round(declared / 1048576)}MB`);
          return json({ error: `O vídeo chegou incompleto porque a conexão caiu. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 400);
        }
        try {
          const processed = await processVideoFile(source, ext);
          return json({ ok: true, ...processed, updateAvailable: true, appVersion: VERSION, updateMessage: UPDATE_HINT });
        } catch (e: any) {
          return json({ error: `${e instanceof Error ? e.message : "Não consegui preparar o vídeo."} ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 422);
        } finally {
          try { unlinkSync(source); } catch {}
          try { unlinkSync(source + ".convertido.mp4"); } catch {}
        }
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
          return new Response(Bun.file(file).slice(start, end + 1), { status: 206, headers: {
            "Content-Type": type, "Content-Length": String(end - start + 1),
            "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes",
            "Cache-Control": "private, max-age=3600",
          }});
        }
        return new Response(Bun.file(file), { headers: {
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
        saveAuth();
        return json({ ok: true });
      }
      return json({ error: "Não encontrado." }, 404);
    } catch (e: any) {
      if (isConnectionAbort(e)) {
        console.warn(`[conexao] pedido interrompido ${req.method} ${path}`);
        return json({ error: `A internet caiu no meio do caminho. ${UPDATE_HINT}`, updateAvailable: true, appVersion: VERSION }, 400);
      }
      console.error(e);
      return json({ error: "Algo deu errado. Tente de novo." }, 500);
    }
  },
});
console.log(`Nosso Cantinho ${VERSION} na porta ${server.port}, dados em ${DATA_DIR}`);
setTimeout(() => { backfillAlbumMetadata().catch(err => console.error("[album] reprocessamento falhou", err instanceof Error ? err.message.slice(0, 300) : "erro")); }, 3000);
