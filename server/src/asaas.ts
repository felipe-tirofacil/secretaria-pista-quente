// ---------------------------------------------------------------------------
// Asaas — pagamento do upgrade de dispositivo (R$ 10,77/mes por aparelho
// extra) e, no futuro, da assinatura que migra da Kiwify para o Asaas.
//
// PONTO DE INTEGRACAO — MARCADO, NAO LIGADO AINDA (11/12/2026):
//  - A conta Asaas do Felipe foi APROVADA em 10/12/2026, mas a chave de
//    API de producao ainda NAO foi gerada: o SMS de autorizacao nao
//    chegou e a sessao caiu. Por isso ASAAS_API_KEY nao existe ainda.
//  - NAO inventar chave nem pedir credencial no chat. Quando a chave
//    existir, basta colocar ASAAS_API_KEY (e ASAAS_ENV=production) nas
//    variaveis da Railway: este modulo passa a criar o pagamento de
//    verdade (POST /payments na API v3) e o webhook do Asaas confirma
//    a aprovacao e libera a vaga extra (ver TODO em
//    createDeviceUpgradeCheckout e handleAsaasWebhook).
//  - Enquanto nao houver chave, createDeviceUpgradeCheckout devolve
//    { ok:false, configured:false } e o botao "Compre aqui" da tela de
//    limite mostra isso ao assinante — ninguem e cobrado sem pagar.
//  - Documentacao oficial: https://docs.asaas.com (API v3). O pagamento
//    do upgrade e uma cobranca avulsa/recorrente de R$ 10,77 por
//    dispositivo extra, por mes; a liberação da vaga extra so acontece
//    quando o webhook confirma o pagamento aprovado — nunca no clique
//    do botao.
// ---------------------------------------------------------------------------

export const ASAAS_DEVICE_UPGRADE_PRICE = 10.77;
export const ASAAS_DEVICE_UPGRADE_PRICE_CENTAVOS = 1077;

/** Base da API v3: sandbox por padrao; producao so com ASAAS_ENV=production. */
export function asaasBaseUrl(): string {
  const key = process.env.ASAAS_API_KEY ?? "";
  return process.env.ASAAS_ENV === "production" || key.startsWith("$aact_prod_")
    ? "https://api.asaas.com/v3"
    : "https://sandbox.asaas.com/api/v3";
}

export function asaasConfigured(): boolean {
  return !!(process.env.ASAAS_API_KEY ?? "").trim();
}

export interface DeviceUpgradeCheckoutResult {
  ok: boolean;
  /** false = chave ainda nao configurada (caso atual, 11/12/2026). */
  configured: boolean;
  checkoutUrl: string | null;
  /** ID do pagamento no Asaas (so quando configurado). */
  asaasPaymentId: string | null;
  message: string;
}

/** Cria a cobranca do upgrade (1 dispositivo extra do tipo dado).
 *  PONTO DE INTEGRACAO ASAAS: sem ASAAS_API_KEY, devolve configured:false
 *  e NAO chama a API. Com a chave, o TODO abaixo vira:
 *    POST {base}/payments { customer, billingType, value: 10.77,
 *      dueDate, description: "Upgrade — 1 dispositivo extra (computador/
 *      celular) — Secretaria Pista Quente", externalReference }
 *  e grava a linha em device_upgrades com status "pendente" + o
 *  asaasPaymentId; a vaga extra so vira "aprovada" no webhook. */
export async function createDeviceUpgradeCheckout(args: {
  subscriberId: number;
  email: string;
  nome: string;
  tipo: "computador" | "celular";
}): Promise<DeviceUpgradeCheckoutResult> {
  if (!asaasConfigured()) {
    return {
      ok: false,
      configured: false,
      checkoutUrl: null,
      asaasPaymentId: null,
      message:
        "O pagamento do upgrade ainda não está ligado: a chave da API do Asaas ainda não foi gerada (a conta foi aprovada, mas o SMS de autorização não chegou). Assim que a chave existir, o botão \"Compre aqui\" abre o checkout do Asaas de R$ 10,77 por mês por dispositivo. Por enquanto, libere uma vaga desconectando um aparelho na lista abaixo.",
    };
  }
  // TODO (ligar quando ASAAS_API_KEY existir): criar o cliente no Asaas
  // (POST /customers, por e-mail) se ainda nao existir, criar o pagamento
  // (POST /payments, value 10.77, billingType conforme a escolha do
  // assinante) e devolver o checkoutUrl (invoiceUrl) + asaasPaymentId.
  // A vaga extra NAO e liberada aqui: so no webhook de pagamento
  // aprovado (handleAsaasWebhook, abaixo).
  void args;
  return {
    ok: false,
    configured: true,
    checkoutUrl: null,
    asaasPaymentId: null,
    message:
      "A chave do Asaas está configurada, mas a criação do checkout ainda não foi ligada. Fale com o suporte: suporte@tirofacil.com.br.",
  };
}

// TODO (ligar quando ASAAS_API_KEY existir): rota POST /webhooks/asaas
// (montar em server/src/index.ts, como o webhook da Kiwify), validando
// a assinatura do Asaas e, em pagamento aprovado (PAYMENT_RECEIVED /
// PAYMENT_CONFIRMED), marcando a linha correspondente em
// device_upgrades como "aprovada" — e so entao a vaga extra passa a
// contar em devices.effectiveLimits. Pagamento reembolsado/estornado
// volta o status para "reembolsada" e a vaga extra deixa de contar.
export function handleAsaasWebhook(_payload: unknown): { ok: boolean; message: string } {
  return {
    ok: false,
    message:
      "Webhook do Asaas ainda não ligado: falta a chave de API de produção (ASAAS_API_KEY).",
  };
}

// --- Webhook da assinatura direta (links mensal/anual) -------------------
// O payload traz so o id do cliente; o e-mail vem da API com ASAAS_API_KEY.
import { handleKiwifyEvent } from "./kiwify";
import { identifyKiwifyProduct, recordSimuladoPurchase, revokeSimuladoPurchase } from "./simulado";
import { normalizeEmail } from "./auth";
import { getDb } from "./db";
import * as schema from "./schema";
import { eq } from "drizzle-orm";
import { PRECOS_ESPACO_EXTRA } from "./treinosAtleta";

const LINKS_ASSINATURA = new Set(["4m3j9j262uq5s7b3", "jvainkycnutstcdc", "ddrq1sa12p7tqz0q", "4c1ef4y4l67qp7pw"]);

export async function handleAsaasWebhook(body: any) {
  const event = String(body?.event ?? "");
  const payment = body?.payment ?? {};
  const paymentLink = String(payment.paymentLink ?? "");
  // Venda direta de simulado: externalReference "simulado:<produto>".
  const extRef = String(payment.externalReference ?? "");
  const simKey = extRef.startsWith("simulado:")
    ? identifyKiwifyProduct(extRef.slice("simulado:".length) === "combo" ? "Combo" : extRef.slice("simulado:".length))
    : null;
  const isSimulado = !!simKey && simKey !== "assinatura";
  if (extRef.startsWith("atleta-espaco:")) {
    const [, athleteIdRaw, planoRaw] = extRef.split(":");
    const athleteId = Number(athleteIdRaw);
    const plano = planoRaw === "anual" ? "anual" : "mensal";
    if (!athleteId) return { ok: false, message: "Atleta do espaço extra inválido." };
    const db = getDb();
    const rows = await db.select().from(schema.athleteStorageSubscriptions)
      .where(eq(schema.athleteStorageSubscriptions.athleteId, athleteId)).limit(1);
    const atual = rows[0];
    const base = new Date(String(payment.paymentDate ?? payment.confirmedDate ?? payment.dueDate ?? new Date().toISOString()));
    const pagoAte = new Date(base);
    if (plano === "anual") pagoAte.setFullYear(pagoAte.getFullYear() + 1); else pagoAte.setMonth(pagoAte.getMonth() + 1);
    const valores: any = {
      athleteId, plano,
      asaasCustomerId: String(payment.customer ?? atual?.asaasCustomerId ?? ""),
      asaasSubscriptionId: String(payment.subscription ?? atual?.asaasSubscriptionId ?? ""),
      updatedAt: new Date(),
    };
    if (event === "PAYMENT_CONFIRMED" || event === "PAYMENT_RECEIVED") {
      valores.status = "ativa";
      valores.pagoAte = atual?.pagoAte && atual.pagoAte > pagoAte ? atual.pagoAte : pagoAte;
    } else if (event === "PAYMENT_OVERDUE") {
      valores.status = "atrasada"; valores.pagoAte = atual?.pagoAte ?? null;
    } else if (event === "PAYMENT_REFUNDED" || event === "PAYMENT_CHARGEBACK_REQUESTED") {
      valores.status = "cancelada"; valores.pagoAte = null;
    } else return { ok: true, message: `Evento ${event} ignorado para espaço extra.` };
    if (atual) await db.update(schema.athleteStorageSubscriptions).set(valores)
      .where(eq(schema.athleteStorageSubscriptions.athleteId, athleteId));
    else await db.insert(schema.athleteStorageSubscriptions).values(valores);
    return { ok: true, message: `Espaço extra do atleta ${valores.status}.` };
  }
  if (paymentLink && !LINKS_ASSINATURA.has(paymentLink) && !isSimulado) {
    return { ok: true, message: "Pagamento de outro link, ignorado." };
  }
  const map: Record<string, string> = {
    PAYMENT_CONFIRMED: "order_approved",
    PAYMENT_RECEIVED: "order_approved",
    PAYMENT_OVERDUE: "subscription_late",
    PAYMENT_REFUNDED: "order_refunded",
    PAYMENT_CHARGEBACK_REQUESTED: "chargeback",
  };
  const eventType = map[event];
  if (!eventType) return { ok: true, message: `Evento ${event} ignorado.` };
  const key = process.env.ASAAS_API_KEY ?? "";
  if (!key) return { ok: false, message: "ASAAS_API_KEY nao configurada." };
  const res = await fetch(`${asaasBaseUrl()}/customers/${String(payment.customer ?? "")}`, {
    headers: { access_token: key, "User-Agent": "TiroFacil/1.0" },
  });
  if (!res.ok) return { ok: false, message: "Cliente nao encontrado no Asaas." };
  const customer: any = await res.json();
  const email = normalizeEmail(String(customer.email ?? ""));
  if (!email) return { ok: false, message: "Cliente sem e-mail no Asaas." };
  if (isSimulado) {
    const orderId = `asaas_${payment.id ?? body.id ?? ""}`;
    if (eventType === "order_refunded" || eventType === "chargeback") {
      const done = await revokeSimuladoPurchase(orderId, eventType === "chargeback" ? "chargeback" : "reembolsada");
      return { ok: true, message: done ? "Acesso ao simulado revogado." : "Compra de simulado nao registrada." };
    }
    if (eventType !== "order_approved") return { ok: true, message: `Evento ${event} ignorado para simulado.` };
    const rec = await recordSimuladoPurchase({
      email, nome: String(customer.name ?? ""), productKey: simKey as any,
      productName: String(payment.description ?? extRef), orderId, orderRef: "",
    });
    return { ok: true, message: rec.created ? "Compra de simulado registrada e codigo enviado." : "Compra de simulado ja registrada.", emailSent: rec.emailSent };
  }
  return handleKiwifyEvent({
    eventType, email, nome: String(customer.name ?? ""), plano: "assinatura",
    orderId: `asaas_${payment.id ?? body.id ?? ""}`,
    subscriptionId: String(payment.subscription ?? ""),
    accessUntil: null, productName: "Assinatura Tiro Facil", productId: paymentLink,
    orderRef: "", raw: body,
  });
}

async function asaasCall(path: string, init?: RequestInit) {
  const key = process.env.ASAAS_API_KEY ?? "";
  const res = await fetch(`${asaasBaseUrl()}${path}`, {
    ...init,
    headers: { access_token: key, "Content-Type": "application/json", "User-Agent": "TiroFacil/1.0", ...(init?.headers ?? {}) },
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.description || "O Asaas recusou a cobrança agora. Tente de novo.");
  return data;
}

// Assinatura do espaço extra das fotos de treino: R$ 9,90/mês ou
// R$ 59,90/ano. Só libera manter todas as fotos quando o webhook
// confirma o pagamento — nunca no clique.
export async function criarAssinaturaEspacoExtra(args: { athleteId: number; nome: string; email: string; plano: "mensal" | "anual" }) {
  if (!asaasConfigured())
    return { ok: false, configured: false, checkoutUrl: null as string | null,
      message: "A cobrança do espaço extra ainda não está ligada. Suas últimas 50 fotos continuam guardadas e nenhuma foto é apagada sem você confirmar." };
  const db = getDb();
  const existentes = await db.select().from(schema.athleteStorageSubscriptions)
    .where(eq(schema.athleteStorageSubscriptions.athleteId, args.athleteId)).limit(1);
  let customerId = existentes[0]?.asaasCustomerId ?? "";
  if (!customerId) {
    const busca = await asaasCall(`/customers?email=${encodeURIComponent(args.email)}&limit=1`);
    customerId = String(busca?.data?.[0]?.id ?? "");
  }
  if (!customerId) {
    const cliente = await asaasCall("/customers", { method: "POST", body: JSON.stringify({
      name: args.nome || "Atleta Tiro Fácil", email: args.email,
      externalReference: `atleta:${args.athleteId}`,
    }) });
    customerId = String(cliente.id ?? "");
  }
  const hoje = new Date();
  const vencimento = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  const assinatura = await asaasCall("/subscriptions", { method: "POST", body: JSON.stringify({
    customer: customerId, billingType: "CREDIT_CARD",
    value: PRECOS_ESPACO_EXTRA[args.plano], nextDueDate: vencimento,
    cycle: args.plano === "anual" ? "YEARLY" : "MONTHLY",
    description: `Tiro Fácil Atleta — manter todas as fotos de treino (${args.plano})`,
    externalReference: `atleta-espaco:${args.athleteId}:${args.plano}`,
  }) });
  const subscriptionId = String(assinatura.id ?? "");
  const valores: any = { athleteId: args.athleteId, plano: args.plano, status: "pendente",
    asaasCustomerId: customerId, asaasSubscriptionId: subscriptionId, updatedAt: new Date() };
  if (existentes[0]) await db.update(schema.athleteStorageSubscriptions).set(valores)
    .where(eq(schema.athleteStorageSubscriptions.athleteId, args.athleteId));
  else await db.insert(schema.athleteStorageSubscriptions).values(valores);
  let checkoutUrl: string | null = null;
  try {
    const pagamentos = await asaasCall(`/subscriptions/${subscriptionId}/payments?limit=1`);
    checkoutUrl = String(pagamentos?.data?.[0]?.invoiceUrl ?? "") || null;
  } catch {}
  return { ok: true, configured: true, checkoutUrl,
    message: checkoutUrl ? "Assinatura criada. Cadastre o cartão para manter todas as fotos, com cobrança recorrente." : "Assinatura criada. A cobrança no cartão chega no seu e-mail." };
}

export async function cancelarAssinaturaEspacoExtra(athleteId: number) {
  const db = getDb();
  const rows = await db.select().from(schema.athleteStorageSubscriptions)
    .where(eq(schema.athleteStorageSubscriptions.athleteId, athleteId)).limit(1);
  const atual = rows[0];
  if (!atual?.asaasSubscriptionId) return { ok: false, message: "Nenhuma assinatura de espaço extra encontrada." };
  if (asaasConfigured()) await asaasCall(`/subscriptions/${atual.asaasSubscriptionId}`, { method: "DELETE" });
  await db.update(schema.athleteStorageSubscriptions)
    .set({ status: "cancelada", updatedAt: new Date() })
    .where(eq(schema.athleteStorageSubscriptions.athleteId, athleteId));
  return { ok: true, message: atual.pagoAte
    ? "Assinatura cancelada. Você mantém todas as fotos até o fim do período já pago."
    : "Assinatura cancelada." };
}
