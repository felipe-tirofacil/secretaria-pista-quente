// Notificações do atleta: opt-in salvo por aparelho, evento único
// sem duplicar e assinatura inválida recusada.
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createECDH, randomBytes } from "node:crypto";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-push-test-"));
const { getDb } = await import("./db");
const push = await import("./atletaPush");
import * as schema from "./schema";

function assinaturaFalsa(endpoint: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    endpoint,
    keys: {
      p256dh: ecdh.getPublicKey().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    },
  };
}

describe("push do atleta", () => {
  test("assinatura inválida é recusada", () => {
    expect(push.subscriptionValida({ endpoint: "http://x", keys: {} })).toBeNull();
    expect(push.subscriptionValida(assinaturaFalsa("https://push.exemplo/abc"))).not.toBeNull();
  });

  test("opt-in salva por aparelho e evento não duplica", async () => {
    const db = getDb();
    const [atleta] = await db.insert(schema.athletes).values({
      email: "push@exemplo.com", nome: "Atleta Push", whatsapp: "22999990000", senhaHash: "x",
    }).returning();
    const sub = assinaturaFalsa("https://127.0.0.1:9/push-teste");
    expect(await push.salvarAssinaturaPush(atleta!.id, sub, "teste")).not.toBeNull();
    expect((await push.assinaturasDoAtleta(atleta!.id)).length).toBe(1);
    // Mesmo aparelho de novo: atualiza, não duplica.
    await push.salvarAssinaturaPush(atleta!.id, sub, "teste");
    expect((await push.assinaturasDoAtleta(atleta!.id)).length).toBe(1);

    const payload = { title: "🏆 Nova competição", body: "Prova", url: "/atleta", tag: "competicao-1" };
    const primeira = await push.notificarAtletas("nova-competicao:999", new Map([[atleta!.id, payload]]));
    expect(primeira.duplicado).toBe(false);
    const segunda = await push.notificarAtletas("nova-competicao:999", new Map([[atleta!.id, payload]]));
    expect(segunda.duplicado).toBe(true);
    expect(segunda.enviados).toBe(0);

    await push.removerAssinaturaPush(atleta!.id, sub.endpoint);
    expect((await push.assinaturasDoAtleta(atleta!.id)).length).toBe(0);
  });

  test("sem opt-in o evento não queima: ativar depois ainda recebe", async () => {
    const db = getDb();
    const [atleta] = await db.insert(schema.athletes).values({
      email: "push2@exemplo.com", nome: "Atleta Sem Push", whatsapp: "22999990001", senhaHash: "x",
    }).returning();
    const payload = { title: "🏆 Nova competição", body: "Prova", url: "/atleta", tag: "competicao-2" };
    const semPush = await push.notificarAtletas("nova-competicao:1000", new Map([[atleta!.id, payload]]));
    expect(semPush.atletasComPush).toBe(0);
    expect(semPush.duplicado).toBe(false);
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/push-teste-2"), "teste");
    const depois = await push.notificarAtletas("nova-competicao:1000", new Map([[atleta!.id, payload]]));
    expect(depois.duplicado).toBe(false);
    expect(depois.atletasComPush).toBe(1);
  });

  test("chave pública VAPID é gerada e estável", async () => {
    const a = await push.pushPublicKey();
    const b = await push.pushPublicKey();
    expect(a.length).toBeGreaterThan(40);
    expect(a).toBe(b);
  });
});
