import { describe, expect, test } from "bun:test";
import {
  computeSignature,
  isValidSignature,
  kiwifyEventToStatus,
  parseKiwifyPayload,
} from "./kiwify";

describe("webhook Kiwify — assinatura HMAC-SHA1", () => {
  const token = "token-de-teste";
  const raw = JSON.stringify({ webhook_event_type: "order_approved" });

  test("assinatura correta valida", () => {
    expect(isValidSignature(raw, computeSignature(raw, token), token)).toBe(true);
  });
  test("assinatura errada recusa", () => {
    expect(isValidSignature(raw, "00".repeat(20), token)).toBe(false);
  });
  test("sem token no servidor recusa", () => {
    expect(isValidSignature(raw, computeSignature(raw, token), null)).toBe(false);
  });
  test("sem assinatura na requisicao recusa", () => {
    expect(isValidSignature(raw, null, token)).toBe(false);
  });
});

describe("webhook Kiwify — eventos", () => {
  test("mapeia os 6 eventos oficiais", () => {
    expect(kiwifyEventToStatus("order_approved")).toBe("aguardando_primeiro_acesso");
    expect(kiwifyEventToStatus("subscription_renewed")).toBe("ativa");
    expect(kiwifyEventToStatus("subscription_late")).toBe("atrasada");
    expect(kiwifyEventToStatus("subscription_canceled")).toBe("cancelada");
    expect(kiwifyEventToStatus("order_refunded")).toBe("reembolsada");
    expect(kiwifyEventToStatus("chargeback")).toBe("chargeback");
  });
  test("nomes antigos em portugues continuam aceitos", () => {
    expect(kiwifyEventToStatus("compra_aprovada")).toBe("aguardando_primeiro_acesso");
    expect(kiwifyEventToStatus("assinatura_renovada")).toBe("ativa");
  });
  test("evento desconhecido retorna null", () => {
    expect(kiwifyEventToStatus("qualquer_coisa")).toBeNull();
  });
  test("extrai e-mail/nome/pedido do corpo da Kiwify", () => {
    const p = parseKiwifyPayload({
      webhook_event_type: "order_approved",
      Customer: { email: "  Joice@Exemplo.com ", full_name: "Joice Teste" },
      order_id: "ord_123",
      subscription_id: "sub_456",
      customer_access: { access_until: "2027-01-08T00:00:00Z" },
    });
    expect(p?.email).toBe("joice@exemplo.com");
    expect(p?.nome).toBe("Joice Teste");
    expect(p?.orderId).toBe("ord_123");
    expect(p?.accessUntil?.toISOString()).toBe("2027-01-08T00:00:00.000Z");
  });
  test("extrai produto e order_ref do corpo da Kiwify", () => {
    const p = parseKiwifyPayload({
      webhook_event_type: "order_approved",
      order_id: "ord_999",
      order_ref: "UOcHGBY",
      Product: { product_id: "prod-1", product_name: "Simulado Essencial — 250 Questões" },
      Customer: { email: "aluno@exemplo.com", full_name: "Aluno Teste" },
    });
    expect(p?.productName).toBe("Simulado Essencial — 250 Questões");
    expect(p?.productId).toBe("prod-1");
    expect(p?.orderRef).toBe("UOcHGBY");
  });
  test("sem e-mail ou evento, payload invalido", () => {
    expect(parseKiwifyPayload({ webhook_event_type: "order_approved" })).toBeNull();
    expect(parseKiwifyPayload({})).toBeNull();
  });
});
