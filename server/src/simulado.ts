// ---------------------------------------------------------------------------
// Acesso ao simulado com codigo por compra (sem area de membros)
//  - VENDA DIRETA (tirofacil.com.br/simulado): o aluno paga pelo Asaas
//    (Pix, boleto ou cartao) e o webhook registra a compra aprovada
//    aqui, com e-mail, produto e pedido. Ligado em 15/12/2026, por
//    ordem do Felipe. Links em SIMULADO_ASAAS_LINKS abaixo; o webhook
//    (server/src/asaas.ts) reconhece o produto pelo ID do link.
//  - VENDA POR AFILIADO: continua na Kiwify (comissao de 20% do
//    instrutor); o webhook da Kiwify registra do mesmo jeito. Os
//    links de afiliado dos instrutores NAO mudam.
//  - Nos dois caminhos o aluno recebe um e-mail com o codigo de
//    acesso e abre a pagina /acesso-simulado (ou
//    tirofacil.com.br/acesso-simulado): digita o e-mail da compra + o
//    codigo e ve so os produtos que comprou, abrindo o simulado
//    direto. No Asaas, apos pagar ele cai nessa pagina (callback do
//    link, quando o dominio estiver autorizado na conta Asaas).
//  - O codigo e o order_ref da Kiwify (curto, aparece no comprovante)
//    quando existir; sem ele, os 8 primeiros caracteres do SHA-256 do
//    order_id. No banco fica so o SHA-256 do codigo (codeHash) — o
//    codigo em texto puro nunca e guardado, so vai no e-mail.
//  - O link direto antigo (tirofacil.com.br/simulado-essencial) NAO
//    abre mais o simulado: quem abre cai na pagina "Link expirado".
//    O link direto do muse.ai por tras dele continua existindo (e um
//    link publico do artefato, nao da para revogar daqui) — por isso
//    os botoes da pagina de acesso usam o link direto do muse.ai, que
//    so aparece depois de validar o codigo.
//  - Reembolso/chargeback revoga o acesso (status da compra muda).
//  - Compras de antes deste sistema (ex.: Edgard, 08/12/2026) nao
//    tem registro no webhook: o admin cadastra pela rota
//    POST /api/admin/simulado/compra (token de admin) e o aluno
//    recebe o e-mail com o codigo.
// ---------------------------------------------------------------------------
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import { normalizeEmail } from "./auth";
import { sendSimuladoAccessEmail } from "./email";

export type SimuladoProductKey = "essencial" | "avancado" | "video" | "combo";

export interface SimuladoProduct {
  key: SimuladoProductKey;
  nome: string;
  preco: string;
  // Link direto do simulado (artefato muse.ai). O video nao tem link
  // publico: o acesso gera um link temporario assinado (ver
  // videoAccessUrl), porque quem compra pelo Asaas nao tem area de
  // membros da Kiwify.
  url: string | null;
  grants: SimuladoProductKey[];
}

export const SIMULADO_PRODUCTS: Record<SimuladoProductKey, SimuladoProduct> = {
  essencial: {
    key: "essencial",
    nome: "Simulado Essencial",
    preco: "R$ 49,97",
    url: "https://muse.ai/s/simulado-da-prova-teorica-xoxg6xxjxmbjqxlq/6sXavjnkrC8P4-3TzlwA7GjRuGQqbAGQ9r3MvcSZgV0",
    grants: ["essencial"],
  },
  avancado: {
    key: "avancado",
    nome: "Simulado Avançado",
    preco: "R$ 49,97",
    url: "https://muse.ai/s/simulado-avancado-250-10133c2e-xvd6xxrxexkxlf2xl/7JcmlFXH_B_oOHqbBvmozy8fwANibaYx77MJMxjt0iQ",
    grants: ["avancado"],
  },
  video: {
    key: "video",
    nome: "Vídeo “No Dia da Prova”",
    preco: "R$ 49,97",
    url: null,
    grants: ["video"],
  },
  combo: {
    key: "combo",
    nome: "Combo Completo",
    preco: "R$ 87,97",
    url: null,
    grants: ["essencial", "avancado", "video"],
  },
};

// Checkouts da Kiwify: venda POR AFILIADO (comissao de 20% do
// instrutor). A venda direta no site e pelo Asaas (abaixo).
export const SIMULADO_CHECKOUTS: Record<SimuladoProductKey, string> = {
  essencial: "https://pay.kiwify.com.br/GXoQADC",
  avancado: "https://pay.kiwify.com.br/kbCeZsX",
  video: "https://pay.kiwify.com.br/VX1sM6k",
  combo: "https://pay.kiwify.com.br/AsA5kxZ",
};

// Links de pagamento Asaas da VENDA DIRETA (criados em 15/12/2026 na
// conta do Felipe, cobranca avulsa). Mesmo padrao da assinatura: o
// link comum (UNDEFINED) mostra boleto/cartao; Pix precisa do link
// proprio (billingType PIX). O webhook reconhece o produto pelo ID
// do link (payment.paymentLink no payload).
export interface SimuladoAsaasLink {
  id: string;
  url: string;
}

export const SIMULADO_ASAAS_LINKS: Record<
  SimuladoProductKey,
  { pix: SimuladoAsaasLink; boletoCartao: SimuladoAsaasLink }
> = {
  essencial: {
    pix: { id: "6tg4pi68khn67x6s", url: "https://www.asaas.com/000/c/6tg4pi68khn67x6s" },
    boletoCartao: { id: "d7d2sni8rqknwip9", url: "https://www.asaas.com/000/c/d7d2sni8rqknwip9" },
  },
  avancado: {
    pix: { id: "6f9p6dx0h6j1d81v", url: "https://www.asaas.com/000/c/6f9p6dx0h6j1d81v" },
    boletoCartao: { id: "184cjxzz11f71ekm", url: "https://www.asaas.com/000/c/184cjxzz11f71ekm" },
  },
  video: {
    pix: { id: "7pg2cflg20wbf5y4", url: "https://www.asaas.com/000/c/7pg2cflg20wbf5y4" },
    boletoCartao: { id: "wxjwzb375daml2wq", url: "https://www.asaas.com/000/c/wxjwzb375daml2wq" },
  },
  combo: {
    pix: { id: "xchm6ejwz0trvyqk", url: "https://www.asaas.com/000/c/xchm6ejwz0trvyqk" },
    boletoCartao: { id: "ycnmc67feofc2k9j", url: "https://www.asaas.com/000/c/ycnmc67feofc2k9j" },
  },
};

/** Produto do simulado a partir do ID do link de pagamento Asaas.
 *  null quando o link nao e de simulado (ex.: assinatura). */
export function simuladoProductByAsaasLink(
  paymentLinkId: string,
): SimuladoProductKey | null {
  for (const key of Object.keys(SIMULADO_ASAAS_LINKS) as SimuladoProductKey[]) {
    const links = SIMULADO_ASAAS_LINKS[key];
    if (links.pix.id === paymentLinkId || links.boletoCartao.id === paymentLinkId) {
      return key;
    }
  }
  return null;
}

function fold(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Identifica o produto da Kiwify pelo nome que vem no webhook.
 *  Retorna "assinatura" para a Pagina de Agendamentos, a chave do
 *  simulado para os 4 produtos de simulado, ou null quando o nome nao
 *  bate com nenhum produto conhecido (nesse caso o fluxo antigo de
 *  assinatura e mantido, para nao quebrar nada que ja existe). */
export function identifyKiwifyProduct(
  productName: string,
): SimuladoProductKey | "assinatura" | null {
  const name = fold(productName ?? "");
  if (!name) return null;
  if (name.includes("agendamento")) return "assinatura";
  if (name.includes("essencial")) return "essencial";
  if (name.includes("avancado")) return "avancado";
  if (name.includes("combo")) return "combo";
  if (name.includes("dia da prova")) return "video";
  return null;
}

export function hashCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

/** Codigo de acesso da compra: o order_ref da Kiwify (curto, vem no
 *  comprovante) quando existir; sem ele, 8 caracteres derivados do
 *  order_id (deterministico, para o reenvio do codigo funcionar). */
export function accessCodeFor(orderId: string, orderRef: string): string {
  const ref = (orderRef ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (ref.length >= 6 && ref.length <= 12) return ref;
  return createHash("sha256")
    .update(orderId, "utf8")
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
}

export type PurchaseStatus = "aprovada" | "reembolsada" | "chargeback";

export interface PurchaseInput {
  email: string;
  nome: string;
  productKey: SimuladoProductKey;
  productName: string;
  orderId: string;
  orderRef: string;
}

/** Registra (ou atualiza) uma compra aprovada de simulado. Idempotente
 *  por order_id: a mesma compra nao gera outro codigo nem outro e-mail.
 *  Retorna o codigo em texto puro so para o e-mail que vai na hora. */
export async function recordSimuladoPurchase(
  input: PurchaseInput,
): Promise<{ created: boolean; code: string; emailSent: boolean }> {
  const db = getDb();
  const email = normalizeEmail(input.email);
  const code = accessCodeFor(input.orderId, input.orderRef);
  const existing = await db
    .select()
    .from(schema.simuladoPurchases)
    .where(eq(schema.simuladoPurchases.orderId, input.orderId))
    .limit(1);
  if (existing[0]) {
    if (existing[0].status !== "aprovada") {
      await db
        .update(schema.simuladoPurchases)
        .set({ status: "aprovada", updatedAt: new Date() })
        .where(eq(schema.simuladoPurchases.id, existing[0].id));
    }
    return { created: false, code, emailSent: false };
  }
  await db.insert(schema.simuladoPurchases).values({
    email,
    nome: input.nome,
    productKey: input.productKey,
    productName: input.productName,
    orderId: input.orderId,
    orderRef: input.orderRef,
    codeHash: hashCode(code),
    status: "aprovada",
  });
  const product = SIMULADO_PRODUCTS[input.productKey];
  const sent = await sendSimuladoAccessEmail(email, input.nome, product.nome, code);
  if (!sent.ok) {
    console.error(`[simulado] e-mail de acesso FALHOU para ${email}: ${sent.detail}`);
  }
  return { created: true, code, emailSent: sent.ok };
}

/** Marca uma compra como reembolsada/chargeback (acesso revogado). */
export async function revokeSimuladoPurchase(
  orderId: string,
  status: "reembolsada" | "chargeback",
): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.simuladoPurchases)
    .where(eq(schema.simuladoPurchases.orderId, orderId))
    .limit(1);
  if (!rows[0]) return false;
  await db
    .update(schema.simuladoPurchases)
    .set({ status, updatedAt: new Date() })
    .where(eq(schema.simuladoPurchases.id, rows[0].id));
  return true;
}

// --- Video "No Dia da Prova" ----------------------------------------------
// O arquivo fica no servidor (simulado-page/no-dia-da-prova.mp4) e so e
// entregue pela rota GET /api/simulado/video com token temporario
// assinado (HMAC-SHA256 com SESSION_SECRET, mesmo padrao do drive.ts),
// gerado depois que e-mail + codigo validam uma compra com o video.
// A rota confere de novo se a compra continua aprovada, entao reembolso
// ou chargeback corta o video mesmo com token ainda valido.
const VIDEO_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

export function videoAccessUrl(email: string, now = Date.now()): string | null {
  const secret = process.env.SESSION_SECRET ?? "";
  if (!secret) return null;
  const payload = Buffer.from(
    JSON.stringify({ email: normalizeEmail(email), exp: now + VIDEO_TOKEN_TTL_MS }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `/api/simulado/video?t=${payload}.${sig}`;
}

/** E-mail do token valido, ou null (assinatura errada/expirado). */
export function emailFromVideoToken(token: string, now = Date.now()): string | null {
  const secret = process.env.SESSION_SECRET ?? "";
  const [payload, sig] = String(token ?? "").split(".");
  if (!secret || !payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data?.email || typeof data.exp !== "number" || data.exp < now) return null;
    return normalizeEmail(String(data.email));
  } catch {
    return null;
  }
}

/** O e-mail tem compra aprovada que libera o video (avulso ou combo)? */
export async function hasApprovedVideoPurchase(emailRaw: string): Promise<boolean> {
  const email = normalizeEmail(emailRaw ?? "");
  if (!email) return false;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.simuladoPurchases)
    .where(eq(schema.simuladoPurchases.email, email));
  return rows.some(
    (r) =>
      r.status === "aprovada" &&
      (SIMULADO_PRODUCTS[r.productKey as SimuladoProductKey]?.grants.includes("video") ??
        false),
  );
}

export interface GrantedProduct {
  key: SimuladoProductKey;
  nome: string;
  preco: string;
  url: string | null;
}

export interface AccessCheck {
  ok: boolean;
  nome: string;
  produtos: GrantedProduct[];
  message: string;
}

/** Valida e-mail + codigo e devolve os produtos comprados (Combo libera
 *  os 3). O codigo pode ser o codigo do e-mail ou o ID do pedido. */
export async function checkSimuladoAccess(
  emailRaw: string,
  codeRaw: string,
): Promise<AccessCheck> {
  const notFound: AccessCheck = {
    ok: false,
    nome: "",
    produtos: [],
    message:
      "Compra não encontrada. Confira o e-mail da compra e o código que chegou no seu e-mail, ou fale com o suporte: suporte@tirofacil.com.br.",
  };
  const email = normalizeEmail(emailRaw ?? "");
  const code = String(codeRaw ?? "").trim().toUpperCase();
  if (!email || !code) return notFound;
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.simuladoPurchases)
    .where(eq(schema.simuladoPurchases.email, email));
  const codeHash = hashCode(code);
  const mine = rows.filter(
    (r) => r.status === "aprovada" && (r.codeHash === codeHash || r.orderId === codeRaw.trim()),
  );
  if (mine.length === 0) return notFound;
  const granted = new Map<SimuladoProductKey, GrantedProduct>();
  for (const row of mine) {
    const product = SIMULADO_PRODUCTS[row.productKey as SimuladoProductKey];
    if (!product) continue;
    for (const key of product.grants) {
      const p = SIMULADO_PRODUCTS[key];
      granted.set(key, {
        key,
        nome: p.nome,
        preco: p.preco,
        url: key === "video" ? videoAccessUrl(email) : p.url,
      });
    }
  }
  if (granted.size === 0) return notFound;
  return {
    ok: true,
    nome: mine[0]?.nome ?? "",
    produtos: [...granted.values()],
    message: "Acesso liberado.",
  };
}

/** Reenvia o codigo de acesso por e-mail (recalculado do pedido, pois
 *  o codigo em texto puro nao fica guardado no banco). */
export async function resendSimuladoCode(
  emailRaw: string,
): Promise<{ ok: boolean; message: string }> {
  const email = normalizeEmail(emailRaw ?? "");
  if (!email) {
    return { ok: false, message: "Informe o e-mail da compra." };
  }
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.simuladoPurchases)
    .where(eq(schema.simuladoPurchases.email, email));
  const approved = rows.filter((r) => r.status === "aprovada");
  if (approved.length === 0) {
    // Mesma resposta de quando nao ha compra: nao revela se o e-mail
    // existe ou nao.
    return {
      ok: true,
      message:
        "Se houver uma compra aprovada com este e-mail, o código de acesso foi enviado.",
    };
  }
  const first = approved[0]!;
  const code = accessCodeFor(first.orderId, first.orderRef);
  const names = approved
    .map((r) => SIMULADO_PRODUCTS[r.productKey as SimuladoProductKey]?.nome)
    .filter(Boolean)
    .join(", ");
  const sent = await sendSimuladoAccessEmail(email, first.nome, names, code);
  if (!sent.ok) {
    console.error(`[simulado] reenvio de codigo FALHOU para ${email}: ${sent.detail}`);
  }
  return {
    ok: true,
    message: "Se houver uma compra aprovada com este e-mail, o código de acesso foi enviado.",
  };
}
