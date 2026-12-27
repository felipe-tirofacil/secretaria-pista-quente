// Limite de dispositivos por assinante (pedido do Felipe, 11/12/2026).
// Banco de teste isolado (DATA_DIR temporario, antes de importar o db).
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-devices-test-"));

const { getDb } = await import("./db");
const {
  LIMITE_ACESSOS_MSG,
  LIMITE_CELULARES,
  LIMITE_COMPUTADORES,
  UPGRADE_PRECO_MENSAL,
  checkAndRegisterDevice,
  defaultDeviceName,
  detectDeviceTipo,
  adminDeviceStatus,
  deviceSummary,
  effectiveLimits,
  grantManualExtraSlot,
  hashDeviceId,
  listSubscriberDevices,
  renameDevice,
  revokeDevice,
} = await import("./devices");
import { eq } from "drizzle-orm";
import * as schema from "./schema";

async function novoAssinante(email: string) {
  const db = getDb();
  const [sub] = await db
    .insert(schema.subscribers)
    .values({ email, status: "ativa" })
    .returning();
  return sub!;
}

const UA_PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";
const UA_CEL = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148";

describe("limite de dispositivos — regras base", () => {
  test("texto exato da janela Limite de acessos", () => {
    expect(LIMITE_ACESSOS_MSG).toBe(
      "Limite de acessos atingido. Para liberar este dispositivo, faça um upgrade no plano por R$ 10,77 por mês por dispositivo. Compre aqui e libere seu acesso!",
    );
  });
  test("upgrade custa R$ 10,77 por mes por dispositivo", () => {
    expect(UPGRADE_PRECO_MENSAL).toBe(10.77);
  });
  test("tipo vem do aparelho, nunca do IP", () => {
    expect(detectDeviceTipo(UA_PC)).toBe("computador");
    expect(detectDeviceTipo(UA_CEL)).toBe("celular");
    expect(detectDeviceTipo("", "celular")).toBe("celular");
    expect(detectDeviceTipo(UA_CEL, "computador")).toBe("computador");
  });
  test("o hash do aparelho nao revela o identificador", () => {
    const h = hashDeviceId("aparelho-123");
    expect(h).not.toContain("aparelho-123");
    expect(hashDeviceId("aparelho-123")).toBe(h);
    expect(hashDeviceId("aparelho-456")).not.toBe(h);
  });
  test("nome padrao por tipo", () => {
    expect(defaultDeviceName("computador")).toBe("Computador");
    expect(defaultDeviceName("celular")).toBe("Celular");
  });
});

describe("limite de dispositivos — registro e bloqueio", () => {
  test("conta do dono nao tem limite de acessos (ordem do Felipe, 13/12/2026)", async () => {
    // O e-mail do dono pode ja existir no banco de teste (outro arquivo).
    const db = getDb();
    const existente = await db
      .select()
      .from(schema.subscribers)
      .where(eq(schema.subscribers.email, "iatfelipecruz@gmail.com"))
      .limit(1);
    const dono =
      existente[0] ?? (await novoAssinante("iatfelipecruz@gmail.com"));
    for (let i = 0; i < LIMITE_COMPUTADORES + 3; i++) {
      const r = await checkAndRegisterDevice(dono, `pc-dono-${i}`, UA_PC);
      expect(r.allowed).toBe(true);
    }
    for (let i = 0; i < LIMITE_CELULARES + 2; i++) {
      const r = await checkAndRegisterDevice(dono, `cel-dono-${i}`, UA_CEL);
      expect(r.allowed).toBe(true);
    }
  });
  test("mesmo aparelho entra de novo sem gastar vaga", async () => {
    const sub = await novoAssinante("mesmo@exemplo.com");
    const a = await checkAndRegisterDevice(sub, "pc-mesmo", UA_PC);
    expect(a.allowed).toBe(true);
    const b = await checkAndRegisterDevice(sub, "pc-mesmo", UA_PC);
    expect(b.allowed).toBe(true);
    if (b.allowed) expect(b.isNew).toBe(false);
    expect((await listSubscriberDevices(sub.id)).length).toBe(1);
  });

  test("computador alem do limite e bloqueado, sem revelar o limite", async () => {
    const sub = await novoAssinante("limite-pc@exemplo.com");
    for (let i = 1; i <= LIMITE_COMPUTADORES; i++) {
      const r = await checkAndRegisterDevice(sub, `pc-${i}`, UA_PC);
      expect(r.allowed).toBe(true);
    }
    const bloqueado = await checkAndRegisterDevice(sub, "pc-extra", UA_PC);
    expect(bloqueado.allowed).toBe(false);
    if (!bloqueado.allowed) {
      // A resposta do bloqueio NAO carrega o limite nem a contagem:
      // o assinante so descobre o limite na janela, ao ultrapassar.
      expect(bloqueado).not.toHaveProperty("limite");
      expect(bloqueado).not.toHaveProperty("usados");
      expect(bloqueado.tipo).toBe("computador");
      expect(bloqueado.dispositivos.length).toBe(LIMITE_COMPUTADORES);
    }
  });

  test("celular tem limite proprio, separado do computador", async () => {
    const sub = await novoAssinante("limite-cel@exemplo.com");
    for (let i = 1; i <= LIMITE_COMPUTADORES; i++) {
      expect((await checkAndRegisterDevice(sub, `pc-${i}`, UA_PC)).allowed).toBe(true);
    }
    // Computadores cheios nao bloqueiam o primeiro celular.
    expect((await checkAndRegisterDevice(sub, "cel-1", UA_CEL)).allowed).toBe(true);
    expect((await checkAndRegisterDevice(sub, "cel-2", UA_CEL)).allowed).toBe(true);
    const bloqueado = await checkAndRegisterDevice(sub, "cel-3", UA_CEL);
    expect(bloqueado.allowed).toBe(false);
    if (!bloqueado.allowed) expect(bloqueado.tipo).toBe("celular");
  });

  test("desconectar libera a vaga na hora", async () => {
    const sub = await novoAssinante("libera@exemplo.com");
    for (let i = 1; i <= LIMITE_COMPUTADORES; i++) {
      await checkAndRegisterDevice(sub, `pc-${i}`, UA_PC);
    }
    expect((await checkAndRegisterDevice(sub, "pc-extra", UA_PC)).allowed).toBe(false);
    const lista = await listSubscriberDevices(sub.id);
    const alvo = lista.find((d) => d.deviceHash === hashDeviceId("pc-2"))!;
    expect((await revokeDevice(sub.id, alvo.id)).ok).toBe(true);
    expect((await checkAndRegisterDevice(sub, "pc-extra", UA_PC)).allowed).toBe(true);
    expect((await listSubscriberDevices(sub.id)).length).toBe(LIMITE_COMPUTADORES);
  });

  test("aparelho desconectado volta reativando a mesma linha, sem erro unico", async () => {
    const sub = await novoAssinante("reativa@exemplo.com");
    const primeiro = await checkAndRegisterDevice(sub, "cel-reativa", UA_CEL);
    expect(primeiro.allowed).toBe(true);
    const lista = await listSubscriberDevices(sub.id);
    expect((await revokeDevice(sub.id, lista[0]!.id)).ok).toBe(true);
    expect((await listSubscriberDevices(sub.id)).length).toBe(0);

    const voltou = await checkAndRegisterDevice(sub, "cel-reativa", UA_CEL);
    expect(voltou.allowed).toBe(true);
    if (voltou.allowed) {
      expect(voltou.isNew).toBe(false);
      expect(voltou.device.id).toBe(lista[0]!.id);
      expect(voltou.device.tipo).toBe("celular");
      expect(voltou.device.revogado).toBe(0);
    }
    expect((await listSubscriberDevices(sub.id)).length).toBe(1);
  });

  test("aparelho desconectado nao volta se as vagas do tipo lotaram", async () => {
    const sub = await novoAssinante("reativa-sem-vaga@exemplo.com");
    await checkAndRegisterDevice(sub, "cel-antigo", UA_CEL);
    const antigo = (await listSubscriberDevices(sub.id))[0]!;
    await revokeDevice(sub.id, antigo.id);
    for (let i = 1; i <= LIMITE_CELULARES; i++) {
      expect((await checkAndRegisterDevice(sub, `cel-novo-${i}`, UA_CEL)).allowed).toBe(true);
    }
    const bloqueado = await checkAndRegisterDevice(sub, "cel-antigo", UA_CEL);
    expect(bloqueado.allowed).toBe(false);
    if (!bloqueado.allowed) expect(bloqueado.tipo).toBe("celular");
    expect((await listSubscriberDevices(sub.id)).length).toBe(LIMITE_CELULARES);
  });

  test("reativacao corrige celular classificado como computador", async () => {
    const sub = await novoAssinante("reativa-tipo@exemplo.com");
    await checkAndRegisterDevice(sub, "aparelho-tipo", UA_PC, "computador");
    const antigo = (await listSubscriberDevices(sub.id))[0]!;
    expect(antigo.tipo).toBe("computador");
    await revokeDevice(sub.id, antigo.id);
    const voltou = await checkAndRegisterDevice(sub, "aparelho-tipo", UA_CEL, "celular");
    expect(voltou.allowed).toBe(true);
    if (voltou.allowed) {
      expect(voltou.device.id).toBe(antigo.id);
      expect(voltou.device.tipo).toBe("celular");
      expect(voltou.device.nome).toBe("Celular");
    }
  });

  test("desconectar aparelho de outro assinante nao funciona", async () => {
    const a = await novoAssinante("dono@exemplo.com");
    const b = await novoAssinante("outro@exemplo.com");
    await checkAndRegisterDevice(a, "pc-dono", UA_PC);
    const lista = await listSubscriberDevices(a.id);
    expect((await revokeDevice(b.id, lista[0]!.id)).ok).toBe(false);
    expect((await listSubscriberDevices(a.id)).length).toBe(1);
  });

  test("upgrade aprovado soma uma vaga extra", async () => {
    const sub = await novoAssinante("upgrade@exemplo.com");
    for (let i = 1; i <= LIMITE_COMPUTADORES; i++) {
      await checkAndRegisterDevice(sub, `pc-${i}`, UA_PC);
    }
    expect((await checkAndRegisterDevice(sub, "pc-extra", UA_PC)).allowed).toBe(false);
    const db = getDb();
    await db.insert(schema.deviceUpgrades).values({
      subscriberId: sub.id,
      email: sub.email,
      tipo: "computador",
      quantidade: 1,
      status: "aprovada",
      asaasPaymentId: "pay_teste",
    });
    expect((await effectiveLimits(sub.id)).computador).toBe(LIMITE_COMPUTADORES + 1);
    expect((await checkAndRegisterDevice(sub, "pc-extra", UA_PC)).allowed).toBe(true);
    // Upgrade pendente (ainda nao pago) nao libera nada.
    const sub2 = await novoAssinante("upgrade-pendente@exemplo.com");
    await db.insert(schema.deviceUpgrades).values({
      subscriberId: sub2.id,
      email: sub2.email,
      tipo: "celular",
      quantidade: 1,
      status: "pendente",
    });
    expect((await effectiveLimits(sub2.id)).celular).toBe(LIMITE_CELULARES);
  });
});

describe("limite de dispositivos — painel (renomear, sem mostrar o limite)", () => {
  test("renomear salva o nome e o painel nao expoe limite nem contagem", async () => {
    const sub = await novoAssinante("painel@exemplo.com");
    await checkAndRegisterDevice(sub, "pc-1", UA_PC);
    await checkAndRegisterDevice(sub, "cel-1", UA_CEL);
    const lista = await listSubscriberDevices(sub.id);
    const pc = lista.find((d) => d.tipo === "computador")!;
    expect((await renameDevice(sub.id, pc.id, "PC do escritório")).ok).toBe(true);
    expect((await renameDevice(sub.id, pc.id, "   ")).ok).toBe(false);
    expect((await renameDevice(sub.id, 999999, "Outro")).ok).toBe(false);
    const depois = await listSubscriberDevices(sub.id);
    expect(depois.find((d) => d.id === pc.id)?.nome).toBe("PC do escritório");
    const resumo = await deviceSummary(sub.id, null);
    expect(resumo).not.toHaveProperty("limites");
    expect(resumo).not.toHaveProperty("base");
    expect(resumo).not.toHaveProperty("extras");
    expect(resumo).not.toHaveProperty("usados");
    expect(resumo.dispositivos.length).toBe(2);
    expect(resumo.dispositivos[0]).toHaveProperty("nome");
    expect(resumo.dispositivos[0]).toHaveProperty("ultimoAcesso");
    expect(resumo.dispositivos[0]).toHaveProperty("tipo");
  });
});

describe("limite de dispositivos — liberação manual do dono", () => {
  test("soma uma vaga de celular sem cobrança e sem repetir a mesma ordem", async () => {
    const sub = await novoAssinante("manual-celular@exemplo.com");
    const antes = await adminDeviceStatus(sub);
    expect(antes.limites.celular).toBe(LIMITE_CELULARES);
    expect(antes.limites.computador).toBe(LIMITE_COMPUTADORES);

    const primeira = await grantManualExtraSlot(sub, "celular", "ordem-teste-20261227");
    expect(primeira).toMatchObject({ ok: true, created: true });
    const repetida = await grantManualExtraSlot(sub, "celular", "ordem-teste-20261227");
    expect(repetida).toMatchObject({ ok: true, created: false });

    const depois = await adminDeviceStatus(sub);
    expect(depois.extras.celular).toBe(1);
    expect(depois.limites.celular).toBe(LIMITE_CELULARES + 1);
    expect(depois.limites.computador).toBe(LIMITE_COMPUTADORES);
    expect(depois.upgrades).toHaveLength(1);
    expect(depois.upgrades[0]).toMatchObject({
      tipo: "celular",
      quantidade: 1,
      precoMensalCentavos: 0,
      status: "aprovada",
      referencia: "manual:ordem-teste-20261227",
    });
  });
});
