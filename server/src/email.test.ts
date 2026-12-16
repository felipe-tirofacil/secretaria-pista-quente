import { describe, expect, test } from "bun:test";
import { OWNER_BCC, sendEmail, sendTwoFactorCodeEmail } from "./email";

describe("e-mail do suporte — cópia oculta ao dono", () => {
  test("envio comum pelo Resend leva BCC do dono", async () => {
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "test-key";
    let payload: any;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: any, init: any) => {
      payload = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: "test" }), { status: 200 });
    }) as typeof fetch;
    try {
      const result = await sendEmail("cliente@example.com", "Teste", "<p>Olá</p>");
      expect(result.ok).toBe(true);
      expect(payload.from).toContain("suporte@tirofacil.com.br");
      expect(payload.bcc).toEqual([OWNER_BCC]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("código de verificação não leva BCC", async () => {
    process.env.EMAIL_PROVIDER = "resend";
    process.env.RESEND_API_KEY = "test-key";
    let payload: any;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: any, init: any) => {
      payload = JSON.parse(init.body);
      return new Response(JSON.stringify({ id: "test" }), { status: 200 });
    }) as typeof fetch;
    try {
      await sendTwoFactorCodeEmail("cliente@example.com", "123456", "login");
      expect(payload.bcc).toBeUndefined();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
