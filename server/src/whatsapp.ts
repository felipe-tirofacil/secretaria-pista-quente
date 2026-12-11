// ---------------------------------------------------------------------------
// Gerenciador Tiro Fácil WhatsApp — guia "Clube de Tiro" (11/12/2026)
// Atendimento por setor no WhatsApp do clube, pela Cloud API oficial da
// Meta. Escopo fechado (ver
// ~/workspace/especificacao-whatsapp-setores-clube.md):
//   menu de escolha de setor, roteamento por setor, caixa por setor e
//   transferência entre setores. Nada de multi-assinante, IA, marketing
//   ou disparo em massa.
// Regras da Meta que mandam no desenho:
//   - Janela de 24h: cada mensagem do cliente abre 24h de resposta
//     livre; fora dela, só template aprovado.
//   - O menu só pode ser enviado depois que o cliente fala primeiro.
//   - Assinatura do webhook: HMAC-SHA256 (X-Hub-Signature-256) com o
//     App Secret; sem segredo configurado, o webhook recusa tudo.
//   - Idempotência: cada mensagem do WhatsApp (wamid) só entra uma vez.
// O token da Cloud API e os segredos do webhook ficam CIFRADOS
// (AES-256-GCM, chave = SHA-256 do SESSION_SECRET — mesmo padrão da
// senha gov.br em processos.ts) e nunca voltam ao cliente.
// ---------------------------------------------------------------------------
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import {
  cifrarCredencial,
  decifrarCredencialSeguro,
} from "./processos";

export const WHATSAPP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24h
export const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";
export const DEFAULT_SECTORS = ["Vendas", "Processos", "Atendimento"];
export const MAX_SECTORS = 10;

export type SectorRow = typeof schema.whatsappSectors.$inferSelect;
export type ConversationRow =
  typeof schema.whatsappConversations.$inferSelect;
export type ConfigRow = typeof schema.whatsappConfigs.$inferSelect;

// --- Janela de 24h ---------------------------------------------------------
export function windowStatus(
  lastClientMessageAt: Date | null,
  now = new Date(),
): { open: boolean; remainingMs: number } {
  if (!lastClientMessageAt) return { open: false, remainingMs: 0 };
  const remaining =
    lastClientMessageAt.getTime() + WHATSAPP_WINDOW_MS - now.getTime();
  return { open: remaining > 0, remainingMs: Math.max(0, remaining) };
}

export function formatRemainingMs(ms: number): string {
  const totalMin = Math.floor(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m} min`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

// --- Assinatura do webhook (Meta: X-Hub-Signature-256) --------------------
export function computeMetaSignature(rawBody: string, appSecret: string): string {
  return `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
}

export function isValidMetaSignature(
  rawBody: string,
  provided: string | null,
  appSecret: string | null,
): boolean {
  if (!appSecret || !provided) return false;
  const expected = computeMetaSignature(rawBody, appSecret);
  const a = Buffer.from(provided.toLowerCase());
  const b = Buffer.from(expected.toLowerCase());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

// --- Mensagens recebidas no webhook ----------------------------------------
export interface IncomingWaMessage {
  from: string;
  waMessageId: string;
  type: string;
  text: string;
  replyId: string;
  timestamp: Date;
  phoneNumberId: string;
  senderName: string;
}

/** Extrai as mensagens de entrada do corpo do webhook da Meta
 *  (entry[].changes[].value.messages[]). Status (sent/delivered/read)
 *  são ignorados — só mensagem de cliente vira conversa. */
export function parseWhatsAppWebhook(body: unknown): IncomingWaMessage[] {
  if (!body || typeof body !== "object") return [];
  const entries = (body as Record<string, any>).entry;
  if (!Array.isArray(entries)) return [];
  const out: IncomingWaMessage[] = [];
  for (const entry of entries) {
    const changes = (entry as Record<string, any>)?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as Record<string, any>)?.value ?? {};
      const phoneNumberId = String(value.metadata?.phone_number_id ?? "");
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const nameByWaId = new Map<string, string>();
      for (const c of contacts) {
        if (c?.wa_id) nameByWaId.set(String(c.wa_id), String(c.profile?.name ?? ""));
      }
      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const m of messages) {
        if (!m || typeof m !== "object") continue;
        const from = String((m as Record<string, any>).from ?? "");
        const waMessageId = String((m as Record<string, any>).id ?? "");
        if (!from || !waMessageId) continue;
        const type = String((m as Record<string, any>).type ?? "");
        const mm = m as Record<string, any>;
        let text = "";
        let replyId = "";
        if (type === "text") text = String(mm.text?.body ?? "");
        else if (type === "interactive") {
          const reply = mm.interactive?.button_reply ?? mm.interactive?.list_reply ?? {};
          replyId = String(reply.id ?? "");
          text = String(reply.title ?? "");
        } else if (type === "button") {
          text = String(mm.button?.text ?? "");
          replyId = String(mm.button?.payload ?? "");
        }
        const tsRaw = Number(mm.timestamp ?? 0);
        out.push({
          from,
          waMessageId,
          type,
          text: text.trim(),
          replyId: replyId.trim(),
          timestamp: tsRaw > 0 ? new Date(tsRaw * 1000) : new Date(),
          phoneNumberId,
          senderName: nameByWaId.get(from) ?? "",
        });
      }
    }
  }
  return out;
}

/** A escolha de setor numa mensagem de entrada: botão/lista com id
 *  "setor:<id>", ou o número da posição no menu (1, 2, 3...), ou o
 *  nome do setor digitado. null = o cliente ainda não escolheu. */
export function sectorChoiceFromMessage(
  msg: IncomingWaMessage,
  sectors: { id: number; nome: string }[],
): number | null {
  if (sectors.length === 0) return null;
  const reply = msg.replyId.trim();
  if (reply.startsWith("setor:")) {
    const id = Number(reply.slice("setor:".length));
    if (sectors.some((s) => s.id === id)) return id;
  }
  const text = msg.text.trim().toLowerCase();
  if (/^[1-9]$/.test(text)) {
    const idx = Number(text) - 1;
    if (sectors[idx]) return sectors[idx].id;
  }
  const byName = sectors.find((s) => s.nome.trim().toLowerCase() === text);
  if (byName) return byName.id;
  return null;
}

// --- Menu de setores (payload da Cloud API) --------------------------------
export function menuText(sectors: { nome: string }[]): string {
  const linhas = sectors.map((s, i) => `${i + 1}️⃣ ${s.nome}`).join("\n");
  return `Olá! Para te atender melhor, escolha o setor:\n\n${linhas}`;
}

/** Botões interativos (até 3 setores) ou lista (4 a 10 setores — a
 *  Cloud API só aceita 3 botões por mensagem). O id do botão é
 *  "setor:<id do banco>", para o webhook saber a escolha sem adivinhar
 *  pelo texto. */
export function buildMenuPayload(sectors: { id: number; nome: string }[]): Record<string, unknown> {
  if (sectors.length <= 3) {
    return {
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: menuText(sectors) },
        action: {
          buttons: sectors.map((s) => ({
            type: "reply",
            reply: { id: `setor:${s.id}`, title: s.nome.slice(0, 20) },
          })),
        },
      },
    };
  }
  return {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: menuText(sectors) },
      action: {
        button: "Escolher setor",
        sections: [
          {
            title: "Setores",
            rows: sectors.map((s) => ({
              id: `setor:${s.id}`,
              title: s.nome.slice(0, 24),
            })),
          },
        ],
      },
    },
  };
}

// --- Configuração (por assinante) ------------------------------------------
export interface PublicWhatsAppConfig {
  connected: boolean;
  numero: string;
  phoneNumberId: string;
  wabaId: string;
  hasToken: boolean;
  hasVerifyToken: boolean;
  hasAppSecret: boolean;
  connectedAt: string | null;
  // Validade do token da Cloud API (null = sem validade conhecida,
  // ex.: conexão manual). Quando expira, é só reconectar com a Meta.
  tokenExpiresAt: string | null;
}

export function publicConfig(row: ConfigRow | null): PublicWhatsAppConfig {
  return {
    connected: Boolean(row?.tokenEnc && row?.phoneNumberId && row?.numero),
    numero: row?.numero ?? "",
    phoneNumberId: row?.phoneNumberId ?? "",
    wabaId: row?.wabaId ?? "",
    hasToken: Boolean(row?.tokenEnc),
    hasVerifyToken: Boolean(row?.verifyTokenEnc),
    hasAppSecret: Boolean(row?.appSecretEnc),
    connectedAt: row?.connectedAt ? new Date(row.connectedAt).toISOString() : null,
    tokenExpiresAt: row?.tokenExpiresAt ? new Date(row.tokenExpiresAt).toISOString() : null,
  };
}

export async function getWhatsAppConfig(
  email: string,
): Promise<ConfigRow | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.whatsappConfigs)
    .where(eq(schema.whatsappConfigs.subscriberEmail, email))
    .limit(1);
  return rows[0] ?? null;
}

export async function listWhatsAppConfigs(): Promise<ConfigRow[]> {
  const db = getDb();
  return db.select().from(schema.whatsappConfigs);
}

export function configToken(row: ConfigRow | null): string {
  if (!row?.tokenEnc) return "";
  return decifrarCredencialSeguro(row.tokenEnc);
}

export function configVerifyToken(row: ConfigRow | null): string {
  if (!row?.verifyTokenEnc) return "";
  return decifrarCredencialSeguro(row.verifyTokenEnc);
}

export function configAppSecret(row: ConfigRow | null): string {
  if (!row?.appSecretEnc) return "";
  return decifrarCredencialSeguro(row.appSecretEnc);
}

export interface SaveConfigInput {
  numero: string;
  phoneNumberId: string;
  wabaId: string;
  token: string;
  verifyToken: string;
  appSecret: string;
  // Validade do token (só o Embedded Signup preenche; manual = null).
  tokenExpiresAt?: Date | null;
}

export function validateConfigInput(b: Record<string, any>): {
  ok: boolean;
  message: string;
  input: SaveConfigInput;
} {
  const numero = String(b.numero ?? "").replace(/\D/g, "").slice(0, 15);
  const phoneNumberId = String(b.phoneNumberId ?? "").trim().slice(0, 60);
  const wabaId = String(b.wabaId ?? "").trim().slice(0, 60);
  const token = String(b.token ?? "").trim();
  const verifyToken = String(b.verifyToken ?? "").trim().slice(0, 120);
  const appSecret = String(b.appSecret ?? "").trim().slice(0, 120);
  if (numero.length < 10)
    return { ok: false, message: "Informe o número do clube com DDI, ex.: 5522999998888.", input: { numero, phoneNumberId, wabaId, token, verifyToken, appSecret } };
  if (!phoneNumberId)
    return { ok: false, message: "Informe o Phone Number ID do número na Meta.", input: { numero, phoneNumberId, wabaId, token, verifyToken, appSecret } };
  if (!wabaId)
    return { ok: false, message: "Informe o WABA ID da conta na Meta.", input: { numero, phoneNumberId, wabaId, token, verifyToken, appSecret } };
  if (token.length < 20)
    return { ok: false, message: "Informe o token da Cloud API (ele começa com EAA...).", input: { numero, phoneNumberId, wabaId, token, verifyToken, appSecret } };
  return { ok: true, message: "", input: { numero, phoneNumberId, wabaId, token, verifyToken, appSecret } };
}

export async function saveWhatsAppConfig(
  email: string,
  input: SaveConfigInput,
): Promise<PublicWhatsAppConfig> {
  const db = getDb();
  const existing = await getWhatsAppConfig(email);
  const tokenEnc = input.token ? cifrarCredencial(input.token) : (existing?.tokenEnc ?? "");
  const verifyTokenEnc = input.verifyToken
    ? cifrarCredencial(input.verifyToken)
    : (existing?.verifyTokenEnc ?? "");
  const appSecretEnc = input.appSecret
    ? cifrarCredencial(input.appSecret)
    : (existing?.appSecretEnc ?? "");
  const now = new Date();
  if (existing) {
    await db
      .update(schema.whatsappConfigs)
      .set({
        numero: input.numero,
        phoneNumberId: input.phoneNumberId,
        wabaId: input.wabaId,
        tokenEnc,
        verifyTokenEnc,
        appSecretEnc,
        tokenExpiresAt: input.tokenExpiresAt ?? existing.tokenExpiresAt ?? null,
        connectedAt: tokenEnc ? (existing.connectedAt ?? now) : existing.connectedAt,
        updatedAt: now,
      })
      .where(eq(schema.whatsappConfigs.id, existing.id));
  } else {
    await db.insert(schema.whatsappConfigs).values({
      subscriberEmail: email,
      numero: input.numero,
      phoneNumberId: input.phoneNumberId,
      wabaId: input.wabaId,
      tokenEnc,
      verifyTokenEnc,
      appSecretEnc,
      tokenExpiresAt: input.tokenExpiresAt ?? null,
      connectedAt: tokenEnc ? now : null,
    });
  }
  return publicConfig(await getWhatsAppConfig(email));
}

export async function disconnectWhatsApp(email: string): Promise<void> {
  const db = getDb();
  const existing = await getWhatsAppConfig(email);
  if (!existing) return;
  // Desconectar = apagar o token e os segredos; setores e conversas
  // ficam guardados para quando conectar de novo.
  await db
    .update(schema.whatsappConfigs)
    .set({ tokenEnc: "", verifyTokenEnc: "", appSecretEnc: "", connectedAt: null, updatedAt: new Date() })
    .where(eq(schema.whatsappConfigs.id, existing.id));
}

// --- Embedded Signup da Meta (conexão em 1 clique) -----------------------
// O cliente NÃO precisa saber o que é Phone Number ID, WABA ID ou
// token: ele toca em "Conectar com a Meta", entra com a conta Meta
// Business dele, escolhe o número e autoriza — e a Secretaria recebe
// sozinha os 3 dados + o token, sem ele digitar nada.
//
// Fluxo oficial da Meta (Facebook Login for Business / WhatsApp
// Embedded Signup, Graph API v21.0):
//   1. Cliente: FB.login com o config_id do app Tiro Fácil. A Meta
//      devolve um código (válido por ~30 segundos) e, pelo evento
//      WA_EMBEDDED_SIGNUP, o waba_id e o phone_number_id.
//   2. Servidor: troca o código pelo token (POST /oauth/access_token
//      com client_id + client_secret — SÓ no servidor, nunca no
//      navegador). Com o modelo de configuração "With 60 Expiration
//      Token", a troca já devolve o token do usuário de integração
//      (BISU); se vier curto, troca por um de longa duração
//      (fb_exchange_token, ~60 dias).
//   3. Servidor: lê o número (display_phone_number), assina o app na
//      conta (POST /{waba_id}/subscribed_apps), registra o número
//      (POST /{phone_number_id}/register, melhor esforço) e cadastra
//      o webhook (POST /{app_id}/subscriptions, melhor esforço).
//   4. Tudo fica cifrado no banco, igual ao modo manual. O token
//      nunca volta ao cliente.
//
// O que o Felipe (desenvolvedor) precisa criar UMA VEZ na Meta, antes
// de o botão funcionar (ver .env.example):
//   - App na Meta (developers.facebook.com) com os produtos WhatsApp
//     e "Facebook Login for Business";
//   - Em Facebook Login for Business > Configurations, uma
//     configuração do modelo "WhatsApp Embedded Signup Configuration
//     With 60 Expiration Token" (permissões
//     whatsapp_business_management, whatsapp_business_messaging e
//     business_management) — o ID dela é o META_WHATSAPP_CONFIG_ID;
//   - App em modo Ao vivo + permissões com acesso avançado (App
//     Review), senão o popup só funciona para administradores do app.
// Sem essas 3 variáveis no Railway, o botão avisa que a conexão em
// 1 clique ainda está sendo configurada — igual ao Drive sem
// credenciais do Google Cloud — e nada quebra.
export const META_GRAPH_VERSION = "v21.0";

export function metaSignupConfigured(): boolean {
  return Boolean(
    process.env.META_APP_ID &&
      process.env.META_APP_SECRET &&
      process.env.META_WHATSAPP_CONFIG_ID,
  );
}

export function metaSignupConfig(): {
  configured: boolean;
  appId: string;
  configId: string;
  graphVersion: string;
} {
  return {
    configured: metaSignupConfigured(),
    appId: process.env.META_APP_ID ?? "",
    configId: process.env.META_WHATSAPP_CONFIG_ID ?? "",
    graphVersion: META_GRAPH_VERSION,
  };
}

/** Token de verificação do webhook, gerado pelo servidor na hora da
 *  conexão (um por assinante). A Meta devolve esse mesmo valor quando
 *  verifica o webhook; ele fica cifrado no banco. */
export function generateVerifyToken(): string {
  return randomBytes(24).toString("hex");
}

/** Extrai waba_id e phone_number_id do evento WA_EMBEDDED_SIGNUP que
 *  a Meta posta na janela (sessionInfoVersion 3): { waba_id,
 *  phone_number_id }. Na v5, vem messaging_account_ids[0] no lugar
 *  de waba_id. Sem os ids, o servidor descobre sozinho pela Graph
 *  API (ver discoverWhatsAppAccount). */
export function parseEmbeddedSignupEvent(
  data: unknown,
): { wabaId: string; phoneNumberId: string } {
  if (!data || typeof data !== "object") return { wabaId: "", phoneNumberId: "" };
  const d = data as Record<string, any>;
  if (d.type !== "WA_EMBEDDED_SIGNUP") return { wabaId: "", phoneNumberId: "" };
  const wabaId = String(
    d.waba_id ?? (Array.isArray(d.messaging_account_ids) ? d.messaging_account_ids[0] : "") ?? "",
  );
  const phoneNumberId = String(d.phone_number_id ?? "");
  return { wabaId, phoneNumberId };
}

type GraphFetcher = (
  url: string,
  init?: RequestInit,
) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

const defaultFetcher: GraphFetcher = (url, init) =>
  fetch(url, init) as Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

async function graphJson(
  fetcher: GraphFetcher,
  url: string,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; data: any }> {
  let res: { ok: boolean; status: number; json: () => Promise<any> };
  try {
    res = await fetcher(url, init);
  } catch {
    return { ok: false, status: 0, data: { error: { message: "Falha de conexão com a Meta. Confira a internet e tente de novo." } } };
  }
  let data: any = {};
  try {
    data = await res.json();
  } catch {
    // A Meta devolveu algo que não é JSON.
  }
  return { ok: res.ok, status: res.status, data };
}

function graphError(data: any, status: number): string {
  return String(data?.error?.message ?? `A Meta respondeu ${status}.`);
}

/** Troca o código do Embedded Signup pelo token da Cloud API.
 *  O código expira em ~30 segundos: o cliente manda para o servidor
 *  na hora, e o servidor troca na hora. */
export async function exchangeSignupCode(
  code: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<{ ok: boolean; token: string; expiresAt: Date | null; error: string }> {
  const appId = process.env.META_APP_ID ?? "";
  const appSecret = process.env.META_APP_SECRET ?? "";
  if (!appId || !appSecret)
    return { ok: false, token: "", expiresAt: null, error: "O aplicativo da Meta ainda não foi configurado no servidor." };
  const params = new URLSearchParams({
    client_id: appId,
    client_secret: appSecret,
    code,
  });
  const first = await graphJson(
    fetcher,
    `${GRAPH_API_BASE}/oauth/access_token?${params.toString()}`,
    { method: "POST" },
  );
  if (!first.ok || !first.data?.access_token)
    return { ok: false, token: "", expiresAt: null, error: graphError(first.data, first.status) };
  let token = String(first.data.access_token);
  let expiresAt: Date | null = null;
  const expiresIn = Number(first.data.expires_in ?? 0);
  if (expiresIn > 0) expiresAt = new Date(Date.now() + expiresIn * 1000);
  // Token curto (horas): troca por um de longa duração (~60 dias).
  if (expiresIn > 0 && expiresIn < 60 * 24 * 60 * 60) {
    const longParams = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: token,
    });
    const long = await graphJson(
      fetcher,
      `${GRAPH_API_BASE}/oauth/access_token?${longParams.toString()}`,
      { method: "POST" },
    );
    if (long.ok && long.data?.access_token) {
      token = String(long.data.access_token);
      const longExpires = Number(long.data.expires_in ?? 0);
      if (longExpires > 0) expiresAt = new Date(Date.now() + longExpires * 1000);
    }
  }
  return { ok: true, token, expiresAt, error: "" };
}

/** Descobre a conta do cliente pelo token, quando o popup não
 *  devolveu os ids: negócios do usuário → contas de WhatsApp →
 *  números (o primeiro). */
export async function discoverWhatsAppAccount(
  token: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<{ ok: boolean; wabaId: string; phoneNumberId: string; numero: string; error: string }> {
  const auth = { Authorization: `Bearer ${token}` };
  const businesses = await graphJson(fetcher, `${GRAPH_API_BASE}/me/businesses?fields=id`, {
    headers: auth,
  });
  if (!businesses.ok || !Array.isArray(businesses.data?.data) || businesses.data.data.length === 0)
    return { ok: false, wabaId: "", phoneNumberId: "", numero: "", error: "Não encontrei nenhuma conta de WhatsApp na conta Meta informada." };
  for (const biz of businesses.data.data) {
    const wabas = await graphJson(
      fetcher,
      `${GRAPH_API_BASE}/${biz.id}/owned_whatsapp_business_accounts?fields=id`,
      { headers: auth },
    );
    if (!wabas.ok || !Array.isArray(wabas.data?.data)) continue;
    for (const waba of wabas.data.data) {
      const numbers = await graphJson(
        fetcher,
        `${GRAPH_API_BASE}/${waba.id}/phone_numbers?fields=id,display_phone_number`,
        { headers: auth },
      );
      if (!numbers.ok || !Array.isArray(numbers.data?.data) || numbers.data.data.length === 0) continue;
      const n = numbers.data.data[0];
      return {
        ok: true,
        wabaId: String(waba.id),
        phoneNumberId: String(n.id),
        numero: String(n.display_phone_number ?? "").replace(/\D/g, ""),
        error: "",
      };
    }
  }
  return { ok: false, wabaId: "", phoneNumberId: "", numero: "", error: "Não encontrei nenhum número de WhatsApp na conta Meta informada." };
}

/** Lê o número de telefone (display_phone_number) da Meta. */
export async function fetchPhoneNumber(
  token: string,
  phoneNumberId: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<{ ok: boolean; numero: string; error: string }> {
  const res = await graphJson(
    fetcher,
    `${GRAPH_API_BASE}/${phoneNumberId}?fields=display_phone_number,verified_name`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok)
    return { ok: false, numero: "", error: graphError(res.data, res.status) };
  return {
    ok: true,
    numero: String(res.data?.display_phone_number ?? "").replace(/\D/g, ""),
    error: "",
  };
}

/** Assina o app da Tiro Fácil na conta de WhatsApp do cliente, para
 *  a Meta mandar as mensagens para o webhook da Secretaria. */
export async function subscribeWabaApp(
  token: string,
  wabaId: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<boolean> {
  const res = await graphJson(fetcher, `${GRAPH_API_BASE}/${wabaId}/subscribed_apps`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  return res.ok;
}

/** Registra o número na Cloud API (melhor esforço: se já estiver
 *  registrado, a Meta recusa e a conexão continua valendo). */
export async function registerPhoneNumber(
  token: string,
  phoneNumberId: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<boolean> {
  const res = await graphJson(fetcher, `${GRAPH_API_BASE}/${phoneNumberId}/register`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp" }),
  });
  return res.ok;
}

/** Cadastra o webhook da Secretaria no app da Meta (melhor esforço:
 *  se falhar, a tela mostra o passo a passo para cadastrar à mão). */
export async function subscribeWebhook(
  verifyToken: string,
  callbackUrl: string,
  fetcher: GraphFetcher = defaultFetcher,
): Promise<boolean> {
  const appId = process.env.META_APP_ID ?? "";
  const appSecret = process.env.META_APP_SECRET ?? "";
  if (!appId || !appSecret) return false;
  const params = new URLSearchParams({
    object: "whatsapp",
    callback_url: callbackUrl,
    fields: "messages",
    verify_token: verifyToken,
    access_token: `${appId}|${appSecret}`,
  });
  const res = await graphJson(
    fetcher,
    `${GRAPH_API_BASE}/${appId}/subscriptions?${params.toString()}`,
    { method: "POST" },
  );
  return res.ok;
}

export function whatsappWebhookUrl(): string {
  const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
  return `${base}/webhooks/whatsapp`;
}

export interface SignupExchangeResult {
  ok: boolean;
  message: string;
  config: PublicWhatsAppConfig | null;
  webhookOk: boolean;
  subscribedOk: boolean;
  tokenExpiresAt: string | null;
  verifyToken: string;
}

/** Conclui o Embedded Signup: troca o código, descobre os ids quando
 *  o popup não devolveu, assina o app, registra o número, cadastra o
 *  webhook e salva tudo cifrado. O token nunca sai do servidor. */
export async function completeEmbeddedSignup(
  email: string,
  input: { code: string; wabaId?: string; phoneNumberId?: string },
  fetcher: GraphFetcher = defaultFetcher,
): Promise<SignupExchangeResult> {
  const fail = (message: string): SignupExchangeResult => ({
    ok: false,
    message,
    config: null,
    webhookOk: false,
    subscribedOk: false,
    tokenExpiresAt: null,
    verifyToken: "",
  });
  if (!metaSignupConfigured())
    return fail("A conexão com a Meta ainda não foi configurada no servidor. Fale com o suporte: suporte@tirofacil.com.br.");
  const code = String(input.code ?? "").trim();
  if (!code) return fail("O código da Meta não chegou. Toque em “Conectar com a Meta” de novo.");
  const exchanged = await exchangeSignupCode(code, fetcher);
  if (!exchanged.ok)
    return fail(`A Meta recusou a conexão: ${exchanged.error}`);
  const token = exchanged.token;
  let wabaId = String(input.wabaId ?? "").trim();
  let phoneNumberId = String(input.phoneNumberId ?? "").trim();
  let numero = "";
  if (!wabaId || !phoneNumberId) {
    const found = await discoverWhatsAppAccount(token, fetcher);
    if (!found.ok) return fail(found.error);
    wabaId = found.wabaId;
    phoneNumberId = found.phoneNumberId;
    numero = found.numero;
  }
  if (!numero) {
    const phone = await fetchPhoneNumber(token, phoneNumberId, fetcher);
    if (phone.ok) numero = phone.numero;
  }
  if (!numero) return fail("Conectei na Meta, mas não consegui ler o número do clube. Tente de novo.");
  const subscribedOk = await subscribeWabaApp(token, wabaId, fetcher);
  // Melhor esforço: número já registrado continua valendo.
  await registerPhoneNumber(token, phoneNumberId, fetcher);
  const existing = await getWhatsAppConfig(email);
  const verifyToken = existing && configVerifyToken(existing)
    ? configVerifyToken(existing)
    : generateVerifyToken();
  const webhookOk = await subscribeWebhook(verifyToken, whatsappWebhookUrl(), fetcher);
  const config = await saveWhatsAppConfig(email, {
    numero,
    phoneNumberId,
    wabaId,
    token,
    verifyToken,
    appSecret: "",
    tokenExpiresAt: exchanged.expiresAt,
  });
  return {
    ok: true,
    message: webhookOk
      ? "Número conectado com a Meta. O webhook já está cadastrado — as mensagens vão chegar na caixa por setor."
      : "Número conectado com a Meta. Falta só cadastrar o webhook na Meta — siga o passo a passo abaixo.",
    config,
    webhookOk,
    subscribedOk,
    tokenExpiresAt: exchanged.expiresAt ? exchanged.expiresAt.toISOString() : null,
    verifyToken,
  };
}

// --- Setores ---------------------------------------------------------------
export async function ensureDefaultSectors(email: string): Promise<SectorRow[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.whatsappSectors)
    .where(eq(schema.whatsappSectors.subscriberEmail, email))
    .orderBy(asc(schema.whatsappSectors.ordem));
  if (rows.length > 0) return rows;
  for (let i = 0; i < DEFAULT_SECTORS.length; i++) {
    await db.insert(schema.whatsappSectors).values({
      subscriberEmail: email,
      nome: DEFAULT_SECTORS[i],
      ordem: i,
      atendente: "",
    });
  }
  return db
    .select()
    .from(schema.whatsappSectors)
    .where(eq(schema.whatsappSectors.subscriberEmail, email))
    .orderBy(asc(schema.whatsappSectors.ordem));
}

export async function saveSectors(
  email: string,
  items: { id?: number; nome: string; atendente: string }[],
): Promise<SectorRow[]> {
  const clean = items
    .map((it) => ({
      id: typeof it.id === "number" ? it.id : null,
      nome: String(it.nome ?? "").trim().slice(0, 40),
      atendente: String(it.atendente ?? "").trim().slice(0, 80),
    }))
    .filter((it) => it.nome.length > 0)
    .slice(0, MAX_SECTORS);
  if (clean.length === 0) throw new Error("Informe ao menos um setor.");
  const nomes = new Set(clean.map((c) => c.nome.toLowerCase()));
  if (nomes.size !== clean.length)
    throw new Error("Os nomes dos setores não podem se repetir.");
  const db = getDb();
  const existing = await db
    .select()
    .from(schema.whatsappSectors)
    .where(eq(schema.whatsappSectors.subscriberEmail, email));
  const existingIds = new Set(existing.map((s) => s.id));
  const keepIds = new Set<number>();
  for (let i = 0; i < clean.length; i++) {
    const item = clean[i];
    if (item.id !== null && existingIds.has(item.id)) {
      keepIds.add(item.id);
      await db
        .update(schema.whatsappSectors)
        .set({ nome: item.nome, ordem: i, atendente: item.atendente })
        .where(eq(schema.whatsappSectors.id, item.id));
    } else {
      const inserted = await db
        .insert(schema.whatsappSectors)
        .values({ subscriberEmail: email, nome: item.nome, ordem: i, atendente: item.atendente })
        .returning();
      if (inserted[0]) keepIds.add(inserted[0].id);
    }
  }
  // Setor excluído: as conversas dele vão para a fila "Sem setor" —
  // nenhuma conversa se perde.
  for (const s of existing) {
    if (!keepIds.has(s.id)) {
      await db
        .update(schema.whatsappConversations)
        .set({ sectorId: null, updatedAt: new Date() })
        .where(
          and(
            eq(schema.whatsappConversations.subscriberEmail, email),
            eq(schema.whatsappConversations.sectorId, s.id),
          ),
        );
      await db.delete(schema.whatsappSectors).where(eq(schema.whatsappSectors.id, s.id));
    }
  }
  return db
    .select()
    .from(schema.whatsappSectors)
    .where(eq(schema.whatsappSectors.subscriberEmail, email))
    .orderBy(asc(schema.whatsappSectors.ordem));
}

// --- Conversas -------------------------------------------------------------
export interface ConversationSummary {
  id: number;
  clienteNumero: string;
  clienteNome: string;
  sectorId: number | null;
  sectorNome: string | null;
  lastBody: string;
  lastAt: string | null;
  lastClientMessageAt: string | null;
  windowOpen: boolean;
  windowRemainingMs: number;
  transferredFrom: string | null;
  unread: boolean;
}

export async function listConversations(
  email: string,
  sectorFilter: "todos" | "sem-setor" | number,
): Promise<ConversationSummary[]> {
  const db = getDb();
  const sectors = await ensureDefaultSectors(email);
  const sectorById = new Map(sectors.map((s) => [s.id, s.nome]));
  const all = await db
    .select()
    .from(schema.whatsappConversations)
    .where(eq(schema.whatsappConversations.subscriberEmail, email))
    .orderBy(asc(schema.whatsappConversations.createdAt));
  const filtered = all.filter((c) => {
    if (sectorFilter === "todos") return true;
    if (sectorFilter === "sem-setor") return c.sectorId === null;
    return c.sectorId === sectorFilter;
  });
  // Ordem de chegada: mais antigas sem resposta primeiro (a conversa
  // só sai da frente quando o atendente responde).
  const withLast = await Promise.all(
    filtered.map(async (c) => {
      const msgs = await db
        .select()
        .from(schema.whatsappMessages)
        .where(eq(schema.whatsappMessages.conversationId, c.id))
        .orderBy(desc(schema.whatsappMessages.createdAt))
        .limit(1);
      const last = msgs[0];
      const transfers = await db
        .select()
        .from(schema.whatsappTransfers)
        .where(eq(schema.whatsappTransfers.conversationId, c.id))
        .orderBy(desc(schema.whatsappTransfers.createdAt))
        .limit(1);
      const lastTransfer = transfers[0];
      const win = windowStatus(c.lastClientMessageAt ? new Date(c.lastClientMessageAt) : null);
      return {
        id: c.id,
        clienteNumero: c.clienteNumero,
        clienteNome: c.clienteNome,
        sectorId: c.sectorId,
        sectorNome: c.sectorId !== null ? (sectorById.get(c.sectorId) ?? null) : null,
        lastBody: last?.body ?? "",
        lastAt: last ? new Date(last.createdAt).toISOString() : null,
        lastClientMessageAt: c.lastClientMessageAt
          ? new Date(c.lastClientMessageAt).toISOString()
          : null,
        windowOpen: win.open,
        windowRemainingMs: win.remainingMs,
        transferredFrom:
          lastTransfer?.fromSectorId != null
            ? (sectorById.get(lastTransfer.fromSectorId) ?? "outro setor")
            : null,
        // Sem resposta = última mensagem é do cliente.
        unread: last?.direction === "entrada",
        _createdAt: c.createdAt.getTime(),
        _lastAt: last ? new Date(last.createdAt).getTime() : c.createdAt.getTime(),
      };
    }),
  );
  withLast.sort((a, b) => {
    // Primeiro as sem resposta (mais antigas primeiro), depois as já
    // respondidas (mais recentes primeiro).
    if (a.unread !== b.unread) return a.unread ? -1 : 1;
    return a.unread ? a._createdAt - b._createdAt : b._lastAt - a._lastAt;
  });
  return withLast.map(({ _createdAt, _lastAt, ...rest }) => rest);
}

export async function getConversationDetail(email: string, id: number) {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.whatsappConversations)
    .where(
      and(
        eq(schema.whatsappConversations.id, id),
        eq(schema.whatsappConversations.subscriberEmail, email),
      ),
    )
    .limit(1);
  const conv = rows[0];
  if (!conv) return null;
  const sectors = await ensureDefaultSectors(email);
  const sectorById = new Map(sectors.map((s) => [s.id, s.nome]));
  const msgs = await db
    .select()
    .from(schema.whatsappMessages)
    .where(eq(schema.whatsappMessages.conversationId, id))
    .orderBy(asc(schema.whatsappMessages.createdAt))
    .limit(200);
  const transfers = await db
    .select()
    .from(schema.whatsappTransfers)
    .where(eq(schema.whatsappTransfers.conversationId, id))
    .orderBy(desc(schema.whatsappTransfers.createdAt))
    .limit(20);
  const win = windowStatus(
    conv.lastClientMessageAt ? new Date(conv.lastClientMessageAt) : null,
  );
  return {
    id: conv.id,
    clienteNumero: conv.clienteNumero,
    clienteNome: conv.clienteNome,
    sectorId: conv.sectorId,
    sectorNome: conv.sectorId !== null ? (sectorById.get(conv.sectorId) ?? null) : null,
    windowOpen: win.open,
    windowRemainingMs: win.remainingMs,
    messages: msgs.map((m) => ({
      id: m.id,
      direction: m.direction,
      body: m.body,
      at: new Date(m.createdAt).toISOString(),
    })),
    transfers: transfers.map((t) => ({
      id: t.id,
      from: t.fromSectorId !== null ? (sectorById.get(t.fromSectorId) ?? "Sem setor") : "Sem setor",
      to: sectorById.get(t.toSectorId) ?? "Sem setor",
      by: t.byEmail,
      at: new Date(t.createdAt).toISOString(),
    })),
  };
}

export async function transferConversation(
  email: string,
  conversationId: number,
  toSectorId: number | null,
  byEmail: string,
): Promise<{ ok: boolean; message: string }> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.whatsappConversations)
    .where(
      and(
        eq(schema.whatsappConversations.id, conversationId),
        eq(schema.whatsappConversations.subscriberEmail, email),
      ),
    )
    .limit(1);
  const conv = rows[0];
  if (!conv) return { ok: false, message: "Conversa não encontrada." };
  if (toSectorId !== null) {
    const sectors = await ensureDefaultSectors(email);
    if (!sectors.some((s) => s.id === toSectorId))
      return { ok: false, message: "Setor de destino não existe." };
  }
  if (conv.sectorId === toSectorId)
    return { ok: false, message: "A conversa já está nesse setor." };
  await db
    .update(schema.whatsappConversations)
    .set({ sectorId: toSectorId, updatedAt: new Date() })
    .where(eq(schema.whatsappConversations.id, conv.id));
  await db.insert(schema.whatsappTransfers).values({
    conversationId: conv.id,
    fromSectorId: conv.sectorId,
    toSectorId: toSectorId ?? 0,
    byEmail,
  });
  return { ok: true, message: "Conversa transferida." };
}

// --- Envio pela Cloud API --------------------------------------------------
async function graphPost(
  config: ConfigRow,
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; waMessageId: string; error: string }> {
  const token = configToken(config);
  if (!token || !config.phoneNumberId)
    return { ok: false, waMessageId: "", error: "Número não conectado." };
  let res: Response;
  try {
    res = await fetch(`${GRAPH_API_BASE}/${config.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
    });
  } catch (e) {
    return { ok: false, waMessageId: "", error: "Falha de conexão com a Meta. Tente de novo." };
  }
  let data: Record<string, any> = {};
  try {
    data = (await res.json()) as Record<string, any>;
  } catch {
    // Meta devolveu algo que não é JSON.
  }
  if (!res.ok) {
    const detail = String(data?.error?.message ?? `Meta respondeu ${res.status}.`);
    return { ok: false, waMessageId: "", error: detail };
  }
  const waId = String(data?.messages?.[0]?.id ?? "");
  return { ok: true, waMessageId: waId, error: "" };
}

async function recordOutbound(
  conversationId: number,
  body: string,
  waMessageId: string,
): Promise<void> {
  const db = getDb();
  await db.insert(schema.whatsappMessages).values({
    conversationId,
    direction: "saida",
    body,
    waMessageId,
  });
}

export async function sendMenu(
  config: ConfigRow,
  conversation: ConversationRow,
): Promise<{ ok: boolean; error: string }> {
  const sectors = await ensureDefaultSectors(config.subscriberEmail);
  if (sectors.length === 0) return { ok: false, error: "Nenhum setor cadastrado." };
  const payload = {
    to: conversation.clienteNumero,
    ...buildMenuPayload(sectors.map((s) => ({ id: s.id, nome: s.nome }))),
  };
  const sent = await graphPost(config, payload);
  if (!sent.ok) return { ok: false, error: sent.error };
  await recordOutbound(conversation.id, menuText(sectors.map((s) => ({ nome: s.nome }))), sent.waMessageId);
  const db = getDb();
  await db
    .update(schema.whatsappConversations)
    .set({ menuSentAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.whatsappConversations.id, conversation.id));
  return { ok: true, error: "" };
}

export async function sendTextReply(
  email: string,
  conversationId: number,
  text: string,
): Promise<{ ok: boolean; message: string }> {
  const clean = text.trim().slice(0, 4000);
  if (!clean) return { ok: false, message: "Escreva a resposta antes de enviar." };
  const config = await getWhatsAppConfig(email);
  if (!config || !configToken(config))
    return { ok: false, message: "Número não conectado. Conecte o número do clube primeiro." };
  const detail = await getConversationDetail(email, conversationId);
  if (!detail) return { ok: false, message: "Conversa não encontrada." };
  if (!detail.windowOpen)
    return {
      ok: false,
      message:
        "A janela de 24 horas fechou. Fora da janela, só dá para falar com o cliente por uma mensagem de modelo aprovada (template).",
    };
  const sent = await graphPost(config, {
    to: detail.clienteNumero,
    type: "text",
    text: { body: clean, preview_url: false },
  });
  if (!sent.ok) return { ok: false, message: `A Meta recusou o envio: ${sent.error}` };
  await recordOutbound(conversationId, clean, sent.waMessageId);
  return { ok: true, message: "Resposta enviada." };
}

export async function sendTemplateReply(
  email: string,
  conversationId: number,
  templateName: string,
  language = "pt_BR",
): Promise<{ ok: boolean; message: string }> {
  const name = templateName.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (!name) return { ok: false, message: "Informe o nome do modelo aprovado na Meta." };
  const config = await getWhatsAppConfig(email);
  if (!config || !configToken(config))
    return { ok: false, message: "Número não conectado. Conecte o número do clube primeiro." };
  const detail = await getConversationDetail(email, conversationId);
  if (!detail) return { ok: false, message: "Conversa não encontrada." };
  const sent = await graphPost(config, {
    to: detail.clienteNumero,
    type: "template",
    template: { name, language: { code: language } },
  });
  if (!sent.ok) return { ok: false, message: `A Meta recusou o envio: ${sent.error}` };
  await recordOutbound(conversationId, `[modelo: ${name}]`, sent.waMessageId);
  return { ok: true, message: "Modelo enviado." };
}

// --- Webhook: entrada de mensagens -----------------------------------------
export interface WebhookProcessResult {
  ok: boolean;
  processed: number;
  menusSent: number;
  message: string;
}

/** Registra uma mensagem de entrada (idempotente pelo wamid) e decide
 *  o setor: escolha do cliente move a conversa; mensagem sem escolha
 *  e sem setor pede o menu. Não envia nada se o número não estiver
 *  conectado (o webhook nem deveria chegar sem conexão). */
export async function recordIncoming(
  config: ConfigRow,
  msg: IncomingWaMessage,
): Promise<{ needsMenu: boolean; conversation: ConversationRow | null }> {
  const db = getDb();
  const email = config.subscriberEmail;
  const existing = await db
    .select()
    .from(schema.whatsappMessages)
    .where(eq(schema.whatsappMessages.waMessageId, msg.waMessageId))
    .limit(1);
  if (existing[0]) return { needsMenu: false, conversation: null }; // duplicado
  const convRows = await db
    .select()
    .from(schema.whatsappConversations)
    .where(
      and(
        eq(schema.whatsappConversations.subscriberEmail, email),
        eq(schema.whatsappConversations.clienteNumero, msg.from),
      ),
    )
    .limit(1);
  let conv = convRows[0];
  const now = new Date();
  if (!conv) {
    const inserted = await db
      .insert(schema.whatsappConversations)
      .values({
        subscriberEmail: email,
        clienteNumero: msg.from,
        clienteNome: msg.senderName,
        sectorId: null,
        lastClientMessageAt: msg.timestamp,
      })
      .returning();
    conv = inserted[0];
  } else {
    await db
      .update(schema.whatsappConversations)
      .set({
        lastClientMessageAt: msg.timestamp,
        clienteNome: msg.senderName || conv.clienteNome,
        updatedAt: now,
      })
      .where(eq(schema.whatsappConversations.id, conv.id));
  }
  if (!conv) return { needsMenu: false, conversation: null };
  await db.insert(schema.whatsappMessages).values({
    conversationId: conv.id,
    direction: "entrada",
    body: msg.text || `[${msg.type}]`,
    waMessageId: msg.waMessageId,
  });
  const sectors = await ensureDefaultSectors(email);
  const choice = sectorChoiceFromMessage(msg, sectors);
  if (choice !== null && conv.sectorId !== choice) {
    await db
      .update(schema.whatsappConversations)
      .set({ sectorId: choice, updatedAt: now })
      .where(eq(schema.whatsappConversations.id, conv.id));
    return { needsMenu: false, conversation: conv };
  }
  // Sem setor e sem escolha: o cliente precisa do menu.
  if (conv.sectorId === null) return { needsMenu: true, conversation: conv };
  return { needsMenu: false, conversation: conv };
}

/** Processa o corpo do webhook já com a assinatura validada por quem
 *  chama (index.ts tenta cada segredo conhecido). Retorna quantas
 *  mensagens entraram e quantos menus foram enviados. */
export async function processWhatsAppWebhook(
  body: unknown,
): Promise<WebhookProcessResult> {
  const incoming = parseWhatsAppWebhook(body);
  let processed = 0;
  let menusSent = 0;
  for (const msg of incoming) {
    if (!msg.phoneNumberId) continue;
    const configs = await listWhatsAppConfigs();
    const config = configs.find((c) => c.phoneNumberId === msg.phoneNumberId);
    if (!config || !configToken(config)) continue;
    const { needsMenu, conversation } = await recordIncoming(config, msg);
    processed++;
    if (needsMenu && conversation) {
      // O menu é a única mensagem automática; se a Meta recusar, a
      // conversa fica na fila "Sem setor" e o atendente reenvia à mão.
      const sent = await sendMenu(config, conversation);
      if (sent.ok) menusSent++;
      else console.error(`[whatsapp] menu não enviado para ${msg.from}: ${sent.error}`);
    }
  }
  return {
    ok: true,
    processed,
    menusSent,
    message: `Webhook processado: ${processed} mensagem(ns), ${menusSent} menu(s) enviado(s).`,
  };
}

/** Tenta validar a assinatura com cada segredo conhecido (um por
 *  conta conectada + o de ambiente). A Meta assina com o App Secret
 *  do aplicativo; sem nenhum segredo configurado, nada é aceito. */
export async function findValidAppSecret(
  rawBody: string,
  signature: string | null,
): Promise<string | null> {
  if (!signature) return null;
  const envSecret = process.env.WHATSAPP_APP_SECRET ?? "";
  if (envSecret && isValidMetaSignature(rawBody, signature, envSecret))
    return envSecret;
  // Conexão pelo Embedded Signup: a Meta assina com o App Secret do
  // aplicativo Tiro Fácil (META_APP_SECRET), o mesmo usado na troca
  // do código. O segredo por conta (appSecretEnc) continua valendo
  // para quem conectou à mão.
  const metaAppSecret = process.env.META_APP_SECRET ?? "";
  if (metaAppSecret && isValidMetaSignature(rawBody, signature, metaAppSecret))
    return metaAppSecret;
  const configs = await listWhatsAppConfigs();
  for (const c of configs) {
    const secret = configAppSecret(c);
    if (secret && isValidMetaSignature(rawBody, signature, secret)) return secret;
  }
  return null;
}

/** Encontra a configuração cujo token de verificação bate com o
 *  enviado pela Meta na verificação do webhook (GET). */
export async function findConfigByVerifyToken(
  verifyToken: string,
): Promise<ConfigRow | null> {
  if (process.env.WHATSAPP_VERIFY_TOKEN && verifyToken === process.env.WHATSAPP_VERIFY_TOKEN) {
    const configs = await listWhatsAppConfigs();
    return configs[0] ?? null;
  }
  const configs = await listWhatsAppConfigs();
  for (const c of configs) {
    const stored = configVerifyToken(c);
    if (stored && stored === verifyToken) return c;
  }
  return null;
}
