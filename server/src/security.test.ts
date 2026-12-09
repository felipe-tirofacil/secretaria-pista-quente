import { describe, expect, test, beforeEach } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco de teste isolado (DATA_DIR temporario, antes de importar o db).
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-security-test-"));

const { getDb } = await import("./db");
const {
  MAX_LOGIN_ATTEMPTS,
  checkLoginAllowed,
  clearLoginAttempts,
  createTwoFactorCode,
  generateTwoFactorCode,
  hashTwoFactorCode,
  lockMessage,
  nextLockMinutes,
  recordLoginFailure,
  verifyTwoFactorCode,
} = await import("./security");
const { runBackup, listBackups, backupDir } = await import("./backup");
import * as schema from "./schema";
import { eq } from "drizzle-orm";

describe("limite de tentativas de login", () => {
  const key = "login:email:teste@exemplo.com";

  beforeEach(async () => {
    await clearLoginAttempts(key);
  });

  test("5 tentativas erradas bloqueiam; a 6a ja encontra bloqueio", async () => {
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS - 1; i++) {
      const s = await recordLoginFailure(key);
      expect(s.allowed).toBe(true);
    }
    const locked = await recordLoginFailure(key);
    expect(locked.allowed).toBe(false);
    expect(locked.retryAfterSeconds).toBeGreaterThan(0);
    const check = await checkLoginAllowed(key);
    expect(check.allowed).toBe(false);
    expect(lockMessage(check.retryAfterSeconds)).toContain("15 minuto");
  });

  test("o bloqueio nunca e permanente: expirou, libera de novo", async () => {
    for (let i = 0; i < MAX_LOGIN_ATTEMPTS; i++) await recordLoginFailure(key);
    expect((await checkLoginAllowed(key)).allowed).toBe(false);
    // Simula o tempo passando: zera o bloqueio no banco.
    const db = getDb();
    await db
      .update(schema.loginAttempts)
      .set({ lockedUntil: new Date(Date.now() - 1000) })
      .where(eq(schema.loginAttempts.key, key));
    expect((await checkLoginAllowed(key)).allowed).toBe(true);
  });

  test("o tempo de bloqueio dobra a cada bloqueio, com teto de 60 minutos", () => {
    expect(nextLockMinutes(0)).toBe(15);
    expect(nextLockMinutes(1)).toBe(30);
    expect(nextLockMinutes(2)).toBe(60);
    expect(nextLockMinutes(10)).toBe(60);
  });

  test("senha certa zera as tentativas", async () => {
    await recordLoginFailure(key);
    await recordLoginFailure(key);
    await clearLoginAttempts(key);
    expect((await checkLoginAllowed(key)).allowed).toBe(true);
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.loginAttempts)
      .where(eq(schema.loginAttempts.key, key));
    expect(rows.length).toBe(0);
  });
});

describe("codigo 2FA", () => {
  test("codigo tem 6 digitos e o hash confere", () => {
    const code = generateTwoFactorCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(hashTwoFactorCode(code)).toBe(hashTwoFactorCode(code));
    expect(hashTwoFactorCode("000000")).not.toBe(hashTwoFactorCode(code));
  });

  test("codigo certo confirma e so vale uma vez", async () => {
    const db = getDb();
    const [sub] = await db
      .insert(schema.subscribers)
      .values({ email: "doisfa@exemplo.com", status: "ativa" })
      .returning({ id: schema.subscribers.id });
    const code = await createTwoFactorCode(sub.id, "doisfa@exemplo.com", "login");
    expect(await verifyTwoFactorCode(sub.id, "login", code)).toEqual({ ok: true });
    // Uso unico: o mesmo codigo nao vale de novo.
    expect((await verifyTwoFactorCode(sub.id, "login", code)).ok).toBe(false);
  });

  test("5 codigos errados invalidam o codigo", async () => {
    const db = getDb();
    const [sub] = await db
      .insert(schema.subscribers)
      .values({ email: "doisfa2@exemplo.com", status: "ativa" })
      .returning({ id: schema.subscribers.id });
    const code = await createTwoFactorCode(sub.id, "doisfa2@exemplo.com", "login");
    for (let i = 0; i < 4; i++) {
      expect((await verifyTwoFactorCode(sub.id, "login", "000000")).ok).toBe(false);
    }
    const fifth = await verifyTwoFactorCode(sub.id, "login", "000000");
    expect(fifth).toEqual({ ok: false, reason: "tentativas" });
    // Nem o codigo certo vale mais depois de invalidado.
    expect((await verifyTwoFactorCode(sub.id, "login", code)).ok).toBe(false);
  });
});

describe("backup do banco", () => {
  test("runBackup cria um arquivo .db valido com os dados", async () => {
    const db = getDb();
    await db
      .insert(schema.subscribers)
      .values({ email: "backup@exemplo.com", status: "ativa" });
    const result = runBackup(new Date("2026-12-09T03:00:00"));
    expect(result.ok).toBe(true);
    expect(result.sizeBytes).toBeGreaterThan(0);
    expect(result.file).toContain("app-2026-12-09-030000.db");
    expect(listBackups().some((b) => b.file === "app-2026-12-09-030000.db")).toBe(true);
    // A copia e um SQLite integro e contem o assinante de teste.
    const { Database } = await import("bun:sqlite");
    const copy = new Database(result.file, { readonly: true });
    const check = copy.query("PRAGMA integrity_check;").get() as { integrity_check: string };
    expect(check.integrity_check).toBe("ok");
    const rows = copy.query("SELECT email FROM subscribers WHERE email='backup@exemplo.com'").all();
    expect(rows.length).toBe(1);
    copy.close();
    expect(backupDir()).toContain("backups");
  });
});
