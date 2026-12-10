// ---------------------------------------------------------------------------
// Guia "Processos" — acompanhamento dos processos dos clientes na
// Policia Federal (pedido do Felipe, 10/12/2026; desenho corrigido
// por ele em 10/12/2026 às 08:38 -03).
//
// DESENHO APROVADO PELO FELIPE: CPF e senha gov.br do cliente FICAM
// salvos na guia, porque o despachante vai so clicar em "Consultar".
// Segundo ele, os despachantes ja trabalham com uma planilha com as
// senhas dos clientes, isso e normal, a senha tem verificacao de duas
// etapas e isso nao e um problema, e no Controle Belico ja existe essa
// opcao. Regras que ele manteve: a senha so e usada pelo despachante
// dono da conta, com autorizacao/consentimento do cliente registrado;
// o gov.br pode exigir o codigo de duas etapas, que o cliente envia, e
// o despachante marca a opcao de salvar o navegador.
//
// COMO FICA GUARDADO (seguranca): CPF e senha NUNCA ficam em texto
// puro no banco, em log ou em arquivo — ficam cifrados com AES-256-GCM,
// chave = SHA-256 do SESSION_SECRET (mesmo padrao do refresh token do
// Google Drive em drive.ts). So o despachante dono da conta, logado na
// Secretaria, consegue ver as credenciais (decifradas na hora, so na
// resposta para ele). Se o SESSION_SECRET mudar, as credenciais cifradas
// deixam de abrir e precisam ser digitadas de novo. A senha so e
// gravada com o consentimento do cliente registrado (texto de como ele
// autorizou + data/hora). Sem a extensão, não há preenchimento
// automático no portal e nenhuma tentativa de burlar CAPTCHA, bloqueio
// ou verificação do gov.br: o botão "Consultar" abre o portal oficial
// da PF em nova aba e mostra as credenciais para o despachante usar no
// login manual. Se o portal bloquear, o login continua manual na aba
// aberta.
//
// EXTENSÃO DO CHROME (10/12/2026, pedido do Felipe): a pasta
// extension/ traz a "Tiro Fácil — Consulta de Processos". Com ela
// instalada, o botão "Consultar" manda a consulta para a extensão,
// que abre o portal numa ABA NORMAL do Chrome (mesmo perfil, sem
// janelinha — é o que faz o navegador confiável do gov.br valer) e
// preenche o login com as credenciais salvas aqui. A extensão NÃO
// resolve CAPTCHA e não burla verificação: se o gov.br pedir código,
// o despachante resolve na aba do portal e a extensão retoma a
// leitura. O resultado lido no portal volta pela rota
// POST /api/processos/:id/resultado (ver routes.ts).
//
// Portal oficial (conferido em 10/12/2026 na pagina da PF, atualizada
// em 29/11/2026):
//   https://www.gov.br/pf/pt-br/assuntos/armas/consultar-andamento-de-processos/consultar-andamento-de-processo
// A pagina oficial aponta 3 sistemas:
//   Portal PF (CAC, servicos novos) ... portal.pf.gov.br/portal-web-externo/
//   Sinarm-CAC (processos CAC antigos) . servicos.pf.gov.br/sisgcorp-cliente-web-externo/
//   Sinarm Defesa Pessoal ............. servicos.dpf.gov.br/sinarm-internet/.../controlarRequerimento.seam
//
// Tempo de espera entre consultas: NAO ha um tempo oficial publicado
// pela PF nem pelo gov.br para trocar de usuario no mesmo navegador —
// a pesquisa so achou que a sessao gov.br dura ate o fim da sessao do
// navegador (cookies de sessao de 1h no Termo de Uso) e que, para
// trocar de conta, e preciso sair da conta anterior ("Sair"). Por
// isso o intervalo e CONFIGURAVEL por assinante, com valor inicial
// prudente de 30 minutos. O tempo e so INFORMATIVO: desde 10/12/2026
// (correcao do Felipe) o botao "Consultar" nunca trava, porque um
// clique so abre o portal e nao garante que o processo foi consultado.
// A ultima consulta so e marcada quando a consulta de fato retorna
// resultado (rota "resultado" da extensao, ou o despachante salvar o
// status/observacao do que viu no portal). Se na pratica o portal
// liberar antes (ou pedir mais tempo), o despachante ajusta o valor
// na propria guia.
// ---------------------------------------------------------------------------
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export const PROCESSOS_HUB_URL =
  "https://www.gov.br/pf/pt-br/assuntos/armas/consultar-andamento-de-processos/consultar-andamento-de-processo";

export type ProcessoTipo = "portal" | "cac" | "defesa";

export const PROCESSOS_TIPOS: Record<
  ProcessoTipo,
  { label: string; descricao: string; url: string }
> = {
  portal: {
    label: "Portal PF — CAC",
    descricao: "Processos de CAC abertos no Portal PF (serviços novos)",
    url: "https://portal.pf.gov.br/portal-web-externo/#",
  },
  cac: {
    label: "Sinarm-CAC",
    descricao: "Processos de CAC antigos, abertos no Sinarm-CAC",
    url: "http://servicos.pf.gov.br/sisgcorp-cliente-web-externo/#/",
  },
  defesa: {
    label: "Sinarm — Defesa Pessoal",
    descricao: "Posse, porte, aquisição, registro, transferência e guia de trânsito",
    url: "http://servicos.dpf.gov.br/sinarm-internet/faces/publico/controlarRequerimento/controlarRequerimento.seam",
  },
};

// --- Cifra das credenciais (CPF + senha gov.br) -------------------------
// AES-256-GCM, chave = SHA-256 do SESSION_SECRET — o mesmo padrao do
// refresh token do Drive (drive.ts). Formato: "ivHex:cipherHex:tagHex".
// Sem o SESSION_SECRET, o valor cifrado nao abre; a senha em texto puro
// nunca e gravada nem registrada em log.
function chaveCifra(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (!secret) throw new Error("SESSION_SECRET nao configurado");
  return createHash("sha256").update(secret).digest();
}

export function cifrarCredencial(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chaveCifra(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${ct.toString("hex")}:${cipher.getAuthTag().toString("hex")}`;
}

export function decifrarCredencial(enc: string): string {
  const parts = enc.split(":");
  if (parts.length !== 3) throw new Error("credencial cifrada invalida");
  const [ivHex, ctHex, tagHex] = parts;
  const decipher = createDecipheriv("aes-256-gcm", chaveCifra(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(ctHex, "hex")), decipher.final()]).toString("utf8");
}

// Decifra sem quebrar a lista se um valor antigo nao abrir (ex.:
// SESSION_SECRET trocado): devolve "" e a guia mostra que a credencial
// precisa ser digitada de novo.
export function decifrarCredencialSeguro(enc: string): string {
  if (!enc) return "";
  try {
    return decifrarCredencial(enc);
  } catch {
    return "";
  }
}

export const PROCESSOS_ESPERA_PADRAO_MINUTOS = 30;
export const PROCESSOS_ESPERA_MIN_MINUTOS = 5;
export const PROCESSOS_ESPERA_MAX_MINUTOS = 240;

export function isProcessoTipo(v: unknown): v is ProcessoTipo {
  return v === "portal" || v === "cac" || v === "defesa";
}

export function portalUrlForTipo(tipo: unknown): string {
  return isProcessoTipo(tipo) ? PROCESSOS_TIPOS[tipo].url : PROCESSOS_TIPOS.cac.url;
}

export function clampEsperaMinutos(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return PROCESSOS_ESPERA_PADRAO_MINUTOS;
  return Math.min(
    PROCESSOS_ESPERA_MAX_MINUTOS,
    Math.max(PROCESSOS_ESPERA_MIN_MINUTOS, Math.floor(n)),
  );
}

// Segundos que faltam ate a proxima consulta poder comecar, a partir da
// ultima consulta registrada (em ms) e do intervalo configurado.
export function faltaSegundosParaProximaConsulta(
  ultimaConsultaEmMs: number | null,
  esperaMinutos: number,
  agoraMs: number = Date.now(),
): number {
  if (!ultimaConsultaEmMs) return 0;
  const proximaEm = ultimaConsultaEmMs + clampEsperaMinutos(esperaMinutos) * 60_000;
  return Math.max(0, Math.ceil((proximaEm - agoraMs) / 1000));
}

export function proximaConsultaEm(
  ultimaConsultaEmMs: number | null,
  esperaMinutos: number,
): Date | null {
  if (!ultimaConsultaEmMs) return null;
  return new Date(ultimaConsultaEmMs + clampEsperaMinutos(esperaMinutos) * 60_000);
}

// A senha gov.br do cliente e guardada CIFRADA, com o consentimento
// dele registrado — desenho aprovado pelo Felipe em 10/12/2026. Sem
// consentimento registrado, a senha nao e gravada: a rota responde 400.
// `senhaGov` aceita os apelidos `senha` e `password` no corpo.
export type ProcessoInput = {
  nome: string;
  cpf: string;
  tipo: ProcessoTipo;
  numeroProcesso: string;
  // WhatsApp do cliente (pedido do Felipe, 10/12/2026): usado pelo
  // botão "Enviar status no WhatsApp" após a consulta.
  whatsapp: string;
  status: string;
  observacao: string;
  senhaGov: string;
  consentimento: string;
};

export function senhaGovDoCorpo(body: Record<string, any>): string {
  return String(body.senhaGov ?? body.senha ?? body.password ?? "").trim();
}

export function validateProcessoInput(
  body: Record<string, any>,
  opts: { exigirNome?: boolean; consentimentoExistente?: string } = {},
): { ok: true; data: ProcessoInput } | { ok: false; message: string } {
  const nome = String(body.nome ?? "").trim().slice(0, 120);
  if (opts.exigirNome !== false && nome.length < 2) {
    return { ok: false, message: "Informe o nome do cliente." };
  }
  const cpf = String(body.cpf ?? "").trim().slice(0, 18);
  const tipo: ProcessoTipo = isProcessoTipo(body.tipo) ? body.tipo : "cac";
  const numeroProcesso = String(body.numeroProcesso ?? body.numero ?? "").trim().slice(0, 60);
  const whatsapp = String(body.whatsapp ?? "").trim().slice(0, 20);
  const status = String(body.status ?? "").trim().slice(0, 120);
  const observacao = String(body.observacao ?? "").trim().slice(0, 2000);
  const senhaGov = senhaGovDoCorpo(body).slice(0, 200);
  const consentimento = String(body.consentimento ?? body.autorizacao ?? "").trim().slice(0, 300);
  // Senha nova so entra com consentimento: o digitado agora ou o ja
  // registrado para este cliente.
  if (senhaGov && !consentimento && !String(opts.consentimentoExistente ?? "").trim()) {
    return {
      ok: false,
      message:
        "Para salvar a senha gov.br do cliente, registre como ele autorizou (ex.: \"Autorizado pelo cliente no WhatsApp em 10/12/2026\").",
    };
  }
  return { ok: true, data: { nome, cpf, tipo, numeroProcesso, whatsapp, status, observacao, senhaGov, consentimento } };
}
