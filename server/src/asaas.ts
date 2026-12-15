// ---------------------------------------------------------------------------
// Asaas — venda direta da Tiro Facil (conta do Felipe, producao).
//
// O que ja esta ligado:
//  - ASSINATURA (pagina + Secretaria, desde 14/12/2026): 4 links de
//    pagamento recorrentes (mensal/anual x Pix/boleto-cartao). O
//    webhook confirma o pagamento e libera o acesso + e-mail de
//    primeiro acesso, pelo mesmo fluxo da Kiwify (handleKiwifyEvent).
//  - SIMULADO (venda direta, desde 15/12/2026, ordem do Felipe): 8
//    links avulsos (4 produtos x Pix/boleto-cartao, em
//    SIMULADO_ASAAS_LINKS no simulado.ts). Pagamento confirmado
//    registra a compra e manda o codigo de acesso por e-mail, igual
//    ao fluxo de afiliado da Kiwify — que continua existindo para os
//    instrutores (comissao de 20%). Reembolso/chargeback revoga.
//  - Webhook unico POST /webhooks/asaas (montado no index.ts),
//    autenticado pelo header asaas-access-token == ADMIN_TOKEN. O
//    payload traz so o id do cliente; o e-mail vem da API com
//    ASAAS_API_KEY (variavel da Railway, nunca registrar o valor).
//
// O que NAO esta ligado ainda:
//  - Upgrade de dispositivo (R$ 10,77/mes por aparelho extra):
//    createDeviceUpgradeCheckout continua sem criar cobranca. Ligar
//    e trabalho separado; o webhook ja ignora link desconhecido.
// ---------------------------------------------------------------------------
import { handleKiwifyEvent } from "./kiwify";
import { normalizeEmail } from "./auth";
import {
  SIMULADO_PRODUCTS,
  simuladoProductByAsaasLink,
  type SimuladoProductKey,
} from "./simulado";

export const ASAAS_DEVICE_UPGRADE_PRICE = 10.77;
export const ASAAS_DEVICE_UPGRADE_PRICE_CENTAVOS = 1077;

/** Base da API v3: sandbox por padrao; producao so com ASAAS_ENV=production
 *  ou chave de producao (prefixo $aact_prod_). */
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
  /** false = chave ainda nao configurada. */
  configured: boolean;
  checkoutUrl: string | null;
  /** ID do pagamento no Asaas (so quando configurado). */
  asaasPaymentId: string | null;
  message: string;
}

/** Cria a cobranca do upgrade (1 dispositivo extra do tipo dado).
 *  AINDA NAO LIGADO: devolve configured conforme a chave e NAO chama
 *  a API. Quando ligar: POST /customers (por e-mail) se nao existir,
 *  POST /payments (value 10.77) e gravar device_upgrades "pendente"
 *  com o asaasPaymentId; a vaga extra so vira "aprovada" no webhook
 *  de pagamento aprovado — nunca no clique do botao. */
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

// --- Webhook (assinatura direta + simulado venda direta) ------------------
// Links recorrentes da assinatura (mensal/anual x Pix/boleto-cartao).
const LINKS_ASSINATURA = new Set([
  "4m3j9j262uq5s7b3",
  "jvainkycnutstcdc",
  "ddrq1sa12p7tqz0q",
  "4c1ef4y4l67qp7pw",
]);

export type AsaasLinkTarget =
  | { tipo: "assinatura" }
  | { tipo: "simulado"; productKey: SimuladoProductKey };

/** Para onde vai um pagamento, pelo ID do link que o gerou.
 *  null = link desconhecido (ignorado, sem efeito). */
export function asaasLinkTarget(paymentLinkId: string): AsaasLinkTarget | null {
  if (LINKS_ASSINATURA.has(paymentLinkId)) return { tipo: "assinatura" };
  const productKey = simuladoProductByAsaasLink(paymentLinkId);
  if (productKey) return { tipo: "simulado", productKey };
  return null;
}

/** Evento do Asaas -> evento interno (mesmos nomes do fluxo Kiwify).
 *  PAYMENT_OVERDUE so faz sentido na assinatura (boleto vencido de
 *  simulado nao e compra nem atraso de assinante: ignora). */
export function asaasEventToKiwifyEvent(
  event: string,
  target: AsaasLinkTarget,
): string | null {
  switch (event) {
    case "PAYMENT_CONFIRMED":
    case "PAYMENT_RECEIVED":
      return "order_approved";
    case "PAYMENT_REFUNDED":
      return "order_refunded";
    case "PAYMENT_CHARGEBACK_REQUESTED":
      return "chargeback";
    case "PAYMENT_OVERDUE":
      return target.tipo === "assinatura" ? "subscription_late" : null;
    default:
      return null;
  }
}

export async function handleAsaasWebhook(body: any) {
  const event = String(body?.event ?? "");
  const payment = body?.payment ?? {};
  const paymentLink = String(payment.paymentLink ?? "");
  const target = asaasLinkTarget(paymentLink);
  if (!target) {
    return { ok: true, message: "Pagamento de outro link, ignorado." };
  }
  const eventType = asaasEventToKiwifyEvent(event, target);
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
  if (target.tipo === "simulado") {
    // Venda direta do simulado: mesmo caminho da compra de afiliado
    // na Kiwify (registra a compra, manda o codigo por e-mail;
    // reembolso/chargeback revoga). O nome do produto identifica o
    // produto em identifyKiwifyProduct.
    return handleKiwifyEvent({
      eventType,
      email,
      nome: String(customer.name ?? ""),
      plano: "simulado",
      orderId: `asaas_${payment.id ?? body.id ?? ""}`,
      subscriptionId: "",
      accessUntil: null,
      productName: SIMULADO_PRODUCTS[target.productKey].nome,
      productId: paymentLink,
      orderRef: "",
      raw: body,
    });
  }
  return handleKiwifyEvent({
    eventType, email, nome: String(customer.name ?? ""), plano: "assinatura",
    orderId: `asaas_${payment.id ?? body.id ?? ""}`,
    subscriptionId: String(payment.subscription ?? ""),
    accessUntil: null, productName: "Assinatura Tiro Facil", productId: paymentLink,
    orderRef: "", raw: body,
  });
}
