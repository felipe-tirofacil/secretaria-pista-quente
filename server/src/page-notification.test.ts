import { describe, expect, test } from "bun:test";
import { buildPageRegistrationEmail, pageNotificationRecipient } from "./email";

const base = {
  nome: "Instrutor Teste",
  email: "instrutor@exemplo.com",
  slug: "instrutorteste",
  whatsapp: "22 98888-7777",
  instagram: "@instrutorteste",
  portaria: "Port. 1/2026",
  cidade: "São Pedro da Aldeia",
  uf: "RJ",
  clubes: ["Clube de Tiro 7.62"],
  armas: ["Pistola Israelense IWI MASSADA"],
  concluidoEm: new Date("2026-12-09T11:00:00-03:00"),
};

describe("notificacao de cadastro de pagina", () => {
  test("destino padrao e suporte@tirofacil.com.br", () => {
    expect(pageNotificationRecipient()).toBe("suporte@tirofacil.com.br");
  });

  test("assunto claro com o nome do instrutor", () => {
    const { subject } = buildPageRegistrationEmail(base);
    expect(subject).toBe("[Tiro Fácil] Novo cadastro de página — Instrutor Teste");
  });

  test("contem nome, e-mail, link pretendido, clube e cidade — sem senha", () => {
    const { html } = buildPageRegistrationEmail(base);
    expect(html).toContain("Instrutor Teste");
    expect(html).toContain("instrutor@exemplo.com");
    expect(html).toContain("https://tirofacil.com.br/instrutorteste");
    expect(html).toContain("Clube de Tiro 7.62");
    expect(html).toContain("São Pedro da Aldeia");
    expect(html).toContain("Pistola Israelense IWI MASSADA");
    expect(html).toContain("24 horas");
    expect(html.toLowerCase()).not.toContain("senha");
  });

  test("escapa HTML dos dados do instrutor", () => {
    const { html } = buildPageRegistrationEmail({ ...base, nome: "<script>alert(1)</script>" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
