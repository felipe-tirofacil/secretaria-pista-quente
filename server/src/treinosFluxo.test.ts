// Fluxo do registro de treino: atleta marca treino feito com
// pontuação e foto, edita, outro atleta não vê a foto, exclui.
import { beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-treinos-test-"));
const { getDb } = await import("./db");
const { createSession, SESSION_COOKIE } = await import("./auth");
const { handleApi } = await import("./routes");
import * as schema from "./schema";

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
let cookieAtleta = "";
let cookieOutro = "";
let inviteToken = "";

async function call(path: string, cookie: string, body?: unknown, method?: string) {
  const res = await handleApi(new Request(`http://localhost${path}`, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { cookie, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), new URL(`http://localhost${path}`));
  const tipo = res.headers.get("content-type") ?? "";
  return { status: res.status, data: tipo.includes("json") ? await res.json() as any : null, setCookie: res.headers.get("set-cookie") ?? "" };
}

beforeAll(async () => {
  const now = new Date();
  const [sub] = await getDb().insert(schema.subscribers).values({
    email: "clube-treino@exemplo.com", nome: "Clube Treino", status: "ativa" as const, senhaHash: "hash-falso",
    plano: "", kiwifySubscriptionId: "", createdAt: now, updatedAt: now,
  }).returning();
  const cookieClube = `${SESSION_COOKIE}=${(await createSession(sub)).token}`;
  inviteToken = (await call("/api/clube/atletas/link", cookieClube)).data.inviteToken;
  const a = await call("/api/atleta/cadastro", "", { inviteToken, nome: "Atleta Um", whatsapp: "(22) 98888-0011", email: "um@exemplo.com", password: "senha-teste-123", deviceId: "aparelho-um-1234567" });
  cookieAtleta = a.setCookie.split(";")[0];
  const b = await call("/api/atleta/cadastro", "", { inviteToken, nome: "Atleta Dois", whatsapp: "(22) 98888-0022", email: "dois@exemplo.com", password: "senha-teste-123", deviceId: "aparelho-dois-12345" });
  cookieOutro = b.setCookie.split(";")[0];
});

describe("registro de treino do atleta — fluxo", () => {
  test("marca, lista, foto privada, edita e exclui", async () => {
    const hoje = new Date();
    const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
    const acima = await call("/api/atleta/treinos", cookieAtleta, { modeloId: "serie-relampago", data: iso, pontuacao: 51 });
    expect(acima.status).toBe(400);
    const criado = await call("/api/atleta/treinos", cookieAtleta, {
      modeloId: "precisao-classica", data: iso, pontuacao: 87, observacao: "com amigo",
      dataBase64: PNG_1PX, fotoNome: "alvo.png",
    });
    expect(criado.status).toBe(200);
    expect(criado.data.treinos).toHaveLength(1);
    const id = criado.data.treinos[0].id;
    expect(criado.data.treinos[0].fotoUrl).toBe(`/api/atleta/treinos/${id}/foto`);

    const foto = await call(`/api/atleta/treinos/${id}/foto`, cookieAtleta);
    expect(foto.status).toBe(200);
    const fotoOutro = await call(`/api/atleta/treinos/${id}/foto`, cookieOutro);
    expect(fotoOutro.status).toBe(404);
    const listaOutro = await call("/api/atleta/treinos", cookieOutro);
    expect(listaOutro.data.treinos).toHaveLength(0);

    const editado = await call(`/api/atleta/treinos/${id}`, cookieAtleta, { pontuacao: 91 }, "PATCH");
    expect(editado.data.treinos[0].pontuacao).toBe(91);
    const excluido = await call(`/api/atleta/treinos/${id}`, cookieAtleta, undefined, "DELETE");
    expect(excluido.data.treinos).toHaveLength(0);
  });
});
