// Gerenciador Tiro Fácil WhatsApp — testes das regras puras (sem rede
// e sem banco): assinatura do webhook, escolha de setor, janela de 24h
// e montagem do menu.
import { describe, expect, test } from "bun:test";
import {
  WHATSAPP_WINDOW_MS,
  buildMenuPayload,
  computeMetaSignature,
  isValidMetaSignature,
  menuText,
  parseWhatsAppWebhook,
  sectorChoiceFromMessage,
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
