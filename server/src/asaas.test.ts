// Webhook Asaas — venda direta do simulado (15/12/2026) + assinatura.
// Banco de teste isolado e e-mail em modo log: nenhum e-mail real sai,
// nenhuma chamada real ao Asaas acontece (fetch do cliente e simulado).
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-asaas-simulado-test-"));
process.env.EMAIL_PROVIDER = "log";
process.env.ASAAS_API_KEY = "chave-de-teste-sem-valor-real";

const { asaasLinkTarget, asaasEventToKiwifyEvent, handleAsaasWebhook } =
  await import("./asaas");
const { SIMULADO_ASAAS_LINKS, accessCodeFor, checkSimuladoAccess } =
  await import("./simulado");
const { getDb } = await import("./db");
import * as schema from "./schema";

// Cliente do Asaas simulado: o webhook busca e-mail/nome pelo id.
const clientes: Record<string, { email: string; name: string }> = {
  cus_combo: { email: "Aluno.Combo@Exemplo.com", name: "Aluno Combo" },
  cus_essencial: { email: "aluna.essencial@exemplo.com", name: "Aluna Essencial" },
  cus_assinante: { email: "assinante@exemplo.com", name: "Assinante Teste" },
  cus_sem_email: { email: "", name: "Sem Email" },
};
const fetchOriginal = globalThis.fetch;
beforeAll(() => {
  globalThis.fetch = (async (input: any) => {
    const url = String(input);
    const id = url.split("/customers/")[1] ?? "";
    const cliente = clientes[id];
    if (!cliente) return new Response("{}", { status: 404 });
    return Response.json(cliente);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = fetchOriginal;
});

function payload(event: string, paymentLink: string, paymentId: string, customer: string) {
  return {
    event,
    payment: { id: paymentId, paymentLink, customer, subscription: "" },
  };
}

describe("webhook Asaas — destino pelo link de pagamento", () => {
  test("os 8 links do simulado apontam para o produto certo", () => {
    expect(asaasLinkTarget(SIMULADO_ASAAS_LINKS.essencial.pix.id)).toEqual({
      tipo: "simulado",
      productKey: "essencial",
    });
    expect(asaasLinkTarget(SIMULADO_ASAAS_LINKS.essencial.boletoCartao.id)).toEqual({
      tipo: "simulado",
      productKey: "essencial",
    });
    expect(asaasLinkTarget(SIMULADO_ASAAS_LINKS.avancado.pix.id)).toEqual({
      tipo: "simulado",
      productKey: "avancado",
    });
    expect(asaasLinkTarget(SIMULADO_ASAAS_LINKS.video.boletoCartao.id)).toEqual({
      tipo: "simulado",
      productKey: "video",
    });
    expect(asaasLinkTarget(SIMULADO_ASAAS_LINKS.combo.pix.id)).toEqual({
      tipo: "simulado",
      productKey: "combo",
    });
  });
  test("links da assinatura continuam assinatura; desconhecido e ignorado", () => {
    expect(asaasLinkTarget("4m3j9j262uq5s7b3")).toEqual({ tipo: "assinatura" });
    expect(asaasLinkTarget("4c1ef4y4l67qp7pw")).toEqual({ tipo: "assinatura" });
    expect(asaasLinkTarget("link-que-nao-existe")).toBeNull();
    expect(asaasLinkTarget("")).toBeNull();
  });
  test("eventos mapeiam; OVERDUE so vale para assinatura", () => {
    const sim = { tipo: "simulado", productKey: "combo" } as const;
    const ass = { tipo: "assinatura" } as const;
    expect(asaasEventToKiwifyEvent("PAYMENT_RECEIVED", sim)).toBe("order_approved");
    expect(asaasEventToKiwifyEvent("PAYMENT_CONFIRMED", sim)).toBe("order_approved");
    expect(asaasEventToKiwifyEvent("PAYMENT_REFUNDED", sim)).toBe("order_refunded");
    expect(asaasEventToKiwifyEvent("PAYMENT_CHARGEBACK_REQUESTED", sim)).toBe("chargeback");
    expect(asaasEventToKiwifyEvent("PAYMENT_OVERDUE", sim)).toBeNull();
    expect(asaasEventToKiwifyEvent("PAYMENT_OVERDUE", ass)).toBe("subscription_late");
    expect(asaasEventToKiwifyEvent("PAYMENT_CREATED", sim)).toBeNull();
  });
});

describe("webhook Asaas — compra do simulado libera o codigo", () => {
  test("Pix do Combo aprovado registra a compra e o codigo abre os 3 produtos", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_RECEIVED", SIMULADO_ASAAS_LINKS.combo.pix.id, "pay_combo_1", "cus_combo"),
    );
    expect(res.ok).toBe(true);
    expect(res.status).toBe("simulado_aprovado");
    expect(res.emailSent).toBe(true);

    const codigo = accessCodeFor("asaas_pay_combo_1", "");
    const acesso = await checkSimuladoAccess("aluno.combo@exemplo.com", codigo);
    expect(acesso.ok).toBe(true);
    expect(acesso.produtos.map((p) => p.key).sort()).toEqual([
      "avancado",
      "essencial",
      "video",
    ]);
  });

  test("evento repetido (RECEIVED depois CONFIRMED) nao duplica nem reenvia", async () => {
    const deNovo: any = await handleAsaasWebhook(
      payload("PAYMENT_RECEIVED", SIMULADO_ASAAS_LINKS.combo.pix.id, "pay_combo_1", "cus_combo"),
    );
    expect(deNovo.ok).toBe(true);
    expect(deNovo.duplicate).toBe(true);
    const confirmado: any = await handleAsaasWebhook(
      payload("PAYMENT_CONFIRMED", SIMULADO_ASAAS_LINKS.combo.pix.id, "pay_combo_1", "cus_combo"),
    );
    expect(confirmado.ok).toBe(true);
    expect(confirmado.duplicate).toBe(true);
  });

  test("reembolso revoga o acesso do Combo", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_REFUNDED", SIMULADO_ASAAS_LINKS.combo.pix.id, "pay_combo_1", "cus_combo"),
    );
    expect(res.ok).toBe(true);
    expect(res.status).toBe("reembolsada");
    const codigo = accessCodeFor("asaas_pay_combo_1", "");
    const acesso = await checkSimuladoAccess("aluno.combo@exemplo.com", codigo);
    expect(acesso.ok).toBe(false);
  });

  test("boleto/cartao do Essencial aprova; chargeback revoga", async () => {
    const aprovado: any = await handleAsaasWebhook(
      payload(
        "PAYMENT_CONFIRMED",
        SIMULADO_ASAAS_LINKS.essencial.boletoCartao.id,
        "pay_ess_1",
        "cus_essencial",
      ),
    );
    expect(aprovado.status).toBe("simulado_aprovado");
    const codigo = accessCodeFor("asaas_pay_ess_1", "");
    const acesso = await checkSimuladoAccess("aluna.essencial@exemplo.com", codigo);
    expect(acesso.ok).toBe(true);
    expect(acesso.produtos.map((p) => p.key)).toEqual(["essencial"]);

    const cb: any = await handleAsaasWebhook(
      payload(
        "PAYMENT_CHARGEBACK_REQUESTED",
        SIMULADO_ASAAS_LINKS.essencial.boletoCartao.id,
        "pay_ess_1",
        "cus_essencial",
      ),
    );
    expect(cb.status).toBe("chargeback");
    const depois = await checkSimuladoAccess("aluna.essencial@exemplo.com", codigo);
    expect(depois.ok).toBe(false);
  });

  test("boleto vencido (OVERDUE) de simulado e ignorado, sem compra nem conta", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_OVERDUE", SIMULADO_ASAAS_LINKS.avancado.boletoCartao.id, "pay_ven_1", "cus_combo"),
    );
    expect(res.ok).toBe(true);
    const db = getDb();
    const compras = await db.select().from(schema.simuladoPurchases);
    expect(compras.some((c) => c.orderId === "asaas_pay_ven_1")).toBe(false);
  });

  test("link desconhecido e ignorado sem efeito", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_RECEIVED", "link-desconhecido", "pay_x_1", "cus_combo"),
    );
    expect(res.ok).toBe(true);
    const db = getDb();
    const compras = await db.select().from(schema.simuladoPurchases);
    expect(compras.some((c) => c.orderId === "asaas_pay_x_1")).toBe(false);
  });

  test("cliente sem e-mail no Asaas nao libera nada", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_RECEIVED", SIMULADO_ASAAS_LINKS.video.pix.id, "pay_sem_1", "cus_sem_email"),
    );
    expect(res.ok).toBe(false);
  });
});

describe("webhook Asaas — assinatura continua como antes", () => {
  test("pagamento de link da assinatura cria a conta aguardando primeiro acesso", async () => {
    const res: any = await handleAsaasWebhook(
      payload("PAYMENT_RECEIVED", "ddrq1sa12p7tqz0q", "pay_ass_1", "cus_assinante"),
    );
    expect(res.ok).toBe(true);
    expect(res.status).toBe("aguardando_primeiro_acesso");
    const db = getDb();
    const assinantes = await db.select().from(schema.subscribers);
    expect(assinantes.some((s) => s.email === "assinante@exemplo.com")).toBe(true);
    // E nao vira compra de simulado.
    const compras = await db.select().from(schema.simuladoPurchases);
    expect(compras.some((c) => c.orderId === "asaas_pay_ass_1")).toBe(false);
  });
});
