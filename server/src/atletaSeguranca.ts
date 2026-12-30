// Proteção do aplicativo do atleta por aparelho/perfil (28/12/2026):
// PIN + Face ID/passkey, igual ao Nosso Cantinho, com tolerância de
// 15 minutos depois de trocar de tela, ir para segundo plano ou
// fechar. Dentro dos 15 minutos reabre direto; passou, o servidor
// bloqueia (423) até desbloquear com Face ID/passkey ou PIN.
import { createHash, createPublicKey, randomBytes, scryptSync, timingSafeEqual, verify as cryptoVerify } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";

export const TOLERANCIA_TRAVA_MS = 15 * 60 * 1000;

export function deviceIdValido(value: unknown): string {
  const id = String(value ?? "");
  return /^[a-zA-Z0-9-]{16,80}$/.test(id) ? id : "";
}
export function pinValido(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4,6}$/.test(pin);
}
export function hashPin(pin: string, salt = randomBytes(16).toString("hex")) {
  return `${salt}:${scryptSync(pin, salt, 32).toString("hex")}`;
}
export function conferirPin(pin: string, stored: string) {
  const [salt, hash] = String(stored ?? "").split(":");
  if (!salt || !hash) return false;
  const atual = scryptSync(pin, salt, 32);
  const esperado = Buffer.from(hash, "hex");
  return atual.length === esperado.length && timingSafeEqual(atual, esperado);
}

export type EstadoTrava = {
  enabled: boolean;
  locked: boolean;
  backgroundAt: Date | null;
  lastSeenAt: Date | null;
  unlockedUntil: Date | null;
};
// Relógio simulável: dentro da tolerância reabre direto; passou dos
// 15 minutos desde segundo plano/fechamento (ou último sinal de vida
// visível), bloqueia. Trava manual bloqueia na hora.
export function avaliarTrava(estado: EstadoTrava, agora = new Date()): { locked: boolean; motivo: string } {
  if (!estado.enabled) return { locked: false, motivo: "desativada" };
  if (estado.locked) return { locked: true, motivo: "manual" };
  const limite = estado.unlockedUntil?.getTime()
    ?? (estado.backgroundAt ? estado.backgroundAt.getTime() + TOLERANCIA_TRAVA_MS : null)
    ?? (estado.lastSeenAt ? estado.lastSeenAt.getTime() + TOLERANCIA_TRAVA_MS : null);
  if (limite === null) return { locked: false, motivo: "sem-registro" };
  return agora.getTime() <= limite
    ? { locked: false, motivo: "dentro-da-tolerancia" }
    : { locked: true, motivo: "tolerancia-vencida" };
}

export type SecurityDeviceRow = typeof schema.athleteSecurityDevices.$inferSelect;
export type AthleteSessionRow = typeof schema.athleteSessions.$inferSelect;

export async function securityDevice(athleteId: number, deviceId: string): Promise<SecurityDeviceRow | null> {
  if (!deviceId) return null;
  const rows = await getDb().select().from(schema.athleteSecurityDevices)
    .where(and(eq(schema.athleteSecurityDevices.athleteId, athleteId), eq(schema.athleteSecurityDevices.deviceId, deviceId))).limit(1);
  return rows[0] ?? null;
}
// Sessão antiga pode estar amarrada a um identificador que o
// aparelho perdeu (limpeza do navegador/PWA). Sem trava ativada em
// nenhum dos dois identificadores, reamarrar não contorna proteção
// nenhuma e evita o botão de ativar PIN falhar em silêncio.
export function sessaoPodeTrocarAparelho(
  atual: Pick<SecurityDeviceRow, "enabled"> | null,
  novo: Pick<SecurityDeviceRow, "enabled"> | null,
) { return !atual?.enabled && !novo?.enabled; }
export function passkeysDoAparelho(dev: SecurityDeviceRow | null): any[] {
  try { const a = JSON.parse(dev?.passkeysJson ?? "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
}
export function publicSecurity(dev: SecurityDeviceRow | null, locked: boolean, session?: AthleteSessionRow | null) {
  const passkeys = passkeysDoAparelho(dev);
  return {
    ok: true,
    enabled: Boolean(dev?.enabled),
    hasPin: Boolean(dev?.pinHash),
    hasPasskey: passkeys.length > 0,
    passkeyCount: passkeys.length,
    locked,
    toleranciaMinutos: 15,
    unlockedUntil: session?.unlockedUntil?.toISOString() ?? null,
  };
}
export async function estadoTravaSessao(session: AthleteSessionRow, agora = new Date()) {
  const dev = session.deviceId ? await securityDevice(session.athleteId, session.deviceId) : null;
  const avaliacao = avaliarTrava({
    enabled: Boolean(dev?.enabled), locked: Boolean(session.securityLocked),
    backgroundAt: session.backgroundAt, lastSeenAt: session.lastSeenAt,
    unlockedUntil: session.unlockedUntil,
  }, agora);
  // Tolerância vencida vira bloqueio gravado no servidor: nenhuma rota
  // do atleta responde dados até desbloquear, mesmo com cookie válido.
  if (avaliacao.locked && !session.securityLocked) {
    await getDb().update(schema.athleteSessions).set({ securityLocked: 1 })
      .where(eq(schema.athleteSessions.id, session.id));
    session.securityLocked = 1;
  }
  return { dev, locked: avaliacao.locked, motivo: avaliacao.motivo };
}
export async function tocarSessao(session: AthleteSessionRow, agora = new Date()) {
  const unlockedUntil = new Date(agora.getTime() + TOLERANCIA_TRAVA_MS);
  await getDb().update(schema.athleteSessions)
    .set({ lastSeenAt: agora, backgroundAt: null, unlockedUntil })
    .where(eq(schema.athleteSessions.id, session.id));
  session.lastSeenAt = agora; session.backgroundAt = null; session.unlockedUntil = unlockedUntil;
}
export async function registrarSegundoPlano(session: AthleteSessionRow, agora = new Date()) {
  const unlockedUntil = new Date(agora.getTime() + TOLERANCIA_TRAVA_MS);
  await getDb().update(schema.athleteSessions)
    .set({ backgroundAt: agora, unlockedUntil })
    .where(eq(schema.athleteSessions.id, session.id));
  session.backgroundAt = agora; session.unlockedUntil = unlockedUntil;
  return unlockedUntil;
}
export async function desbloquearSessao(session: AthleteSessionRow, agora = new Date()) {
  await getDb().update(schema.athleteSessions)
    .set({ securityLocked: 0, backgroundAt: null, lastSeenAt: agora, unlockedUntil: new Date(agora.getTime() + TOLERANCIA_TRAVA_MS) })
    .where(eq(schema.athleteSessions.id, session.id));
  session.securityLocked = 0; session.backgroundAt = null; session.lastSeenAt = agora;
  session.unlockedUntil = new Date(agora.getTime() + TOLERANCIA_TRAVA_MS);
}
export async function bloquearSessao(session: AthleteSessionRow) {
  await getDb().update(schema.athleteSessions).set({ securityLocked: 1 })
    .where(eq(schema.athleteSessions.id, session.id));
  session.securityLocked = 1;
}

// --- WebAuthn (Face ID/passkey), mesmo desenho do Nosso Cantinho -----
const challenges = new Map<string, { challenge: string; exp: number }>();
export function criarChallenge(athleteId: number, deviceId: string, kind: string) {
  const challenge = randomBytes(32).toString("base64url");
  challenges.set(`${athleteId}:${deviceId}:${kind}`, { challenge, exp: Date.now() + 5 * 60_000 });
  return challenge;
}
function consumirChallenge(athleteId: number, deviceId: string, kind: string, supplied: string) {
  const key = `${athleteId}:${deviceId}:${kind}`;
  const rec = challenges.get(key);
  challenges.delete(key);
  return Boolean(rec && rec.exp > Date.now() && rec.challenge === supplied);
}
function b64urlToBuffer(value: any) {
  return Buffer.from(String(value || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
function decodeCbor(buf: Buffer, offset = 0): [any, number] {
  if (offset >= buf.length) throw new Error("CBOR incompleto");
  const first = buf[offset++];
  const major = first >> 5;
  const info = first & 31;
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
export function hostDaRequisicao(req: Request) {
  return (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).split(",")[0].trim();
}
function conferirClientData(req: Request, raw: Buffer, tipo: string, challenge: string) {
  const data = JSON.parse(raw.toString("utf8"));
  if (data.type !== tipo || data.challenge !== challenge) return false;
  try { return new URL(data.origin).host === hostDaRequisicao(req); } catch { return false; }
}
function conferirAuthData(req: Request, authData: Buffer) {
  if (authData.length < 37) throw new Error("Dados do autenticador inválidos");
  const host = hostDaRequisicao(req).split(":")[0];
  const esperado = createHash("sha256").update(host).digest();
  if (!timingSafeEqual(authData.subarray(0, 32), esperado)) throw new Error("Origem da chave não confere");
  const flags = authData[32];
  // Presença + verificação do usuário (Face ID/biometria) obrigatórias.
  if ((flags & 0x01) === 0 || (flags & 0x04) === 0) throw new Error("Use Face ID ou a biometria do aparelho para continuar");
  return { flags, signCount: authData.readUInt32BE(33), rest: authData.subarray(37) };
}

export function verificarRegistroPasskey(req: Request, athleteId: number, deviceId: string, cred: any) {
  const clientData = b64urlToBuffer(cred?.response?.clientDataJSON);
  const attestation = b64urlToBuffer(cred?.response?.attestationObject);
  const client = JSON.parse(clientData.toString("utf8"));
  if (!consumirChallenge(athleteId, deviceId, "register", String(client.challenge || "")))
    throw new Error("O cadastro expirou. Toque em cadastrar Face ID de novo.");
  if (!conferirClientData(req, clientData, "webauthn.create", String(client.challenge || "")))
    throw new Error("Origem do cadastro não confere.");
  const [attObj] = decodeCbor(attestation);
  if (!(attObj instanceof Map) || !Buffer.isBuffer(attObj.get("authData")))
    throw new Error("Cadastro do Face ID inválido.");
  const parsed = conferirAuthData(req, attObj.get("authData") as Buffer);
  if ((parsed.flags & 0x40) === 0) throw new Error("O aparelho não enviou a chave do Face ID.");
  let offset = 16; // AAGUID
  const credIdLen = parsed.rest.readUInt16BE(offset); offset += 2;
  const credId = parsed.rest.subarray(offset, offset + credIdLen); offset += credIdLen;
  const [cose] = decodeCbor(parsed.rest, offset);
  if (!(cose instanceof Map) || cose.get(1) !== 2 || cose.get(3) !== -7 || cose.get(-1) !== 1
    || !Buffer.isBuffer(cose.get(-2)) || !Buffer.isBuffer(cose.get(-3)))
    throw new Error("Este aparelho criou uma chave que o aplicativo ainda não reconhece. Use o PIN.");
  const id = credId.toString("base64url");
  if (cred.id && cred.id !== id) throw new Error("Chave do Face ID não confere.");
  return {
    id,
    publicKeyJwk: { kty: "EC", crv: "P-256", x: cose.get(-2).toString("base64url"), y: cose.get(-3).toString("base64url") },
    signCount: parsed.signCount || 0,
    transports: Array.isArray(cred.response?.transports) ? cred.response.transports.slice(0, 5) : ["internal"],
    createdAt: new Date().toISOString(),
  };
}

export function verificarDesbloqueioPasskey(req: Request, athleteId: number, deviceId: string, cred: any, stored: any) {
  const clientData = b64urlToBuffer(cred?.response?.clientDataJSON);
  const authData = b64urlToBuffer(cred?.response?.authenticatorData);
  const signature = b64urlToBuffer(cred?.response?.signature);
  const client = JSON.parse(clientData.toString("utf8"));
  if (!consumirChallenge(athleteId, deviceId, "unlock", String(client.challenge || "")))
    throw new Error("A confirmação expirou. Toque em Face ID de novo.");
  if (!conferirClientData(req, clientData, "webauthn.get", String(client.challenge || "")))
    throw new Error("Origem da confirmação não confere.");
  const parsed = conferirAuthData(req, authData);
  const signed = Buffer.concat([authData, createHash("sha256").update(clientData).digest()]);
  const key = createPublicKey({ key: stored.publicKeyJwk, format: "jwk" });
  if (!cryptoVerify("sha256", signed, { key, dsaEncoding: "der" }, signature))
    throw new Error("Face ID não confere. Use o PIN ou tente de novo.");
  if (stored.signCount && parsed.signCount && parsed.signCount <= stored.signCount)
    throw new Error("Confirmação repetida recusada. Use o PIN.");
  return parsed.signCount || stored.signCount || 0;
}
