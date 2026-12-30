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
    expect(excluido.data.espaco).toMatchObject({ fotos: 0, limite: 50, extraAtivo: false });
  });

  test("limite de 50 fotos: avisa, não apaga sem confirmar e foto pesada é recusada", async () => {
    const atletas = await getDb().select().from(schema.athletes);
    const um = atletas.find((a) => a.email === "um@exemplo.com")!;
    for (let i = 0; i < 50; i++)
      await getDb().insert(schema.athleteTrainingRecords).values({
        athleteId: um.id, modeloId: "precisao-classica", data: "2026-12-01",
        pontuacao: 50, pontuacaoMaxima: 100, fotoPath: `atleta-treinos/fake-${i}.png`,
        fotoNome: "alvo.png", fotoTipo: "image/png",
      });
    const pesada = Buffer.alloc(301 * 1024, 1).toString("base64");
    const recusada = await call("/api/atleta/treinos", cookieAtleta, {
      modeloId: "precisao-classica", data: "2026-12-02", pontuacao: 60, dataBase64: pesada, fotoNome: "alvo.png",
    });
    expect(recusada.status).toBe(400);
    expect(recusada.data.message).toContain("300 KB");

    const semConfirmar = await call("/api/atleta/treinos", cookieAtleta, {
      modeloId: "precisao-classica", data: "2026-12-02", pontuacao: 60, dataBase64: PNG_1PX, fotoNome: "alvo.png",
    });
    expect(semConfirmar.status).toBe(409);
    expect(semConfirmar.data.codigo).toBe("limite_fotos");
    expect(semConfirmar.data.espaco.fotos).toBe(50);
    let lista = await call("/api/atleta/treinos", cookieAtleta);
    expect(lista.data.treinos.filter((t: any) => t.fotoUrl)).toHaveLength(50);
    expect(lista.data.treinos).toHaveLength(50);

    const confirmado = await call("/api/atleta/treinos", cookieAtleta, {
      modeloId: "precisao-classica", data: "2026-12-02", pontuacao: 60,
      dataBase64: PNG_1PX, fotoNome: "alvo.png", confirmarApagarAntiga: true,
    });
    expect(confirmado.status).toBe(200);
    // Apagou só a foto mais antiga: o treino dela continua, total 51
    // treinos e 50 fotos.
    expect(confirmado.data.treinos).toHaveLength(51);
    expect(confirmado.data.treinos.filter((t: any) => t.fotoUrl)).toHaveLength(50);
    expect(confirmado.data.espaco.fotos).toBe(50);

    // Espaço extra ativo mantém todas: a 51ª foto entra sem apagar.
    await getDb().insert(schema.athleteStorageSubscriptions).values({
      athleteId: um.id, plano: "mensal", status: "ativa",
      pagoAte: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    });
    const comExtra = await call("/api/atleta/treinos", cookieAtleta, {
      modeloId: "precisao-classica", data: "2026-12-03", pontuacao: 61, dataBase64: PNG_1PX, fotoNome: "alvo.png",
    });
    expect(comExtra.status).toBe(200);
    expect(comExtra.data.espaco).toMatchObject({ fotos: 51, extraAtivo: true });
  });
});
