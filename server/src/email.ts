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

// Copia oculta dos envios do suporte para o dono acompanhar o que saiu
// (pedido do Felipe, 16/12/2026). E-mails com codigo/link de acesso usam
// bccOwner: false para nao expor credencial de cliente.
export const OWNER_BCC = "iatfelipecruz@gmail.com";

export interface SendOptions {
  bccOwner?: boolean;
}

export interface SendResult {
  ok: boolean;
  provider: EmailProvider;
  detail: string;
}

async function sendViaResend(to: string, subject: string, html: string, options: SendOptions = {}): Promise<SendResult> {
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
      ...(options.bccOwner !== false && to.toLowerCase() !== OWNER_BCC
        ? { bcc: [OWNER_BCC] }
        : {}),
      subject,
      html,
    }),
  });
  const body = await res.text();
  return { ok: res.ok, provider: "resend", detail: res.ok ? body : `HTTP ${res.status}: ${body}` };
}

async function sendViaSendGrid(to: string, subject: string, html: string, options: SendOptions = {}): Promise<SendResult> {
  const key = process.env.SENDGRID_API_KEY ?? "";
  if (!key) return { ok: false, provider: "sendgrid", detail: "SENDGRID_API_KEY nao configurada" };
  const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{
        to: [{ email: to }],
        ...(options.bccOwner !== false && to.toLowerCase() !== OWNER_BCC
          ? { bcc: [{ email: OWNER_BCC }] }
          : {}),
      }],
      from: { email: (process.env.EMAIL_FROM ?? "").replace(/.*<(.+)>.*/, "$1") || "suporte@tirofacil.com.br" },
      subject,
      content: [{ type: "text/html", value: html }],
    }),
  });
  const body = await res.text();
  return { ok: res.ok, provider: "sendgrid", detail: res.ok ? "enviado" : `HTTP ${res.status}: ${body}` };
}

export async function sendEmail(to: string, subject: string, html: string, options: SendOptions = {}): Promise<SendResult> {
  const provider = emailProvider();
  if (provider === "log") {
    console.log(`[email:log] para=${to} assunto=${subject}\n${html}`);
    return { ok: true, provider, detail: "registrado no log (EMAIL_PROVIDER=log — nenhum e-mail real enviado)" };
  }
  return provider === "resend"
    ? sendViaResend(to, subject, html, options)
    : sendViaSendGrid(to, subject, html, options);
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
  return sendEmail(email, "Crie a sua senha — Secretaria Pista Quente", html, { bccOwner: false });
}

// ---------------------------------------------------------------------------
// Codigo de acesso ao simulado (compra na Kiwify, sem area de membros):
// enviado quando o pagamento e aprovado. O aluno abre
// tirofacil.com.br/acesso-simulado (ou secretaria.tirofacil.com.br/
// acesso-simulado), digita o e-mail da compra + este codigo e ve so
// os produtos que comprou.
// ---------------------------------------------------------------------------
export function simuladoAccessLink(): string {
  const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
  return `${base}/acesso-simulado`;
}

export async function sendSimuladoAccessEmail(
  email: string,
  nome: string,
  produtoNome: string,
  codigo: string,
): Promise<SendResult> {
  const link = simuladoAccessLink();
  const html = `
    <p>Olá${nome ? `, ${nome}` : ""}!</p>
    <p>Sua compra do <strong>${produtoNome}</strong> na <strong>Tiro Fácil</strong> foi confirmada. Para acessar, abra a página abaixo e digite o e-mail desta compra + o código:</p>
    <p><a href="${link}">${link}</a></p>
    <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">${codigo}</p>
    <p>Use o mesmo e-mail da compra na Kiwify. Guarde este código — é ele que libera o seu acesso ao simulado, sem precisar entrar na área de membros da Kiwify.</p>
    <p>Se você não comprou, ignore este e-mail.</p>
    <p>Suporte: suporte@tirofacil.com.br</p>`;
  return sendEmail(email, "Seu código de acesso ao simulado — Tiro Fácil", html, { bccOwner: false });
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
  return sendEmail(email, "Seu código de verificação — Secretaria Pista Quente", html, { bccOwner: false });
}

// ---------------------------------------------------------------------------
// Notificacao de cadastro de pagina concluido — para a Lume criar a pagina
// na hora que for notificada. Disparada so na conclusao do cadastro
// (POST /api/page), nunca em salvamento parcial (fotos e links de afiliado
// usam outras rotas e nao passam por aqui). Deduplicacao por hash dos
// dados: reenviar o mesmo cadastro sem mudanca nao gera outro e-mail;
// mudar nome/slug/clube/cidade/armas gera uma notificacao nova.
// O destino padrao e suporte@tirofacil.com.br (encaminha para o Gmail
// iatfelipecruz@gmail.com, que a Lume le); pode ser trocado por
// PAGE_NOTIFICATION_EMAIL. Sem senha no e-mail, nunca.
// ---------------------------------------------------------------------------

export interface PageRegistrationData {
  nome: string;
  email: string;
  slug: string;
  whatsapp: string;
  instagram: string;
  portaria: string;
  cidade: string;
  uf: string;
  clubes: string[];
  armas: string[];
  concluidoEm: Date;
}

export function pageNotificationRecipient(): string {
  return process.env.PAGE_NOTIFICATION_EMAIL ?? "suporte@tirofacil.com.br";
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildPageRegistrationEmail(data: PageRegistrationData): {
  subject: string;
  html: string;
} {
  const link = `https://tirofacil.com.br/${data.slug}`;
  const clubes = data.clubes.length > 0 ? data.clubes.join(", ") : "—";
  const armas = data.armas.length > 0 ? data.armas.join(", ") : "—";
  const cidade = [data.cidade, data.uf].filter(Boolean).join(" / ") || "—";
  const subject = `[Tiro Fácil] Novo cadastro de página — ${data.nome}`;
  const html = `
    <p>Olá, Lume!</p>
    <p>Um instrutor concluiu o cadastro da página dele na Secretaria Pista Quente. Crie a página dele no modelo oficial (o mesmo layout da premium do Felipe Cruz) e avise o Felipe — o prazo prometido ao instrutor é de até 24 horas.</p>
    <ul>
      <li><strong>Instrutor:</strong> ${escapeHtml(data.nome)}</li>
      <li><strong>E-mail da assinatura:</strong> ${escapeHtml(data.email)}</li>
      <li><strong>Link pretendido:</strong> <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></li>
      <li><strong>WhatsApp:</strong> ${escapeHtml(data.whatsapp || "—")}</li>
      <li><strong>Instagram:</strong> ${escapeHtml(data.instagram || "—")}</li>
      <li><strong>Portaria:</strong> ${escapeHtml(data.portaria || "—")}</li>
      <li><strong>Cidade/UF:</strong> ${escapeHtml(cidade)}</li>
      <li><strong>Clube(s):</strong> ${escapeHtml(clubes)}</li>
      <li><strong>Armas:</strong> ${escapeHtml(armas)}</li>
      <li><strong>Cadastro concluído em:</strong> ${escapeHtml(data.concluidoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}</li>
    </ul>
    <p>Os dados completos e as fotos estão no cadastro salvo na Secretaria (pendentes em GET /api/admin/page-requests, com o token de admin).</p>
    <p>Suporte: suporte@tirofacil.com.br</p>`;
  return { subject, html };
}

export async function sendPageRegistrationEmail(
  data: PageRegistrationData,
): Promise<SendResult> {
  const { subject, html } = buildPageRegistrationEmail(data);
  return sendEmail(pageNotificationRecipient(), subject, html);
}

// ---------------------------------------------------------------------------
// Notificacao de cadastro de pagina de DESPACHANTE — mesmos moldes da de
// instrutor: assunto proprio, campos do formulario de despachante
// (nome, link, WhatsApp, Instagram, cidade/UF, servicos, link de
// afiliado, observacoes) e prazo de 24 horas. Sem senha, nunca.
// ---------------------------------------------------------------------------

export interface DispatcherPageRegistrationData {
  nome: string;
  email: string;
  slug: string;
  whatsapp: string;
  instagram: string;
  cidade: string;
  uf: string;
  servicos: string;
  linkAfiliado: string;
  observacoes: string;
  concluidoEm: Date;
}

export function buildDispatcherPageRegistrationEmail(data: DispatcherPageRegistrationData): {
  subject: string;
  html: string;
} {
  const link = `https://tirofacil.com.br/${data.slug}`;
  const cidade = [data.cidade, data.uf].filter(Boolean).join(" / ") || "—";
  const subject = `[Tiro Fácil] Novo cadastro de página de despachante — ${data.nome}`;
  const html = `
    <p>Olá, Lume!</p>
    <p>Um despachante concluiu o cadastro da página dele na Secretaria Pista Quente. Crie a página dele no modelo oficial de despachante e avise o Felipe — o prazo prometido ao despachante é de até 24 horas.</p>
    <ul>
      <li><strong>Despachante:</strong> ${escapeHtml(data.nome)}</li>
      <li><strong>E-mail da assinatura:</strong> ${escapeHtml(data.email)}</li>
      <li><strong>Link pretendido:</strong> <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></li>
      <li><strong>WhatsApp:</strong> ${escapeHtml(data.whatsapp || "—")}</li>
      <li><strong>Instagram:</strong> ${escapeHtml(data.instagram || "—")}</li>
      <li><strong>Cidade/UF:</strong> ${escapeHtml(cidade)}</li>
      <li><strong>Serviços que atende:</strong> ${escapeHtml(data.servicos || "—")}</li>
      <li><strong>Link de afiliado do Combo:</strong> ${escapeHtml(data.linkAfiliado || "—")}</li>
      <li><strong>Observações:</strong> ${escapeHtml(data.observacoes || "—")}</li>
      <li><strong>Cadastro concluído em:</strong> ${escapeHtml(data.concluidoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}</li>
    </ul>
    <p>Os dados completos e as fotos estão no cadastro salvo na Secretaria (pendentes em GET /api/admin/dispatcher-page-requests, com o token de admin).</p>
    <p>Suporte: suporte@tirofacil.com.br</p>`;
  return { subject, html };
}

export async function sendDispatcherPageRegistrationEmail(
  data: DispatcherPageRegistrationData,
): Promise<SendResult> {
  const { subject, html } = buildDispatcherPageRegistrationEmail(data);
  return sendEmail(pageNotificationRecipient(), subject, html);
}
