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

  test("estado do servidor mostra aparelhos e clubes vinculados", async () => {
    const db = getDb();
    const [atleta] = await db.insert(schema.athletes).values({
      email: "push3@exemplo.com", nome: "Atleta Estado", whatsapp: "22999990002", senhaHash: "x",
    }).returning();
    await db.insert(schema.clubSettings).values({
      subscriberEmail: "clube@exemplo.com", clubeNome: "Clube Exemplo", atletaInviteToken: "token-estado-teste",
    }).onConflictDoNothing();
    await db.insert(schema.athleteClubMemberships).values({
      athleteId: atleta!.id, subscriberEmail: "clube@exemplo.com",
    });
    let estado = await push.estadoPushAtleta(atleta!.id);
    expect(estado.aparelhos).toBe(0);
    expect(estado.clubes).toEqual(["Clube Exemplo"]);
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/push-teste-3"), "teste");
    estado = await push.estadoPushAtleta(atleta!.id);
    expect(estado.aparelhos).toBe(1);
    expect(estado.endpoints).toEqual(["https://127.0.0.1:9/push-teste-3"]);
    const teste = await push.notificarTeste(atleta!.id);
    expect(teste.aparelhos).toBe(1);
    expect(teste.enviados).toBe(0);
  });

  test("reativar no mesmo aparelho não vira aparelho novo", async () => {
    const db = getDb();
    const [atleta] = await db.insert(schema.athletes).values({
      email: "push4@exemplo.com", nome: "Atleta Reativa", whatsapp: "22999990003", senhaHash: "x",
    }).returning();
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
    const dev = "aparelho-teste-1234567890";
    // Legado: ativações antigas sem device_id, mesmo navegador.
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/old1"), ua);
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/old2"), ua);
    expect((await push.assinaturasDoAtleta(atleta!.id)).length).toBe(2);
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/new1"), ua, dev, "https://127.0.0.1:9/old2");
    let subs = await push.assinaturasDoAtleta(atleta!.id);
    expect(subs.length).toBe(1);
    expect(subs[0]!.endpoint).toBe("https://127.0.0.1:9/new1");
    // Reativar de novo: continua 1.
    await push.salvarAssinaturaPush(atleta!.id, assinaturaFalsa("https://127.0.0.1:9/new2"), ua, dev, "https://127.0.0.1:9/new1");
    subs = await push.assinaturasDoAtleta(atleta!.id);
    expect(subs.length).toBe(1);
    // Teste só para o endpoint atual.
    const teste = await push.notificarTeste(atleta!.id, "https://127.0.0.1:9/new2");
    expect(teste.aparelhos).toBe(1);
    const testeErrado = await push.notificarTeste(atleta!.id, "https://127.0.0.1:9/nao-existe");
    expect(testeErrado.aparelhos).toBe(0);
  });

  test("aviso manual tem etiqueta única: iPhone não substitui em silêncio", () => {
    // Regressão 30/12/2026: botão Avisar prova encerrada enviava com
    // a mesma etiqueta do aviso automático e o iPhone trocava a
    // notificação anterior sem faixa nem som.
    const a = push.tagAvisoManual("ranking-7", 1000);
    const b = push.tagAvisoManual("ranking-7", 2000);
    expect(a).not.toBe(b);
    expect(a.startsWith("ranking-7-")).toBe(true);
  });

  test("chave pública VAPID é gerada e estável", async () => {
    const a = await push.pushPublicKey();
    const b = await push.pushPublicKey();
    expect(a.length).toBeGreaterThan(40);
    expect(a).toBe(b);
  });
});

describe("vencimento de documentos", () => {
  test("CR/CRAF começam em 60 dias e GT em 37", () => {
    expect(push.marcoVencimentoDocumento(61, "cr")).toBeNull();
    expect(push.marcoVencimentoDocumento(60, "cr")).toBe("60");
    expect(push.marcoVencimentoDocumento(45, "craf")).toBe("60");
    expect(push.marcoVencimentoDocumento(30, "cr")).toBe("30");
    expect(push.marcoVencimentoDocumento(27, "craf")).toBe("30");
    expect(push.marcoVencimentoDocumento(25, "cr")).toBe("25");
    expect(push.marcoVencimentoDocumento(10, "craf")).toBe("10");
    expect(push.marcoVencimentoDocumento(5, "cr")).toBe("5");
    expect(push.marcoVencimentoDocumento(45, "guia_transito")).toBeNull();
    expect(push.marcoVencimentoDocumento(37, "guia_transito")).toBe("37");
    expect(push.marcoVencimentoDocumento(15, "cr")).toBe("15");
    expect(push.marcoVencimentoDocumento(7, "craf")).toBe("10");
    expect(push.marcoVencimentoDocumento(2, "guia_transito")).toBe("2");
    expect(push.marcoVencimentoDocumento(1, "guia_transito")).toBe("1");
    expect(push.marcoVencimentoDocumento(0, "guia_transito")).toBe("0");
    expect(push.marcoVencimentoDocumento(-1, "cr")).toBe("vencido-0");
    expect(push.marcoVencimentoDocumento(-6, "craf")).toBe("vencido-1");
    expect(push.marcoVencimentoDocumento(-30, "guia_transito")).toBe("vencido");
  });
  test("dias calculados no fuso de São Paulo", () => {
    expect(push.diasParaVencerDocumento("2027-01-01", new Date("2026-12-30T02:00:00Z"))).toBe(3);
  });
});
