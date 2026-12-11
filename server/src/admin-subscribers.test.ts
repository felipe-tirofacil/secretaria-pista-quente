// Admin: lista e contagem de assinantes (11/12/2026) — testes do endpoint
// GET /api/admin/subscribers: so o dono (e-mail do Felipe) ou o
// x-admin-token do servidor. Nunca devolve senha, hash, token de acesso
// ou id de pedido/assinatura da Kiwify.
import { describe, expect, test, beforeAll } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Banco de teste isolado (DATA_DIR temporario, antes de importar o db).
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-admin-subs-test-"));

const { getDb } = await import("./db");
const { createSession, SESSION_COOKIE } = await import("./auth");
const { handleApi } = await import("./routes");
import * as schema from "./schema";

const FELIPE = "iatfelipecruz@gmail.com";

async function seed() {
  const db = getDb();
  const now = new Date();
  const rows = [
    {
      email: FELIPE,
      nome: "Felipe Cruz",
      status: "ativa" as const,
      senhaHash: "hash-falso",
      plano: "",
      kiwifySubscriptionId: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      email: "assessoria@exemplo.com",
      nome: "",
      status: "aguardando_primeiro_acesso" as const,
      senhaHash: "",
      plano: "",
      kiwifySubscriptionId: "",
      createdAt: now,
      updatedAt: now,
    },
    {
      email: "pagante@exemplo.com",
      nome: "Pagante",
      status: "ativa" as const,
      senhaHash: "hash-falso",
      plano: "mensal",
      kiwifySubscriptionId: "sub_teste",
      createdAt: now,
      updatedAt: now,
    },
  ];
  const ids: Record<string, number> = {};
  for (const r of rows) {
    const [saved] = await db.insert(schema.subscribers).values(r).returning({ id: schema.subscribers.id });
    ids[r.email] = saved.id;
  }
  return ids;
}

let ids: Record<string, number>;
let subs: Record<string, any>;

beforeAll(async () => {
  ids = await seed();
  const db = getDb();
  subs = {};
  for (const row of await db.select().from(schema.subscribers)) subs[row.email] = row;
});

function callAdmin(headers: Record<string, string> = {}) {
  return handleApi(
    new Request("http://localhost/api/admin/subscribers", { headers }),
    new URL("http://localhost/api/admin/subscribers"),
  );
}

describe("GET /api/admin/subscribers", () => {
  test("dono ve contagens e lista sem nenhuma credencial", async () => {
    const { token } = await createSession(subs[FELIPE]);
    const res = await callAdmin({ cookie: `${SESSION_COOKIE}=${token}` });
    expect(res?.status).toBe(200);
    const body = (await res!.json()) as any;
    expect(body.ok).toBe(true);
    expect(body.counts).toEqual({ total: 3, gratis: 2, pagos: 1, aguardandoPrimeiroAcesso: 1 });
    expect(body.subscribers).toHaveLength(3);
    const felipe = body.subscribers.find((s: any) => s.email === FELIPE);
    expect(felipe.temSenha).toBe(true);
    expect(felipe.origem).toBe("gratis");
    const assessoria = body.subscribers.find((s: any) => s.email === "assessoria@exemplo.com");
    expect(assessoria.temSenha).toBe(false);
    expect(assessoria.status).toBe("aguardando_primeiro_acesso");
    const pagante = body.subscribers.find((s: any) => s.email === "pagante@exemplo.com");
    expect(pagante.origem).toBe("kiwify");
    for (const s of body.subscribers) {
      expect(s).not.toHaveProperty("senhaHash");
      expect(s).not.toHaveProperty("accessToken");
      expect(s).not.toHaveProperty("kiwifySubscriptionId");
      expect(s).not.toHaveProperty("kiwifyOrderId");
    }
  });

  test("outro assinante recebe 403", async () => {
    const { token } = await createSession(subs["pagante@exemplo.com"]);
    const res = await callAdmin({ cookie: `${SESSION_COOKIE}=${token}` });
    expect(res?.status).toBe(403);
  });

  test("sem sessao recebe 401", async () => {
    const res = await callAdmin();
    expect(res?.status).toBe(401);
  });
});
