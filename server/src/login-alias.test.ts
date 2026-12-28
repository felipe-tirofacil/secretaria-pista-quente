// Alias de login do dono (27/12/2026): "felipecruz" entra na conta de
// dono da Secretaria com a mesma senha da conta. Nenhum outro usuario
// sem @ vira alias de outra conta.
import { describe, expect, test, beforeAll } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco de teste isolado (DATA_DIR temporario, antes de importar o db).
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-login-alias-test-"));

const { getDb } = await import("./db");
const { hashPassword, resolveLoginEmail } = await import("./auth");
const { handleApi } = await import("./routes");
import * as schema from "./schema";

const SENHA_DONO = "senha-teste-do-dono-123";

beforeAll(async () => {
  const db = getDb();
  const now = new Date();
  await db.insert(schema.subscribers).values([
    {
      email: "iatfelipecruz@gmail.com",
      nome: "Felipe Cruz",
      status: "ativa" as const,
      senhaHash: await hashPassword(SENHA_DONO),
      plano: "",
      kiwifySubscriptionId: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      email: "pagante@exemplo.com",
      nome: "Pagante",
      status: "ativa" as const,
      senhaHash: await hashPassword("senha-do-pagante-123"),
      plano: "mensal",
      kiwifySubscriptionId: "sub_teste",
      createdAt: now,
      updatedAt: now,
    },
  ]);
});

async function login(email: string, password: string) {
  const res = await handleApi(
    new Request("http://localhost/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password, deviceId: "aparelho-de-teste" }),
    }),
    new URL("http://localhost/api/login"),
  );
  return { res: res!, body: (await res!.json()) as any };
}

describe("alias felipecruz no login da Secretaria", () => {
  test("resolveLoginEmail so traduz o alias do dono", () => {
    expect(resolveLoginEmail("felipecruz")).toBe("iatfelipecruz@gmail.com");
    expect(resolveLoginEmail("  FelipeCruz ")).toBe("iatfelipecruz@gmail.com");
    expect(resolveLoginEmail("pagante@exemplo.com")).toBe("pagante@exemplo.com");
    expect(resolveLoginEmail("pagante")).toBe("pagante");
    expect(resolveLoginEmail("felipecruz@exemplo.com")).toBe("felipecruz@exemplo.com");
  });

  test("alias com senha errada e recusado como senha incorreta", async () => {
    const { body } = await login("felipecruz", "senha-errada-123");
    expect(body.ok).toBe(false);
    expect(body.status).toBe("senha_incorreta");
  });

  test("usuario sem @ de outra conta nao vira alias", async () => {
    const { body } = await login("pagante", "senha-do-pagante-123");
    expect(body.ok).toBe(false);
    expect(body.status).toBe("nao_encontrado");
  });

  test("alias com a senha da conta de dono entra e cria sessao", async () => {
    const { res, body } = await login("felipecruz", SENHA_DONO);
    expect(body.ok).toBe(true);
    expect(body.status).toBe("ativa");
    expect(res.headers.get("set-cookie") ?? "").toContain("spq_session=");
  });

  test("e-mail da conta continua entrando normalmente", async () => {
    const { body } = await login("iatfelipecruz@gmail.com", SENHA_DONO);
    expect(body.ok).toBe(true);
  });
});
