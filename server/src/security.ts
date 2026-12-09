// ---------------------------------------------------------------------------
// Seguranca — 2FA por codigo no e-mail + limite de tentativas de login.
//
// 2FA (escolha: codigo de 6 digitos no e-mail, nao TOTP):
//  - O Resend ja esta configurado e o dominio tirofacil.com.br ja esta
//    verificado, entao o codigo chega no mesmo e-mail da compra — o
//    assinante nao precisa instalar aplicativo autenticador nem escanear
//    QR, o que pesaria para instrutores pouco tecnicos. O codigo vale
//    10 minutos, e de uso unico, e so o hash (SHA-256) fica no banco.
//  - Opt-in: desligado por padrao para todo mundo, inclusive o Felipe.
//    Quem liga, ativa em "Seguranca" no topo da area logada (confirmando
//    com a senha e com um codigo enviado ao e-mail); quem desliga,
//    confirma com a senha. Ninguem e travado sem ativar.
//
// Limite de tentativas (por e-mail e por IP, persistido no banco para
// sobreviver a reinicio do servidor):
//  - 5 tentativas incorretas -> bloqueio temporario de 15 minutos.
//  - Cada novo bloqueio dobra o tempo (15, 30, 60 min) ate o teto de
//    60 minutos; o bloqueio nunca e permanente — o usuario legitimo
//    sempre volta a entrar sozinho, sem precisar da equipe.
//  - A senha correta zera as tentativas; o bloqueio vale tambem para o
//    codigo 2FA errado (5 codigos errados invalidam o codigo).
// ---------------------------------------------------------------------------
import { createHash, randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";

export const MAX_LOGIN_ATTEMPTS = 5;
export const BASE_LOCK_MINUTES = 15;
export const MAX_LOCK_MINUTES = 60;
export const TWO_FACTOR_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutos
export const TWO_FACTOR_MAX_ATTEMPTS = 5;

export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const first = forwarded.split(",")[0]?.trim();
  return (
    first ||
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    "desconhecido"
  );
}

export function loginAttemptKeyEmail(email: string): string {
  return `login:email:${email}`;
}

export function loginAttemptKeyIp(ip: string): string {
  return `login:ip:${ip}`;
}

export interface LockStatus {
  allowed: boolean;
  /** Segundos ate poder tentar de novo (0 quando liberado). */
  retryAfterSeconds: number;
}

export async function checkLoginAllowed(key: string): Promise<LockStatus> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.loginAttempts)
    .where(eq(schema.loginAttempts.key, key))
    .limit(1);
  const row = rows[0];
  if (!row || !row.lockedUntil) return { allowed: true, retryAfterSeconds: 0 };
  const remaining = row.lockedUntil.getTime() - Date.now();
  if (remaining <= 0) return { allowed: true, retryAfterSeconds: 0 };
  return { allowed: false, retryAfterSeconds: Math.ceil(remaining / 1000) };
}

/** Minutos de bloqueio do proximo bloqueio (progressivo, com teto). */
export function nextLockMinutes(lockCount: number): number {
  return Math.min(BASE_LOCK_MINUTES * 2 ** lockCount, MAX_LOCK_MINUTES);
}

export async function recordLoginFailure(key: string): Promise<LockStatus> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.loginAttempts)
    .where(eq(schema.loginAttempts.key, key))
    .limit(1);
  const row = rows[0];
  const failedCount = (row?.failedCount ?? 0) + 1;
  const lockCount = row?.lockCount ?? 0;
  const now = new Date();
  if (failedCount >= MAX_LOGIN_ATTEMPTS) {
    const minutes = nextLockMinutes(lockCount);
    const lockedUntil = new Date(Date.now() + minutes * 60 * 1000);
    if (row) {
      await db
        .update(schema.loginAttempts)
        .set({
          failedCount: 0,
          lockCount: lockCount + 1,
          lockedUntil,
          lastFailedAt: now,
        })
        .where(eq(schema.loginAttempts.key, key));
    } else {
      await db.insert(schema.loginAttempts).values({
        key,
        failedCount: 0,
        lockCount: 1,
        lockedUntil,
        lastFailedAt: now,
      });
    }
    return { allowed: false, retryAfterSeconds: minutes * 60 };
  }
  if (row) {
    await db
      .update(schema.loginAttempts)
      .set({ failedCount, lastFailedAt: now })
      .where(eq(schema.loginAttempts.key, key));
  } else {
    await db.insert(schema.loginAttempts).values({
      key,
      failedCount,
      lockCount: 0,
      lockedUntil: null,
      lastFailedAt: now,
    });
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export async function clearLoginAttempts(key: string): Promise<void> {
  const db = getDb();
  await db
    .delete(schema.loginAttempts)
    .where(eq(schema.loginAttempts.key, key));
}

export function lockMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return (
    `Muitas tentativas incorretas. Por segurança, o login deste e-mail ` +
    `foi bloqueado por ${minutes} minuto${minutes > 1 ? "s" : ""}. ` +
    `Tente de novo depois desse tempo — o bloqueio expira sozinho, ` +
    `não precisa falar com o suporte.`
  );
}

// --- Codigo 2FA ------------------------------------------------------------

export function generateTwoFactorCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashTwoFactorCode(code: string): string {
  return createHash("sha256").update(code.trim()).digest("hex");
}

export async function createTwoFactorCode(
  subscriberId: number,
  email: string,
  purpose: "login" | "enable",
): Promise<string> {
  const db = getDb();
  const code = generateTwoFactorCode();
  // Invalida codigos anteriores do mesmo proposito (so vale o mais novo).
  await db
    .update(schema.twoFactorCodes)
    .set({ used: 1 })
    .where(eq(schema.twoFactorCodes.subscriberId, subscriberId));
  await db.insert(schema.twoFactorCodes).values({
    subscriberId,
    email,
    purpose,
    codeHash: hashTwoFactorCode(code),
    expiresAt: new Date(Date.now() + TWO_FACTOR_CODE_TTL_MS),
    attempts: 0,
    used: 0,
  });
  return code;
}

export type VerifyCodeResult =
  | { ok: true }
  | { ok: false; reason: "expirado" | "incorreto" | "tentativas" };

export async function verifyTwoFactorCode(
  subscriberId: number,
  purpose: "login" | "enable",
  code: string,
): Promise<VerifyCodeResult> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.twoFactorCodes)
    .where(eq(schema.twoFactorCodes.subscriberId, subscriberId))
    .limit(50);
  const row = rows
    .filter((r) => r.purpose === purpose && !r.used)
    .sort((a, b) => b.id - a.id)[0];
  if (!row) return { ok: false, reason: "expirado" };
  if (row.expiresAt.getTime() < Date.now()) {
    await db
      .update(schema.twoFactorCodes)
      .set({ used: 1 })
      .where(eq(schema.twoFactorCodes.id, row.id));
    return { ok: false, reason: "expirado" };
  }
  if (row.attempts >= TWO_FACTOR_MAX_ATTEMPTS) {
    await db
      .update(schema.twoFactorCodes)
      .set({ used: 1 })
      .where(eq(schema.twoFactorCodes.id, row.id));
    return { ok: false, reason: "tentativas" };
  }
  if (row.codeHash !== hashTwoFactorCode(code)) {
    const attempts = row.attempts + 1;
    await db
      .update(schema.twoFactorCodes)
      .set({
        attempts,
        used: attempts >= TWO_FACTOR_MAX_ATTEMPTS ? 1 : 0,
      })
      .where(eq(schema.twoFactorCodes.id, row.id));
    return {
      ok: false,
      reason: attempts >= TWO_FACTOR_MAX_ATTEMPTS ? "tentativas" : "incorreto",
    };
  }
  await db
    .update(schema.twoFactorCodes)
    .set({ used: 1 })
    .where(eq(schema.twoFactorCodes.id, row.id));
  return { ok: true };
}

export async function invalidateTwoFactorCodes(
  subscriberId: number,
): Promise<void> {
  const db = getDb();
  await db
    .update(schema.twoFactorCodes)
    .set({ used: 1 })
    .where(eq(schema.twoFactorCodes.subscriberId, subscriberId));
}
