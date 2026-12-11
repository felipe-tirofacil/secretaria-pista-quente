// Gerenciador Tiro Fácil WhatsApp — testes das regras puras (sem rede
// e sem banco): assinatura do webhook, escolha de setor, janela de 24h
// e montagem do menu.
import { describe, expect, test } from "bun:test";
import {
  WHATSAPP_WINDOW_MS,
  buildMenuPayload,
  computeMetaSignature,
  discoverWhatsAppAccount,
  exchangeSignupCode,
  generateVerifyToken,
  isValidMetaSignature,
  menuText,
  metaSignupConfigured,
  parseEmbeddedSignupEvent,
  parseWhatsAppWebhook,
  sectorChoiceFromMessage,
  subscribeWebhook,
  windowStatus,
  type IncomingWaMessage,
} from "./whatsapp";

const SECTORS = [
  { id: 11, nome: "Vendas" },
  { id: 22, nome: "Processos" },
  { id: 33, nome: "Atendimento" },
];

function msg(over: Partial<IncomingWaMessage>): IncomingWaMessage {
  return {
    from: "5522999998888",
    waMessageId: "wamid.teste",
    type: "text",
    text: "Olá",
    replyId: "",
    timestamp: new Date(),
    phoneNumberId: "123",
    senderName: "Cliente",
    ...over,
  };
}

describe("assinatura do webhook (Meta, HMAC-SHA256)", () => {
  test("assinatura válida passa; errada ou sem segredo falha", () => {
    const raw = '{"entry":[]}';
    const sig = computeMetaSignature(raw, "segredo-do-app");
    expect(isValidMetaSignature(raw, sig, "segredo-do-app")).toBe(true);
    expect(isValidMetaSignature(raw, sig, "outro-segredo")).toBe(false);
    expect(isValidMetaSignature(raw, null, "segredo-do-app")).toBe(false);
    expect(isValidMetaSignature(raw, sig, null)).toBe(false);
    expect(isValidMetaSignature(raw, sig.toUpperCase(), "segredo-do-app")).toBe(true);
  });
});

describe("parse do webhook da Meta", () => {
  test("extrai mensagens de entrada e ignora status", () => {
    const body = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "999" },
                contacts: [{ wa_id: "5522999998888", profile: { name: "Ana" } }],
                messages: [
                  {
                    from: "5522999998888",
                    id: "wamid.1",
                    timestamp: "1765530000",
                    type: "text",
                    text: { body: "Quero comprar" },
                  },
                  {
                    from: "5522999998888",
                    id: "wamid.2",
                    timestamp: "1765530001",
                    type: "interactive",
                    interactive: {
                      button_reply: { id: "setor:22", title: "Processos" },
                    },
                  },
                ],
                statuses: [{ id: "wamid.0", status: "delivered" }],
              },
            },
          ],
        },
      ],
    };
    const out = parseWhatsAppWebhook(body);
    expect(out).toHaveLength(2);
    expect(out[0].text).toBe("Quero comprar");
    expect(out[0].senderName).toBe("Ana");
    expect(out[0].phoneNumberId).toBe("999");
    expect(out[1].replyId).toBe("setor:22");
    expect(out[1].text).toBe("Processos");
  });

  test("corpo sem mensagens devolve lista vazia", () => {
    expect(parseWhatsAppWebhook(null)).toEqual([]);
    expect(parseWhatsAppWebhook({ entry: [] })).toEqual([]);
  });
});

describe("escolha de setor", () => {
  test("botão com id setor:<id> escolhe o setor", () => {
    expect(sectorChoiceFromMessage(msg({ type: "interactive", replyId: "setor:22" }), SECTORS)).toBe(22);
  });
  test("número da posição no menu escolhe o setor", () => {
    expect(sectorChoiceFromMessage(msg({ text: "1" }), SECTORS)).toBe(11);
    expect(sectorChoiceFromMessage(msg({ text: "3" }), SECTORS)).toBe(33);
    expect(sectorChoiceFromMessage(msg({ text: "9" }), SECTORS)).toBeNull();
  });
  test("nome do setor digitado escolhe o setor", () => {
    expect(sectorChoiceFromMessage(msg({ text: "processos" }), SECTORS)).toBe(22);
  });
  test("texto qualquer não escolhe nada", () => {
    expect(sectorChoiceFromMessage(msg({ text: "Olá, tudo bem?" }), SECTORS)).toBeNull();
    expect(sectorChoiceFromMessage(msg({ replyId: "setor:99" }), SECTORS)).toBeNull();
  });
});

describe("janela de 24h", () => {
  test("aberta dentro de 24h, fechada depois; sem mensagem, fechada", () => {
    const now = new Date("2026-12-11T12:00:00-03:00");
    const dentro = new Date(now.getTime() - 23 * 60 * 60 * 1000);
    const fora = new Date(now.getTime() - 25 * 60 * 60 * 1000);
    expect(windowStatus(dentro, now).open).toBe(true);
    expect(windowStatus(fora, now).open).toBe(false);
    expect(windowStatus(null, now).open).toBe(false);
    expect(WHATSAPP_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe("menu de setores", () => {
  test("texto lista os setores em ordem", () => {
    const t = menuText(SECTORS);
    expect(t).toContain("Vendas");
    expect(t).toContain("Processos");
    expect(t).toContain("Atendimento");
  });
  test("até 3 setores vira botões; 4 ou mais vira lista", () => {
    const botoes = buildMenuPayload(SECTORS) as any;
    expect(botoes.interactive.type).toBe("button");
    expect(botoes.interactive.action.buttons).toHaveLength(3);
    expect(botoes.interactive.action.buttons[1].reply.id).toBe("setor:22");
    const quatro = [
      ...SECTORS,
      { id: 44, nome: "Financeiro" },
    ];
    const lista = buildMenuPayload(quatro) as any;
    expect(lista.interactive.type).toBe("list");
    expect(lista.interactive.action.sections[0].rows).toHaveLength(4);
  });
});

describe("Embedded Signup da Meta (conexão em 1 clique)", () => {
  test("evento WA_EMBEDDED_SIGNUP devolve waba_id e phone_number_id (v3 e v5)", () => {
    expect(
      parseEmbeddedSignupEvent({ type: "WA_EMBEDDED_SIGNUP", waba_id: "111", phone_number_id: "222" }),
    ).toEqual({ wabaId: "111", phoneNumberId: "222" });
    expect(
      parseEmbeddedSignupEvent({ type: "WA_EMBEDDED_SIGNUP", messaging_account_ids: ["333"], phone_number_id: "444" }),
    ).toEqual({ wabaId: "333", phoneNumberId: "444" });
    expect(parseEmbeddedSignupEvent({ type: "outro", waba_id: "111" })).toEqual({ wabaId: "", phoneNumberId: "" });
    expect(parseEmbeddedSignupEvent(null)).toEqual({ wabaId: "", phoneNumberId: "" });
  });

  test("token de verificação gerado é hexadecimal e único", () => {
    const a = generateVerifyToken();
    const b = generateVerifyToken();
    expect(a).toMatch(/^[0-9a-f]{48}$/);
    expect(a).not.toBe(b);
  });

  test("configuração do signup exige as 3 variáveis da Meta", () => {
    const keep = { ...process.env };
    delete process.env.META_APP_ID;
    delete process.env.META_APP_SECRET;
    delete process.env.META_WHATSAPP_CONFIG_ID;
    expect(metaSignupConfigured()).toBe(false);
    process.env.META_APP_ID = "123";
    process.env.META_APP_SECRET = "segredo";
    process.env.META_WHATSAPP_CONFIG_ID = "456";
    expect(metaSignupConfigured()).toBe(true);
    process.env.META_APP_ID = keep.META_APP_ID ?? "";
    process.env.META_APP_SECRET = keep.META_APP_SECRET ?? "";
    process.env.META_WHATSAPP_CONFIG_ID = keep.META_WHATSAPP_CONFIG_ID ?? "";
  });

  test("troca do código: token curto vira longa duração; erro da Meta é repassado", async () => {
    const keep = { ...process.env };
    process.env.META_APP_ID = "app-1";
    process.env.META_APP_SECRET = "segredo-1";
    const calls: string[] = [];
    const fetcher = async (url: string) => {
      calls.push(url);
      if (url.includes("fb_exchange_token")) {
        return { ok: true, status: 200, json: async () => ({ access_token: "token-longo", expires_in: 60 * 24 * 60 * 60 }) };
      }
      return { ok: true, status: 200, json: async () => ({ access_token: "token-curto", expires_in: 3600 }) };
    };
    const out = await exchangeSignupCode("codigo-teste", fetcher as any);
    expect(out.ok).toBe(true);
    expect(out.token).toBe("token-longo");
    expect(out.expiresAt).not.toBeNull();
    expect(out.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 50 * 24 * 60 * 60 * 1000);
    expect(calls.some((u) => u.includes("fb_exchange_token"))).toBe(true);

    const fetcherErro = async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Código inválido ou expirado." } }),
    });
    const erro = await exchangeSignupCode("codigo-ruim", fetcherErro as any);
    expect(erro.ok).toBe(false);
    expect(erro.error).toContain("Código inválido");
    process.env.META_APP_ID = keep.META_APP_ID ?? "";
    process.env.META_APP_SECRET = keep.META_APP_SECRET ?? "";
  });

  test("descoberta da conta: negócios → WABA → números (primeiro)", async () => {
    const fetcher = async (url: string) => {
      if (url.includes("/me/businesses")) {
        return { ok: true, status: 200, json: async () => ({ data: [{ id: "biz-1" }] }) };
      }
      if (url.includes("owned_whatsapp_business_accounts")) {
        return { ok: true, status: 200, json: async () => ({ data: [{ id: "waba-1" }] }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ data: [{ id: "fone-1", display_phone_number: "+55 22 99999-8888" }] }),
      };
    };
    const out = await discoverWhatsAppAccount("token", fetcher as any);
    expect(out).toEqual({
      ok: true,
      wabaId: "waba-1",
      phoneNumberId: "fone-1",
      numero: "5522999998888",
      error: "",
    });
  });

  test("cadastro do webhook usa o token do app e o campo messages", async () => {
    const keep = { ...process.env };
    process.env.META_APP_ID = "app-1";
    process.env.META_APP_SECRET = "segredo-1";
    let seenUrl = "";
    const fetcher = async (url: string) => {
      seenUrl = url;
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    };
    expect(await subscribeWebhook("token-verify", "https://secretaria.tirofacil.com.br/webhooks/whatsapp", fetcher as any)).toBe(true);
    expect(seenUrl).toContain("/app-1/subscriptions");
    expect(seenUrl).toContain("object=whatsapp");
    expect(seenUrl).toContain("fields=messages");
    expect(seenUrl).toContain("verify_token=token-verify");
    expect(seenUrl).toContain(encodeURIComponent("https://secretaria.tirofacil.com.br/webhooks/whatsapp"));
    process.env.META_APP_ID = keep.META_APP_ID ?? "";
    process.env.META_APP_SECRET = keep.META_APP_SECRET ?? "";
  });
});
