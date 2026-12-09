// ---------------------------------------------------------------------------
// Webhook da Kiwify — POST /webhooks/kiwify
// Docs: docs.kiwify.com.br "Receber e validar webhooks" e "Eventos de
// assinatura". Diferencas corrigidas em relacao ao artefato original:
//  1. VALIDA a assinatura: HMAC-SHA1 do corpo cru com o token do webhook
//     (a Kiwify envia em `?signature=` na URL). Sem token configurado ou
//     com assinatura invalida, recusa com 401 — nada e aplicado.
//  2. Usa `webhook_event_type` (order_approved, subscription_renewed,
//     subscription_late, subscription_canceled, order_refunded, chargeback).
//     Nomes antigos em portugues continuam aceitos por compatibilidade.
//  3. Idempotente por (order_id + evento): evento repetido nao reaplica.
//  4. Cancelamento NAO corta o acesso na hora: quem cancela mantem o
//     acesso ate `customer_access.access_until` (fim do periodo pago).
// ---------------------------------------------------------------------------
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import { FIRST_ACCESS_TTL_MS, normalizeEmail, randomToken } from "./auth";
import { sendFirstAccessEmail } from "./email";
import {
  identifyKiwifyProduct,
  recordSimuladoPurchase,
  revokeSimuladoPurchase,
} from "./simulado";

export type KiwifyStatus =
  | "aguardando_primeiro_acesso"
  | "ativa"
  | "atrasada"
  | "cancelada"
  | "reembolsada"
  | "chargeback";

export function computeSignature(rawBody: string, token: string): string {
  return createHmac("sha1", token).update(rawBody, "utf8").digest("hex");
}

export function isValidSignature(
  rawBody: string,
  provided: string | null,
  token: string | null,
): boolean {
  if (!token || !provided) return false;
  const expected = computeSignature(rawBody, token);
  const a = Buffer.from(provided.toLowerCase());
  const b = Buffer.from(expected.toLowerCase());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Mapeia o evento da Kiwify para o status interno. null = desconhecido. */
export function kiwifyEventToStatus(event: string): KiwifyStatus | null {
  const e = event.trim().toLowerCase();
  if (["order_approved", "compra_aprovada", "approved", "paid"].includes(e))
    return "aguardando_primeiro_acesso";
  if (["subscription_renewed", "assinatura_renovada", "renewed"].includes(e))
    return "ativa";
  if (
    ["subscription_late", "assinatura_atrasada", "payment_late", "overdue", "late"].includes(e)
  )
    return "atrasada";
  if (
    ["subscription_canceled", "subscription_cancelled", "assinatura_cancelada", "canceled", "cancelled"].includes(e)
  )
    return "cancelada";
  if (["order_refunded", "reembolso", "reembolsada", "refunded", "refund"].includes(e))
    return "reembolsada";
  if (["chargeback", "charged_back", "contestacao", "contestação"].includes(e))
    return "chargeback";
  return null;
}

export interface KiwifyPayload {
  eventType: string;
  email: string;
  nome: string;
  plano: string;
  orderId: string;
  subscriptionId: string;
  accessUntil: Date | null;
  // Produto comprado (venda avulsa de simulado ou assinatura): a
  // Kiwify manda Product.product_name / product_id e order_ref.
  productName: string;
  productId: string;
  orderRef: string;
  raw: Record<string, unknown>;
}

/** A Kiwify manda o corpo em JSON com varios formatos possiveis; extrai
 *  os campos de todas as formas documentadas e das vistas no painel. */
export function parseKiwifyPayload(body: unknown): KiwifyPayload | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, any>;
  const eventType =
    b.webhook_event_type ?? b.event ?? b.type ?? b.order_status ?? "";
  const customer = (b.Customer ?? b.customer ?? {}) as Record<string, any>;
  const emailRaw = customer.email ?? b.email ?? b.customer_email ?? "";
  const email = normalizeEmail(String(emailRaw ?? ""));
  const nome = String(customer.full_name ?? customer.name ?? b.nome ?? "");
  const plano = String(b.plano ?? b.product_name ?? "");
  const orderId = String(b.order_id ?? b.orderId ?? b.id ?? "");
  const subscriptionId = String(
    b.subscription_id ?? b.subscriptionId ?? customer.subscription_id ?? "",
  );
  const accessRaw =
    b.customer_access?.access_until ?? b.access_until ?? b.accessUntil ?? null;
  const accessUntil = accessRaw ? new Date(String(accessRaw)) : null;
  if (!eventType || !email) return null;
  const product = (b.Product ?? b.product ?? {}) as Record<string, any>;
  return {
    eventType: String(eventType),
    email,
    nome,
    plano,
    orderId,
    subscriptionId,
    accessUntil: accessUntil && !isNaN(accessUntil.getTime()) ? accessUntil : null,
    productName: String(product.product_name ?? product.name ?? b.product_name ?? ""),
    productId: String(product.product_id ?? product.id ?? b.product_id ?? ""),
    orderRef: String(b.order_ref ?? b.orderRef ?? b.order_ref_code ?? ""),
    raw: b,
  };
}

export interface WebhookResult {
  ok: boolean;
  email: string;
  status: string;
  message: string;
  duplicate?: boolean;
  emailSent?: boolean;
}

export async function handleKiwifyEvent(
  payload: KiwifyPayload,
): Promise<WebhookResult> {
  const target = kiwifyEventToStatus(payload.eventType);
  if (!target) {
    return {
      ok: false,
      email: payload.email,
      status: "evento_desconhecido",
      message: `Evento da Kiwify não reconhecido: "${payload.eventType}". Nenhuma alteração foi feita.`,
    };
  }
  const db = getDb();

  // Idempotencia: mesmo pedido + mesmo evento so entra uma vez.
  const seen = await db
    .select()
    .from(schema.webhookEvents)
    .where(eq(schema.webhookEvents.orderId, payload.orderId))
    .limit(10);
  if (seen.some((r) => r.eventType === payload.eventType)) {
    return {
      ok: true,
      email: payload.email,
      status: "duplicado",
      message: `Evento "${payload.eventType}" do pedido ${payload.orderId} já tinha sido processado.`,
      duplicate: true,
    };
  }
  await db.insert(schema.webhookEvents).values({
    orderId: payload.orderId,
    eventType: payload.eventType,
    email: payload.email,
  });

  // --- Compras avulsas de simulado (Essencial, Avancado, video, Combo):
  // NAO criam conta na Secretaria nem e-mail de primeiro acesso — o
  // aluno entra pelo codigo em /acesso-simulado. So a assinatura
  // (Pagina de Agendamentos) segue o fluxo de assinante abaixo.
  // Identificacao pelo nome do produto no webhook; sem nome conhecido,
  // mantem o fluxo antigo (assinatura) para nao quebrar nada.
  const simuladoKey = identifyKiwifyProduct(payload.productName);
  if (simuladoKey && simuladoKey !== "assinatura") {
    if (target === "reembolsada" || target === "chargeback") {
      const revoked = await revokeSimuladoPurchase(
        payload.orderId,
        target === "reembolsada" ? "reembolsada" : "chargeback",
      );
      return {
        ok: true,
        email: payload.email,
        status: target,
        message: revoked
          ? `Compra de simulado ${target}: acesso ao simulado revogado.`
          : `Evento "${payload.eventType}" recebido, mas nao havia compra de simulado registrada para este pedido.`,
      };
    }
    if (target !== "aguardando_primeiro_acesso" && target !== "ativa") {
      return {
        ok: false,
        email: payload.email,
        status: "evento_ignorado",
        message: `Evento "${payload.eventType}" de simulado sem compra aprovada — nenhuma alteracao foi feita.`,
      };
    }
    const rec = await recordSimuladoPurchase({
      email: payload.email,
      nome: payload.nome,
      productKey: simuladoKey,
      productName: payload.productName,
      orderId: payload.orderId,
      orderRef: payload.orderRef,
    });
    return {
      ok: true,
      email: payload.email,
      status: "simulado_aprovado",
      message: rec.created
        ? "Compra de simulado aprovada: acesso por codigo registrado e e-mail com o codigo enviado ao comprador."
        : "Compra de simulado ja registrada: nenhum e-mail novo enviado.",
      emailSent: rec.emailSent,
    };
  }

  const now = new Date();
  const rows = await db
    .select()
    .from(schema.subscribers)
    .where(eq(schema.subscribers.email, payload.email))
    .limit(1);
  const existing = rows[0];

  if (!existing) {
    if (target !== "aguardando_primeiro_acesso" && target !== "ativa") {
      return {
        ok: false,
        email: payload.email,
        status: "nao_encontrado",
        message:
          "Evento recebido para um e-mail sem conta criada (a compra aprovada ainda não chegou). Nenhuma conta foi criada.",
      };
    }
    const token = randomToken(24);
    await db.insert(schema.subscribers).values({
      email: payload.email,
      nome: payload.nome,
      status: "aguardando_primeiro_acesso",
      accessToken: token,
      accessTokenExpiresAt: new Date(Date.now() + FIRST_ACCESS_TTL_MS),
      plano: payload.plano,
      kiwifyOrderId: payload.orderId,
      kiwifySubscriptionId: payload.subscriptionId,
      lastEvent: payload.eventType,
      lastEventAt: now,
      accessUntil: payload.accessUntil,
    });
    const sent = await sendFirstAccessEmail(payload.email, token);
    if (!sent.ok) {
      console.error(`[webhook] e-mail de primeiro acesso FALHOU para ${payload.email}: ${sent.detail}`);
    }
    return {
      ok: true,
      email: payload.email,
      status: "aguardando_primeiro_acesso",
      message:
        "Compra aprovada: conta criada. O comprador recebe o link de primeiro acesso para criar a senha.",
      emailSent: sent.ok,
    };
  }

  // Renovacao de quem ja criou a senha volta para "ativa"; de quem ainda
  // nao criou, continua aguardando o primeiro acesso.
  let status: KiwifyStatus = target;
  if (target === "ativa" && !existing.senhaHash) status = "aguardando_primeiro_acesso";
  if (target === "aguardando_primeiro_acesso" && existing.senhaHash && existing.status === "ativa")
    status = "ativa";

  const patch: Partial<typeof schema.subscribers.$inferInsert> = {
    status,
    lastEvent: payload.eventType,
    lastEventAt: now,
    updatedAt: now,
  };
  if (payload.nome) patch.nome = payload.nome;
  if (payload.plano) patch.plano = payload.plano;
  if (payload.orderId) patch.kiwifyOrderId = payload.orderId;
  if (payload.subscriptionId) patch.kiwifySubscriptionId = payload.subscriptionId;
  if (payload.accessUntil) patch.accessUntil = payload.accessUntil;
  if (status === "aguardando_primeiro_acesso" && !existing.accessToken) {
    patch.accessToken = randomToken(24);
    patch.accessTokenExpiresAt = new Date(Date.now() + FIRST_ACCESS_TTL_MS);
  }
  await db
    .update(schema.subscribers)
    .set(patch)
    .where(eq(schema.subscribers.id, existing.id));

  return {
    ok: true,
    email: payload.email,
    status,
    message: `Evento "${payload.eventType}" aplicado: assinatura de ${payload.email} agora está "${status}".`,
  };
}
