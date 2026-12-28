// ---------------------------------------------------------------------------
// Auth: bcrypt (Bun.password) + sessao de verdade em cookie httpOnly.
// No artefato original a senha era SHA-256 com salt e o "login" era so um
// flag em localStorage — aqui as duas coisas mudam.
// ---------------------------------------------------------------------------
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";

export const SESSION_COOKIE = "spq_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
export const FIRST_ACCESS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

// Alias de login do dono (pedido do Felipe, 27/12/2026): o cofre guarda
// um unico login para tirofacil.com.br, usuario "felipecruz" (painel
// MAGO). A Secretaria aceita esse usuario como entrada da conta de dono
// dele, resolvendo para o e-mail da conta antes da conferencia de senha.
// So vale para esta conta: nenhum outro assinante ganha alias, e a senha
// conferida continua sendo a da conta de dono.
export const OWNER_LOGIN_ALIAS = "felipecruz";
export const OWNER_EMAIL = "iatfelipecruz@gmail.com";

export function resolveLoginEmail(raw: string): string {
  const email = normalizeEmail(raw);
  return email === OWNER_LOGIN_ALIAS ? OWNER_EMAIL : email;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

export async function hashPassword(password: string): Promise<string> {
  // Bun.password usa bcrypt por padrao (custo 10). Nao guardar texto puro.
  return Bun.password.hash(password, { algorithm: "bcrypt", cost: 10 });
}

export async function checkPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  if (!stored) return false;
  try {
    return await Bun.password.verify(password, stored);
  } catch {
    return false;
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type SubscriberRow = typeof schema.subscribers.$inferSelect;

/** O acesso esta ativo? Status "ativa" OU cancelada mas ainda dentro do
 *  periodo ja pago (access_until no futuro — regra da Kiwify que o
 *  artefato original nao respeitava: bloqueava na hora do cancelamento). */
export function isAccessActive(sub: SubscriberRow, now = new Date()): boolean {
  if (sub.status === "ativa") return true;
  if (sub.status === "aguardando_primeiro_acesso") return true; // so falta a senha
  if (sub.status === "cancelada" && sub.accessUntil && sub.accessUntil > now)
    return true;
  return false;
}

export const BLOCKED_MESSAGES: Record<string, string> = {
  atrasada:
    "Sua assinatura está atrasada. Regularize o pagamento para voltar a entrar.",
  cancelada:
    "Sua assinatura está cancelada. Renove para voltar a usar a Secretaria Pista Quente e a sua página.",
  reembolsada:
    "A compra desta assinatura foi reembolsada, por isso o acesso está bloqueado. Assine de novo para voltar.",
  chargeback:
    "Houve uma contestação do pagamento (chargeback) e o acesso está bloqueado. Fale com o suporte pelo e-mail suporte@tirofacil.com.br ou assine de novo.",
};

export async function createSession(
  sub: SubscriberRow,
  deviceHash = "",
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(schema.sessions).values({
    tokenHash: hashToken(token),
    subscriberId: sub.id,
    email: sub.email,
    deviceHash,
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getSessionSubscriber(
  req: Request,
): Promise<SubscriberRow | null> {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(SESSION_COOKIE.length + 1));
  if (!token) return null;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, hashToken(token)))
    .limit(1);
  const session = rows[0];
  if (!session || session.expiresAt < new Date()) return null;
  const subs = await db
    .select()
    .from(schema.subscribers)
    .where(eq(schema.subscribers.id, session.subscriberId))
    .limit(1);
  return subs[0] ?? null;
}

export async function destroySession(req: Request): Promise<void> {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return;
  const token = decodeURIComponent(match.slice(SESSION_COOKIE.length + 1));
  if (!token) return;
  const db = getDb();
  await db
    .delete(schema.sessions)
    .where(eq(schema.sessions.tokenHash, hashToken(token)));
}

export function sessionCookieHeader(token: string, expiresAt: Date): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return (
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; ` +
    `SameSite=Lax; Expires=${expiresAt.toUTCString()}${secure}`
  );
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

/** Comparacao em tempo constante para o ADMIN_TOKEN. */
export function isAdminToken(provided: string | null): boolean {
  const expected = process.env.ADMIN_TOKEN ?? "";
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
