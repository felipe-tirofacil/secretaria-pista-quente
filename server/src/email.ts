// ---------------------------------------------------------------------------
// E-mail transacional (primeiro acesso). No artefato original o token era
// gerado mas o e-mail NUNCA era enviado pelo codigo — a entrega era manual.
// Aqui o envio e real, por provedor configurado em variavel de ambiente.
// Provedor "log" nao envia nada: so registra no console (para testar sem
// gastar; NAO usar em producao).
// ---------------------------------------------------------------------------

export type EmailProvider = "resend" | "sendgrid" | "log";

export function emailProvider(): EmailProvider {
  const p = (process.env.EMAIL_PROVIDER ?? "log").toLowerCase();
  if (p === "resend" || p === "sendgrid") return p;
  return "log";
}

export interface SendResult {
  ok: boolean;
  provider: EmailProvider;
  detail: string;
}

async function sendViaResend(to: string, subject: string, html: string): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY ?? "";
  if (!key) return { ok: false, provider: "resend", detail: "RESEND_API_KEY nao configurada" };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Tiro Facil <suporte@tirofacil.com.br>",
      to: [to],
      subject,
      html,
    }),
  });
  const body = await res.text();
  return { ok: res.ok, provider: "resend", detail: res.ok ? body : `HTTP ${res.status}: ${body}` };
}

async function sendViaSendGrid(to: string, subject: string, html: string): Promise<SendResult> {
  const key = process.env.SENDGRID_API_KEY ?? "";
  if (!key) return { ok: false, provider: "sendgrid", detail: "SENDGRID_API_KEY nao configurada" };
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: (process.env.EMAIL_FROM ?? "").replace(/.*<(.+)>.*/, "$1") || "suporte@tirofacil.com.br" },
      subject,
      content: [{ type: "text/html", value: html }],
    }),
  });
  const body = await res.text();
  return { ok: res.ok, provider: "sendgrid", detail: res.ok ? "enviado" : `HTTP ${res.status}: ${body}` };
}

export async function sendEmail(to: string, subject: string, html: string): Promise<SendResult> {
  const provider = emailProvider();
  if (provider === "log") {
    console.log(`[email:log] para=${to} assunto=${subject}\n${html}`);
    return { ok: true, provider, detail: "registrado no log (EMAIL_PROVIDER=log — nenhum e-mail real enviado)" };
  }
  return provider === "resend"
    ? sendViaResend(to, subject, html)
    : sendViaSendGrid(to, subject, html);
}

export function firstAccessLink(email: string, token: string): string {
  const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
  return `${base}/primeiro-acesso?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
}

export async function sendFirstAccessEmail(email: string, token: string): Promise<SendResult> {
  const link = firstAccessLink(email, token);
  const html = `
    <p>Olá!</p>
    <p>Sua assinatura da <strong>Tiro Fácil</strong> foi confirmada. Para criar a sua senha e entrar na <strong>Secretaria Pista Quente</strong>, toque no link abaixo:</p>
    <p><a href="${link}">${link}</a></p>
    <p>Use o mesmo e-mail da compra na Kiwify. O link vale por 7 dias.</p>
    <p>Se você não assinou, ignore este e-mail.</p>
    <p>Suporte: suporte@tirofacil.com.br</p>`;
  return sendEmail(email, "Crie a sua senha — Secretaria Pista Quente", html);
}

export async function sendTwoFactorCodeEmail(
  email: string,
  code: string,
  purpose: "login" | "enable",
): Promise<SendResult> {
  const motivo =
    purpose === "enable"
      ? "ativar a verificação em duas etapas da sua conta"
      : "entrar na Secretaria Pista Quente";
  const html = `
    <p>Olá!</p>
    <p>Seu código de verificação para ${motivo} é:</p>
    <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${code}</p>
    <p>O código vale por 10 minutos e só pode ser usado uma vez. Não compartilhe esse código com ninguém — nem a equipe da Tiro Fácil pede esse código.</p>
    <p>Se você não pediu esse código, ignore este e-mail e confira se a sua senha continua segura.</p>
    <p>Suporte: suporte@tirofacil.com.br</p>`;
  return sendEmail(email, "Seu código de verificação — Secretaria Pista Quente", html);
}
