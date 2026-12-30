import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { DispatcherClientView } from "./DispatcherClientView";
import {
  CredenciadosBotoes,
  CredenciadosView,
  type TipoCredenciado,
} from "./CredenciadosView";
import { IcpTermoSign } from "./IcpTermoSign";
import { ArmeiroView } from "./ArmeiroView";
import { CacNewsView } from "./CacNewsView";
import { ContatosUnidade, ControleFinanceiro, PolicialView, PrimeirosSocorros } from "./PolicialView";
import { NewsTicker } from "./NewsTicker";
import { DocumentosAlertaCard, DocumentosView } from "./DocumentosView";
import { CampanhasClubeView } from "./CampanhasClubeView";
import { ChaFraldasView } from "./ChaFraldasView";
import { ClubeCompeticoesView } from "./ClubeCompeticoesView";
import { AtletaApp } from "./AtletaApp";
import { CartaoInstalarIos } from "./GuiaInstalarIos";
import { BotaoAtualizarSecretaria } from "./AtualizarUmaVez";
import { comprimirFotoDocumento } from "./comprimirFoto";
import { PublicCampanhaView } from "./PublicCampanhaView";
import { PublicResultadoCampanhaView } from "./PublicResultadoCampanhaView";
import { WhatsAppManagerView } from "./WhatsAppManagerView";
import { CampoSenha } from "./CampoSenha";
import { TiroFacilWhatsAppIcon } from "./TiroFacilWhatsAppIcon";
import { baixarArquivo, buscarBytesImagem, formatarIdentDespachante, gerarPdfDeclaracaoResidenciaComAnexo, gerarPdfTermoAutorizacaoGov, gerarPdfTermoAutorizacaoGovComAnexo, gerarPdfTermoComAnexo, nomeArquivoDeclaracaoResidencia, nomeArquivoTermoAutorizacaoGov, nomeArquivoTermoPdf, TERMO_AUTORIZACAO_GOV_CLAUSULAS, type TermoPdfDados } from "./icpSign";
import {
  compactarPdf,
  formatarTamanho,
  juntarPdfs,
  lerInfoArquivo,
  lerInfoPdf,
  NIVEIS_COMPACTACAO,
  PDF_TOOLS_LIMITES,
  type ArquivoPdfInfo,
  type NivelCompactacao,
} from "./pdfTools";
import {
  Award,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  Camera,
  ChevronDown,
  ClipboardList,
  Combine,
  Crosshair,
  DollarSign,
  Download,
  Eye,
  FileSearch,
  FileText,
  Files,
  GraduationCap,
  HeartCrack,
  HeartPulse,
  HelpCircle,
  Home,
  Image as ImageIcon,
  ListChecks,
  Map,
  Megaphone,
  MessagesSquare,
  Newspaper,
  PenLine,
  Printer,
  ShieldCheck,
  Scale,
  ScrollText,
  Search,
  Settings,
  Shrink,
  Stamp,
  Target,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  UserPlus,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";
import certBgIndoorUrl from "./assets/cert-bg-indoor.jpg";
import certBgOutdoorUrl from "./assets/cert-bg-outdoor.jpg";
import certBgTargetUrl from "./assets/cert-bg-target.jpg";
import oficioCircular27PdfUrl from "./assets/oficio-circular-27-2026.pdf";

// Campos dos formulários (no protótipo vinham do macro actionFields do SDK;
// na hospedagem são os mesmos nomes/ids, definidos aqui).
type FieldProps = { name: string; type?: string; autoComplete?: string };
const f = (name: string, _id: string, type?: string, autoComplete?: string): FieldProps =>
  ({ name, ...(type ? { type } : {}), ...(autoComplete ? { autoComplete } : {}) });
const FIELDS = {
  login: {
    email: f("email", "login-email", "email", "email"),
    password: f("password", "login-password", "password", "current-password"),
  },
  requestFirstAccess: { email: f("email", "primeiro-acesso-email", "email", "email") },
  setPassword: {
    token: f("token", "criar-senha-token"),
    newPassword: f("newPassword", "criar-senha-nova", "password", "new-password"),
  },
  requestManualActivation: {
    nome: f("nome", "ativacao-nome", "text", "name"),
    email: f("email", "ativacao-email", "email", "email"),
  },
  saveInstructorPage: {
    nome: f("nome", "mp-nome"),
    slug: f("slug", "mp-slug"),
    whatsapp: f("whatsapp", "mp-whatsapp", "tel", "tel"),
    instagram: f("instagram", "mp-instagram"),
    portaria: f("portaria", "mp-portaria"),
    cidade: f("cidade", "mp-cidade"),
    uf: f("uf", "mp-uf"),
  },
  saveProductAffiliateLink: { linkAfiliado: f("linkAfiliado", "sim-link-afiliado", "url") },
  saveFixedClubName: { clube: f("clube", "termo-clube-fixo"), cnpj: f("cnpj", "termo-clube-cnpj"), cr: f("cr", "termo-clube-cr") },
  saveDispatcherPage: {
    nome: f("nome", "dp-nome"),
    slug: f("slug", "dp-slug"),
    whatsapp: f("whatsapp", "dp-whatsapp", "tel", "tel"),
    instagram: f("instagram", "dp-instagram"),
    cidade: f("cidade", "dp-cidade"),
    uf: f("uf", "dp-uf"),
    servicos: f("servicos", "dp-servicos"),
    linkAfiliado: f("linkAfiliado", "dp-link-afiliado", "url"),
    observacoes: f("observacoes", "dp-observacoes"),
  },
  createCourseTerm: { whatsapp: f("whatsapp", "termo-whatsapp", "tel", "tel") },
  submitCourseTerm: {
    nome: f("nome", "pt-nome", "text", "name"),
    cpf: f("cpf", "pt-cpf"),
  },
};

// Faixa de área segura do topo (no protótipo, componente do SDK; na
// hospedagem o navegador já aplica o safe-area via CSS).
function SafeAreaTopScrim(_props: { backgroundColor?: string }) {
  return null;
}

// Visualizador de PDF simples (no protótipo, componente do SDK).
function PdfViewer(props: { src: string; ariaLabel?: string; labels?: any }) {
  return (
    <iframe
      src={props.src}
      title={props.ariaLabel ?? "Documento PDF"}
      className="h-[420px] w-full rounded-xl border border-[var(--border)] bg-white"
    />
  );
}

// ---------------------------------------------------------------------------
// Texto rico simples (títulos, listas e **negrito**) para as respostas da IA
// ---------------------------------------------------------------------------
function renderRich(text: string): ReactNode {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
      p.startsWith("**") && p.endsWith("**") ? (
        <strong key={j}>{p.slice(2, -2)}</strong>
      ) : (
        <span key={j}>{p}</span>
      ),
    );
    if (/^#{1,3}\s/.test(line)) {
      blocks.push(
        <p key={i} className="mt-3 font-[family-name:var(--font-display)] text-base font-bold first:mt-0">
          {line.replace(/^#{1,3}\s/, "")}
        </p>,
      );
    } else if (/^[-•*]\s/.test(line)) {
      blocks.push(
        <p key={i} className="mt-1 pl-4 -indent-3">
          • {parts}
        </p>,
      );
    } else {
      blocks.push(
        <p key={i} className="mt-2 first:mt-0">
          {parts}
        </p>,
      );
    }
  });
  return <div className="text-[15px] leading-relaxed">{blocks}</div>;
}

// ---------------------------------------------------------------------------
// Login ligado à assinatura da Kiwify — a assinatura é a que já existe
// (R$ 17,77/mês ou R$ 177,70/ano) e inclui a página e a Secretaria Pista Quente.
// O formulário principal continua limpo: só e-mail, senha e Entrar. O login
// confere o status da assinatura: ativa entra; atrasada, cancelada,
// reembolsada ou chargeback bloqueia e mostra os links de renovação.
// Abaixo ficam o primeiro acesso (criar a senha pelo link), a ativação
// manual por e-mail (quando o webhook falha) e a área da equipe.
// ---------------------------------------------------------------------------
const RENEW_MENSAL_URL = "https://www.asaas.com/000/c/4m3j9j262uq5s7b3";
const RENEW_ANUAL_URL = "https://www.asaas.com/000/c/jvainkycnutstcdc";
const RENEW_MENSAL_PIX_URL = "https://www.asaas.com/000/c/ddrq1sa12p7tqz0q";
const RENEW_ANUAL_PIX_URL = "https://www.asaas.com/000/c/4c1ef4y4l67qp7pw";
const BLOCKED_STATUSES = ["atrasada", "cancelada", "reembolsada", "chargeback"];

// Dono/desenvolvedor da Secretaria: so este e-mail ve a tela de admin
// com a lista de assinantes (11/12/2026). O servidor reforca a mesma
// regra — qualquer outro assinante recebe 403, nem por URL direta.
const FELIPE_EMAIL = "iatfelipecruz@gmail.com";

const SUB_STATUS_LABEL: Record<string, string> = {
  ativa: "Ativa",
  aguardando_primeiro_acesso: "Aguardando primeiro acesso",
  atrasada: "Atrasada",
  cancelada: "Cancelada",
  reembolsada: "Reembolsada",
  chargeback: "Chargeback",
  pendente_manual: "Ativação manual pendente",
};

const loginInputCls =
  "mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base shadow-sm outline-none transition placeholder:text-[var(--dim)]/60 focus:border-[var(--brand-orange)] focus:ring-[3px] focus:ring-[var(--brand-orange)]/30";

function RenewLinks() {
  return (
    <div className="flex flex-col gap-2">
      <a
        href={RENEW_MENSAL_PIX_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-[#0b2239]"
      >
        Renovar no Pix — R$ 17,77/mês
      </a>
      <a
        href={RENEW_ANUAL_PIX_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
      >
        Renovar no Pix — R$ 177,70/ano (2 meses grátis)
      </a>
      <a
        href={RENEW_MENSAL_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-[#0b2239]"
      >
        Renovar no boleto ou cartão — R$ 17,77/mês
      </a>
      <a
        href={RENEW_ANUAL_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
      >
        Renovar no boleto ou cartão — R$ 177,70/ano (2 meses grátis)
      </a>
    </div>
  );
}

type LoginMode = "login" | "primeiro-acesso" | "criar-senha" | "ativacao-manual" | "codigo-2fa";

// Lê o link de primeiro acesso (/primeiro-acesso?email=...&token=...):
// com token, abre direto a tela de criar senha; sem token, mas na página
// /primeiro-acesso, abre a tela de pedir o link de novo; fora dela, nada.
// Extraída para função pura para o teste de regressão cobrir o bug de
// 11/12/2026 (ninguém lia esses parâmetros e o link caía no login).
export function parseFirstAccessLink(
  search: string,
  pathname: string,
): { email: string; token: string; mode: "criar-senha" | "primeiro-acesso" | null } {
  try {
    const params = new URLSearchParams(search);
    const token = params.get("token") ?? "";
    const email = params.get("email") ?? "";
    const onFirstAccessPage =
      pathname === "/primeiro-acesso" || pathname === "/primeiro-acesso/";
    if (token) return { email, token, mode: "criar-senha" };
    if (onFirstAccessPage) return { email, token: "", mode: "primeiro-acesso" };
    return { email: "", token: "", mode: null };
  } catch {
    return { email: "", token: "", mode: null };
  }
}

function LoginScreen({ onDone }: { onDone: (email: string) => void }) {
  const [mode, setMode] = useState<LoginMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [blockedStatus, setBlockedStatus] = useState("");
  const [notice, setNotice] = useState("");
  // Primeiro acesso: o link vai só para o e-mail do assinante; aqui ele
  // cola o código do link para criar a senha.
  const [linkSent, setLinkSent] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Ativação manual
  const [manualNome, setManualNome] = useState("");
  // Verificação em duas etapas (2FA por código no e-mail)
  const [twoFactorCode, setTwoFactorCode] = useState("");
  // Link de primeiro acesso (11/12/2026 — correção do bug da assessoria):
  // o e-mail traz /primeiro-acesso?email=...&token=..., mas ninguém lia
  // esses parâmetros — a tela sempre abria no modo "login" e quem ainda
  // não tinha senha não conseguia entrar de jeito nenhum. Agora o link
  // abre direto na tela de criar senha, com e-mail e código já
  // preenchidos; o token sai da URL depois de lido, para não ficar
  // exposto na barra de endereço nem no histórico.
  useEffect(() => {
    try {
      const parsed = parseFirstAccessLink(
        window.location.search,
        window.location.pathname,
      );
      if (!parsed.mode) return;
      if (parsed.email) setEmail(parsed.email);
      if (parsed.token) setAccessToken(parsed.token);
      setMode(parsed.mode);
      window.history.replaceState({}, "", window.location.pathname);
    } catch {
      // Sem acesso à URL (ex.: teste): segue no modo login normal.
    }
  }, []);
  // Janela "Limite de acessos" (11/12/2026): o login foi recusado
  // porque o aparelho passou do limite. O texto da janela e EXATO
  // (ver server/src/devices.ts) e NAO mostra o limite em numeros —
  // o assinante so descobre o limite aqui, ao tentar ultrapassar.
  const [deviceLimit, setDeviceLimit] = useState<{
    tipo: "computador" | "celular";
    dispositivos: DeviceItem[];
  } | null>(null);
  const [deviceLimitMsg, setDeviceLimitMsg] = useState("");
  const [deviceLimitErr, setDeviceLimitErr] = useState("");

  const liberarVaga = useMutation({
    mutationFn: async (deviceRowId: number) =>
      await api.liberarVaga({ email, password, deviceId: deviceRowId }),
    onSuccess: (res) => {
      if (res.ok) {
        setDeviceLimit(null);
        setDeviceLimitMsg("");
        setDeviceLimitErr("");
        setError("");
        setNotice("Aparelho desconectado. Toque em Entrar de novo.");
      } else {
        setDeviceLimitErr(res.message);
      }
    },
    onError: () =>
      setDeviceLimitErr("Não foi possível desconectar o aparelho. Tente de novo."),
  });

  const upgradeDispositivo = useMutation({
    mutationFn: async () =>
      await api.requestDeviceUpgrade(deviceLimit?.tipo ?? "computador"),
    onSuccess: (res) => {
      if (res.ok && res.checkoutUrl) {
        window.open(res.checkoutUrl, "_blank", "noreferrer");
        return;
      }
      // Checkout do Asaas ainda nao ligado (chave de API nao gerada):
      // o botao prepara o checkout e avisa — ninguem e cobrado.
      setDeviceLimitMsg(res.message || "O pagamento do upgrade ainda não está ligado.");
    },
    onError: () =>
      setDeviceLimitMsg("Não foi possível preparar o upgrade agora. Tente de novo."),
  });

  const login = useMutation({
    mutationFn: async () => await api.login({ email, password }),
    onSuccess: (res) => {
      if (res.ok) {
        localStorage.setItem("iat-logged", "1");
        localStorage.setItem("iat-email", email.trim().toLowerCase());
        onDone(email.trim().toLowerCase());
        return;
      }
      // 2FA ligado: senha certa, falta o código do e-mail.
      if (res.twoFactorRequired) {
        setError("");
        setNotice(res.message);
        setMode("codigo-2fa");
        return;
      }
      // Limite de acessos: abre a janela, sem mostrar o limite.
      if (res.deviceLimit) {
        setError("");
        setBlockedStatus("");
        setDeviceLimitMsg("");
        setDeviceLimitErr("");
        setDeviceLimit({
          tipo: res.tipo === "celular" ? "celular" : "computador",
          dispositivos: Array.isArray(res.dispositivos) ? res.dispositivos : [],
        });
        return;
      }
      setError(res.message);
      setBlockedStatus(
        BLOCKED_STATUSES.includes(res.status) ? res.status : "",
      );
      if (res.status === "aguardando_primeiro_acesso") {
        setMode("primeiro-acesso");
      }
    },
    onError: () =>
      setError("Não foi possível entrar agora. Confira a internet e tente de novo."),
  });

  const verify2fa = useMutation({
    mutationFn: async () => await api.loginVerify2fa({ email, code: twoFactorCode }),
    onSuccess: (res) => {
      if (res.ok) {
        localStorage.setItem("iat-logged", "1");
        localStorage.setItem("iat-email", email.trim().toLowerCase());
        onDone(email.trim().toLowerCase());
        return;
      }
      if (res.deviceLimit) {
        setError("");
        setDeviceLimitMsg("");
        setDeviceLimitErr("");
        setDeviceLimit({
          tipo: res.tipo === "celular" ? "celular" : "computador",
          dispositivos: Array.isArray(res.dispositivos) ? res.dispositivos : [],
        });
        return;
      }
      setError(res.message);
    },
    onError: () => setError("Não foi possível confirmar o código. Tente de novo."),
  });

  const resend2fa = useMutation({
    mutationFn: async () => await api.loginResend2fa({ email }),
    onSuccess: (res) => {
      if (res.ok) {
        setError("");
        setNotice(res.message);
      } else {
        setError(res.message);
      }
    },
    onError: () => setError("Não foi possível reenviar o código. Tente de novo."),
  });

  const firstAccess = useMutation({
    mutationFn: async () => await api.requestFirstAccess({ email }),
    onSuccess: (res) => {
      if (res.ok) {
        setLinkSent(true);
        setError("");
        setNotice(res.message);
      } else {
        setNotice("");
        setError(res.message);
      }
    },
    onError: () =>
      setError("Não foi possível enviar o link agora. Tente de novo."),
  });

  const createPassword = useMutation({
    mutationFn: async () =>
      await api.setPassword({ email, token: accessToken, newPassword }),
    onSuccess: (res) => {
      if (res.ok) {
        setNotice("");
        setError("");
        setPassword(newPassword);
        setMode("login");
        setAccessToken("");
        setNewPassword("");
        setConfirmPassword("");
        setNotice("Senha criada! Agora toque em Entrar para acessar.");
      } else {
        setError(res.message);
      }
    },
    onError: () => setError("Não foi possível criar a senha. Tente de novo."),
  });

  const manualActivation = useMutation({
    mutationFn: async () =>
      await api.requestManualActivation({ nome: manualNome, email }),
    onSuccess: (res) => {
      setError("");
      setNotice(res.message);
    },
    onError: () =>
      setError("Não foi possível registrar o pedido. Tente de novo."),
  });

  return (
    <div className="tf-login mx-auto flex min-h-[80vh] w-full max-w-sm flex-col justify-center px-5 py-8 lg:grid lg:min-h-[88vh] lg:max-w-5xl lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-8">
      <BrandHero>
        <h1 className="mt-4 text-center font-[family-name:var(--font-display)] text-[28px] font-extrabold leading-tight text-white">
          Secretaria Pista Quente
        </h1>
        <p className="mt-1.5 text-center font-[family-name:var(--font-display)] text-sm font-bold tracking-wide text-[var(--brand-orange)]">
          Área do assinante Tiro Fácil
        </p>
        <p className="mx-auto mt-3 max-w-[19rem] text-center text-sm leading-relaxed text-[#b9cbdc]">
          Assinatura de R$ 17,77/mês ou R$ 177,70/ano — inclui a sua página de
          agendamento, sem produto separado.
        </p>
      </BrandHero>

      {mode === "login" && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setNotice("");
            setBlockedStatus("");
            if (!email.trim() || !password) {
              setError("Preencha o e-mail e a senha.");
              return;
            }
            login.mutate();
          }}
        >
          <div>
            <label htmlFor="login-email" className="text-sm font-medium">
              E-mail ou usuário
            </label>
            <input
              id="login-email"
              {...FIELDS.login.email}
              type="text"
              inputMode="email"
              placeholder="O mesmo e-mail da compra"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={loginInputCls}
            />
            <p className="mt-1 text-xs text-[var(--dim)]">
              Use o mesmo e-mail da compra na Kiwify.
            </p>
          </div>
          <div>
            <label htmlFor="login-password" className="text-sm font-medium">
              Senha
            </label>
            <CampoSenha
              id="login-password"
              {...FIELDS.login.password}
              placeholder="Sua senha"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={loginInputCls}
            />
          </div>
          {notice && (
            <p className="text-sm font-medium text-green-700 dark:text-green-400">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {blockedStatus && <RenewLinks />}
          <button
            type="submit"
            disabled={login.isPending}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] shadow-[0_12px_26px_-12px_rgba(11,34,57,0.75)] transition-shadow disabled:opacity-60"
          >
            {login.isPending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      )}

      {mode === "primeiro-acesso" && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setNotice("");
            if (!email.trim()) {
              setError("Preencha o e-mail da compra na Kiwify.");
              return;
            }
            firstAccess.mutate();
          }}
        >
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
            Primeiro acesso — criar a sua senha
          </h2>
          <p className="text-sm text-[var(--dim)]">
            Quando a compra é aprovada na Kiwify, a sua conta é criada com o
            e-mail da compra e o link de primeiro acesso é enviado para esse
            e-mail. Informe o e-mail da compra para receber o link de novo:
          </p>
          <div>
            <label htmlFor="fa-email" className="text-sm font-medium">
              E-mail da compra
            </label>
            <input
              id="fa-email"
              {...FIELDS.requestFirstAccess.email}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={loginInputCls}
            />
          </div>
          {notice && (
            <p className="text-sm font-medium text-green-700 dark:text-green-400">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {linkSent ? (
            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("");
                setMode("criar-senha");
              }}
              className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[#0b2239]"
            >
              Já recebi meu link — criar a senha
            </button>
          ) : (
            <button
              type="submit"
              disabled={firstAccess.isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] shadow-[0_12px_26px_-12px_rgba(11,34,57,0.75)] transition-shadow disabled:opacity-60"
            >
              {firstAccess.isPending ? "Enviando…" : "Enviar meu link de primeiro acesso"}
            </button>
          )}
        </form>
      )}

      {mode === "criar-senha" && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (!email.trim() || !email.includes("@")) {
              setError("Preencha o e-mail da conta.");
              return;
            }
            if (accessToken.trim().length < 10) {
              setError(
                "Cole o código completo do link de primeiro acesso que chegou no seu e-mail.",
              );
              return;
            }
            if (newPassword.length < 8) {
              setError("A senha precisa ter pelo menos 8 caracteres.");
              return;
            }
            if (newPassword !== confirmPassword) {
              setError("As senhas não conferem. Digite de novo.");
              return;
            }
            createPassword.mutate();
          }}
        >
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
            Criar a sua senha
          </h2>
          <p className="text-sm text-[var(--dim)]">
            Cole o código do link de primeiro acesso que chegou no seu
            e-mail e crie a senha que você vai usar para entrar na área do
            assinante:
          </p>
          <div>
            <label htmlFor="fa-email-criar" className="text-sm font-medium">
              E-mail da conta
            </label>
            <input
              id="fa-email-criar"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={loginInputCls}
            />
          </div>
          <div>
            <label htmlFor="fa-token" className="text-sm font-medium">
              Código do link de primeiro acesso
            </label>
            <CampoSenha
              rotuloOlho="código"
              id="fa-token"
              {...FIELDS.setPassword.token}
              autoComplete="one-time-code"
              autoCapitalize="none"
              autoCorrect="off"
              value={accessToken}
              onChange={(e) => setAccessToken(e.target.value)}
              className={loginInputCls}
            />
          </div>
          <div>
            <label htmlFor="fa-new-password" className="text-sm font-medium">
              Nova senha
            </label>
            <CampoSenha
              id="fa-new-password"
              {...FIELDS.setPassword.newPassword}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={loginInputCls}
            />
          </div>
          <div>
            <label htmlFor="fa-confirm-password" className="text-sm font-medium">
              Repita a senha
            </label>
            <CampoSenha
              id="fa-confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={loginInputCls}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={createPassword.isPending}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] shadow-[0_12px_26px_-12px_rgba(11,34,57,0.75)] transition-shadow disabled:opacity-60"
          >
            {createPassword.isPending ? "Criando…" : "Criar senha e ativar meu acesso"}
          </button>
        </form>
      )}

      {mode === "ativacao-manual" && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setNotice("");
            if (manualNome.trim().length < 2) {
              setError("Preencha o seu nome.");
              return;
            }
            if (!email.trim()) {
              setError("Preencha o e-mail da compra na Kiwify.");
              return;
            }
            manualActivation.mutate();
          }}
        >
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
            Ativação manual por e-mail
          </h2>
          <p className="text-sm text-[var(--dim)]">
            Assinou na Kiwify e o acesso não chegou? Informe o seu nome e o
            e-mail da compra: o pedido fica registrado e a equipe Tiro Fácil
            confere a assinatura e libera o seu acesso. O suporte é só pelo
            e-mail suporte@tirofacil.com.br.
          </p>
          <div>
            <label htmlFor="am-nome" className="text-sm font-medium">
              Nome completo
            </label>
            <input
              id="am-nome"
              {...FIELDS.requestManualActivation.nome}
              type="text"
              autoComplete="name"
              value={manualNome}
              onChange={(e) => setManualNome(e.target.value)}
              className={loginInputCls}
            />
          </div>
          <div>
            <label htmlFor="am-email" className="text-sm font-medium">
              E-mail da compra na Kiwify
            </label>
            <input
              id="am-email"
              {...FIELDS.requestManualActivation.email}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={loginInputCls}
            />
          </div>
          {notice && (
            <p className="text-sm font-medium text-green-700 dark:text-green-400">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={manualActivation.isPending}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] shadow-[0_12px_26px_-12px_rgba(11,34,57,0.75)] transition-shadow disabled:opacity-60"
          >
            {manualActivation.isPending ? "Enviando…" : "Pedir ativação manual"}
          </button>
        </form>
      )}

      {mode === "codigo-2fa" && (
        <form
          className="mt-8 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            if (twoFactorCode.trim().length !== 6) {
              setError("Digite o código de 6 dígitos que chegou no seu e-mail.");
              return;
            }
            verify2fa.mutate();
          }}
        >
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold">
            Código de verificação
          </h2>
          <p className="text-sm text-[var(--dim)]">
            A verificação em duas etapas está ativa nesta conta. Enviamos um
            código de 6 dígitos para <strong>{email}</strong> — ele vale por
            10 minutos e só pode ser usado uma vez.
          </p>
          <div>
            <label htmlFor="login-2fa-code" className="text-sm font-medium">
              Código de 6 dígitos
            </label>
            <CampoSenha
              rotuloOlho="código"
              id="login-2fa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoCapitalize="none"
              autoCorrect="off"
              maxLength={6}
              placeholder="000000"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={loginInputCls}
            />
          </div>
          {notice && (
            <p className="text-sm font-medium text-green-700 dark:text-green-400">
              {notice}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={verify2fa.isPending}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] shadow-[0_12px_26px_-12px_rgba(11,34,57,0.75)] transition-shadow disabled:opacity-60"
          >
            {verify2fa.isPending ? "Confirmando…" : "Confirmar código e entrar"}
          </button>
          <button
            type="button"
            disabled={resend2fa.isPending}
            onClick={() => {
              setError("");
              resend2fa.mutate();
            }}
            className="px-4 py-2 text-sm font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4 disabled:opacity-60"
          >
            {resend2fa.isPending ? "Enviando…" : "Não recebi — enviar um código novo"}
          </button>
        </form>
      )}

      <div className="mt-6 flex flex-col gap-2 text-center lg:col-span-2 lg:mx-auto lg:w-full lg:max-w-md">
        {mode !== "login" && (
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setNotice("");
            }}
            className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          >
            Voltar para o login
          </button>
        )}
        {mode !== "primeiro-acesso" && mode !== "criar-senha" && (
          <button
            type="button"
            onClick={() => {
              setMode("primeiro-acesso");
              setError("");
              setNotice("");
              setAccessToken("");
              setLinkSent(false);
            }}
            className="px-4 py-2 text-sm font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
          >
            Primeiro acesso — criar minha senha
          </button>
        )}
        {mode !== "ativacao-manual" && (
          <button
            type="button"
            onClick={() => {
              setMode("ativacao-manual");
              setError("");
              setNotice("");
            }}
            className="px-4 py-2 text-sm font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
          >
            Assinei e meu acesso não chegou
          </button>
        )}
        <a
          href="/acesso-simulado"
          className="px-4 py-2 text-sm font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
        >
          Comprou o simulado? Acesse com o código da compra
        </a>
        <p className="mt-1 px-4 text-sm text-[var(--dim)]">
          Suporte:{" "}
          <a
            href="mailto:suporte@tirofacil.com.br"
            className="font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
          >
            suporte@tirofacil.com.br
          </a>
        </p>
      </div>

      {deviceLimit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Limite de acessos"
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeviceLimit(null);
          }}
        >
          <div className="mx-auto w-full max-w-lg rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <p className="font-[family-name:var(--font-display)] text-lg font-bold">
                Limite de acessos
              </p>
              <button
                type="button"
                onClick={() => setDeviceLimit(null)}
                aria-label="Fechar"
                className="rounded-full p-1.5 text-[var(--dim)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed">
              Limite de acessos atingido. Para liberar este dispositivo, faça
              um upgrade no plano por R$ 10,77 por mês por dispositivo.
              Compre aqui e libere seu acesso!
            </p>
            <p className="mt-3 rounded-xl bg-[var(--bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--dim)]">
              <strong className="text-[var(--text)]">Atenção:</strong> cada
              navegador conta como um aparelho. No mesmo computador, entre
              sempre pelo mesmo navegador (por exemplo, só pelo Chrome) para
              não ocupar outra vaga. Trocou de navegador ou de computador?
              Desconecte o aparelho antigo na lista abaixo para liberar a
              vaga.
            </p>
            <button
              type="button"
              onClick={() => { setDeviceLimitMsg(""); setDeviceLimitErr(""); upgradeDispositivo.mutate(); }}
              disabled={upgradeDispositivo.isPending}
              className="mt-4 w-full rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] disabled:opacity-60"
            >
              {upgradeDispositivo.isPending ? "Preparando…" : "Compre aqui"}
            </button>
            {deviceLimitMsg && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">{deviceLimitMsg}</p>
            )}
            {deviceLimitErr && (
              <p role="alert" className="mt-2 text-xs text-red-600">{deviceLimitErr}</p>
            )}
            {deviceLimit.dispositivos.length > 0 && (
              <div className="mt-4 border-t border-[var(--border)] pt-4">
                <p className="text-sm font-bold">Ou libere uma vaga</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  Desconecte um aparelho da lista para entrar neste. A vaga é
                  liberada na hora.
                </p>
                <ul className="mt-3 space-y-2">
                  {deviceLimit.dispositivos.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{d.nome}</p>
                        <p className="text-xs text-[var(--dim)]">
                          {d.tipo === "celular" ? "Celular" : "Computador"}
                          {d.ultimoAcesso &&
                            ` · Último acesso: ${new Date(d.ultimoAcesso).toLocaleDateString("pt-BR")}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setDeviceLimitErr(""); liberarVaga.mutate(d.id); }}
                        disabled={liberarVaga.isPending}
                        className="shrink-0 rounded-lg border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700 disabled:opacity-60 dark:border-red-800 dark:text-red-400"
                      >
                        Desconectar
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Identidade visual da Tiro Fácil: faixa azul-marinho com a logo oficial
// (alvo âmbar), o nome da marca e o filete dourado. BrandHero é a versão
// centralizada do login e da tela de assinatura bloqueada; BrandBar é a
// faixa do topo da área do assinante.
// ---------------------------------------------------------------------------
function BrandHero({ children }: { children: ReactNode }) {
  return (
    <div className="tf-brand-band relative overflow-hidden rounded-[28px] px-6 pb-8 pt-8 text-center shadow-[0_24px_44px_-24px_rgba(11,34,57,0.65)] ring-1 ring-white/10">
      <img
        src={tiroFacilLogoUrl}
        alt="Logo da Tiro Fácil"
        className="mx-auto h-24 w-24 rounded-full bg-white p-1 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.55)] ring-2 ring-[var(--brand-orange)]"
      />
      <p className="mt-4 font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[0.3em] text-white">
        TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
      </p>
      {children}
      <div
        aria-hidden="true"
        className="tf-gold-rule mx-auto mt-6 h-1 w-24 rounded-full"
      />
      <div
        aria-hidden="true"
        className="tf-gold-rule absolute inset-x-0 bottom-0 h-1.5"
      />
    </div>
  );
}

// Cartão da marca com os 3 grupos integrados (pedido do Felipe,
// 13/12/2026): Instrutor, Clube de Tiro e Despachante dentro do mesmo
// cartão azul-marinho do topo, em vez de um cartão separado abaixo.
function BrandBar({
  group,
  onSelectGroup,
}: {
  group: GroupKey;
  onSelectGroup: (g: GroupKey) => void;
}) {
  return (
    <div className="px-4 pt-4 sm:px-5">
      <div className="tf-brand-band overflow-hidden rounded-[24px] shadow-[0_20px_38px_-22px_rgba(11,34,57,0.7)] ring-1 ring-white/10">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:gap-3.5 sm:px-5 sm:py-4">
          <img
            src={tiroFacilLogoUrl}
            alt="Logo da Tiro Fácil"
            className="h-9 w-9 shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[var(--brand-orange)] sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[0.18em] text-white sm:text-base">
              TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
            </p>
            <p className="truncate text-xs font-medium text-[#b9cbdc] sm:mt-0.5 sm:text-[13px]">
              Secretaria Pista Quente
            </p>
          </div>
          <Crosshair
            aria-hidden="true"
            className="ml-auto h-5 w-5 shrink-0 text-[var(--brand-orange)]/70 sm:h-6 sm:w-6"
          />
        </div>
        <nav
          aria-label="Grupos da Secretaria"
          className="grid grid-cols-4 px-1.5 pb-1 pt-0.5 sm:pb-1.5 sm:pt-1"
        >
          {MOBILE_GROUPS.map(({ key, label, icon: GroupIcon }) => {
            const active = group === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectGroup(key)}
                aria-label={label}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[44px] min-w-0 flex-col items-center gap-0.5 whitespace-nowrap px-1 pb-1.5 pt-2 font-[family-name:var(--font-display)] text-[11px] font-extrabold leading-tight transition-colors sm:min-h-[56px] sm:gap-1 sm:pb-2 sm:pt-3 sm:text-[13.5px] ${
                  active
                    ? "text-[var(--brand-orange)]"
                    : "text-[#8fa9bf] hover:text-white"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 top-[1px] h-[5px] w-11 -translate-x-1/2 rounded-full bg-[var(--brand-orange)]"
                  />
                )}
                <GroupIcon
                  aria-hidden="true"
                  className="h-[18px] w-[18px] sm:h-[22px] sm:w-[22px]"
                  strokeWidth={active ? 2.4 : 2}
                />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </nav>
        <div aria-hidden="true" className="tf-gold-rule h-1 w-full" />
      </div>
    </div>
  );
}

function SecurityCard({ enabled, dismissible = false }: { enabled: boolean; dismissible?: boolean }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"idle" | "senha" | "codigo">("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [dismissed, setDismissed] = useState(false);

  const dismiss = useMutation({
    mutationFn: async () => await api.dismissSecurityCard(),
    onSuccess: () => {
      setDismissed(true);
      queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
  };

  const enable = useMutation({
    mutationFn: async () => await api.enable2fa({ password }),
    onSuccess: (res) => {
      if (res.ok) {
        setErr("");
        setMsg(res.message);
        setStep("codigo");
      } else {
        setErr(res.message);
      }
    },
    onError: () => setErr("Não foi possível enviar o código. Tente de novo."),
  });

  const confirm = useMutation({
    mutationFn: async () => await api.confirm2fa({ code }),
    onSuccess: (res) => {
      if (res.ok) {
        setErr("");
        setMsg(res.message);
        setPassword("");
        setCode("");
        setStep("idle");
        refresh();
      } else {
        setErr(res.message);
      }
    },
    onError: () => setErr("Não foi possível confirmar o código. Tente de novo."),
  });

  const disable = useMutation({
    mutationFn: async () => await api.disable2fa({ password }),
    onSuccess: (res) => {
      if (res.ok) {
        setErr("");
        setMsg(res.message);
        setPassword("");
        setStep("idle");
        refresh();
      } else {
        setErr(res.message);
      }
    },
    onError: () => setErr("Não foi possível desativar. Tente de novo."),
  });

  // Depois de todos os hooks: retornar antes mudava a contagem de hooks
  // ao fechar o aviso e derrubava a tela (bug visto pelo Felipe em
  // 13/12/2026 ao clicar no X).
  if (dismissed) return null;

  return (
    <div className="relative mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
      {dismissible && (
        <button
          type="button"
          onClick={() => dismiss.mutate()}
          disabled={dismiss.isPending}
          aria-label="Fechar o aviso de segurança"
          title="Fechar o aviso de segurança"
          className="absolute right-2 top-2 rounded-full p-1.5 text-[var(--dim)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
      <p className="pr-6 font-[family-name:var(--font-display)] text-sm font-bold">
        Segurança — verificação em duas etapas
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        {enabled
          ? "Ativada: a cada login, além da senha, você recebe um código de 6 dígitos no seu e-mail. Mesmo que alguém descubra a sua senha, não entra sem o código."
          : "Desativada: o login pede só o e-mail e a senha. Ao ativar, a cada login você recebe um código de 6 dígitos no seu e-mail — é grátis e não precisa instalar aplicativo nenhum."}
      </p>
      {msg && (
        <p className="mt-2 text-xs font-medium text-green-700 dark:text-green-400">{msg}</p>
      )}
      {err && (
        <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>
      )}
      {step === "idle" && !enabled && (
        <button
          type="button"
          onClick={() => {
            setErr("");
            setMsg("");
            setStep("senha");
          }}
          className="mt-3 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)]"
        >
          Ativar a verificação em duas etapas
        </button>
      )}
      {step === "idle" && enabled && (
        <button
          type="button"
          onClick={() => {
            setErr("");
            setMsg("");
            setStep("senha");
          }}
          className="mt-3 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-bold bg-[var(--surface)] shadow-sm"
        >
          Desativar a verificação em duas etapas
        </button>
      )}
      {step === "senha" && (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setErr("");
            if (!password) {
              setErr("Digite a sua senha atual para confirmar.");
              return;
            }
            if (enabled) disable.mutate();
            else enable.mutate();
          }}
        >
          <label htmlFor="sec-password" className="text-xs font-medium">
            Confirme com a sua senha atual
          </label>
          <CampoSenha
            id="sec-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={loginInputCls}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={enable.isPending || disable.isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
            >
              {enabled ? "Desativar" : "Enviar o código de ativação"}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("idle");
                setPassword("");
                setErr("");
              }}
              className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-bold"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {step === "codigo" && (
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setErr("");
            if (code.trim().length !== 6) {
              setErr("Digite o código de 6 dígitos que chegou no seu e-mail.");
              return;
            }
            confirm.mutate();
          }}
        >
          <label htmlFor="sec-code" className="text-xs font-medium">
            Código de 6 dígitos enviado ao seu e-mail (vale 10 minutos)
          </label>
          <CampoSenha
            rotuloOlho="código"
            id="sec-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={loginInputCls}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={confirm.isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
            >
              Confirmar e ativar
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("idle");
                setCode("");
                setErr("");
              }}
              className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-bold"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Painel "Dispositivos conectados" (pedido do Felipe, 11/12/2026):
// lista cada aparelho do assinante com tipo (computador/celular), nome
// editavel ("PC do escritorio", "Celular pessoal"), data do ultimo
// acesso e opcao de desconectar/remover (libera a vaga na hora).
// REGRA (11/12/2026): o painel NAO mostra o limite nem quantos
// faltam — o assinante so descobre o limite quando tenta ultrapassar,
// na janela "Limite de acessos" com o upgrade de R$ 10,77/mes.
// Upgrade via Asaas (checkout ainda nao ligado — ver server/src/asaas.ts;
// o botao prepara o checkout e avisa).
// ---------------------------------------------------------------------------
type DeviceItem = {
  id: number;
  tipo: "computador" | "celular";
  nome: string;
  ultimoAcesso: string | null;
  primeiroAcesso: string | null;
  atual: boolean;
};

function DevicesPanel() {
  const queryClient = useQueryClient();
  const devicesQuery = useQuery({
    queryKey: ["devices"],
    queryFn: async () => await api.listDevices(),
  });
  const data = devicesQuery.data;
  const dispositivos: DeviceItem[] = Array.isArray(data?.dispositivos)
    ? data.dispositivos
    : [];
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nomeEdit, setNomeEdit] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["devices"] });

  const rename = useMutation({
    mutationFn: async () => await api.renameDevice(editingId!, nomeEdit),
    onSuccess: (res) => {
      if (res.ok) {
        setMsg(res.message || "Nome do aparelho salvo.");
        setErr("");
        setEditingId(null);
        refresh();
      } else {
        setErr(res.message);
      }
    },
    onError: () => setErr("Não foi possível salvar o nome. Tente de novo."),
  });

  const disconnect = useMutation({
    mutationFn: async (id: number) => await api.disconnectDevice(id),
    onSuccess: (res) => {
      if (res.ok) {
        setMsg(res.message || "Aparelho desconectado. A vaga foi liberada.");
        setErr("");
        refresh();
      } else {
        setErr(res.message);
      }
    },
    onError: () => setErr("Não foi possível desconectar o aparelho. Tente de novo."),
  });

  const upgrade = useMutation({
    mutationFn: async (tipo: "computador" | "celular") =>
      await api.requestDeviceUpgrade(tipo),
    onSuccess: (res) => {
      if (res.ok && res.checkoutUrl) {
        window.open(res.checkoutUrl, "_blank", "noreferrer");
        return;
      }
      // Checkout do Asaas ainda nao ligado (chave de API nao gerada):
      // o botao prepara o checkout e avisa — ninguem e cobrado.
      setMsg("");
      setErr(res.message || "O pagamento do upgrade ainda não está ligado.");
    },
    onError: () =>
      setErr("Não foi possível preparar o upgrade agora. Tente de novo."),
  });

  const formatarUltimoAcesso = (iso: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
  };

  return (
    <div>
      <p className="font-[family-name:var(--font-display)] text-sm font-bold">
        Dispositivos conectados
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        Estes são os aparelhos que acessam a sua conta. Se precisar
        liberar um aparelho, desconecte um da lista — a vaga é liberada
        na hora. Para usar mais um aparelho, compre um acesso extra por
        R$ 10,77/mês por dispositivo.
      </p>
      <p className="mt-2 rounded-xl bg-[var(--bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--dim)]">
        <strong className="text-[var(--text)]">Atenção:</strong> cada
        navegador conta como um aparelho. No mesmo computador, entre
        sempre pelo mesmo navegador (por exemplo, só pelo Chrome) para
        não ocupar outra vaga. Trocou de navegador ou de computador?
        Desconecte o aparelho antigo da lista para liberar a vaga.
      </p>
      {devicesQuery.isPending && (
        <p className="mt-2 text-xs text-[var(--dim)]">Carregando aparelhos…</p>
      )}
      {data?.ok && data.esteAparelhoRegistrado === false && (
        <p className="mt-2 text-xs font-medium">
          Este aparelho ainda não está na lista.
        </p>
      )}
      {msg && (
        <p className="mt-2 text-xs font-medium text-green-700 dark:text-green-400">{msg}</p>
      )}
      {err && (
        <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>
      )}
      {dispositivos.length === 0 && !devicesQuery.isPending && (
        <p className="mt-2 text-xs text-[var(--dim)]">
          Nenhum aparelho registrado ainda — o aparelho atual aparece aqui
          no próximo login.
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {dispositivos.map((d) => (
          <li
            key={d.id}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {editingId === d.id ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Nome do aparelho"
                      value={nomeEdit}
                      maxLength={60}
                      placeholder="Ex.: PC do escritório"
                      onChange={(e) => setNomeEdit(e.target.value)}
                      className={loginInputCls}
                    />
                    <button
                      type="button"
                      onClick={() => { setMsg(""); setErr(""); rename.mutate(); }}
                      disabled={rename.isPending || nomeEdit.trim().length < 1}
                      className="shrink-0 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
                    >
                      {rename.isPending ? "Salvando…" : "Salvar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="shrink-0 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-bold">
                    {d.nome}
                    {d.atual && (
                      <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                        Este aparelho
                      </span>
                    )}
                  </p>
                )}
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  {d.tipo === "celular" ? "Celular" : "Computador"}
                  {" · "}
                  Último acesso: {formatarUltimoAcesso(d.ultimoAcesso)}
                </p>
              </div>
            </div>
            {editingId !== d.id && (
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMsg("");
                    setErr("");
                    setEditingId(d.id);
                    setNomeEdit(d.nome);
                  }}
                  className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold shadow-sm"
                >
                  Renomear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Desconectar "${d.nome}"? A vaga é liberada na hora e esse aparelho vai precisar entrar de novo.`,
                      )
                    ) {
                      setMsg("");
                      setErr("");
                      disconnect.mutate(d.id);
                    }
                  }}
                  disabled={disconnect.isPending}
                  className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700 shadow-sm disabled:opacity-60 dark:border-red-800 dark:text-red-400"
                >
                  Desconectar
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => { setMsg(""); setErr(""); upgrade.mutate("computador"); }}
          disabled={upgrade.isPending}
          className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
        >
          Comprar acesso extra de computador — R$ 10,77/mês
        </button>
        <button
          type="button"
          onClick={() => { setMsg(""); setErr(""); upgrade.mutate("celular"); }}
          disabled={upgrade.isPending}
          className="rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-bold bg-[var(--surface)] shadow-sm disabled:opacity-60"
        >
          Comprar acesso extra de celular — R$ 10,77/mês
        </button>
      </div>
    </div>
  );
}

// --- Admin: lista e contagem de assinantes (so o dono, 11/12/2026) --------
// Montado so dentro de Configuracoes e so quando quem esta logado e o
// Felipe (FELIPE_EMAIL). Nenhum outro assinante ve esta secao — e mesmo
// que alguem chame a API direto, o servidor devolve 403. A lista mostra
// e-mail, nome, status, plano, data de criacao e se ja criou senha;
// nunca senha, hash ou token.
type AdminSubscriberItem = {
  id: number;
  email: string;
  nome: string;
  status: string;
  plano: string;
  temSenha: boolean;
  criadoEm: string;
  acessoAte: string | null;
  origem: "gratis" | "kiwify";
};

function AdminSubscribersPanel() {
  const queryClient = useQueryClient();
  const subsQuery = useQuery({
    queryKey: ["admin-subscribers"],
    queryFn: async () => await api.listSubscribers(),
  });
  const data = subsQuery.data;
  const counts = data?.counts as
    | { total: number; gratis: number; pagos: number; aguardandoPrimeiroAcesso: number }
    | undefined;
  const list: AdminSubscriberItem[] = Array.isArray(data?.subscribers) ? data.subscribers : [];

  // Verificação diária das fontes oficiais (11/12/2026, só o dono): a
  // Secretaria confere todo dia se as páginas da PF mudaram. "Mudou" só
  // avisa — nada entra na lista sem revisão humana.
  type UpdateCheckItem = {
    key: string;
    label: string;
    guia: string;
    url: string;
    status: "ok" | "changed" | "erro";
    detail: string;
    lastCheckedAt: string | null;
    lastChangedAt: string | null;
  };
  const checksQuery = useQuery({
    queryKey: ["admin-update-checks"],
    queryFn: async () => await api.listUpdateChecks(),
  });
  const checks: UpdateCheckItem[] = Array.isArray(checksQuery.data?.checks)
    ? checksQuery.data.checks
    : [];
  const ackMutation = useMutation({
    mutationFn: (key: string) => api.acknowledgeUpdateCheck(key),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin-update-checks"] }),
  });
  const runMutation = useMutation({
    mutationFn: () => api.runUpdateChecks(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin-update-checks"] }),
  });

  if (subsQuery.isPending) {
    return (
      <div>
        <p className="font-[family-name:var(--font-display)] text-sm font-bold">Assinantes</p>
        <p className="mt-1 text-xs text-[var(--dim)]">Carregando…</p>
      </div>
    );
  }
  if (!data?.ok) {
    return (
      <div>
        <p className="font-[family-name:var(--font-display)] text-sm font-bold">Assinantes</p>
        <p role="alert" className="mt-1 text-xs text-red-600">
          {data?.message || "Não foi possível carregar a lista de assinantes."}
        </p>
      </div>
    );
  }

  const fmtData = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString("pt-BR");
    } catch {
      return "—";
    }
  };

  return (
    <div>
      <p className="font-[family-name:var(--font-display)] text-sm font-bold">Assinantes</p>
      <p className="mt-0.5 text-xs text-[var(--dim)]">Só você vê esta lista.</p>
      <div className="mt-2 grid grid-cols-4 gap-2 text-center">
        {[
          { rotulo: "Total", valor: counts?.total ?? 0 },
          { rotulo: "Grátis", valor: counts?.gratis ?? 0 },
          { rotulo: "Pagos", valor: counts?.pagos ?? 0 },
          { rotulo: "Aguardando acesso", valor: counts?.aguardandoPrimeiroAcesso ?? 0 },
        ].map((c) => (
          <div key={c.rotulo} className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-1 py-2">
            <p className="font-[family-name:var(--font-display)] text-lg font-bold leading-none">{c.valor}</p>
            <p className="mt-1 text-[10px] leading-tight text-[var(--dim)]">{c.rotulo}</p>
          </div>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--dim)]">Nenhum assinante cadastrado.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {list.map((s) => (
            <li key={s.id} className="rounded-xl border border-[var(--border)] p-3">
              <p className="break-all text-sm font-bold">{s.email}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--dim)]">
                <span>{s.nome || "Sem nome"}</span>
                <span>{SUB_STATUS_LABEL[s.status] ?? s.status}</span>
                <span>{s.origem === "gratis" ? "Grátis" : "Pago (Kiwify)"}</span>
                {s.plano && <span>plano {s.plano}</span>}
              </p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--dim)]">
                <span>Cadastrado em {fmtData(s.criadoEm)}</span>
                <span>{s.temSenha ? "Senha criada" : "Senha ainda não criada"}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
      {/* Atualizações das fontes oficiais (11/12/2026, só o dono): a
          Secretaria verifica todo dia se as páginas da PF mudaram.
          "Mudou" só avisa — a lista só muda depois de revisão humana.
          CAC News não está aqui: as notícias entram sozinhas todo dia. */}
      <div className="mt-4 border-t border-[var(--border)] pt-3">
        <p className="font-[family-name:var(--font-display)] text-sm font-bold">Atualizações das fontes</p>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          Verificação diária das páginas oficiais da PF. A Tiro Fácil News atualiza sozinha todo dia.
        </p>
        {checksQuery.isPending ? (
          <p className="mt-2 text-xs text-[var(--dim)]">Carregando…</p>
        ) : checks.length === 0 ? (
          <p className="mt-2 text-xs text-[var(--dim)]">Ainda não verificado — a primeira verificação roda na subida do servidor.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {checks.map((c) => (
              <li key={c.key} className="rounded-xl border border-[var(--border)] p-3">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <span>{c.label}</span>
                  {c.status === "changed" ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Mudou — revisar</span>
                  ) : c.status === "erro" ? (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">Erro na verificação</span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">Sem mudança</span>
                  )}
                </p>
                <p className="mt-1 text-xs text-[var(--dim)]">{c.detail}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[var(--dim)]">
                  <span>Guia: {c.guia}</span>
                  {c.lastCheckedAt && <span>Verificado em {fmtData(c.lastCheckedAt)}</span>}
                  <a href={c.url} target="_blank" rel="noreferrer" className="font-bold text-[var(--accent)] underline">
                    Ver fonte
                  </a>
                </p>
                {c.status === "changed" && (
                  <button
                    type="button"
                    className="mt-2 rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
                    disabled={ackMutation.isPending}
                    onClick={() => ackMutation.mutate(c.key)}
                  >
                    Já revisei
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          className="mt-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs font-bold disabled:opacity-50"
          disabled={runMutation.isPending}
          onClick={() => runMutation.mutate()}
        >
          {runMutation.isPending ? "Verificando…" : "Verificar agora"}
        </button>
        {runMutation.isError && (
          <p role="alert" className="mt-1 text-xs text-red-600">Não foi possível verificar agora. Tente de novo mais tarde.</p>
        )}
      </div>
    </div>
  );
}

// Preenchimento dos termos dentro das Configurações (pedido do Felipe,
// 13/12/2026): o assinante preenche uma vez aqui e cada guia que
// depende disso já nasce preenchida. Usa as MESMAS rotas e tabelas das
// guias Clube de Tiro e Despachante — o que já está salvo continua
// salvo e aparece aqui; salvar aqui vale lá, e vice-versa.
function TermosSettings() {
  const queryClient = useQueryClient();
  const clubeQ = useQuery({
    queryKey: ["club-settings"],
    queryFn: () => api.getClubSettings(),
  });
  const despQ = useQuery({
    queryKey: ["gov-term-settings"],
    queryFn: () => api.getGovTermSettings(),
  });
  const [clube, setClube] = useState("");
  const [clubeCnpj, setClubeCnpj] = useState("");
  const [clubeCr, setClubeCr] = useState("");
  const [clubeInit, setClubeInit] = useState(false);
  const [clubeMsg, setClubeMsg] = useState("");
  const [despachante, setDespachante] = useState("");
  const [identTipo, setIdentTipo] = useState<"cpf" | "cnpj">("cpf");
  const [identNumero, setIdentNumero] = useState("");
  const [despCr, setDespCr] = useState("");
  const [despInit, setDespInit] = useState(false);
  const [despMsg, setDespMsg] = useState("");
  const clubeSigRef = useRef<SignaturePadHandle>(null);
  const despSigRef = useRef<SignaturePadHandle>(null);

  if (clubeQ.data && !clubeInit) {
    setClubeInit(true);
    setClube(clubeQ.data.clube || "");
    setClubeCnpj(clubeQ.data.cnpj || "");
    setClubeCr(clubeQ.data.cr || "");
  }
  if (despQ.data && !despInit) {
    setDespInit(true);
    setDespachante(despQ.data.despachante || "");
    setIdentTipo(despQ.data.identTipo === "cnpj" ? "cnpj" : "cpf");
    setIdentNumero(despQ.data.identNumero || "");
    setDespCr(despQ.data.clubeCr || "");
  }

  const salvarClube = useMutation({
    mutationFn: () => api.saveClubSettings({ clube, cnpj: clubeCnpj, cr: clubeCr }),
    onSuccess: () => {
      setClubeMsg("Dados do clube salvos. O Termo de Curso já usa esses dados.");
      queryClient.invalidateQueries({ queryKey: ["club-settings"] });
    },
    onError: () => setClubeMsg("Não foi possível salvar. Tente de novo."),
  });
  const salvarDesp = useMutation({
    mutationFn: () =>
      api.saveGovTermSettings({ despachante, identTipo, identNumero, clubeCr: despCr }),
    onSuccess: () => {
      setDespMsg("Dados do despachante salvos. Os termos já usam esses dados.");
      queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
    },
    onError: () => setDespMsg("Não foi possível salvar. Tente de novo."),
  });
  const logoClube = useMutation({
    mutationFn: (file: File) => api.uploadClubLogo(file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["club-settings"] }),
  });
  const logoDesp = useMutation({
    mutationFn: (file: File) => api.uploadGovTermLogo(file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] }),
  });
  const sigClube = useMutation({
    mutationFn: (dataBase64: string) => api.saveClubSignature({ dataBase64 }),
    onSuccess: () => {
      setClubeMsg("Assinatura do instrutor salva.");
      queryClient.invalidateQueries({ queryKey: ["club-settings"] });
    },
    onError: () => setClubeMsg("Não foi possível salvar a assinatura. Assine no quadro e tente de novo."),
  });
  const sigDesp = useMutation({
    mutationFn: (dataBase64: string) => api.saveGovTermSignature({ dataBase64 }),
    onSuccess: () => {
      setDespMsg("Assinatura do despachante salva.");
      queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
    },
    onError: () => setDespMsg("Não foi possível salvar a assinatura. Assine no quadro e tente de novo."),
  });

  const assinaturasClube: { id: number; nome: string; url: string }[] =
    clubeQ.data?.assinaturasInstrutores ?? [];
  const btnCls =
    "rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60";
  const labelCls = "text-xs font-medium";

  return (
    <div>
      <p className="font-[family-name:var(--font-display)] text-sm font-bold">
        Preenchimento dos termos
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        Preencha uma vez aqui e as guias já usam esses dados: o Termo de
        Curso, na guia Clube de Tiro, e os termos do despachante. O que já
        estava salvo nas guias continua salvo e aparece aqui.
      </p>

      <div className="mt-4 rounded-xl border border-[var(--border)] p-3">
        <p className="text-sm font-bold">Termo de Curso — Clube de Tiro</p>
        <div className="mt-2 flex flex-col gap-2">
          <label htmlFor="cfg-clube-nome" className={labelCls}>Nome do clube</label>
          <input id="cfg-clube-nome" type="text" value={clube} onChange={(e) => setClube(e.target.value)} placeholder="Ex.: Clube de Tiro 7.62" className={loginInputCls} />
          <label htmlFor="cfg-clube-cnpj" className={labelCls}>CNPJ do clube</label>
          <input id="cfg-clube-cnpj" type="text" inputMode="numeric" value={clubeCnpj} onChange={(e) => setClubeCnpj(e.target.value)} placeholder="00.000.000/0001-00" className={loginInputCls} />
          <label htmlFor="cfg-clube-cr" className={labelCls}>CR do clube</label>
          <input id="cfg-clube-cr" type="text" inputMode="numeric" value={clubeCr} onChange={(e) => setClubeCr(e.target.value)} placeholder="Número do CR" className={loginInputCls} />
          <div>
            <button type="button" disabled={salvarClube.isPending || clube.trim().length < 2} onClick={() => salvarClube.mutate()} className={btnCls}>
              {salvarClube.isPending ? "Salvando…" : "Salvar dados do clube"}
            </button>
          </div>
          <label htmlFor="cfg-clube-logo" className={labelCls}>
            Logo do clube {clubeQ.data?.logoUrl ? "(já salva — enviar outra troca)" : ""}
          </label>
          {clubeQ.data?.logoUrl && (
            <img src={clubeQ.data.logoUrl} alt="Logo do clube salva" className="h-14 w-auto rounded-lg bg-white object-contain p-1" />
          )}
          <input id="cfg-clube-logo" type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) logoClube.mutate(f); }} className="text-sm" />
          <p className={labelCls}>
            Assinatura do instrutor{" "}
            {assinaturasClube.length > 0
              ? `(${assinaturasClube.length} salva${assinaturasClube.length > 1 ? "s" : ""}: ${assinaturasClube.map((a) => a.nome).join(", ")})`
              : "(nenhuma salva ainda)"}
          </p>
          {assinaturasClube.map((a) => (
            <img key={a.id} src={a.url} alt={`Assinatura de ${a.nome}`} className="h-12 w-auto rounded-lg bg-white object-contain p-1" />
          ))}
          <SignaturePad ref={clubeSigRef} />
          <div>
            <button
              type="button"
              disabled={sigClube.isPending}
              onClick={() => {
                const url = clubeSigRef.current?.isEmpty() ? "" : clubeSigRef.current?.toDataURL() ?? "";
                const b64 = url.includes(",") ? url.slice(url.indexOf(",") + 1) : url;
                if (b64) sigClube.mutate(b64);
                else setClubeMsg("Assine no quadro antes de salvar.");
              }}
              className={btnCls}
            >
              {sigClube.isPending ? "Salvando…" : "Salvar assinatura do instrutor"}
            </button>
          </div>
          {clubeMsg && <p className="text-xs font-medium text-green-700 dark:text-green-400">{clubeMsg}</p>}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-[var(--border)] p-3">
        <p className="text-sm font-bold">Termos do despachante</p>
        <div className="mt-2 flex flex-col gap-2">
          <label htmlFor="cfg-desp-nome" className={labelCls}>Nome do despachante / clube / instrutor que assina</label>
          <input id="cfg-desp-nome" type="text" value={despachante} onChange={(e) => setDespachante(e.target.value)} placeholder="Seu nome completo ou razão social" className={loginInputCls} />
          <label htmlFor="cfg-desp-ident-tipo" className={labelCls}>Documento de quem assina</label>
          <select id="cfg-desp-ident-tipo" value={identTipo} onChange={(e) => setIdentTipo(e.target.value === "cnpj" ? "cnpj" : "cpf")} className={loginInputCls}>
            <option value="cpf">CPF</option>
            <option value="cnpj">CNPJ</option>
          </select>
          <label htmlFor="cfg-desp-ident-numero" className={labelCls}>{identTipo === "cnpj" ? "CNPJ" : "CPF"}</label>
          <input id="cfg-desp-ident-numero" type="text" inputMode="numeric" value={identNumero} onChange={(e) => setIdentNumero(e.target.value)} placeholder={identTipo === "cnpj" ? "00.000.000/0001-00" : "000.000.000-00"} className={loginInputCls} />
          <label htmlFor="cfg-desp-cr" className={labelCls}>CR do clube (se houver)</label>
          <input id="cfg-desp-cr" type="text" inputMode="numeric" value={despCr} onChange={(e) => setDespCr(e.target.value)} placeholder="Número do CR" className={loginInputCls} />
          <div>
            <button type="button" disabled={salvarDesp.isPending || despachante.trim().length < 2} onClick={() => salvarDesp.mutate()} className={btnCls}>
              {salvarDesp.isPending ? "Salvando…" : "Salvar dados do despachante"}
            </button>
          </div>
          <label htmlFor="cfg-desp-logo" className={labelCls}>
            Logo {despQ.data?.logoUrl ? "(já salva — enviar outra troca)" : ""}
          </label>
          {despQ.data?.logoUrl && (
            <img src={despQ.data.logoUrl} alt="Logo salva" className="h-14 w-auto rounded-lg bg-white object-contain p-1" />
          )}
          <input id="cfg-desp-logo" type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) logoDesp.mutate(f); }} className="text-sm" />
          <p className={labelCls}>
            Assinatura {despQ.data?.assinaturaUrl ? "(já salva — assinar de novo troca)" : "(nenhuma salva ainda)"}
          </p>
          {despQ.data?.assinaturaUrl && (
            <img src={despQ.data.assinaturaUrl} alt="Assinatura salva" className="h-12 w-auto rounded-lg bg-white object-contain p-1" />
          )}
          <SignaturePad ref={despSigRef} />
          <div>
            <button
              type="button"
              disabled={sigDesp.isPending}
              onClick={() => {
                const url = despSigRef.current?.isEmpty() ? "" : despSigRef.current?.toDataURL() ?? "";
                const b64 = url.includes(",") ? url.slice(url.indexOf(",") + 1) : url;
                if (b64) sigDesp.mutate(b64);
                else setDespMsg("Assine no quadro antes de salvar.");
              }}
              className={btnCls}
            >
              {sigDesp.isPending ? "Salvando…" : "Salvar assinatura"}
            </button>
          </div>
          {despMsg && <p className="text-xs font-medium text-green-700 dark:text-green-400">{despMsg}</p>}
        </div>
      </div>
    </div>
  );
}

function ProfileSettings({ email, onClose }: { email: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const subQuery = useQuery({
    queryKey: ["my-subscription", email],
    queryFn: () => api.getMySubscription({ email }),
    enabled: !!email,
  });
  const sub = subQuery.data;
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [nomeEdit, setNomeEdit] = useState("");
  const [nomeMsg, setNomeMsg] = useState("");
  const [nomeErr, setNomeErr] = useState("");
  const [nomeInit, setNomeInit] = useState(false);

  // Preenche o campo com o nome salvo (ou vazio, para o assinante digitar).
  if (sub && !nomeInit) {
    setNomeInit(true);
    setNomeEdit(sub.nome || "");
  }

  const updateName = useMutation({
    mutationFn: async () => await api.updateName({ nome: nomeEdit }),
    onSuccess: (res) => {
      if (res.ok) {
        setNomeErr("");
        setNomeMsg(res.message || "Nome salvo.");
        queryClient.invalidateQueries({ queryKey: ["my-subscription"] });
      } else {
        setNomeErr(res.message);
      }
    },
    onError: () => setNomeErr("Não foi possível salvar o nome. Tente de novo."),
  });

  const changePassword = useMutation({
    mutationFn: async () => await api.changePassword({ currentPassword, newPassword }),
    onSuccess: (res) => {
      if (res.ok) {
        setPwErr("");
        setPwMsg(res.message);
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPwErr(res.message);
      }
    },
    onError: () => setPwErr("Não foi possível trocar a senha. Tente de novo."),
  });

  const showCard = useMutation({
    mutationFn: async () => await api.showSecurityCard(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-subscription"] }),
  });

  const accessUntil = sub?.accessUntil
    ? new Date(sub.accessUntil).toLocaleDateString("pt-BR")
    : "";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurações do perfil"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto w-full max-w-lg rounded-2xl bg-[var(--surface)] p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-[family-name:var(--font-display)] text-lg font-bold">
              Configurações
            </p>
            <p className="mt-0.5 text-xs text-[var(--dim)]">Meu perfil, termos e segurança</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="rounded-full p-1.5 text-[var(--dim)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <p className="font-[family-name:var(--font-display)] text-sm font-bold">Meu perfil</p>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cfg-nome" className="text-[var(--dim)]">Nome</label>
              <div className="flex gap-2">
                <input
                  id="cfg-nome"
                  type="text"
                  autoComplete="name"
                  value={nomeEdit}
                  onChange={(e) => { setNomeEdit(e.target.value); setNomeMsg(""); setNomeErr(""); }}
                  placeholder="Seu nome completo"
                  className={loginInputCls}
                />
                <button
                  type="button"
                  onClick={() => { setNomeMsg(""); setNomeErr(""); updateName.mutate(); }}
                  disabled={updateName.isPending || nomeEdit.trim().length < 3}
                  className="shrink-0 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
                >
                  {updateName.isPending ? "Salvando…" : "Salvar"}
                </button>
              </div>
              {nomeMsg && <p className="text-xs font-medium text-green-700 dark:text-green-400">{nomeMsg}</p>}
              {nomeErr && <p role="alert" className="text-xs text-red-600">{nomeErr}</p>}
              <p className="text-xs leading-relaxed text-[var(--dim)]">Esse nome aparece embaixo da sua assinatura no termo do curso.</p>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--dim)]">E-mail da conta</dt>
              <dd className="break-all font-medium">{email}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[var(--dim)]">Assinatura</dt>
              <dd className="font-medium">
                {sub?.found ? `${SUB_STATUS_LABEL[sub.status] ?? sub.status}${sub.plano ? ` · plano ${sub.plano}` : ""}` : "—"}
              </dd>
            </div>
            {accessUntil && (
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--dim)]">Acesso até</dt>
                <dd className="font-medium">{accessUntil}</dd>
              </div>
            )}
          </dl>
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            O e-mail é o mesmo da compra na Kiwify e não dá para trocar por aqui — para trocar, fale com o suporte: suporte@tirofacil.com.br.
          </p>
        </div>

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <TermosSettings />
        </div>

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <p className="font-[family-name:var(--font-display)] text-sm font-bold">Trocar a senha</p>
          <form
            className="mt-2 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPwErr("");
              setPwMsg("");
              if (!currentPassword || !newPassword || !confirmPassword) {
                setPwErr("Preencha a senha atual e a senha nova.");
                return;
              }
              if (newPassword.length < 8) {
                setPwErr("A senha nova precisa ter pelo menos 8 caracteres.");
                return;
              }
              if (newPassword !== confirmPassword) {
                setPwErr("A confirmação não é igual à senha nova.");
                return;
              }
              changePassword.mutate();
            }}
          >
            <label htmlFor="cfg-senha-atual" className="text-xs font-medium">Senha atual</label>
            <CampoSenha id="cfg-senha-atual" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={loginInputCls} />
            <label htmlFor="cfg-senha-nova" className="text-xs font-medium">Senha nova (mínimo 8 caracteres)</label>
            <CampoSenha id="cfg-senha-nova" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={loginInputCls} />
            <label htmlFor="cfg-senha-confirmar" className="text-xs font-medium">Confirmar a senha nova</label>
            <CampoSenha id="cfg-senha-confirmar" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={loginInputCls} />
            {pwMsg && <p className="text-xs font-medium text-green-700 dark:text-green-400">{pwMsg}</p>}
            {pwErr && <p role="alert" className="text-xs text-red-600">{pwErr}</p>}
            <div>
              <button
                type="submit"
                disabled={changePassword.isPending}
                className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-[family-name:var(--font-display)] font-bold text-[var(--on-accent)] disabled:opacity-60"
              >
                {changePassword.isPending ? "Trocando…" : "Trocar a senha"}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <p className="font-[family-name:var(--font-display)] text-sm font-bold">Verificação em duas etapas</p>
          <SecurityCard enabled={!!sub?.twoFactorEnabled} />
          {sub?.securityCardDismissed && (
            <button
              type="button"
              onClick={() => showCard.mutate()}
              disabled={showCard.isPending}
              className="mt-3 text-xs font-bold text-[var(--brand-orange)] underline"
            >
              Mostrar o aviso de segurança no topo de novo
            </button>
          )}
        </div>

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <DevicesPanel />
        </div>

        {email.trim().toLowerCase() === FELIPE_EMAIL && (
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <AdminSubscribersPanel />
          </div>
        )}

        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <p className="text-xs leading-relaxed text-[var(--dim)]">
            Suporte da Tiro Fácil: suporte@tirofacil.com.br
          </p>
        </div>
      </div>
    </div>
  );
}

function SubscriptionHeader({
  email,
  onLogout,
  onVerDocumentos,
}: {
  email: string;
  onLogout: () => void;
  onVerDocumentos: () => void;
}) {
  const subQuery = useQuery({
    queryKey: ["my-subscription", email],
    queryFn: () => api.getMySubscription({ email }),
    enabled: !!email,
  });
  const sub = subQuery.data;
  const statusLabel = sub?.found
    ? (SUB_STATUS_LABEL[sub.status] ?? sub.status)
    : "não localizada";
  const [showSettings, setShowSettings] = useState(false);

  return (
    <div className="px-4 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--dim)]">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              sub?.found && sub.status === "ativa"
                ? "bg-emerald-500"
                : "bg-[var(--brand-orange)]"
            }`}
          />
          <span className="font-[family-name:var(--font-display)] font-bold text-[var(--text)]">
            Assinatura: {statusLabel}
          </span>
          {sub?.found && sub.plano && <span> · plano {sub.plano}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <BotaoAtualizarSecretaria />
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Abrir configurações do perfil"
            className="flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold shadow-sm transition-colors hover:border-[var(--brand-orange)]"
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5" />
            Configurações
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-bold shadow-sm transition-colors hover:border-[var(--brand-orange)]"
          >
            Sair
          </button>
        </div>
      </div>
      {sub?.found && BLOCKED_STATUSES.includes(sub.status) && (
        <div className="mt-3 rounded-2xl border-2 border-red-400 bg-[var(--surface)] p-4">
          <p className="text-sm font-medium">
            Sua assinatura está {statusLabel.toLowerCase()} — renove para
            continuar usando a Secretaria Pista Quente e a sua página:
          </p>
          <div className="mt-3">
            <RenewLinks />
          </div>
        </div>
      )}
      {sub?.found && !sub.securityCardDismissed && (
        <SecurityCard enabled={!!sub.twoFactorEnabled} dismissible />
      )}
      {sub?.found && (
        <DocumentosAlertaCard onVerDocumentos={onVerDocumentos} />
      )}
      {showSettings && <ProfileSettings email={email} onClose={() => setShowSettings(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Guia clicável do instrutor — perguntas por tema/palavra-chave; toque numa
// pergunta e veja a resposta COMPLETA (roteiros conferidos da IN 111,
// normas, história, balística e calibres). Sem IA: conteúdo fixo e revisado.
// ---------------------------------------------------------------------------
type GuideEntry = {
  id: string;
  category: string;
  question: string;
  keywords: string;
  source: string;
  // Vigência da norma: selo exibido na lista e no topo da resposta.
  // "parcial" = em vigor, mas com dispositivos revogados por norma posterior.
  status?: "em_vigor" | "parcial" | "revogado";
  // Prazos em destaque: caixa chamativa no topo da resposta (ex.: os dois
  // prazos do Ofício Circular 27/2026).
  destaques?: { prazo: string; texto: string }[];
  // Link para abrir o documento original em PDF (asset embutido no app).
  pdfUrl?: string;
  pdfLabel?: string;
  answer: string;
};

const GUIDE_CATEGORIES = [
  "Decretos",
  "Leis",
  "Portarias e instruções normativas",
  "Circulares",
  "Provas da IN 111",
  "Balística",
  "Normas e prazos",
  "História das armas",
] as const;

const GUIDE: GuideEntry[] = [
  {
    id: "porte-pistola",
    category: "Provas da IN 111",
    question: "Como é a prova de PORTE de pistola (alma raiada, defesa pessoal)?",
    keywords:
      "porte pistola raiada 2.2.1 defesa pessoal quatro cores humanoide prova prática",
    source: "IN 111, Anexo I, item 2.2.1",
    answer: `## Prova de porte — pistola, alma raiada, defesa pessoal

São **DUAS avaliações**. É preciso ser aprovado nas duas. Não confunda com a prova de alma lisa (item 2.2.2), que é a dos 3 alvos.

**Antes de começar (vale para a prova toda)**
- O avaliando inicia na **posição de retenção**
- Arma com trava permanece **travada até o comando de início** do instrutor
- **Munição:** original de fábrica — proibida munição recarregada

## Avaliação 1 — Silhueta humanoide
- **Alvo:** 1 silhueta humanoide, padrão SAT/ANP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância e tiros:** 10 tiros a 5 metros e 10 tiros a 7 metros — **total: 20 tiros**
- **Tempo:** 20 segundos para cada sequência de 5 tiros ou 40 segundos para cada sequência de 10 tiros
- **Acionamento:** ação simples = mecanismo armado e travado; ação dupla = disparos em ação dupla; **na pistola de dupla ação, o primeiro disparo em ação dupla e os demais em ação simples** (nos revólveres, todos em ação dupla)
- **Aprovação:** no mínimo 60% em **CADA** distância — **30 pontos de 50 possíveis a 5 metros E 30 pontos de 50 possíveis a 7 metros** (não basta somar as duas)

## Avaliação 2 — Alvo de quatro cores
- **Alvo:** quatro cores, tipo fogo central, padrão SAT/ANP, medindo **46 cm x 64 cm**
- **Distância:** 7 metros
- **Tiros e séries:** **24 disparos**, divididos em **6 séries de 4 disparos** — 2 disparos em cada cor, conforme o comando do aplicador
- **Tempo:** máximo de **8 segundos por série**
- **Contagem:** pelos valores **0, 3, 4 e 5** impressos no alvo; projétil que corta a linha divisória vale o **maior valor**
- **Aprovação:** no mínimo 60% — **72 pontos dos 120 possíveis**
- **Desconto de 5 pontos por tiro:** disparado após o apito de término do tempo, ou que acerte cor diferente da comandada
- **Tiro que não acerta o alvo** (conjunto das 4 cores): perde o tiro, **sem penalidade**
- **Daltônicos comprovados:** as cores recebem números de 1 a 4 e o comando é dado pelos números
- **Incidente de tiro** (falha da arma ou da munição): o candidato executa novamente, após o final da série, os disparos dos cartuchos não deflagrados, no mesmo tempo e posições; persistindo a falha, os cartuchos são substituídos
- **Eliminação na Avaliação 2:** não observar as regras de segurança ou efetuar disparo acidental
- **Na aplicação:** a cada série, o instrutor verifica e demarca os locais de perfuração nos alvos

## Reprovação
- O candidato dá **ciência em campo próprio do formulário de aferição**
- Pode requerer **nova avaliação após 30 dias**
- Infringir norma de segurança ou de conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "porte-lisa",
    category: "Provas da IN 111",
    question: "Como é a prova de PORTE de revólver de alma lisa (defesa pessoal)?",
    keywords:
      "porte revólver alma lisa 2.2.2 três alvos rt 410 defesa pessoal prova prática",
    source: "IN 111, Anexo I, item 2.2.2",
    answer: `## Prova de porte — arma curta de alma lisa, defesa pessoal

É a prova dos **3 alvos** — exclusiva da alma lisa. Não é a prova de pistola.

- **Alvos:** 3 silhuetas humanoides, padrão PF/ANP, zonas de pontuação de 5 a 0 pontos, posicionadas lado a lado, **sem intervalo entre si**
- **Distância:** 7 metros
- **Total:** 4 tiros
- **Tempo:** 20 segundos
- **Acionamento:** ação simples = mecanismo armado e travado; ação dupla = disparos em ação dupla; dupla ação: nas pistolas, primeiro disparo em ação dupla e demais em ação simples; **nos revólveres, todos os disparos em ação dupla**
- **Munição:** original de fábrica — proibida munição recarregada
- **Aprovação:** acertos nos **alvos 01 e 03, exclusivamente**, conforme a ordem de disparos comandada pelo instrutor
- **Reprovação:** qualquer perfuração na silhueta do **alvo 02** reprova o candidato
- **Na aplicação:** a cada série, o instrutor verifica e demarca os locais de perfuração nos alvos
- **Antes de começar:** avaliando inicia na posição de retenção; arma com trava permanece travada até o comando de início do instrutor
- **Em caso de reprovação:** o candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- **Segurança:** infringir norma de segurança ou conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "registro-raiada",
    category: "Provas da IN 111",
    question: "Como é a prova de REGISTRO com arma curta de alma raiada?",
    keywords:
      "registro aquisição transferência curta raiada 2.1.1 pistola revólver prova prática posse",
    source: "IN 111, Anexo I, item 2.1.1",
    answer: `## Prova de aquisição/registro/transferência — arma curta de alma raiada

Vale para pistola e para revólver de cano raiado.

- **Alvo:** 1 silhueta humanoide, padrão SAT/ANP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância e tiros:** 10 tiros a 5 metros e 10 tiros a 7 metros — **total: 20 tiros**
- **Tempo:** 20 segundos para cada sequência de 5 tiros ou 40 segundos para cada sequência de 10 tiros
- **Acionamento:** ação simples = mecanismo armado e travado; ação dupla = disparos em ação dupla; dupla ação: **nas pistolas, o primeiro disparo em ação dupla e os demais em ação simples**; nos revólveres, todos os disparos em ação dupla
- **Munição:** original de fábrica — proibida munição recarregada
- **Aprovação:** no mínimo 60% — **30 pontos em CADA distância**, do total de 50 pontos possíveis em cada uma
- **Reprovação:** o candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- **Antes de começar:** avaliando inicia na posição de retenção; arma com trava permanece travada até o comando de início do instrutor
- **Segurança:** infringir norma de segurança ou conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "registro-lisa",
    category: "Provas da IN 111",
    question: "Como é a prova de REGISTRO com arma curta de alma lisa?",
    keywords:
      "registro aquisição transferência curta lisa 2.1.2 revólver prova prática posse",
    source: "IN 111, Anexo I, item 2.1.2",
    answer: `## Prova de aquisição/registro/transferência — arma curta de alma lisa

- **Alvo:** 1 silhueta humanoide, padrão ANP/DGP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância e tiros:** 2 séries de 2 tiros a 10 metros — **total: 4 tiros**
- **Tempo:** 4 segundos por série
- **Acionamento:** ação simples = mecanismo armado e travado; ação dupla = disparos em ação dupla; dupla ação: nas pistolas, primeiro disparo em ação dupla e demais em ação simples; nos revólveres, todos os disparos em ação dupla
- **Munição:** original de fábrica — proibida munição recarregada
- **Aprovação:** impacto no alvo em **50% dos disparos — 2 acertos de 4**
- **Reprovação:** o candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- **Antes de começar:** avaliando inicia na posição de retenção; arma com trava permanece travada até o comando de início do instrutor
- **Segurança:** infringir norma de segurança ou conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "longa-raiada",
    category: "Provas da IN 111",
    question: "Como é a prova de REGISTRO com arma LONGA de alma raiada?",
    keywords:
      "registro longa raiada 2.1.3 carabina fuzil rifle prova prática 20 metros",
    source: "IN 111, Anexo I, item 2.1.3",
    answer: `## Prova de aquisição/registro/transferência — arma longa de alma raiada

- **Alvo:** 1 silhueta humanoide, padrão ANP/DGP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância:** 20 metros
- **Tiros e séries:** 2 séries de 5 tiros — **total: 10 tiros**
- **Tempo:** 30 segundos para cada série
- **Acionamento:** de acordo com a especificidade da arma
- **Munição:** original de fábrica — proibida munição recarregada
- **Aprovação:** no mínimo 60% — **30 pontos do total de 50 pontos possíveis**
- **Reprovação:** o candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- **Antes de começar:** avaliando inicia na posição de retenção; arma com trava permanece travada até o comando de início do instrutor
- **Segurança:** infringir norma de segurança ou conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "longa-lisa",
    category: "Provas da IN 111",
    question: "Como é a prova de REGISTRO com arma LONGA de alma lisa (espingarda)?",
    keywords:
      "registro longa lisa 2.1.3 espingarda calibre 12 prova prática 15 metros chumbo",
    source: "IN 111, Anexo I, item 2.1.3",
    answer: `## Prova de aquisição/registro/transferência — arma longa de alma lisa

- **Alvo:** 1 silhueta humanoide, padrão ANP/DGP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância:** 15 metros
- **Tiros e séries:** 2 séries de 2 tiros — **total: 4 tiros**
- **Tempo:** 20 segundos para cada série
- **Acionamento:** de acordo com a especificidade da arma
- **Munição:** original de fábrica — proibida munição recarregada; utilizar **cartucho com chumbo**
- **Aprovação:** impacto no alvo em **50% dos disparos — 2 acertos de 4**
- **Reprovação:** o candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- **Antes de começar:** avaliando inicia na posição de retenção; arma com trava permanece travada até o comando de início do instrutor
- **Segurança:** infringir norma de segurança ou conduta no estande pode gerar reprovação imediata, a critério do instrutor, conforme a gravidade`,
  },
  {
    id: "porte-institucional",
    category: "Provas da IN 111",
    question: "Como é a prova de PORTE institucional (alma raiada)?",
    keywords:
      "porte institucional 2.2.3 raiada quatro cores categoria prova prática",
    source: "IN 111, Anexo I, item 2.2.3",
    answer: `## Prova de porte — arma curta de alma raiada, categoria INSTITUCIONAL

Também são **DUAS avaliações**, como na defesa pessoal — muda o tempo da Parte II.

## Parte I — Silhueta humanoide
- **Alvo:** 1 silhueta humanoide, padrão ANP/DGP/PF, zonas de pontuação de 5 a 0 pontos
- **Distância e tiros:** 10 tiros a 5 metros e 10 tiros a 7 metros — **total: 20 tiros**
- **Tempo:** 20 segundos para cada sequência de 5 tiros ou 40 segundos para cada sequência de 10 tiros
- **Acionamento:** ação simples = mecanismo armado e travado; ação dupla = disparos em ação dupla; dupla ação: nas pistolas, primeiro disparo em ação dupla e demais em ação simples; nos revólveres, todos os disparos em ação dupla
- **Munição:** original de fábrica — proibida munição recarregada
- **Aprovação:** no mínimo 60% — **30 pontos em CADA distância**, do total de 50 pontos possíveis em cada uma

## Parte II — Alvo de quatro cores
- **Alvo:** quatro cores, tipo fogo central, padrão SAT/ANP, medindo **46 cm x 64 cm**
- **Distância:** 7 metros
- **Tiros e séries:** **24 disparos**, divididos em **6 séries de 4 disparos** — 2 disparos em cada cor, conforme o comando do aplicador
- **Tempo:** máximo de **8 segundos por série**
- **Contagem:** pelos valores **0, 3, 4 e 5** impressos no alvo; projétil que corta a linha divisória vale o **maior valor**
- **Aprovação:** no mínimo 60% — **72 pontos dos 120 possíveis**
- **Desconto de 5 pontos por tiro:** disparado após o apito de término do tempo, ou que acerte cor diferente da comandada
- **Tiro que não acerta o alvo** (conjunto das 4 cores): perde o tiro, sem penalidade
- **Daltônicos comprovados:** as cores recebem números de 1 a 4 e o comando é dado pelos números
- **Incidente de tiro:** o candidato executa novamente, após o final da série, os disparos dos cartuchos não deflagrados, no mesmo tempo e posições; persistindo a falha, os cartuchos são substituídos
- **Eliminação na Parte II:** não observar as regras de segurança ou efetuar disparo acidental
- **Na aplicação:** a cada série, o instrutor verifica e demarca os locais de perfuração nos alvos

## Reprovação
- O candidato dá ciência em campo próprio do formulário de aferição e pode requerer nova avaliação após 30 dias
- Antes de começar: posição de retenção e arma com trava travada até o comando de início do instrutor`,
  },
  {
    id: "prova-teorica",
    category: "Provas da IN 111",
    question: "Como é a prova TEÓRICA de capacidade técnica?",
    keywords: "teórica prova escrita 20 questões aprovação 60% temas cartilha",
    source: "IN 111, Anexo I, item 1",
    answer: `## Prova teórica — aquisição, registro, transferência e porte

Vale para as categorias pessoal e institucional.

- **Composição:** 20 questões objetivas
- **Normas de segurança:** 6 questões
- **Nomenclatura e funcionamento de peças:** 6 questões
- **Conduta no estande:** 3 questões
- **Legislação brasileira sobre armas de fogo** (Lei 10.826/03 e decretos regulamentadores): 5 questões
- **Aprovação:** mínimo de **60% de aproveitamento**
- **Material de estudo oficial:** Cartilha de Armamento e Tiro da Polícia Federal — o IAT deve indicá-la ao candidato como material de preparação para o teste`,
  },
  {
    id: "dpa-base",
    category: "Normas e prazos",
    question: "Quais são os prazos e as regras do DPA-BASE?",
    keywords: "dpa-base prazos agendamento 3 dias 5 dias laudo psicológico portaria 19109",
    source: "Portaria DG/PF nº 19.109/2026 (DPA-BASE)",
    status: "em_vigor",
    answer: `## DPA-BASE — prazos e regras

- **Base:** Portaria DG/PF nº 19.109, de 22/10/2026, publicada no DOU em 28/10/2026, em vigor desde 27/11/2026
- **Quem usa:** sistema de uso obrigatório para psicólogos credenciados, IATs credenciados, armeiros licenciados e clubes de tiro
- **Agendamento do teste de tiro:** informar no DPA-BASE até **3 dias ANTES** do teste
- **Dados do laudo:** inserir até **5 dias DEPOIS** do teste
- **Trava da fila:** sem laudo psicológico **APTO** já registrado no DPA-BASE, **não é possível agendar** o teste de tiro — o psicólogo é a primeira peça da fila
- **Descumprir os prazos:** o pedido do CAC pode travar ou ser indeferido, e o profissional pode ser **descredenciado, ficando 5 anos** sem poder pedir novo credenciamento
- **Clubes:** treinos e competições de habitualidade lançados em até **30 dias** após o evento`,
  },
  {
    id: "oficio-circular-27-2026",
    category: "Circulares",
    question:
      "Ofício Circular nº 27/2026/DELEARM/RJ — prorrogação de prazos: laudos manuais e agendamento até 20/12/2026",
    keywords:
      "ofício circular 27 2026 delearm rj prorrogação prazos dpa base laudos manuais psicólogos iat local de prova cac deleaq urgente portaria clubes cnpj sei 149622368",
    source: "Ofício Circular nº 27/2026/DELEARM/DREX/SR/PF/RJ, de 08/12/2026",
    status: "em_vigor",
    destaques: [
      {
        prazo: "Até 16/12/2026",
        texto:
          "IATs credenciados no RJ: enviar nome completo, nº da Portaria de credenciamento e o(s) clube(s) — com endereço e CNPJ — onde emitem laudos para cac.deleaq.drex.srrj@pf.gov.br, com o título “URGENTE IAT CREDENCIADO LOCAL DE PROVA”",
      },
      {
        prazo: "Até 20/12/2026",
        texto:
          "Laudos manuais pelos psicólogos credenciados e agendamento pelos IATs na forma usual, anterior ao DPA BASE",
      },
    ],
    pdfUrl: oficioCircular27PdfUrl,
    pdfLabel: "Abrir o PDF original da circular",
    answer: `## Ofício Circular nº 27/2026/DELEARM/DREX/SR/PF/RJ

**Data:** 08 de dezembro de 2026 — Rio de Janeiro/RJ
**Assunto:** Prorrogação dos prazos dos Ofícios Circulares 25/2026 e 26/2026-DELEARM/DREX/SR/PF/RJ, cadastramento de locais de testes e entrega física dos laudos
**Assina:** Marcelo de Souza Daemon Guimarães, Delegado de Polícia Federal, Chefe da DELEARM/DREX/SR/PF/RJ
**Para quem:** psicólogos credenciados, IATs, CACs, advogados e despachantes do Estado do Rio de Janeiro, chefes dos NUARMs e efetivo da DELEARM/RJ

## O que a circular determina

- **Prorrogação:** os prazos previstos nos Ofícios Circulares nº 25/2026 e nº 26/2026/DELEARM/DREX/SR/PF/RJ ficam prorrogados até **20 de dezembro de 2026, inclusive**
- **Laudos manuais e agendamento:** até essa data, ficam autorizados a emissão de laudos manuais pelos psicólogos credenciados e o agendamento pelos IATs **na forma usual, anterior ao DPA BASE**
- **IAT: enviar os dados até 16/12/2026** — os IATs credenciados no Estado do Rio de Janeiro devem encaminhar pelo e-mail **cac.deleaq.drex.srrj@pf.gov.br**, até 16 de dezembro de 2026: nome completo, número da Portaria de credenciamento e o(s) nome(s) do(s) clube(s) — com endereço e CNPJ — nos quais emitem laudos. O título do e-mail deve conter a expressão **"URGENTE IAT CREDENCIADO LOCAL DE PROVA"**, em caixa alta, e o corpo do e-mail deve vir com as informações solicitadas
- **Psicólogos:** os credenciados que já tiverem carregado laudos no sistema DPA BASE podem entregar os laudos **diretamente aos interessados**, para que sejam carregados em processos no Portal PF; também ficam autorizados a emitir laudos manuais até 20 de dezembro de 2026, inclusive
- **Motivo:** a falta de comunicação entre o Portal PF e o DPA BASE, ainda pendente de solução pela DTI/PF, e a necessidade de atrelar os IATs credenciados ao local de aplicação de provas no DPA BASE — sem a inserção dessas informações, o agendamento fica impossível. A circular cita ainda o princípio da continuidade do serviço público (art. 37, caput, da CF/88 e art. 2º, XIII, da Lei 9.784/99)
- **Se não normalizar:** caso o DPA BASE e sua integração com o Portal PF não sejam normalizados até 20 de dezembro de 2026, a DELEARM expedirá novas orientações

## Referência e autenticidade

- **Processo nº** 08455.027961/2026-72 — **SEI nº** 149622368
- **Código verificador:** 149622368 — **Código CRC:** 56B6F641
- Documento assinado eletronicamente em 08/12/2026, às 13:48, conforme o horário oficial de Brasília`,
  },
  {
    id: "in-311",
    category: "Circulares",
    question: "O que a IN 311 mudou para o CAC? E a habitualidade?",
    keywords: "in 311 cac tiro desportivo caça habitualidade craf grupos treinos circular",
    source: "IN DG/PF nº 311/2025 e Ofícios Circulares DELEARM/RJ",
    status: "em_vigor",
    answer: `## IN 311/2025 e a habitualidade do CAC

- **IN DG/PF nº 311/2025:** disciplina o colecionamento, o tiro desportivo e a caça (CAC); em vigor desde **01/07/2025**; já alterada em 2026 pela **IN 322** e pela **IN 330**
- **Renovação de CRAF** (Ofício Circular nº 17/2025/DELEARM/DREX/SR/PF/RJ, de 01/10/2025): exige **filiação ativa ao clube durante toda a validade** do CRAF e **habitualidade com arma representativa de cada grupo** de armas possuído
- **Grupos de habitualidade** (Ofício Circular nº 7/2025): são **6 grupos de armas**, com níveis de **8, 12 e 20 treinos por 12 meses**, conforme o nível do atirador
- **Lançamento no DPA-BASE:** o clube lança treinos e competições de habitualidade em até 30 dias após o evento`,
  },
  {
    id: "comunicacao-pf",
    category: "Normas e prazos",
    question: "O que preciso comunicar à PF antes e depois do teste?",
    keywords: "comunicação polícia federal antecedência 3 dias úteis arquivo laudo 5 anos sisgcorp",
    source: "IN 111, art. 2º",
    answer: `## Comunicação à PF e arquivo do IAT

- **Antes do teste (art. 2º, § 8º):** o IAT comunica à unidade da Polícia Federal da circunscrição, por meio eletrônico, com pelo menos **3 dias úteis de antecedência**: local, data e horário da aplicação dos testes e os dados dos candidatos inscritos
- **Laudo em duas vias (§ 3º):** uma para o candidato e outra para o arquivo pessoal do IAT
- **Arquivo por 5 anos (§ 4º):** o IAT guarda a sua via do laudo junto com os originais da prova teórica e do alvo utilizado no teste, pelo prazo de **cinco anos**, para fins de fiscalização
- **Prazo do teste (§ 7º):** o IAT aplica os testes em até **1 ano** após o candidato ser considerado apto na avaliação psicológica (salvo os casos de isenção de laudo previstos em lei)
- **Vedação (§ 5º):** o IAT não pode aplicar o teste a interessado no processo em que tenha atuado como procurador ou instrutor de qualquer dos interessados`,
  },
  {
    id: "descredenciamento-hipoteses",
    category: "Normas e prazos",
    question: "Quando o IAT pode ser descredenciado? Quais condutas levam à perda do credenciamento?",
    keywords:
      "descredenciamento perder credenciamento hipóteses art 18 in 111 estande irregular idoneidade inquérito processo criminal guia de trânsito porte munição cobrança valor",
    source: "IN 111/2017-DG/PF, art. 18 (Capítulo VI — Do Descredenciamento)",
    status: "em_vigor",
    answer: `## Descredenciamento do IAT — as 13 hipóteses do art. 18 da IN 111

O **art. 18 da IN 111/2017-DG/PF** lista as situações em que o instrutor pode perder o credenciamento. São 13 incisos:

- **I — Atuação em estande de tiro irregular:** aplicar teste em estande sem autorização dos órgãos competentes
- **II — Perda da aptidão psicológica:** deixar de ter aptidão psicológica para o manuseio de arma de fogo, atestada por psicólogo credenciado pela PF
- **III — Indícios de comprometimento da capacidade técnica:** sinais de que o instrutor já não tem a capacidade técnica exigida
- **IV — Ausência de idoneidade:** estar respondendo a **inquérito policial ou a processo criminal**
- **V — Falta de comunicação prévia:** não comunicar à PF, com antecedência, as avaliações de capacidade técnica, nos termos do art. 2º, § 8º (3 dias úteis antes — veja a pergunta sobre comunicação à PF nesta seção)
- **VI — Aplicação em desacordo com a IN:** aplicar as avaliações fora do que manda o Capítulo I da IN 111, **incluindo aplicar o teste em estande diverso daquele informado** à unidade da PF responsável
- **VII — Uso do credenciamento para finalidade diversa:** usar o credenciamento para fim diferente do previsto na IN — por exemplo, valer-se dele para ministrar curso de armamento e tiro fora das exceções legais (art. 6º, § 1º) ou aplicar teste em processo em que atuou como procurador/instrutor do interessado ou com vínculo com a loja que vendeu a arma (art. 2º, §§ 5º e 6º)
- **VIII — Guia de trânsito como porte:** utilizar a guia de trânsito das armas do teste como se fosse concessão de porte de arma de fogo
- **IX — Solicitação própria:** pedir o próprio descredenciamento, a qualquer tempo — é a única hipótese **sem** processo administrativo
- **X — Cobrança acima do teto:** cobrar valores superiores aos previstos no art. 11-A, § 2º, da Lei nº 10.826/2003 (o valor do teste, acrescido do custo da munição — art. 3º, § 6º, da IN)
- **XI — Munição desviada:** utilizar para outros fins a munição adquirida para a aplicação dos testes de capacidade técnica
- **XII — Conduta em desacordo com a IN e com a legislação:** cláusula geral — qualquer prática contrária à IN 111 ou à legislação de regência
- **XIII — Irregularidades na fiscalização:** irregularidades detectadas no procedimento de fiscalização do Capítulo V (art. 17)

**Na prática:** a maior parte dos casos reais nasce dos incisos V, VI e XIII — teste sem comunicação prévia, teste fora do estande informado ou irregularidade encontrada na fiscalização sem aviso prévio.`,
  },
  {
    id: "descredenciamento-suspensao",
    category: "Normas e prazos",
    question: "A PF pode suspender o credenciamento antes de o processo terminar? Por quanto tempo?",
    keywords:
      "suspensão credenciamento 60 dias prorrogável cautelar processo administrativo descredenciamento art 18 parágrafo 4",
    source: "IN 111/2017-DG/PF, art. 18, § 4º",
    status: "em_vigor",
    answer: `## Suspensão do credenciamento durante o processo — art. 18, § 4º

- **Pode suspender, sim:** nas hipóteses de descredenciamento do art. 18, o **chefe da unidade da PF responsável** pode determinar a **suspensão do credenciamento** enquanto o processo corre
- **Prazo:** **60 dias, prorrogável por igual período** (mais 60 dias) — no máximo 120 dias de suspensão
- **Fim automático:** passado o prazo, **cessam os efeitos da suspensão ainda que o processo não tenha sido concluído** — o instrutor volta a poder atuar até a decisão final
- **Tramitação prioritária:** a IN manda observar a **prioridade na tramitação** do processo justamente por causa dessa suspensão
- **Efeito no nome do IAT:** em caso de suspensão ou de descredenciamento, a **Divisão Nacional de Armas é informada para excluir o nome do IAT do sítio da Polícia Federal** (art. 18, § 5º)`,
  },
  {
    id: "descredenciamento-processo",
    category: "Normas e prazos",
    question: "Como funciona o processo de descredenciamento? Quem decide e cabe recurso?",
    keywords:
      "processo administrativo descredenciamento contraditório ampla defesa delegado regional executivo superintendente regional recurso 10 dias lei 9784",
    source: "IN 111/2017-DG/PF, art. 18, §§ 1º, 2º, 3º e 7º, e art. 14",
    status: "em_vigor",
    answer: `## O processo de descredenciamento — passo a passo (art. 18)

- **Como começa (§ 1º):** a autoridade policial que tiver ciência, de ofício ou por provocação, de infração à IN imputada a IAT credenciado comunica o fato para a **instauração do processo administrativo de descredenciamento**
- **Defesa garantida (§ 7º):** com exceção do descredenciamento a pedido do próprio instrutor (inciso IX), o processo assegura o **contraditório e a ampla defesa** — ninguém perde o credenciamento sem ser ouvido
- **Quem decide (§ 2º):** o **Delegado Regional Executivo**, após parecer do chefe da unidade da PF responsável, decide de forma **fundamentada** sobre o descredenciamento
- **Recurso (§ 3º):** contra a decisão do Delegado Regional Executivo, cabe recurso ao **Superintendente Regional**
- **Prazo do recurso:** pela regra geral da IN (art. 14), o recurso é interposto no prazo de **10 dias**, contado da ciência da decisão; é dirigido à autoridade que decidiu, que pode reconsiderar em 5 dias ou encaminhar ao superior
- **Lei de regência:** ao processo se aplicam os preceitos da **Lei nº 9.784/1999**, que regula o processo administrativo federal (art. 24 da IN 111)`,
  },
  {
    id: "descredenciamento-retorno-armas",
    category: "Normas e prazos",
    question: "Depois de descredenciado, quando o IAT pode voltar? E o que acontece com as armas dele?",
    keywords:
      "novo credenciamento 4 anos quatro anos retorno armas transferência campanha desarmamento apreensão art 16 descredenciado",
    source: "IN 111/2017-DG/PF, art. 18, § 6º, e art. 16, § 5º",
    status: "em_vigor",
    answer: `## Depois do descredenciamento — retorno e armas

- **Novo credenciamento só após 4 anos (§ 6º do art. 18):** o IAT descredenciado por infração prevista em lei ou na IN 111 só pode requerer novo credenciamento **decorrido o prazo de quatro anos do descredenciamento**, atendidos todos os requisitos e procedimentos da IN (documentos do art. 6º e verificações teórica e prática)
- **Nome fora do site da PF (§ 5º):** a Divisão Nacional de Armas é informada para excluir o nome do IAT do sítio da Polícia Federal
- **Armas e munições da atividade (art. 16, § 5º):** a perda da condição de IAT credenciado **obriga a transferir ou entregar na campanha do desarmamento** as armas e munições adquiridas para a finalidade da IN (as de avaliação de capacidade técnica), no prazo estipulado pelo Delegado Regional Executivo
- **Se não cumprir:** as armas e munições ficam sujeitas a **apreensão** pela autoridade competente, que adota as medidas legais pertinentes
- **Não confunda:** esse prazo de 4 anos é a quarentena de quem foi descredenciado por infração — é diferente da validade normal do credenciamento, que também é de 4 anos, com renovação pedida com 60 dias de antecedência (art. 10)`,
  },
  {
    id: "fiscalizacao-sem-aviso",
    category: "Normas e prazos",
    question: "A PF pode fiscalizar o teste sem avisar? O que acontece se encontrar irregularidade?",
    keywords:
      "fiscalização sem aviso prévio termo de fiscalização teste de tiro irregularidade procedimento descredenciamento art 17",
    source: "IN 111/2017-DG/PF, art. 17 (Capítulo V — Da Fiscalização)",
    status: "em_vigor",
    answer: `## Fiscalização sem aviso prévio — art. 17 da IN 111

- **Pode aparecer sem avisar:** a fiscalização da aplicação e da correção dos testes, e do local de realização, pode ser feita **sem aviso prévio** pela PF, conforme o Termo de Fiscalização de Teste de Tiro (art. 19, inciso IX)
- **Quem fiscaliza o quê:** impropriedades na **aplicação e correção** dos testes são verificadas por **IAT da própria PF** (§ 2º); impropriedades relativas ao **local** do teste, por **servidor da PF** (§ 3º)
- **Consequência (§ 1º):** as irregularidades detectadas ensejam a **instauração do procedimento de descredenciamento** pelo chefe da unidade da PF responsável — é também a hipótese do inciso XIII do art. 18
- **Na prática:** como a fiscalização é surpresa, a proteção do instrutor é a rotina: comunicação prévia de cada teste (3 dias úteis), teste só no estande informado e arquivo do laudo, da prova teórica e do alvo por 5 anos`,
  },
  {
    id: "conflito-interesses-teste",
    category: "Normas e prazos",
    question: "Posso aplicar o teste em quem comprou a arma na loja onde eu trabalho ou atuei no processo?",
    keywords:
      "conflito de interesses vedação procurador instrutor vínculo estabelecimento comercial venda arma art 2 parágrafos 5 6 descredenciamento",
    source: "IN 111/2017-DG/PF, art. 2º, §§ 5º e 6º",
    status: "em_vigor",
    answer: `## Conflito de interesses — a vedação do art. 2º, §§ 5º e 6º

- **§ 5º:** é **vedado** ao IAT aplicar o teste de capacidade técnica a interessado em processo de aquisição, registro, renovação de registro, transferência ou porte de arma quando ele tiver atuado, no processo de aquisição da arma, **como procurador ou instrutor de qualquer dos interessados**
- **§ 6º:** a mesma vedação vale quando o IAT **possui vínculo com o estabelecimento comercial que vendeu a arma** ao interessado, vínculo apto a revelar eventual conflito de interesses
- **Por que é grave:** aplicar o teste nessas condições é conduta em desacordo com a IN 111 e pode fundamentar o **descredenciamento** pelos incisos VII e XII do art. 18 — há decisões judiciais mantendo descredenciamentos baseados exatamente nessa vedação
- **Na dúvida:** se houve qualquer atuação sua ou da sua loja na venda daquela arma, **não aplique o teste** — indique outro IAT credenciado`,
  },
  {
    id: "lei-10826",
    category: "Leis",
    question: "Lei nº 10.826/2003 — o Estatuto do Desarmamento",
    keywords: "lei 10826 estatuto desarmamento sinarm lei de armas base legal",
    source: "Lei nº 10.826, de 22/12/2003",
    status: "em_vigor",
    answer: `## Lei nº 10.826/2003 — Estatuto do Desarmamento

**EM VIGOR.** É a lei de armas do Brasil e a base de todo o sistema: os decretos a regulamentam e as instruções normativas e portarias detalham o que ela manda.

- **O que ela regula:** registro, posse e comercialização de armas de fogo e munição, o **Sistema Nacional de Armas (Sinarm)**, e define os crimes ligados a armas
- **De onde nasce o trabalho do IAT:** a lei exige, para aquisição de arma, a comprovação de **capacidade técnica** e de **aptidão psicológica** para o manuseio de arma de fogo — o laudo de tiro e o laudo psicológico vêm daqui
- **Porte:** a lei trata do porte de arma de fogo e das categorias com porte funcional
- **Estabilidade:** lei só muda por outra lei aprovada no Congresso — por isso é a norma mais estável do sistema, enquanto decretos e portarias mudam com frequência
- **Na lista oficial da PF:** é o item nº 1 da página de legislação de armas da Polícia Federal`,
  },
  {
    id: "decreto-11615",
    category: "Decretos",
    question: "Decreto nº 11.615/2023 — o regulamento atual do Estatuto",
    keywords: "decreto 11615 2023 regulamento estatuto craf 3 anos cac sinarm vigente",
    source: "Decreto nº 11.615, de 21/07/2023",
    status: "em_vigor",
    answer: `## Decreto nº 11.615/2023 — regulamento vigente do Estatuto

**EM VIGOR.** É o decreto que HOJE regulamenta a Lei 10.826/2003. Quando houver conflito com decreto antigo, é ele que vale.

- **O que ele regula:** aquisição, registro, posse, porte, cadastro e comercialização nacional de armas, munições e acessórios; caça excepcional e de subsistência; tiro desportivo e colecionamento; funcionamento das entidades de tiro; estruturação do Sinarm
- **CRAF do CAC:** validade de **3 anos** (art. 24) — inclusive para os certificados antigos, contados de 21/07/2023 (é daí que vem a onda de renovações tratada pela IN 330)
- **CAC na Polícia Federal:** o decreto transferiu do Exército para a PF o registro e a fiscalização dos CACs, com os serviços prestados pela PF desde **01/07/2025**
- **Alterado pelo Decreto nº 12.345/2024** (veja a ficha dele neste guia)
- **O que ele revogou:** o Decreto nº 11.366/2023 por inteiro, o Decreto nº 9.981/2019, o Decreto nº 11.035/2022, o Decreto nº 11.455/2023 e grande parte dos Decretos nº 9.847/2019 e nº 10.030/2019`,
  },
  {
    id: "decreto-12345",
    category: "Decretos",
    question: "Decreto nº 12.345/2024 — altera o Decreto 11.615/2023",
    keywords: "decreto 12345 2024 altera 11615 eleição transporte cac clube fechado",
    source: "Decreto nº 12.345, de 30/12/2024",
    status: "em_vigor",
    answer: `## Decreto nº 12.345/2024

**EM VIGOR.** Altera o Decreto nº 11.615/2023, que continua sendo o regulamento de referência do Estatuto do Desarmamento.

- **Principal acréscimo:** em **dia de eleição**, e nas **24 horas antes e nas 24 horas depois**, fica proibido o transporte de armas e munições por CAC em todos os municípios, e os **clubes de tiro não podem funcionar** nesse período
- **Para o IAT e para o clube:** em semana de eleição, confira o calendário antes de agendar laudo ou treino de habitualidade — o clube estará fechado e o aluno não pode transportar a arma`,
  },
  {
    id: "decreto-9847",
    category: "Decretos",
    question: "Decreto nº 9.847/2019 — em vigor parcial",
    keywords: "decreto 9847 2019 parcial revogado dispositivos sinarm sigma artigo 34",
    source: "Decreto nº 9.847, de 25/06/2019",
    status: "parcial",
    answer: `## Decreto nº 9.847/2019 — EM VIGOR PARCIAL

Foi o regulamento do Estatuto entre 2019 e 2023 (aquisição, cadastro, registro, porte e comercialização; Sinarm e Sigma). **Não foi revogado por inteiro, mas perdeu a maior parte dos dispositivos.**

- **Revogado pelo Decreto nº 11.615/2023 (art. 83, II):** entre outros, os arts. 3º, 6º, 9º a 11, 16, 19, 20, 22 a 24-A, 26 a 29-D, 32 e 45 a 57-A
- **Alterado pelo mesmo decreto (art. 82):** o art. 34, que lista as instituições públicas com regras próprias de aquisição
- **Ainda citado hoje:** o art. 34 do 9.847 é a base, por exemplo, da Portaria Conjunta COLOG/C Ex e DPA/PF nº 1/2024, sobre armas de uso restrito de instituições públicas
- **Na prática:** para a regra atual de aquisição, registro, posse, porte e CAC, vale o **Decreto nº 11.615/2023**; o 9.847 só vale no que não foi revogado — a própria PF ainda o lista entre os regulamentos do Estatuto`,
  },
  {
    id: "decreto-10030",
    category: "Decretos",
    question: "Decreto nº 10.030/2019 — Regulamento de Produtos Controlados",
    keywords: "decreto 10030 2019 produtos controlados r-105 exército pce parcial",
    source: "Decreto nº 10.030, de 30/09/2019",
    status: "parcial",
    answer: `## Decreto nº 10.030/2019 — Regulamento de Produtos Controlados

**EM VIGOR PARCIAL.** É o decreto que aprova o Regulamento de Produtos Controlados (o R-105 do Exército), que trata dos produtos controlados pelo Comando do Exército (PCE).

- **Revogado em parte pelo Decreto nº 11.615/2023:** o art. 2º e os arts. 41 a 57 do Anexo I, entre outros dispositivos
- **Segue na lista oficial** de regulamentos do Estatuto publicada pela Polícia Federal
- **Para o IAT:** é a referência quando o assunto é produto controlado de competência do Exército; para CAC, registro e porte no Sinarm, a referência atual é o Decreto nº 11.615/2023 com a IN 311/2025`,
  },
  {
    id: "in-111-norma",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 111/2017 — capacitação técnica e credenciamento do IAT",
    keywords: "in 111 2017 instrução normativa capacitação técnica credenciamento iat fiscalização",
    source: "Instrução Normativa nº 111/2017-DG/PF",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 111/2017

**EM VIGOR.** É a norma central do trabalho do instrutor — a seção "Provas da IN 111" deste guia é toda tirada do Anexo I dela.

- **O que ela estabelece:** os procedimentos para a expedição do **comprovante de capacitação técnica** para o manuseio de arma de fogo e para o **credenciamento e a fiscalização dos Instrutores de Armamento e Tiro (IAT)**
- **Conteúdo prático:** prova teórica (20 questões), provas práticas por finalidade, tipo de arma e alma (itens 2.1.1 a 2.2.3 do Anexo I), comunicação à PF com 3 dias úteis de antecedência e arquivo do laudo por 5 anos (art. 2º)
- **Segue na lista oficial** de legislação de armas da Polícia Federal`,
  },
  {
    id: "in-78",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 78/2014 — o laudo psicológico e o psicólogo credenciado",
    keywords: "in 78 2014 instrução normativa laudo psicológico psicólogo credenciado aptidão vigilante",
    source: "Instrução Normativa nº 78/2014-DG/DPF, de 10/02/2014",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 78/2014

**EM VIGOR.** É a norma do **laudo psicológico** — o documento que vem ANTES do laudo de tiro na fila do aluno.

- **O que ela estabelece:** procedimentos para o **credenciamento de psicólogos** pela PF e para a fiscalização da aplicação e da correção dos exames psicológicos que geram o laudo de aptidão psicológica para o manuseio de arma de fogo (e para a profissão de vigilante)
- **Laudo conclusivo:** o psicólogo credenciado (ou da própria PF) atesta o interessado como **APTO ou INAPTO**, sem mencionar os testes usados nem características de personalidade
- **Quando é exigido:** aquisição, registro, renovação, transferência e porte de arma, e também no credenciamento de armeiros e de instrutores de armamento e tiro
- **Validade da avaliação:** deve ter sido realizada em período **não superior a 1 ano** do requerimento
- **Bateria mínima do exame:** 1 teste projetivo, 1 expressivo, 1 de memória, 1 de atenção difusa e concentrada e entrevista semiestruturada
- **Ligação com o DPA-BASE:** sem laudo psicológico **APTO** registrado, o teste de tiro nem pode ser agendado (Portaria DG/PF nº 19.109/2026)`,
  },
  {
    id: "in-201",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 201/2021 — os procedimentos do Sinarm",
    keywords: "in 201 2021 instrução normativa sinarm aquisição registro posse porte procedimentos",
    source: "Instrução Normativa nº 201/2021-DG/PF",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 201/2021

**EM VIGOR.** É a instrução normativa geral de procedimentos do Sinarm na Polícia Federal.

- **O que ela estabelece:** os procedimentos relativos ao **Sistema Nacional de Armas (Sinarm)** e à **aquisição, registro, posse, porte, cadastro e comercialização** de armas de fogo e munições
- **Para o IAT:** é a norma de procedimento por trás dos requerimentos que o aluno protocola na PF — quando um processo trava por documento ou etapa, é nela (e no Decreto nº 11.615/2023) que se confere o procedimento correto
- **Segue na lista oficial** de legislação de armas da Polícia Federal`,
  },
  {
    id: "in-311-norma",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 311/2025 — a norma do CAC na Polícia Federal",
    keywords: "in 311 2025 instrução normativa cac colecionamento tiro desportivo caça vigente",
    source: "Instrução Normativa DG/PF nº 311, de 27/06/2025",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 311/2025

**EM VIGOR desde 01/07/2025.** É a norma que disciplina o CAC no âmbito da Polícia Federal.

- **O que ela disciplina:** colecionamento, tiro desportivo e caça (caça excepcional) — registro (CR), revalidação, habitualidade e os serviços do CAC na PF
- **Alterações já recebidas:** a **IN 322/2025** (validade de 10 anos dos CRs antigos) e a **IN 330/2026** (calendário de renovação dos CRAFs) — veja as fichas delas neste guia
- **Detalhes no guia:** a pergunta "O que a IN 311 mudou para o CAC? E a habitualidade?", na seção Circulares, traz o conteúdo prático (habitualidade, grupos e renovação de CRAF)`,
  },
  {
    id: "in-322",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 322/2025 — os 10 anos de validade dos CRs antigos",
    keywords: "in 322 2025 instrução normativa altera 311 cr 10 anos validade decreto 9846",
    source: "Instrução Normativa DG/PF nº 322, de 23/12/2025",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 322/2025

**EM VIGOR.** Publicada no DOU de 05/01/2026, altera a IN DG/PF nº 311/2025.

- **O que ela mudou:** alterou o parágrafo único do art. 17 da IN 311 para **reconhecer a validade original de 10 anos dos Certificados de Registro (CR)** emitidos ou revalidados até **21/07/2023**, na vigência do Decreto nº 9.846/2019 — o fundamento é o direito adquirido (art. 5º, XXXVI, da Constituição)
- **CR novo:** quem obteve o CR de 21/07/2023 em diante segue a regra atual, com validade de **3 anos** (art. 17 da IN 311)
- **Atenção — CR não é CRAF:** a IN 322 trata do registro da **pessoa** (CR). O **CRAF** (registro de cada arma) continua com **3 anos**, porque esse prazo está fixado no Decreto nº 11.615/2023 e instrução normativa não altera decreto — para o CRAF antigo vale o calendário da IN 330/2026`,
  },
  {
    id: "in-330",
    category: "Portarias e instruções normativas",
    question: "IN DG/PF nº 330/2026 — o calendário de renovação dos CRAFs",
    keywords: "in 330 2026 instrução normativa altera 311 calendário renovação craf aniversário portal pf",
    source: "Instrução Normativa DG/PF nº 330, de 09/03/2026",
    status: "em_vigor",
    answer: `## Instrução Normativa DG/PF nº 330/2026

**EM VIGOR.** Publicada no DOU de 09/04/2026, altera a IN DG/PF nº 311/2025.

- **O que ela criou:** o art. 81-A da IN 311, com um **calendário escalonado de renovação dos CRAFs** de CAC pelo **mês de nascimento do proprietário** — as datas-limite vão de **31/08/2026 a 02/08/2027** (Anexo I da IN 330)
- **Quem entra no calendário:** CRAF concedido a colecionador, atirador desportivo ou caçador excepcional **antes de 21/07/2023** e que estava **válido em 20/07/2026** — esses CRAFs venceriam todos juntos porque o Decreto nº 11.615/2023 aplicou os 3 anos de validade também aos antigos
- **Quem fica fora:** CRAF emitido depois de 21/07/2023 segue a regra geral do art. 69 da IN 311 — pedir a renovação até **30 dias antes** do vencimento
- **Onde renova:** no **Portal de Serviços da Polícia Federal**, lançado em 23/07/2026, cujo primeiro serviço foi justamente a renovação do CRAF de CAC
- **Para o IAT:** aluno CAC com CRAF antigo precisa renovar na data do mês do aniversário dele — perder a data-limite deixa o registro irregular`,
  },
  {
    id: "portaria-19109",
    category: "Portarias e instruções normativas",
    question: "Portaria DG/PF nº 19.109/2026 — a portaria do DPA-BASE",
    keywords: "portaria 19109 2026 dpa-base sistema obrigatório psicólogo iat armeiro clube",
    source: "Portaria DG/PF nº 19.109, de 22/10/2026",
    status: "em_vigor",
    answer: `## Portaria DG/PF nº 19.109/2026 — DPA-BASE

**EM VIGOR.** É a portaria que instituiu o sistema DPA-BASE.

- **O que ela faz:** institui o **Sistema DPA-BASE** e torna o uso **obrigatório** para psicólogos credenciados, **instrutores de armamento e tiro credenciados**, armeiros licenciados e clubes de tiro
- **Prazos que ela impõe ao IAT:** agendamento do teste informado até **3 dias ANTES** e dados do laudo inseridos até **5 dias DEPOIS** do teste
- **Detalhes no guia:** a pergunta "Quais são os prazos e as regras do DPA-BASE?", na seção Normas e prazos, traz as regras completas, incluindo a trava do laudo psicológico APTO e a penalidade de descredenciamento`,
  },
  {
    id: "portaria-19040",
    category: "Portarias e instruções normativas",
    question: "Portaria DG/PF nº 19.040/2025 — o cronograma dos serviços CAC na PF",
    keywords: "portaria 19040 2025 cronograma serviços cac polícia federal início atendimento",
    source: "Portaria DG/PF nº 19.040, de 27/06/2025",
    status: "em_vigor",
    answer: `## Portaria DG/PF nº 19.040/2025

**EM VIGOR.** É a portaria do cronograma da virada do CAC para a Polícia Federal.

- **O que ela estabelece:** o **cronograma para o início da prestação dos serviços** aos caçadores excepcionais, atiradores desportivos e colecionadores (CACs) **no âmbito da Polícia Federal**, na transição prevista no Decreto nº 11.615/2023 e detalhada na IN 311/2025
- **Para o IAT:** é a referência de quando cada serviço de CAC passou a ser atendido pela PF — útil quando o aluno pergunta onde protocolar cada pedido`,
  },
  {
    id: "portaria-conjunta-calibres",
    category: "Portarias e instruções normativas",
    question: "Portaria Conjunta C Ex/DG-PF nº 2/2023 — calibres permitidos e restritos",
    keywords: "portaria conjunta 2 2023 calibres uso permitido restrito aferição energia lista",
    source: "Portaria Conjunta C Ex/DG-PF nº 2, de 06/11/2023",
    status: "em_vigor",
    answer: `## Portaria Conjunta C Ex/DG-PF nº 2/2023 — a lista de calibres

**EM VIGOR.** Assinada em conjunto pelo Comando do Exército e pela Polícia Federal.

- **O que ela dispõe:** os **parâmetros de aferição** e a **listagem dos calibres nominais** de armas de fogo e munições de **uso permitido e de uso restrito**
- **Alterações:** já foi alterada pela **Portaria Conjunta C Ex/DG-PF nº 3/2024** (Anexos A e C) e pela **Portaria Conjunta nº 4/2025**
- **Para o IAT:** é nela que se confere se o calibre da arma do aluno é de uso permitido ou restrito antes de montar o processo e aplicar a prova`,
  },
  {
    id: "portaria-18988",
    category: "Portarias e instruções normativas",
    question: "Portaria DG/PF nº 18.988/2024 — CRPF e CRPJ",
    keywords: "portaria 18988 2024 crpf crpj certificado registro pessoa física jurídica emissão",
    source: "Portaria DG/PF nº 18.988, de 15/07/2024",
    status: "em_vigor",
    answer: `## Portaria DG/PF nº 18.988/2024 — CRPF e CRPJ

**EM VIGOR.**

- **O que ela regulamenta:** a emissão, pela Polícia Federal, do **Certificado de Registro de Pessoa Física (CRPF)** e do **Certificado de Registro de Pessoa Jurídica (CRPJ)**
- **Para o IAT:** é a portaria por trás do certificado de registro emitido para o aluno (pessoa física) e para clubes e empresas (pessoa jurídica) nos processos do Sinarm`,
  },
  {
    id: "decreto-11366",
    category: "Decretos",
    question: "Decreto nº 11.366/2023 — REVOGADO",
    keywords: "decreto 11366 2023 revogado suspensão registros clubes cac grupo de trabalho",
    source: "Decreto nº 11.366, de 01/01/2023 — revogado pelo Decreto nº 11.615/2023",
    status: "revogado",
    answer: `## Decreto nº 11.366/2023 — REVOGADO

**NÃO ESTÁ MAIS EM VIGOR.** Fica no guia só como referência histórica, porque muitos textos e processos de 2023 ainda citam esse decreto.

- **O que ele fez (01/01/2023):** suspendeu os registros para aquisição e transferência de armas e munições de uso restrito por CACs e particulares, restringiu os quantitativos de armas e munições de uso permitido, suspendeu novos registros de clubes e escolas de tiro e de novos colecionadores, atiradores e caçadores, e criou o grupo de trabalho que preparou a nova regulamentação
- **Também revogou** o Decreto nº 9.846/2019 (o antigo regulamento do CAC)
- **Revogação:** foi **revogado integralmente pelo Decreto nº 11.615/2023** (art. 83, VIII), que é o regulamento vigente hoje
- **STF:** a constitucionalidade dos Decretos nº 11.366/2023 e nº 11.615/2023 foi confirmada pelo STF na ADC 85 (2025)`,
  },
  {
    id: "decreto-9846",
    category: "Decretos",
    question: "Decreto nº 9.846/2019 — REVOGADO (antigo regulamento do CAC)",
    keywords: "decreto 9846 2019 revogado cac regulamento antigo cr 10 anos exército",
    source: "Decreto nº 9.846, de 25/06/2019 — revogado pelo Decreto nº 11.366/2023",
    status: "revogado",
    answer: `## Decreto nº 9.846/2019 — REVOGADO

**NÃO ESTÁ MAIS EM VIGOR.** Era o regulamento do Estatuto voltado ao CAC, na época em que o registro era do Comando do Exército.

- **O que ele regulava:** registro, cadastro e aquisição de armas e munições por colecionadores, atiradores e caçadores — com **CR de validade de 10 anos**
- **Revogação:** foi **revogado pelo Decreto nº 11.366/2023** (art. 32), e o regulamento atual do CAC é o Decreto nº 11.615/2023 com a IN 311/2025
- **Por que ele ainda importa:** os CRs emitidos na vigência dele tiveram a **validade de 10 anos reconhecida pela IN 322/2025** — aluno com CR antigo pode estar com o registro válido por esse reconhecimento, mesmo com o decreto revogado`,
  },
  {
    id: "historia-sw",
    category: "História das armas",
    question: "Qual é a história da Smith & Wesson?",
    keywords: "smith wesson história revólver model 1 model 3 357 magnum 44 magnum fundação",
    source: "História das armas — fabricantes clássicos",
    answer: `## Smith & Wesson — a história

- **1852:** Horace Smith e Daniel B. Wesson fundam a empresa nos Estados Unidos
- **1857 — Model 1:** primeiro revólver de **cartucho metálico** produzido em série no mundo, calibre .22 Short, tambor de 7 tiros — o começo da era do cartucho metálico
- **1870 — Model 3:** calibre .44 S&W American, adotado pelo Exército americano e depois famoso no Velho Oeste
- **1899 — .38 Special:** lançado no Military & Police, o revólver que virou padrão de serviço por décadas
- **1935 — .357 Magnum:** criado com a ajuda do coronel Douglas Wesson, inaugura a era dos calibres magnum
- **1955 — .44 Magnum:** lançado com o Model 29, que ficou mundialmente famoso no cinema
- **No Brasil:** os Smith viraram referência de revólver de serviço e de tiro esportivo, pela robustez, pelo tambor basculante lateral e pela precisão — até hoje são a referência clássica quando se fala em revólver de ação dupla`,
  },
  {
    id: "historia-revolver",
    category: "História das armas",
    question: "Qual é a história do revólver?",
    keywords: "revólver história colt paterson single action army tambor percussão origem",
    source: "História das armas — evolução do revólver",
    answer: `## O revólver — linha do tempo

- **1836 — Colt Paterson:** Samuel Colt patenteia o primeiro revólver de repetição prático: tambor giratório de 5 tiros, ação simples, ainda por percussão (espoleta separada)
- **1851/1860 — Colt Navy e Army:** os revólveres de percussão se consagram no uso militar e civil nos Estados Unidos
- **1857 — Smith & Wesson Model 1:** primeiro revólver de cartucho metálico de série, .22 Short
- **1870 — S&W Model 3:** cartucho metálico de maior calibre, adoção militar
- **1873 — Colt Single Action Army "Peacemaker":** calibre .45 Colt, o revólver clássico do Exército americano e do imaginário do Oeste
- **Fim do século XIX:** a **ação dupla** se populariza (o gatilho arma e dispara), e surgem os tambores basculantes
- **1896/1899 — tambor basculante lateral (swing-out):** a S&W consolida o formato moderno com o Hand Ejector/Military & Police: tambor que abre para o lado, ejeção rápida de todos os estojos de uma vez — o desenho que os revólveres usam até hoje`,
  },
  {
    id: "historia-colt-1911",
    category: "História das armas",
    question: "Por que a Colt 1911 é uma das pistolas mais famosas do mundo?",
    keywords: "colt 1911 browning 45 acp pistola história famosa estados unidos",
    source: "História das armas — pistolas clássicas",
    answer: `## Colt 1911 — a pistola que serviu por mais de 70 anos

- **Fabricante:** Colt's Patent Fire-Arms Manufacturing Company (Estados Unidos); projeto de **John Moses Browning**
- **1911:** adotada oficialmente pelo Exército dos Estados Unidos em calibre **.45 ACP**, depois de testes duríssimos de resistência
- **Por que ficou famosa:** foi a pistola de serviço padrão dos EUA nas duas Guerras Mundiais, na Coreia e no Vietnã — só foi substituída como arma principal em 1985, pela Beretta M9
- **O desenho:** ação simples, trava de punho (grip safety) e trava manual, ferrolho curto recuante — o sistema Browning de cano basculante virou a base de quase todas as pistolas modernas
- **Curiosidade:** o .45 ACP foi criado porque o .38 da época não tinha poder de parada suficiente nas campanhas das Filipinas; o calibre grande virou parte da lenda da 1911
- **Hoje:** continua em produção por dezenas de fabricantes no mundo inteiro, é a pistola mais copiada da história e segue como referência em tiro esportivo, defesa e colecionismo — mais de 110 anos depois do lançamento`,
  },
  {
    id: "historia-ak47",
    category: "História das armas",
    question: "Qual é a história do AK-47, o fuzil mais conhecido do mundo?",
    keywords: "ak47 ak 47 kalashnikov fuzil história urss rússia 7,62x39",
    source: "História das armas — fuzis de assalto",
    answer: `## AK-47 — o fuzil mais produzido da história

- **Fabricante:** Izhmash (hoje Kalashnikov Concern), em Izhevsk, Rússia; projeto de **Mikhail Kalashnikov**, ex-sargento de blindados ferido na Segunda Guerra
- **1947:** o Avtomat Kalashnikova vence o concurso soviético e é adotado em 1949, em calibre **7,62x39mm**
- **Por que ficou famoso:** funciona sujo, com areia, lama e sem manutenção caprichada — as folgas grandes do mecanismo trocam um pouco de precisão por confiabilidade quase absoluta
- **Números:** estimativas passam de **100 milhões** de unidades entre originais, variantes e cópias licenciadas ou não — é a arma de fogo mais produzida de todos os tempos
- **Curiosidade:** o AK aparece na bandeira e no brasão de Moçambique e já apareceu em moedas e brasões de outros países — nenhuma outra arma virou símbolo nacional assim
- **Família:** gerou o AKM (chapa estampada, mais leve), o AK-74 (calibre 5,45x39mm) e centenas de variantes em dezenas de países`,
  },
  {
    id: "historia-ar15-m16",
    category: "História das armas",
    question: "Qual é a história do AR-15 e do M16?",
    keywords: "ar15 ar 15 m16 stoner colt fuzil 5,56 história vietnã",
    source: "História das armas — fuzis de assalto",
    answer: `## AR-15 / M16 — o rival ocidental do AK

- **Fabricante:** projeto de **Eugene Stoner** na ArmaLite (Estados Unidos); os direitos foram vendidos para a **Colt**, que produziu a versão militar
- **1964:** a Força Aérea e depois o Exército dos EUA adotam o fuzil como **M16**, em calibre **5,56x45mm**, com estreia em larga escala no Vietnã
- **Por que ficou famoso:** leve, de alumínio e polímero — materiais incomuns para a época —, com recuo pequeno e carregador de 20 e depois 30 tiros; virou o fuzil padrão do Ocidente
- **Começo difícil:** as primeiras unidades no Vietnã travaram por falta de kit de limpeza, munição trocada e a fama de "arma de plástico" — corrigidos com o M16A1 (botão de avanço do ferrolho e treinamento)
- **AR-15:** é o nome da versão semiautomática civil do mesmo projeto — hoje é a plataforma de fuzil mais vendida nos Estados Unidos
- **Curiosidade:** o sistema de gás direto no ferrolho (impingement) dispensa o pistão longo do AK — é a diferença de filosofia entre os dois projetos mais famosos do mundo`,
  },
  {
    id: "historia-glock",
    category: "História das armas",
    question: "Como a Glock mudou o mundo das pistolas?",
    keywords: "glock 17 pistola polímero austria gaston história striker",
    source: "História das armas — pistolas modernas",
    answer: `## Glock 17 — a pistola de polímero que mudou tudo

- **Fabricante:** Glock Ges.m.b.H., Áustria; projeto de **Gaston Glock**, engenheiro que fazia facas e ferramentas e nunca tinha desenhado uma arma
- **1982:** vence a concorrência do Exército austríaco com a Glock 17 — o "17" é o número da patente de Glock, não a capacidade (que por coincidência também é 17 tiros em 9x19mm)
- **Por que ficou famosa:** armação de **polímero**, pouquíssimas peças (34 no total), sem trava manual externa — o sistema Safe Action usa três travas internas automáticas e o disparo é por percussor lançado (striker)
- **Polêmica inicial:** críticos diziam que era "arma de plástico" indetectável no raio-X — mito: a maior parte da massa é aço e ela aparece normalmente nos detectores
- **Expansão:** virou a pistola de polícia mais usada no mundo, adotada por forças de dezenas de países, inclusive muitas polícias brasileiras
- **Curiosidade:** a Glock testava os protótipos disparando com a mão esquerda de Gaston Glock — ele queria sentir pessoalmente se a arma era segura`,
  },
  {
    id: "historia-beretta-92",
    category: "História das armas",
    question: "Qual é a história da Beretta e da pistola 92?",
    keywords: "beretta 92 m9 pistola itália história fabricante mais antiga",
    source: "História das armas — fabricantes clássicos",
    answer: `## Beretta 92 — da fábrica mais antiga do mundo

- **Fabricante:** Fabbrica d'Armi Pietro Beretta, Itália — fundada em **1526**, é considerada a fabricante de armas em atividade mais antiga do mundo, ainda na mesma família
- **1975:** lançamento da série 92 em **9x19mm**, com carregador bifilar de 15 tiros — capacidade alta para a época
- **1985:** a versão **92F** vence o concurso dos Estados Unidos e vira a **M9**, substituindo a Colt 1911 como pistola padrão das Forças Armadas americanas depois de 74 anos
- **Por que ficou famosa:** ferrolho aberto (a grande janela de ejeção) que quase elimina travamentos de estojo, trava no ferrolho ambidestra nas versões F e funcionamento muito suave
- **No Brasil:** a Taurus produziu a PT 92 sob licença/ferramental da Beretta nos anos 1980 — por isso as duas pistolas são tão parecidas (veja o cartão da Taurus PT 92)
- **Curiosidade:** documentos de 1526 registram a venda de 185 canos de arcabuz Beretta para o arsenal de Veneza — a nota fiscal mais antiga da empresa ainda é guardada como relíquia`,
  },
  {
    id: "historia-luger",
    category: "História das armas",
    question: "Qual é a história da pistola Luger P08?",
    keywords: "luger p08 parabelum 9mm alemanha georg luger história pistola",
    source: "História das armas — pistolas clássicas",
    answer: `## Luger P08 — a pistola que deu nome ao 9mm Parabellum

- **Fabricante:** Deutsche Waffen- und Munitionsfabriken (DWM), Alemanha; projeto de **Georg Luger**, aperfeiçoando a pistola Borchardt
- **1900/1908:** adotada primeiro pela Suíça e depois, como **P08**, pelo Exército e pela Marinha da Alemanha — foi a pistola alemã das duas Guerras Mundiais
- **O calibre:** para ela, a DWM criou em 1902 o cartucho **9x19mm Parabellum** — o nome vem do lema da fábrica, "Si vis pacem, para bellum" ("se queres a paz, prepara a guerra"). Esse cartucho virou o calibre de pistola mais usado do mundo até hoje
- **Por que ficou famosa:** o mecanismo de culatra articulada (toggle-lock, que dobra para cima como um joelho), a precisão e o acabamento refinado — era cara e demorada de fabricar, o oposto de uma arma de guerra em massa
- **Substituição:** a partir de 1938 foi sendo trocada pela Walther P38, mais barata e moderna, mas serviu até o fim da Segunda Guerra
- **Curiosidade:** Lugers capturadas eram o souvenir mais cobiçado pelos soldados aliados — até hoje estão entre as pistolas mais colecionáveis e valorizadas do mundo`,
  },
  {
    id: "historia-mauser",
    category: "História das armas",
    question: "Por que o fuzil Mauser 98 é tão importante na história?",
    keywords: "mauser 98 kar98k gewehr fuzil ferrolho alemanha história mosquefal",
    source: "História das armas — fuzis de ferrolho",
    answer: `## Mauser 98 — o ferrolho que virou padrão mundial

- **Fabricante:** Mauser, de Oberndorf, Alemanha; projeto de **Paul Mauser**
- **1898:** o Gewehr 98 é adotado pela Alemanha com o sistema de ferrolho de **três ressaltos**, extrator grande que segura o estojo durante toda a alimentação (controlled feed) e trava de três posições
- **Por que ficou famoso:** resistência e segurança — o ferrolho Mauser aguenta pressões altas e funciona em qualquer clima; virou o modelo copiado por quase todos os fuzis militares de ferrolho do século XX e pela maioria dos fuzis de caça até hoje
- **Kar98k:** a versão curta (Karabiner) foi o fuzil padrão alemão na Segunda Guerra Mundial — cerca de 14 milhões produzidos
- **No Brasil:** o Brasil comprou e produziu fuzis Mauser por décadas; o **Mosquefal**, da Fábrica de Itajubá (depois IMBEL), é a versão brasileira encurtada desse sistema (veja o cartão da IMBEL)
- **Curiosidade:** o cartucho 7x57mm Mauser, criado para o modelo espanhol de 1893, foi usado pelo Brasil durante anos e é lembrado até hoje pela precisão e pelo tiro plano`,
  },
  {
    id: "historia-winchester",
    category: "História das armas",
    question: "Qual é a história da Winchester 1873, a 'arma que conquistou o Oeste'?",
    keywords: "winchester 1873 lever action alavanca velho oeste história carabina",
    source: "História das armas — carabinas de alavanca",
    answer: `## Winchester 1873 — "a arma que conquistou o Oeste"

- **Fabricante:** Winchester Repeating Arms Company, Estados Unidos, evolução dos projetos Henry e Winchester 1866
- **1873:** lançada em calibre **.44-40 WCF**, o primeiro cartucho de fogo central da marca — o mesmo calibre do Colt Single Action Army, para o atirador carregar uma munição só para carabina e revólver
- **O sistema:** repetição por **alavanca** sob a guarda-mato — abaixar e levantar a alavanca ejeta, alimenta e arma o cão, permitindo tiros rápidos para a época, com depósito tubular de até 15 cartuchos
- **Por que ficou famosa:** virou a carabina do vaqueiro, do xerife e do colono americano; o apelido "The Gun That Won the West" ("a arma que conquistou o Oeste") foi consagrado pela própria Winchester em campanha de 1919
- **No Brasil:** as carabinas de alavanca viraram tradição no campo e no tiro esportivo; a Rossi produziu por décadas a sua versão do modelo 1892 nesse mesmo sistema (veja o cartão da Rossi)
- **Curiosidade:** uma Winchester 1873 de primeiro ano de fabricação, achada encostada numa árvore em 2014 num parque nacional dos EUA depois de mais de 100 anos ao relento, virou notícia no mundo inteiro e está em museu`,
  },
  {
    id: "historia-thompson",
    category: "História das armas",
    question: "Qual é a história da submetralhadora Thompson, a 'Tommy Gun'?",
    keywords: "thompson tommy gun submetralhadora 45 acp máfia proibição história",
    source: "História das armas — submetralhadoras",
    answer: `## Thompson — a Tommy Gun da Lei Seca

- **Fabricante:** Auto-Ordnance Corporation, Estados Unidos; projeto do general **John T. Thompson**
- **1921:** lançada em **.45 ACP** para ser uma "vassoura de trincheira" da Primeira Guerra — mas a guerra acabou antes, e a arma foi parar no mercado civil e policial
- **Por que ficou famosa:** nos anos da Lei Seca (1920–1933), virou a arma símbolo dos gângsteres de Chicago e também dos agentes que os combatiam — o carregador de tambor de 50 tiros e o punho frontal viraram imagem clássica do cinema
- **Na guerra:** simplificada (M1/M1A1), voltou como arma militar na Segunda Guerra, usada por EUA e aliados
- **Detalhe técnico:** os modelos civis antigos eram caríssimos e usinados como relógio; a cadência chegava a cerca de 700 tiros por minuto
- **Curiosidade:** a fama da Thompson ajudou a aprovar a primeira lei federal americana de controle de armas automáticas, a National Firearms Act de 1934`,
  },
  {
    id: "historia-uzi-mp5",
    category: "História das armas",
    question: "Uzi e MP5: qual é a história das submetralhadoras mais famosas?",
    keywords: "uzi mp5 submetralhadora heckler koch israel alemanha 9mm história",
    source: "História das armas — submetralhadoras",
    answer: `## Uzi e MP5 — duas lendas em 9mm

**Uzi (Israel, 1954)**
- **Fabricante:** Israel Military Industries (IMI); projeto de **Uziel Gal**
- Ferrolho envolvente (telescópico) que abraça o cano: arma curta sem perder comprimento de cano; carregador dentro do punho, o que facilita a troca no escuro
- Virou a submetralhadora mais exportada do mundo, usada por exércitos, polícias e serviços de proteção — a imagem do agente do Serviço Secreto americano com uma Uzi em 1981 correu o mundo

**MP5 (Alemanha, 1966)**
- **Fabricante:** Heckler & Koch; derivada do fuzil G3, com o sistema de **ferrolho roletado** (roller-delayed)
- Dispara de ferrolho fechado — precisão de carabina numa submetralhadora 9x19mm, coisa rara na época
- Ficou mundialmente famosa em 1980, quando o SAS britânico invadiu a embaixada iraniana em Londres ao vivo na TV usando MP5 — depois disso, virou a arma padrão de grupos de operações especiais e táticos, inclusive no Brasil`,
  },
  {
    id: "historia-browning-hipower",
    category: "História das armas",
    question: "Qual é a história da Browning Hi-Power?",
    keywords: "browning hi power p35 pistola 9mm 13 tiros fn bélgica história",
    source: "História das armas — pistolas clássicas",
    answer: `## Browning Hi-Power — a primeira "wonder nine"

- **Fabricante:** Fabrique Nationale (FN), Bélgica; último projeto de **John Browning**, concluído por Dieudonné Saive
- **1935:** lançada como Grande Puissance/P35 com **13 tiros de 9x19mm** — numa época em que pistolas levavam 7 ou 8, essa capacidade era revolucionária; daí o apelido "Hi-Power"
- **Por que ficou famosa:** serviu nos **dois lados** da Segunda Guerra (a FN ocupada produziu para a Alemanha, e o Canadá produziu para os Aliados) e depois foi adotada por mais de 90 países — um dos maiores sucessos militares de todos os tempos
- **Legado:** o carregador bifilar de alta capacidade dela abriu o caminho para as "wonder nines" dos anos 1980 (Beretta 92, CZ 75, Glock 17 e outras 9mm de 15+ tiros)
- **Curiosidade:** Browning morreu em 1926, na própria FN, trabalhando — a Hi-Power foi finalizada quase 10 anos depois da morte dele`,
  },
  {
    id: "historia-cz75-desert",
    category: "História das armas",
    question: "CZ 75 e Desert Eagle: por que essas duas pistolas ficaram famosas?",
    keywords: "cz 75 desert eagle pistola tcheca israel magnum cinema história",
    source: "História das armas — pistolas famosas",
    answer: `## CZ 75 e Desert Eagle — fama por caminhos opostos

**CZ 75 (Tchecoslováquia, 1975)**
- **Fabricante:** Česká zbrojovka (CZ), projeto dos irmãos Koucký
- Ferrolho que corre **por dentro** da armação (como a SIG P210): precisão alta e perfil baixo; ergonomia elogiada até hoje
- Na Guerra Fria, era difícil de conseguir no Ocidente — virou objeto de desejo e uma das pistolas mais **copiadas** do mundo (Tanfoglio, Sphinx e outras nasceram dela)

**Desert Eagle (Estados Unidos/Israel, 1982)**
- **Fabricante:** projeto da Magnum Research (EUA), produzida por anos pela IMI de Israel
- Pistola **operada a gás** — sistema de fuzil numa pistola — para disparar calibres magnum como **.357 Magnum, .44 Magnum e .50 AE**
- Pesada (cerca de 2 kg), impraticável como arma de serviço, mas um ícone do cinema e dos games: apareceu em centenas de filmes e virou sinônimo visual de "pistola exagerada"`,
  },
  {
    id: "historia-taurus",
    category: "História das armas",
    question: "Qual é a história da Taurus, a maior fabricante brasileira?",
    keywords: "taurus brasil história fabricante porto alegre forjas revólver pistola",
    source: "História das armas — indústria brasileira",
    answer: `## Taurus — de oficina de ferramentas a gigante mundial

- **1939/1941:** nasce em Porto Alegre (RS) como oficina de forjaria e ferramentas; em 1941 produz o seu primeiro revólver, o modelo 38101, copiando o desenho clássico americano
- **Nome completo:** Forjas Taurus — "forjas" vem da origem como forjaria, e o touro do nome virou a marca
- **Crescimento:** nos anos 1970 e 1980 virou a maior fabricante de armas do Brasil, exportando forte para os Estados Unidos; chegou a pertencer ao grupo Smith & Wesson/Bangor Punta nos anos 1970 — período em que as duas marcas trocaram tecnologia
- **2015:** a **CBC** (Companhia Brasileira de Cartuchos) assumiu o controle da Taurus, unindo a maior fabricante de armas e a maior de munições do país no mesmo grupo
- **Por que é importante:** é uma das maiores fabricantes de armas curtas do mundo em volume, com fábrica também nos Estados Unidos (na Geórgia), e equipa há décadas polícias e atiradores brasileiros
- **Curiosidade:** o revólver Taurus foi por muito tempo a arma de serviço padrão de grande parte das polícias brasileiras — gerações de policiais trabalharam com um .38 SPL da marca no coldre`,
  },
  {
    id: "historia-taurus-pt92",
    category: "História das armas",
    question: "Qual é a história da Taurus PT 92?",
    keywords: "taurus pt 92 pt92 pistola beretta 9mm brasil história",
    source: "História das armas — indústria brasileira",
    answer: `## Taurus PT 92 — a Beretta que virou brasileira

- **A origem:** em 1974, a italiana **Beretta** montou fábrica em São Paulo para fornecer a pistola 92 ao Exército Brasileiro; em 1980, encerrado o contrato, vendeu a fábrica, o ferramental e os direitos para a **Taurus**
- **1983:** a Taurus lança a **PT 92**, em **9x19mm**, praticamente a Beretta 92 brasileira — mesmo ferrolho aberto, mesmo desenho
- **Diferença clássica:** a Taurus passou a trava para a **armação** (como na 1911), enquanto a Beretta a mantinha no ferrolho — detalhe que os atiradores apontam até hoje como preferência pessoal entre as duas
- **Por que ficou famosa:** capacidade de 15 tiros (depois 17), robustez e preço menor que a importada fizeram dela uma das pistolas mais populares do Brasil, em versões como PT 92, PT 99 (alça regulável) e as compactas da linha
- **Família:** do mesmo projeto nasceram a PT 100 (.40 S&W) e a PT 938 e outras variantes
- **Curiosidade:** é um dos poucos casos no mundo em que uma grande fabricante europeia vendeu a fábrica completa para uma empresa local continuar o projeto — por isso PT 92 e Beretta 92 compartilham até a aparência`,
  },
  {
    id: "historia-taurus-revolveres",
    category: "História das armas",
    question: "Quais são os revólveres Taurus mais conhecidos?",
    keywords: "taurus revólver rt 66 357 magnum 38 spl rt410 judge história brasil",
    source: "História das armas — indústria brasileira",
    answer: `## Revólveres Taurus — os clássicos do Brasil

- **A base:** os revólveres Taurus seguiram a escola clássica de tambor basculante lateral, em armações pequena, média e grande — o desenho que a Smith & Wesson consagrou
- **.38 SPL de serviço:** os modelos de 6 tiros em .38 SPL equiparam polícias brasileiras por décadas e viraram o revólver "de trabalho" do país
- **RT 66:** revólver de armação média em **.357 Magnum** (também dispara .38 SPL), 6 tiros — nome conhecido de quem faz laudo, porque aparece com frequência nas provas práticas; é a evolução dos modelos 65/66 inspirados nos clássicos americanos
- **Raging Bull (anos 1990/2000):** armação reforçada para calibres como .454 Casull — fez sucesso nos Estados Unidos e mostrou a Taurus competindo em revólveres de caça de grande porte
- **RT 410 "Judge":** revólver de alma lisa que dispara cartucho **.410** (e, nos EUA, também .45 Colt); no Brasil virou presença comum nas provas de porte/posse de alma lisa da IN 111 (itens 2.1.2 e 2.2.2)
- **Por que importam:** preço acessível, peças e assistência no país e calibres exatamente nos que o atirador brasileiro mais usa — .38 SPL, .357 Magnum e .410`,
  },
  {
    id: "historia-rossi",
    category: "História das armas",
    question: "Qual é a história da Rossi?",
    keywords: "rossi brasil história são leopoldo carabina 1892 espingarda revólver",
    source: "História das armas — indústria brasileira",
    answer: `## Rossi — a outra grande nome brasileiro das armas

- **1899:** fundada por **Amadeo Rossi**, imigrante italiano, em São Leopoldo (RS) — começou como funilaria e oficina, e passou às armas nas primeiras décadas do século XX
- **Especialidades:** espingardas de um e dois canos, carabinas de pressão, carabinas de alavanca e revólveres — armas de campo e de preço acessível, presentes em gerações de famílias do interior do Brasil
- **Carabina de alavanca modelo 1892:** a versão Rossi do clássico desenho Winchester/Browning em calibres como .38 SPL/.357 Magnum virou presença garantida no tiro esportivo e nas provas de carabina — é a "Puma" que muita gente conhece
- **Anos 1990 em diante:** a linha de armas de fogo passou por reorganizações e a produção de armas longas Rossi foi incorporada ao grupo **Taurus/CBC**; a marca Rossi segue forte nas carabinas de pressão
- **Curiosidade:** espingardas Rossi de um cano só foram, por décadas, "a primeira arma" de muita gente no meio rural brasileiro — poucas marcas têm essa presença geracional no país`,
  },
  {
    id: "historia-cbc",
    category: "História das armas",
    question: "Qual é a história da CBC, a Companhia Brasileira de Cartuchos?",
    keywords: "cbc companhia brasileira cartuchos munição magtech história brasil 1926",
    source: "História das armas — indústria brasileira",
    answer: `## CBC — a munição brasileira desde 1926

- **1926:** fundada em São Paulo por imigrantes italianos (família Gianicola), com incentivo do governo brasileiro para o país produzir a própria munição; a fábrica se instalou em Ribeirão Pires (SP)
- **O que faz:** é a maior fabricante de **munições** do Brasil — cartuchos de armas curtas e longas, espingardas (a CBC também produziu armas, como a espingarda Modelo 151 e carabinas) e componentes
- **Magtech:** é a marca internacional da CBC, vendida no mundo inteiro — quem compra munição Magtech nos Estados Unidos ou na Europa está comprando produto brasileiro
- **Expansão:** o grupo CBC comprou fabricantes na Europa (como a alemã MEN e a tcheca Sellier & Bellot, uma das mais antigas do mundo) e assumiu o controle da **Taurus** em 2015
- **Por que é importante para o IAT:** a munição CBC é a que o aluno encontra em qualquer loja do país e a mais usada em laudos e treinos — a regra da IN 111 de munição original de fábrica, sem recarga, passa quase sempre por um cartucho CBC na prática brasileira
- **Curiosidade:** a Sellier & Bellot, hoje do grupo CBC, foi fundada em 1825 — o grupo brasileiro controla uma das fabricantes de munição mais antigas do planeta`,
  },
  {
    id: "historia-imbel",
    category: "História das armas",
    question: "Qual é a história da IMBEL e do fuzil FAL no Brasil?",
    keywords: "imbel fal fuzil itajubá exército md2 ia2 história brasil indústria bélica",
    source: "História das armas — indústria brasileira",
    answer: `## IMBEL e o FAL — o fuzil do Exército Brasileiro

- **IMBEL:** Indústria de Material Bélico do Brasil, empresa pública criada em **1975** reunindo fábricas militares — a principal é a **Fábrica de Itajubá (MG)**, que já produzia armas desde os anos 1930 (inclusive fuzis do sistema Mauser)
- **O FAL:** em 1964 o Brasil adotou o **FN FAL** belga em **7,62x51mm** e passou a produzi-lo sob licença em Itajubá como **M964** — foi o fuzil padrão do Exército por cerca de 50 anos, apelidado pelos soldados de "Mosquefal" nas versões de treinamento e lembrado como um dos fuzis mais robustos já feitos
- **MD2/MD97:** nos anos 1980/90, a IMBEL desenvolveu versões do FAL em **5,56x45mm** (MD2 e a família MD97) para tropas específicas
- **IA2:** lançado a partir de 2012, é o primeiro fuzil de assalto **projetado no Brasil** para substituir o FAL — versões em 5,56x45mm e 7,62x51mm, em adoção progressiva pelas Forças Armadas
- **Pistolas IMBEL:** Itajubá também produziu pistolas do sistema **1911** em 9mm e .45 para as Forças Armadas (como a M973) — a plataforma Colt brasileira de serviço
- **Curiosidade:** o apelido mundial do FAL é "o braço direito do mundo livre" — foi adotado por mais de 90 países na Guerra Fria, e o Brasil foi um dos seus maiores produtores sob licença`,
  },
  {
    id: "historia-boito-espingardas-br",
    category: "História das armas",
    question: "Quais são as espingardas brasileiras mais conhecidas?",
    keywords: "boito espingarda brasil cbc 12 história miura stoeger erechim",
    source: "História das armas — indústria brasileira",
    answer: `## Espingardas brasileiras — Boito e CBC

**Boito (Erechim, RS)**
- **Fundação:** a Boito nasceu em Erechim (RS) na década de 1920, de uma oficina de ferreiro, e virou sinônimo de espingarda no Brasil
- **Especialidade:** espingardas de um cano, de dois canos justapostos e sobrepostos, e as pump — a **Boito Miura** e as sobrepostas de competição colocaram a marca também no tiro ao prato
- **Grupo Stoeger:** a Boito passou a integrar o grupo internacional Stoeger/Beretta, exportando espingardas brasileiras para o mundo

**Espingardas CBC**
- A **CBC** também é nome histórico em espingardas: a **Modelo 151** (um cano, de ferrolho) e a **pump Modelo 586** estão entre as espingardas mais vendidas da história do Brasil
- A pump CBC 586 em calibre 12 equipou viaturas e instituições por décadas e é presença comum em clubes e laudos de espingarda

**Por que importam**
- Calibre 12 de fabricação nacional, com peças e assistência no país, formou a cultura brasileira da espingarda — do campo ao tiro esportivo e à prova de alma lisa do laudo`,
  },
  {
    id: "historia-espingarda-origem",
    category: "História das armas",
    question: "De onde vem a espingarda calibre 12?",
    keywords: "espingarda calibre 12 gauge história origem alma lisa caça",
    source: "História das armas — armas longas de alma lisa",
    answer: `## Espingarda calibre 12 — a alma lisa mais popular do mundo

- **Origem:** as armas longas de alma lisa são as mais antigas das armas de fogo portáteis — dos arcabuzes de pederneira às espingardas de caça de dois canos do século XIX, o cano liso sempre serviu para espalhar chumbo em alvos móveis
- **O "12":** o calibre é medido pelo sistema inglês de **gauge** — 12 esferas de chumbo do diâmetro do cano pesam juntas uma libra (veja o cartão "O que é calibre e como ele é medido?", na Balística)
- **Cartucho moderno:** o cartucho de espingarda com estojo de papelão e depois plástico, espoleta central e bucha plástica se consolidou no século XX — o mesmo desenho usado até hoje
- **Por que o 12 venceu:** é o equilíbrio entre carga de chumbo, recuo suportável e tamanho da arma — serve para caça, tiro ao prato, defesa e uso policial/militar (versões pump e semiautomáticas)
- **No laudo brasileiro:** a espingarda 12 é a arma longa de alma lisa clássica das provas e dos cursos — e a desmontagem/montagem dela faz parte das verificações do credenciamento de IAT`,
  },
  {
    id: "balistica",
    category: "Balística",
    question: "O que é balística interna, externa e terminal?",
    keywords: "balística interna externa terminal trajetória energia projétil conceitos",
    source: "Balística — conceitos fundamentais",
    answer: `## Balística — os três ramos

- **Balística interna:** estuda o que acontece **dentro da arma**, da deflagração do cartucho até o projétil sair da boca do cano — pressão dos gases, queima da pólvora, e as raias do cano imprimindo a rotação no projétil
- **Balística externa:** estuda o projétil **em voo** — trajetória, queda pela gravidade, efeito do vento, velocidade remanescente e coeficiente balístico
- **Balística terminal (ou de efeitos):** estuda o comportamento do projétil **ao atingir o alvo** — penetração, expansão, fragmentação e transferência de energia

**Conceitos que caem na prática do instrutor**
- **Energia cinética:** cresce com a massa do projétil e com o **quadrado da velocidade** — dobrar a velocidade quadruplica a energia
- **Velocidade de boca:** velocidade do projétil ao sair do cano; é a referência das tabelas de munição
- **Recuo:** reação igual e contrária à saída do projétil e dos gases — depende da massa da arma, da carga e da massa do projétil
- **Rotação (spin):** imprimida pelas raias, estabiliza o projétil em voo (efeito giroscópico) — é o que dá precisão à alma raiada`,
  },
  {
    id: "calibres",
    category: "Balística",
    question: "Quais as características dos calibres mais usados nos laudos?",
    keywords: "calibres 380 9mm 38 spl 357 magnum calibre 12 características munição",
    source: "Balística — calibres usuais no Brasil",
    answer: `## Calibres mais usados nos laudos

- **.380 ACP:** calibre de pistola compacta; recuo suave e arma pequena — muito comum em defesa pessoal
- **9x19mm (9mm Parabellum):** padrão mundial policial e militar; equilíbrio entre energia, capacidade do carregador e controle do recuo
- **.38 SPL (.38 Special):** o clássico dos revólveres; pressão moderada, preciso e controlável — por décadas o calibre de serviço padrão no Brasil
- **.357 Magnum:** evolução do .38 SPL, com estojo mais longo e pressão/energia muito maiores. **Revólver .357 Magnum também dispara .38 SPL; o contrário nunca** — o estojo do .357 não cabe na câmara do .38
- **Calibre 12:** espingarda (arma longa de alma lisa); cartuchos com chumbo, bagos ou balote — enorme versatilidade, de tiro esportivo a defesa

**No laudo:** a prova é feita com a arma da categoria do processo do aluno — confira sempre o inventário disponível no sistema antes de agendar.`,
  },
  {
    id: "alma-raiada-lisa",
    category: "Balística",
    question: "Qual a diferença entre alma raiada e alma lisa?",
    keywords: "alma raiada lisa cano raias sulcos diferença conceito prova in 111",
    source: "Cartilha de Armamento e Tiro da PF — classificação das armas",
    answer: `## Alma raiada x alma lisa

- **Alma raiada:** o interior do cano tem **sulcos helicoidais (raias)** que forçam o projétil a girar em torno do próprio eixo. A rotação estabiliza o projétil em voo — resultado: **precisão e alcance**
- **Alma lisa:** o interior do cano é **liso, sem raias** — o projétil ou a carga não recebe rotação induzida. É o caso das espingardas e de revólveres de alma lisa, como o Taurus RT 410

**Por que isso importa para o IAT**
- A alma define **qual item da IN 111** se aplica à prova:
- Curta **raiada**: registro no item **2.1.1** e porte no item **2.2.1** (duas avaliações)
- Curta **lisa**: registro no item **2.1.2** e porte no item **2.2.2** (a prova dos 3 alvos)
- Pistola é sempre alma **raiada**; revólver pode ser raiado ou liso — confira a arma antes de aplicar a prova`,
  },
  {
    id: "tipos-acao",
    category: "Balística",
    question: "O que é ação simples, ação dupla e dupla ação?",
    keywords: "ação simples dupla dupla ação gatilho cão mecanismo acionamento prova",
    source: "Nomenclatura e funcionamento — Cartilha de Armamento e Tiro da PF",
    answer: `## Ação simples, ação dupla e dupla ação

- **Ação simples:** o cão precisa estar **armado** antes do disparo (manualmente ou pelo ciclo da pistola); o gatilho apenas **libera** o cão. Curso do gatilho curto e leve
- **Ação dupla:** o próprio **gatilho arma e libera o cão** no mesmo movimento. Curso longo e pesado — é o modo de disparo dos revólveres nas provas
- **Dupla ação (DA/SA):** a arma trabalha dos dois jeitos — nas pistolas, o **primeiro disparo sai em ação dupla** e os **demais em ação simples** (o ciclo arma o cão a cada tiro)

**Como isso aparece nas provas da IN 111**
- Arma de **ação simples**: mecanismo de disparo **armado e travado** no início
- Arma de **ação dupla**: disparos **em ação dupla**
- **Revólveres:** todos os disparos sempre **em ação dupla**, em qualquer prova`,
  },
  {
    id: "calibre-medida",
    category: "Balística",
    question: "O que é calibre e como ele é medido?",
    keywords: "calibre medida nominal milímetros polegadas gauge espingarda diâmetro cano",
    source: "Balística — nomenclatura de calibres",
    answer: `## Calibre — o que é e como se mede

**Calibre** é, em origem, o **diâmetro interno do cano** (medido entre os sulcos das raias, ou o diâmetro do projétil). Na prática, virou o **nome comercial do cartucho** — e o mesmo diâmetro pode ter vários nomes conforme o cartucho.

**Duas formas de escrever**
- **Em milímetros:** 9x19mm (9 mm de diâmetro x 19 mm de comprimento do estojo), 5,56x45mm, 7,62x51mm — o segundo número é o **comprimento do estojo**
- **Em frações de polegada:** .380 ACP (≈ 9 mm), .38 SPL, .357 Magnum, .45 ACP — o número é o diâmetro em centésimos/milésimos de polegada

**Espingarda é diferente: o "gauge"**
- O calibre da espingarda **não é medida direta**: é o número de **esferas de chumbo do diâmetro do cano** que, juntas, pesam **uma libra** (≈ 454 g)
- Por isso a lógica inverte: **calibre 12 é mais grosso que o 20, que é mais grosso que o 36** — quanto MENOR o número, MAIOR o cano
- O .410 é a exceção: ele é medido em polegada (0,410"), não em gauge

**Cuidado clássico de prova**
- **.38 SPL e .357 Magnum têm o mesmo diâmetro de projétil** — o que muda é o comprimento do estojo e a pressão
- Nome de calibre NÃO é medida exata: o projétil do .38 SPL mede, na verdade, .357 polegada`,
  },
  {
    id: "velocidade-energia",
    category: "Balística",
    question: "O que são velocidade de boca, energia e coeficiente balístico?",
    keywords: "velocidade boca energia cinética joules coeficiente balístico massa projétil grãos grains",
    source: "Balística — grandezas fundamentais",
    answer: `## Velocidade, energia e coeficiente balístico

- **Velocidade de boca (V0):** velocidade do projétil **ao sair da boca do cano**, em m/s (ou pés/s). É a referência das tabelas de munição — e cai com o voo, pelo arrasto do ar
- **Energia cinética:** E = ½ × massa × velocidade², medida em **joules**. Como a velocidade entra **ao quadrado**, ela pesa muito mais que a massa: dobrar a velocidade **quadruplica** a energia
- **Massa do projétil:** expressa em **grãos (grains)** — 1 grão ≈ 0,065 g. Um projétil 9mm comum tem 115 a 147 grãos (≈ 7,5 a 9,5 g)
- **Coeficiente balístico (CB):** número que mede **quão bem o projétil vence o ar** — quanto maior, menos velocidade ele perde e menos o vento o desvia. Projéteis longos e afilados (espitzer) têm CB alto; projéteis curtos e de ponta chata, CB baixo
- **Quantidade de movimento (momentum):** massa × velocidade — é a grandeza por trás do **recuo** sentido pelo atirador

**Ordem de grandeza (valores típicos de tabela)**
- .380 ACP: ≈ 200–300 J | 9x19mm: ≈ 450–550 J | .38 SPL: ≈ 300–400 J
- .357 Magnum: ≈ 700–900 J | .45 ACP: ≈ 450–550 J | calibre 12 (balote): acima de 2.500 J`,
  },
  {
    id: "trajetoria",
    category: "Balística",
    question: "Por que o projétil cai? Trajetória, linha de visada e regulagem (zero)",
    keywords: "trajetória queda gravidade linha de visada linha do cano zero regulagem aparelho de pontaria flecha",
    source: "Balística externa — trajetória",
    answer: `## Trajetória — por que o projétil "cai"

- O projétil **não voa em linha reta**: ao sair do cano, a **gravidade puxa para baixo** o tempo todo, e o ar o freia. A trajetória é uma **curva descendente** (parábola achatada)
- **Linha do cano x linha de visada:** o aparelho de pontaria fica **acima** do cano. Por isso a arma é regulada com o cano **ligeiramente inclinado para cima**: o projétil sobe, **cruza a linha de visada**, atinge o ponto mais alto da curva (a **flecha**) e cruza a linha de visada de novo ao descer
- **Regulagem (o "zero"):** é a distância em que o ponto de mira e o ponto de impacto coincidem. Como há **dois cruzamentos**, uma arma zerada a 25 m pode estar zerada de novo a uma distância maior — e acertar **abaixo** da mira bem de perto, porque o projétil ainda não subiu até a linha de visada
- **Tempo de voo manda na queda:** projétil mais rápido chega antes e cai menos. A 7–10 m das provas da IN 111, a queda é desprezível; a 100 m, já decide o acerto
- **Vento:** desvia o projétil para o lado (**deriva**) — quanto maior o tempo de voo e menor o coeficiente balístico, maior o desvio`,
  },
  {
    id: "recuo-balistica",
    category: "Balística",
    question: "O que é o recuo e o que faz uma arma recuar mais ou menos?",
    keywords: "recuo coice impulso gases massa arma empunhadura controle elevação boca",
    source: "Balística interna — recuo",
    answer: `## Recuo — de onde vem e o que muda

- **Origem:** terceira lei de Newton — para cada ação, uma reação igual e contrária. O recuo é a reação à saída do **projétil** e dos **gases** pela boca do cano
- **O que aumenta o recuo:** projétil mais pesado, carga mais forte (maior velocidade), arma mais **leve** e cano mais curto
- **O que diminui:** arma mais **pesada** (a massa absorve o impulso), compensadores/freios de boca que desviam os gases, e a **empunhadura correta** — que não reduz o recuo, mas o **controla**
- **Recuo sentido x recuo real:** o mesmo cartucho "bate" diferente conforme o desenho da arma — peso, altura do cano em relação à mão e o tipo de ação mudam a **elevação da boca** (o cano "sobe" a cada tiro)
- **Na prática do laudo:** é por isso que o .357 Magnum no revólver leve assusta o aluno e o mesmo aluno controla bem o .38 SPL — e por que a familiarização antes da prova muda o resultado`,
  },
  {
    id: "tipos-projetil",
    category: "Balística",
    question: "Quais os tipos de projétil: chumbo, encamisado (FMJ) e ponta oca?",
    keywords: "projétil tipos fmj encamisado ponta oca hollow point expansivo chumbo ogival jaqueta",
    source: "Balística — tipos de projétil",
    answer: `## Tipos de projétil

- **Chumbo nu (ogival):** projétil só de chumbo, sem revestimento. Barato e tradicional nos revólveres (.38 SPL clássico). Em velocidades altas, deixa **resíduo de chumbo nas raias** (chumbamento do cano)
- **Encamisado (FMJ — full metal jacket):** núcleo de chumbo revestido por uma **jaqueta metálica** (latão/cobre). Não se deforma ao atingir o alvo: **penetra mais e expande pouco ou nada**. É o projétil padrão de treino e o usado nas provas
- **Semi-encamisado:** jaqueta cobre a base e deixa a **ponta de chumbo exposta** — meio-termo entre penetração e deformação
- **Ponta oca (hollow point — HP):** tem uma **cavidade na ponta** feita para **expandir** ao atingir meio denso, aumentando o diâmetro (efeito "cogumelo"). Expansão = **mais transferência de energia e menos transfixação** (atravessa menos o alvo)
- **Ponta plana / wadcutter:** ponta cortada reta, feita para **furar o papel do alvo com furo limpo e legível** — projétil de competição de precisão
- **Balote e bagos (espingarda):** projétil único (balote/slug) ou carga de esferas de chumbo (bagos) dentro do cartucho do calibre 12`,
  },
  {
    id: "balistica-terminal",
    category: "Balística",
    question: "O que a balística terminal estuda: penetração, cavidade e expansão?",
    keywords: "balística terminal penetração cavidade permanente temporária expansão transfixação efeitos alvo",
    source: "Balística terminal — conceitos",
    answer: `## Balística terminal — o que acontece no alvo

- **Penetração:** quanto o projétil **avança** no meio atingido. Sem penetração suficiente, o projétil não alcança estruturas importantes; com excesso, **transfixa** (atravessa) e leva a energia embora
- **Cavidade permanente:** o **canal esmagado** pelo projétil ao passar — é o dano direto, proporcional ao **diâmetro final** do projétil (daí o valor da expansão)
- **Cavidade temporária:** o **estiramento momentâneo** dos tecidos ao redor do canal, causado pela onda de pressão. Em tecidos elásticos (músculo, pulmão) ela se fecha quase sem dano; em órgãos rígidos (fígado, cérebro) pode lesionar de verdade
- **Expansão:** projéteis de ponta oca abrem em "cogumelo", **aumentando a cavidade permanente** e reduzindo a transfixação
- **Fragmentação:** projéteis de alta velocidade (fuzil) podem se **partir** no alvo, multiplicando os canais de dano
- **O que decide o efeito, na prática:** **onde** o projétil acerta (colocação do tiro) e a **penetração** — por isso a doutrina séria trata "poder de parada" como mito de número único: **não existe calibre mágico**, existe tiro bem colocado`,
  },
  {
    id: "passo-de-raia",
    category: "Balística",
    question: "O que é o passo de raia (twist) e por que ele importa?",
    keywords: "passo de raia twist rotação estabilização giroscópica rpm projétil pesado cano",
    source: "Balística interna — raiamento",
    answer: `## Passo de raia — a rotação do projétil

- **Definição:** o passo de raia é a **distância que o projétil percorre dentro do cano para dar uma volta completa** em torno do próprio eixo. Escreve-se como razão: **1:10"** significa uma volta a cada 10 polegadas de cano
- **Para que serve:** a rotação cria o **efeito giroscópico**, que mantém o projétil **apontado para a frente** em voo. Sem ela, ele tombaria no ar (como acontece na alma lisa com projétil comum)
- **Passo curto x passo longo:** passo **mais curto** (número menor, ex.: 1:7") gira mais rápido e estabiliza projéteis **longos e pesados**; passo **mais longo** (ex.: 1:14") basta para projéteis curtos e leves
- **Combinação errada:** projétil pesado em cano de passo longo sai **subestabilizado** — voa tombando, perde precisão e fura o papel **de lado** (o furo alongado chamado "keyhole")
- **Velocidade de rotação:** um projétil de fuzil pode sair girando a **mais de 200 mil rpm** — é essa rotação que segura a trajetória`,
  },
  {
    id: "choke-espingarda",
    category: "Balística",
    question: "O que é o choke da espingarda e como muda a dispersão do chumbo?",
    keywords: "choke espingarda estrangulamento dispersão chumbo rosca cilíndrico full modified abertura",
    source: "Balística — espingardas e dispersão",
    answer: `## Choke — o estrangulamento da boca da espingarda

- **O que é:** um **estreitamento na boca do cano** da espingarda que **controla a abertura do leque de chumbo** depois do disparo
- **Como funciona:** sem estrangulamento, a carga de bagos se espalha rápido; com choke fechado, os bagos saem **juntos por mais tempo** e o leque abre mais longe
- **Os graus clássicos (do mais aberto ao mais fechado):**
- **Cilíndrico:** sem estrangulamento — leque abre rápido, para tiros curtos e balote
- **Improved Cylinder (IC):** estrangulamento leve
- **Modified (M):** intermediário, o mais versátil
- **Full (F):** o mais fechado — leque concentrado para tiros longos
- **Tubos intercambiáveis:** espingardas modernas usam **chokes de rosca** trocáveis na boca do cano — troca-se o tubo conforme a distância do tiro
- **Atenção:** disparar **balote** (projétil único) com choke muito fechado pode danificar a boca do cano — confira a recomendação do fabricante`,
  },
  {
    id: "agrupamento-moa",
    category: "Balística",
    question: "O que é agrupamento, dispersão e MOA?",
    keywords: "agrupamento dispersão moa minuto de ângulo precisão grupo tiros ajuste mira clique",
    source: "Balística — precisão e ajuste de pontaria",
    answer: `## Agrupamento, dispersão e MOA

- **Agrupamento (grupo):** o **conjunto de furos** de uma série de tiros no alvo. Grupo **fechado** = arma e atirador consistentes; grupo **aberto** = dispersão grande
- **Precisão x exatidão:** agrupamento fechado **fora do centro** é arma precisa, mas **mal regulada** — corrige-se no aparelho de pontaria. Grupo aberto **não se corrige com regulagem**: é erro de fundamento (gatilho, empunhadura, respiração) ou da arma/munição
- **MOA (minute of angle — minuto de ângulo):** medida angular de dispersão e de ajuste. **1 MOA ≈ 2,9 cm a 100 metros** (cerca de 1 polegada a 100 jardas). A 25 m, 1 MOA vale ≈ 0,7 cm
- **Cliques da mira:** aparelhos ajustáveis se movem em cliques de fração de MOA (ex.: ¼ MOA por clique) — a 25 m, cada clique desloca o impacto poucos milímetros
- **Leitura do grupo no laudo:** furos **espalhados verticalmente** costumam denunciar variação de empunhadura/respiração; **horizontais**, erro de gatilho ou de alinhamento — o grupo conta a história do atirador`,
  },
];

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

// Selo de vigência das normas: EM VIGOR em destaque (verde), revogado
// marcado em vermelho, e "em vigor parcial" para norma que perdeu
// dispositivos mas não foi revogada por inteiro.
function StatusBadge({ status }: { status: NonNullable<GuideEntry["status"]> }) {
  if (status === "em_vigor") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
        ✓ EM VIGOR
      </span>
    );
  }
  if (status === "parcial") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-[#0b2239]">
        ◐ EM VIGOR PARCIAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-700 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-white">
      ✕ REVOGADO
    </span>
  );
}

function StatusBanner({ status }: { status: NonNullable<GuideEntry["status"]> }) {
  if (status === "em_vigor") {
    return (
      <div className="mt-3 rounded-2xl border-2 border-emerald-600 bg-emerald-600/10 px-4 py-3">
        <p className="font-[family-name:var(--font-display)] text-base font-extrabold text-emerald-700 dark:text-emerald-400">
          ✓ NORMA EM VIGOR
        </p>
        <p className="mt-0.5 text-sm">
          Esta lei, decreto ou portaria está valendo hoje e pode ser aplicada.
        </p>
      </div>
    );
  }
  if (status === "parcial") {
    return (
      <div className="mt-3 rounded-2xl border-2 border-amber-500 bg-amber-500/10 px-4 py-3">
        <p className="font-[family-name:var(--font-display)] text-base font-extrabold text-amber-600 dark:text-amber-400">
          ◐ NORMA EM VIGOR PARCIAL
        </p>
        <p className="mt-0.5 text-sm">
          Parte dos dispositivos foi revogada por norma posterior. Vale só o
          que não foi revogado — confira o detalhe na resposta.
        </p>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-2xl border-2 border-red-700 bg-red-700/10 px-4 py-3">
      <p className="font-[family-name:var(--font-display)] text-base font-extrabold text-red-700 dark:text-red-400">
        ✕ NORMA REVOGADA
      </p>
      <p className="mt-0.5 text-sm">
        Esta norma NÃO está mais em vigor. Fica no guia apenas como referência
        histórica — não aplique as regras dela.
      </p>
    </div>
  );
}

// Ícone e cor do bloco de cada categoria do guia — só apresentação: o
// conteúdo (perguntas, respostas e fontes) continua o mesmo.
const GUIDE_CATEGORY_META: Record<
  string,
  { Icon: LucideIcon; tile: string }
> = {
  Decretos: {
    Icon: ScrollText,
    tile: "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
  },
  Leis: {
    Icon: Scale,
    tile: "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
  },
  "Portarias e instruções normativas": {
    Icon: Stamp,
    tile: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200",
  },
  Circulares: {
    Icon: Megaphone,
    tile: "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200",
  },
  "Provas da IN 111": {
    Icon: Target,
    tile: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
  },
  Balística: {
    Icon: Crosshair,
    tile: "bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200",
  },
  "Normas e prazos": {
    Icon: CalendarClock,
    tile: "bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200",
  },
  "História das armas": {
    Icon: BookOpen,
    tile: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200",
  },
};

function GuideView() {
  const [query, setQuery] = useState("");
  // Listas de credenciados da PF (2026-12-11): 3 botões — instrutores,
  // psicólogos e armeiros licenciados — cada um com mapa do Brasil por estado.
  const [credenciados, setCredenciados] = useState<TipoCredenciado | null>(null);
  // TODOS os hooks acima do retorno condicional: o `if (credenciados)`
  // ficava entre dois useState e, ao tocar no botão, o React chamava
  // menos hooks que no render anterior e desmontava o app inteiro
  // (tela vazia, sem error boundary) — bug de 2026-12-11.
  // Categorias do guia: fechadas por padrão — abrem só ao tocar no cartão.
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});
  // Perguntas abertas: a resposta abre dentro do próprio cartão, de forma
  // suave, sem sair da lista.
  const [openQuestions, setOpenQuestions] = useState<Record<string, boolean>>(
    {},
  );
  if (credenciados) {
    return (
      <CredenciadosView
        tipo={credenciados}
        onVoltar={() => setCredenciados(null)}
      />
    );
  }

  const q = normalizeText(query.trim());
  const visible = q
    ? GUIDE.filter((g) => {
        const statusText =
          g.status === "em_vigor"
            ? "em vigor vigente valendo"
            : g.status === "parcial"
              ? "em vigor parcial parcialmente revogado"
              : g.status === "revogado"
                ? "revogado revogada caiu não vale"
                : "";
        return normalizeText(
          `${g.question} ${g.keywords} ${g.category} ${statusText}`,
        ).includes(q);
      })
    : GUIDE;

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Guia do instrutor
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        Consulte normas, provas, balística, prazos e histórias das armas — o
        guia rápido do instrutor de tiro.
      </p>
      <div className="relative mt-5">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--dim)]"
        />
        <label htmlFor="guide-search" className="sr-only">
          Buscar no guia por palavra-chave ou tema
        </label>
        <input
          id="guide-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por palavra-chave ou tema…"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-4 pl-12 pr-12 text-base shadow-sm outline-none transition-shadow placeholder:text-[var(--dim)] focus:ring-2 focus:ring-[var(--brand-orange)]/60"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dim)] transition-colors hover:bg-[var(--bg)] hover:text-[var(--text)]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        )}
      </div>

      <CredenciadosBotoes onAbrir={setCredenciados} />

      {q && (
        <p className="mt-3 text-sm text-[var(--dim)]" role="status">
          {visible.length === 0
            ? "Nenhum resultado para essa busca."
            : `${visible.length} ${visible.length === 1 ? "pergunta encontrada" : "perguntas encontradas"} — toque numa pergunta para abrir a resposta.`}
        </p>
      )}

      {visible.length === 0 && (
        <div className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center">
          <Search
            aria-hidden="true"
            className="mx-auto h-8 w-8 text-[var(--dim)]"
          />
          <p className="mt-3 text-base font-semibold leading-relaxed">
            Nenhuma pergunta do guia bate com essa busca.
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Tente outra palavra-chave — ex.: “porte”, “registro”, “longa”,
            “habitualidade”, “balística”.
          </p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-4 min-h-12 w-full rounded-2xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
          >
            Limpar busca e ver tudo
          </button>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        {GUIDE_CATEGORIES.map((cat) => {
          const items = visible.filter((g) => g.category === cat);
          if (items.length === 0) return null;
          const meta = GUIDE_CATEGORY_META[cat] ?? {
            Icon: BookOpen,
            tile: "bg-[var(--bg)] text-[var(--text)]",
          };
          const CatIcon = meta.Icon;
          // Com busca ativa, a categoria já abre mostrando os resultados;
          // sem busca, abre só ao tocar no cartão.
          const isOpen = q.length > 0 ? true : !!openCats[cat];
          const panelId = `guia-cat-${cat.replace(/[^a-z0-9]+/gi, "-")}`;
          return (
            <section
              key={cat}
              className="tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenCats((prev) => ({ ...prev, [cat]: !prev[cat] }))
                }
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex min-h-[88px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${meta.tile}`}
                >
                  <CatIcon className="h-7 w-7" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
                    {cat}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
                    isOpen ? "rotate-180" : ""
                  }`}
                >
                  <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
                </span>
              </button>

              <div
                id={panelId}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="flex flex-col gap-3 border-t border-[var(--border)] bg-[var(--bg)]/45 px-3.5 py-4 sm:px-4">
                    {items.map((g) => {
                      const isQOpen = !!openQuestions[g.id];
                      const qPanelId = `guia-pergunta-${g.id}`;
                      return (
                        <article
                          key={g.id}
                          className={`tf-card-sm overflow-hidden rounded-[20px] border bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)] ${
                            g.status === "em_vigor"
                              ? "border-emerald-600/40"
                              : "border-[var(--border)]"
                          } ${g.status === "revogado" ? "opacity-80" : ""}`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenQuestions((prev) => ({
                                ...prev,
                                [g.id]: !prev[g.id],
                              }))
                            }
                            aria-expanded={isQOpen}
                            aria-controls={qPanelId}
                            className="flex min-h-[84px] w-full items-start gap-3 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-base font-semibold leading-relaxed">
                                {g.question}
                              </span>
                              <span className="mt-2.5 flex flex-wrap items-center gap-2">
                                {g.status && (
                                  <StatusBadge status={g.status} />
                                )}
                                <span className="text-xs font-normal leading-relaxed text-[var(--dim)]">
                                  {g.source}
                                </span>
                              </span>
                            </span>
                            <span
                              aria-hidden="true"
                              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
                                isQOpen ? "rotate-180" : ""
                              }`}
                            >
                              <ChevronDown
                                className="h-5 w-5"
                                strokeWidth={2.25}
                              />
                            </span>
                          </button>
                          <div
                            id={qPanelId}
                            className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                              isQOpen
                                ? "grid-rows-[1fr] opacity-100"
                                : "grid-rows-[0fr] opacity-0"
                            }`}
                          >
                            <div className="min-h-0 overflow-hidden">
                              <div className="border-t border-[var(--border)] px-5 py-5">
                                {g.status && (
                                  <div className="[&>div]:mt-0">
                                    <StatusBanner status={g.status} />
                                  </div>
                                )}
                                {g.destaques && g.destaques.length > 0 && (
                                  <div className="mt-4 rounded-2xl border-2 border-[var(--brand-orange)] bg-[var(--brand-orange)]/10 px-4 py-3">
                                    <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-extrabold">
                                      <CalendarClock
                                        aria-hidden="true"
                                        className="h-5 w-5 shrink-0"
                                        strokeWidth={2.25}
                                      />
                                      PRAZOS DESTA CIRCULAR
                                    </p>
                                    <ul className="mt-2 flex flex-col gap-2">
                                      {g.destaques.map((d) => (
                                        <li key={d.prazo} className="text-sm leading-relaxed">
                                          <strong className="font-[family-name:var(--font-display)]">
                                            {d.prazo}:
                                          </strong>{" "}
                                          {d.texto}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                <div
                                  className={
                                    g.status || g.destaques ? "mt-4" : ""
                                  }
                                >
                                  {renderRich(g.answer)}
                                </div>
                                <p className="mt-4 rounded-xl bg-[var(--bg)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--dim)]">
                                  Fonte: {g.source}. Em caso de divergência,
                                  vale o texto oficial da norma.
                                </p>
                                {g.pdfUrl && (
                                  <a
                                    href={g.pdfUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90"
                                  >
                                    <FileText
                                      aria-hidden="true"
                                      className="h-5 w-5 shrink-0"
                                      strokeWidth={2.25}
                                    />
                                    {g.pdfLabel ?? "Abrir o documento original (PDF)"}
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenQuestions((prev) => ({
                                      ...prev,
                                      [g.id]: false,
                                    }))
                                  }
                                  className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold transition-colors hover:bg-[var(--bg)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                                >
                                  Fechar resposta
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-6 rounded-[20px] bg-[var(--surface)] px-5 py-4">
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Conteúdo revisado a partir das fontes oficiais. Norma nova ou
          circular da sua região? Envie o PDF na seção Circulares, no rodapé
          desta guia — ele entra como “aguardando revisão” e só entra no guia
          depois de aprovado.
        </p>
      </div>

      <CircularesSection />
    </div>
  );
}
// ---------------------------------------------------------------------------
// Credenciamento — os editais de credenciamento de IAT abertos pelas
// Superintendências Regionais da PF no Brasil inteiro (datas e editais da
// página oficial "Credenciamentos 2026" da PF; os números de
// inscritos/credenciados e o cancelamento do MA vêm do calendário da ABIAT,
// arte no Instagram — não do resultado oficial da PF — e estão marcados
// como tal no detalhe de cada estado).
// ---------------------------------------------------------------------------
type CredenciamentoFonte = {
  url: string;
  rotulo: string;
};

type Credenciamento = {
  uf: string;
  estado: string;
  inscricoes: string;
  provas: string;
  status: "realizado" | "provas_aplicadas" | "cancelado";
  detalhe: string;
  fontes: CredenciamentoFonte[];
};

// Página-índice oficial da PF com os 7 editais de 2026.
const FONTE_PF_2026: CredenciamentoFonte = {
  url: "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026",
  rotulo: "Página oficial da PF — Credenciamentos 2026",
};
// Página do RJ na PF (Edital nº 001/2025).
const FONTE_RJ_PF: CredenciamentoFonte = {
  url: "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026/credenciamento-iat-sr-pf-rj",
  rotulo: "Página do RJ na PF — Credenciamento IAT SR/PF/RJ",
};
// Resultado final oficial da PF para o RJ (provas 17-19/03/2026):
// 184 candidatos listados, 160 presentes, 78 aptos na prova escrita e
// 68 com RESULTADO final APTO (apto nas 5 verificações).
const FONTE_RJ_RESULTADO_FINAL: CredenciamentoFonte = {
  url: "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026/credenciamento-iat-sr-pf-rj/resultado-final-credenciamento-sr-pf-rj-2026.pdf",
  rotulo: "Resultado final oficial da PF — RJ (PDF)",
};
// Card/arte da ABIAT no Instagram (post de 08/05/2026 do presidente
// Mario Viggiani Neto) com a tabela de inscritos/credenciados por estado.
const FONTE_ABIAT: CredenciamentoFonte = {
  url: "https://www.instagram.com/p/DYFNnitkb5L/",
  rotulo: "Calendário da ABIAT — arte no Instagram",
};

export const CREDENCIAMENTOS_2026: Credenciamento[] = [
  {
    uf: "SP",
    estado: "São Paulo",
    inscricoes: "10 a 28/08/2026",
    provas: "1º, 2 e 3/12/2026",
    status: "provas_aplicadas",
    detalhe:
      "Edital nº 001/2026 — DELEARM/DREX/SR/PF/SP. Provas aplicadas no início de dezembro; resultado em andamento.",
    fontes: [FONTE_PF_2026],
  },
  {
    uf: "CE",
    estado: "Ceará",
    inscricoes: "04 a 15/05/2026",
    provas: "23, 24 e 25/06/2026",
    status: "realizado",
    detalhe: "Edital nº 01/2026 — DELEARM/DREX/SR/PF/CE.",
    fontes: [FONTE_PF_2026],
  },
  {
    uf: "BA",
    estado: "Bahia",
    inscricoes: "06 a 15/04/2026",
    provas: "19, 20 e 21/05/2026",
    status: "realizado",
    detalhe:
      "Edital nº 01/2026 — DELEARM/DREX/SR/PF/BA. 145 inscritos, segundo o calendário da ABIAT — número da arte da ABIAT no Instagram, não do resultado oficial da PF.",
    fontes: [FONTE_PF_2026, FONTE_ABIAT],
  },
  {
    uf: "MA",
    estado: "Maranhão",
    inscricoes: "01 a 15/04/2026",
    provas: "12, 13 e 14/05/2026 (previstas)",
    status: "cancelado",
    detalhe:
      "Provas canceladas por determinação da CGARM, segundo o calendário da ABIAT (associação dos instrutores credenciados) — informação da ABIAT, não da PF.",
    fontes: [FONTE_PF_2026, FONTE_ABIAT],
  },
  {
    uf: "PB",
    estado: "Paraíba",
    inscricoes: "26/01 a 01/03/2026",
    provas: "14, 15 e 16/04/2026",
    status: "realizado",
    detalhe:
      "18 inscritos e 8 credenciados, segundo o calendário da ABIAT — números da ABIAT, não do resultado oficial da PF.",
    fontes: [FONTE_PF_2026, FONTE_ABIAT],
  },
  {
    uf: "PI",
    estado: "Piauí",
    inscricoes: "23 a 27/02/2026",
    provas: "24, 25 e 26/03/2026",
    status: "realizado",
    detalhe:
      "14 inscritos e 10 credenciados, segundo o calendário da ABIAT — números da ABIAT, não do resultado oficial da PF.",
    fontes: [FONTE_PF_2026, FONTE_ABIAT],
  },
  {
    uf: "RJ",
    estado: "Rio de Janeiro",
    inscricoes: "01/12/2025 a 30/01/2026",
    provas: "17, 18 e 19/03/2026",
    status: "realizado",
    detalhe:
      "164 inscritos e 58 credenciados, segundo o calendário da ABIAT — número parcial, anterior ao resultado final. No resultado final oficial da PF (18/03/2026), foram 184 candidatos listados e 68 aptos em todas as provas. Os 68 são os novos credenciados deste edital; o total de 89 IATs no RJ na lista de credenciados soma também quem já era credenciado de editais anteriores e segue com a portaria válida.",
    fontes: [FONTE_RJ_PF, FONTE_RJ_RESULTADO_FINAL, FONTE_ABIAT],
  },
];

const CRED_STATUS: Record<
  Credenciamento["status"],
  { label: string; cls: string }
> = {
  realizado: {
    label: "REALIZADO",
    cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  },
  provas_aplicadas: {
    label: "PROVAS APLICADAS",
    cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  },
  cancelado: {
    label: "CANCELADO",
    cls: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
  },
};

export function CredenciamentoView({
  ufAbertaInicial = null,
}: { ufAbertaInicial?: string | null } = {}) {
  // Cartão de estado aberto: o detalhe abre dentro do próprio cartão, de
  // forma suave, igual às categorias da Guia.
  const [openUf, setOpenUf] = useState<string | null>(ufAbertaInicial);
  // Blocos de texto (próximas datas e como são as provas) abertos.
  const [openInfo, setOpenInfo] = useState<Record<string, boolean>>({});

  function toggleInfo(key: string) {
    setOpenInfo((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Credenciamento de IAT
      </h2>
      <h3 className="mt-5 font-[family-name:var(--font-display)] text-lg font-extrabold">
        Últimos credenciamentos — 2026, Brasil inteiro
      </h3>
      {/* Pedido do Felipe, 2026-12-11: apagar o texto introdutório e
          refazer a cor dos botões para combinar com a página — nada de
          azul acinzentado (#54749a). Mesmo padrão dos outros cartões da
          Secretaria: cartão branco, borda e sombra, com a sigla da UF no
          círculo laranja dourado; o estado aberto ganha anel laranja.
          O cartão mostra SÓ a sigla — título, datas e status só aparecem
          quando clica e abre o detalhe, no painel claro abaixo da grade.
          Os 4 últimos (MA, PB, PI, RJ) cabem todos na segunda linha —
          primeira fileira com 3, segunda com 4. */}
      {(() => {
        const botaoEstado = (c: (typeof CREDENCIAMENTOS_2026)[number]) => {
          const isOpen = openUf === c.uf;
          return (
            <button
              key={c.uf}
              type="button"
              onClick={() => setOpenUf(isOpen ? null : c.uf)}
              aria-expanded={isOpen}
              aria-controls={`cred-estado-${c.uf}`}
              aria-label={c.estado}
              className={`flex min-h-[72px] flex-col items-center justify-center rounded-[18px] border px-2 py-2.5 text-center shadow-sm transition-colors ${
                isOpen
                  ? "border-[var(--brand-orange)] bg-[var(--surface)] text-[#0b2239] ring-2 ring-[var(--brand-orange)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[#0b2239] hover:bg-[var(--bg)]"
              }`}
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--brand-orange)] font-[family-name:var(--font-display)] text-sm font-extrabold text-[#0b2239]"
              >
                {c.uf}
              </span>
            </button>
          );
        };
        return (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {CREDENCIAMENTOS_2026.slice(0, 3).map(botaoEstado)}
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2.5">
              {CREDENCIAMENTOS_2026.slice(3).map(botaoEstado)}
            </div>
          </>
        );
      })()}
      {(() => {
        const c = CREDENCIAMENTOS_2026.find((x) => x.uf === openUf);
        if (!c) return null;
        const st = CRED_STATUS[c.status];
        return (
          <div
            id={`cred-estado-${c.uf}`}
            className="mt-4 overflow-hidden rounded-[24px] border border-[var(--border)] bg-[#eef2f5] px-5 py-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
          >
            <p className="font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug text-[#0b2239]">
              {c.estado} — SR/PF/{c.uf}
            </p>
            <p className="mt-2 text-[15px] leading-relaxed">
              <strong>Inscrições:</strong> {c.inscricoes}
            </p>
            <p className="mt-1 text-[15px] leading-relaxed">
              <strong>Provas:</strong> {c.provas}
            </p>
            <p className="mt-2.5">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${st.cls}`}
              >
                {st.label}
              </span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#33475c]">
              {c.detalhe}
            </p>
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#33475c]">
                Fontes
              </p>
              <ul className="mt-1 space-y-1.5">
                {c.fontes.map((f) => (
                  <li
                    key={f.url}
                    className="text-sm leading-relaxed text-[#33475c]"
                  >
                    {f.rotulo}{" "}
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[#0b2239] underline underline-offset-2"
                    >
                      Ver fonte ↗
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setOpenUf(null)}
              className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-[#0b2239] shadow-sm outline-none transition-shadow hover:bg-[var(--bg)] focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Fechar
            </button>
          </div>
        );
      })()}
      <p className="mt-3 text-sm text-[var(--dim)]">
        Em 2026, sete superintendências publicaram edital: RJ, PB, PI, MA,
        BA, CE e SP. Para os demais estados, <strong>não há previsão
        oficial publicada</strong> — a lista oficial é a página de editais
        de credenciamento da PF, no botão ao final desta guia.
      </p>

      <section className="mt-6 tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]">
        <button
          type="button"
          onClick={() => toggleInfo("datas")}
          aria-expanded={!!openInfo.datas}
          aria-controls="cred-info-datas"
          className="flex min-h-[104px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
        >
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200"
          >
            <CalendarClock className="h-7 w-7" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
              Possíveis próximas datas
            </span>
            <span className="mt-1 block text-sm leading-snug text-[var(--dim)]">
              A regra semestral da IN 111 e a expectativa para o RJ em 2027
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
              openInfo.datas ? "rotate-180" : ""
            }`}
          >
            <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
          </span>
        </button>
        <div
          id="cred-info-datas"
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
            openInfo.datas
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="border-t border-[var(--border)] bg-[var(--bg)]/45 px-5 py-5 text-[15px] leading-relaxed">
        <p>
          <strong>Regra geral (IN 111/2017, art. 5º):</strong> a norma prevê
          processo seletivo <strong>semestral, em maio e outubro</strong> —
          mas, na prática, cada Superintendência publica o próprio edital em
          calendário específico, e as datas se espalham pelo ano, como
          mostra a lista de 2026.
        </p>
        <p className="mt-3">
          <strong>Rio de Janeiro — 2027:</strong> a expectativa no meio dos
          instrutores é de provas entre <strong>21 e 25 de junho de
          2027</strong>, com edital esperado para o começo de 2027.{" "}
          <strong>Ainda não há edital oficial publicado</strong> — trate
          como previsão, não como data confirmada, e confira a página
          oficial da PF.
        </p>
        <p className="mt-3">
          <strong>Demais estados:</strong> sem previsão oficial. Quem quer
          se credenciar deve acompanhar a página de editais da PF e a
          DELEARM do seu estado.
        </p>
              <button
                type="button"
                onClick={() => toggleInfo("datas")}
                className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold transition-colors hover:bg-[var(--bg)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-4 tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]">
        <button
          type="button"
          onClick={() => toggleInfo("provas")}
          aria-expanded={!!openInfo.provas}
          aria-controls="cred-info-provas"
          className="flex min-h-[104px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
        >
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
          >
            <ClipboardList className="h-7 w-7" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
              Como são as provas do credenciamento
            </span>
            <span className="mt-1 block text-sm leading-snug text-[var(--dim)]">
              As duas etapas e as quatro verificações aplicadas pela CONAT
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
              openInfo.provas ? "rotate-180" : ""
            }`}
          >
            <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
          </span>
        </button>
        <div
          id="cred-info-provas"
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
            openInfo.provas
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="border-t border-[var(--border)] bg-[var(--bg)]/45 px-5 py-5 text-[15px] leading-relaxed">
        <p>
          O processo tem <strong>duas etapas</strong>: inscrição, análise de
          documentos, investigação social e homologação; depois, as{" "}
          <strong>quatro verificações</strong> aplicadas pela CONAT (Comissão
          Nacional de Credenciamento de IAT):
        </p>
        <ul className="mt-2 list-disc pl-5">
          <li>
            <strong>Escrita:</strong> até 100 questões, com desconto de 1
            acerto a cada 4 erros (questão em branco não penaliza)
          </li>
          <li>
            <strong>Prática de tiro:</strong> 40 disparos a 7 m — 16 de
            revólver (8 séries de 2, até 3 s por série) e 24 de pistola
            (6 séries de 4, até 6 s por série); corte de 56/80 no revólver
            e 72/120 na pistola
          </li>
          <li>
            <strong>Oral e de comandos:</strong> inclui questão sorteada
            sobre a sequência de comandos da linha de tiro
          </li>
          <li>
            <strong>Desmontagem e montagem:</strong> revólver, pistola e
            espingarda calibre 12, dentro do tempo do edital
          </li>
        </ul>
        <p className="mt-2">
          Antes das provas, o candidato precisa do{" "}
          <strong>curso de formação de IAT</strong> em empresa cadastrada,
          com a grade mínima do art. 19, IV, da IN 111/2017 (carga mínima de
          80 horas-aula). O formato acima é o dos editais recentes —{" "}
          <strong>o edital da sua Superintendência é o que vale</strong>.
        </p>
              <button
                type="button"
                onClick={() => toggleInfo("provas")}
                className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold transition-colors hover:bg-[var(--bg)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </section>

      <a
        href="https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026"
        target="_blank"
        rel="noreferrer"
        className="mt-6 block min-h-12 rounded-2xl bg-[var(--accent)] px-4 py-4 text-center font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
      >
        Página oficial da PF — editais de credenciamento 2026
      </a>
      <p className="mt-3 text-sm text-[var(--dim)]">
        Fontes: página oficial “Credenciamentos 2026” da Polícia Federal
        (atualizada em 07/08/2026) e calendário 2026 da ABIAT para
        inscritos, credenciados e o cancelamento do Maranhão.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plano de estudos para o credenciamento de IAT — o caminho completo
// (requisitos, as quatro verificações da CONAT, conteúdo programático da
// prova escrita, plano de 8 semanas, materiais oficiais) e um checklist de
// progresso marcável, salvo neste aparelho (localStorage
// "iat-estudos-progresso": semanas concluídas + marcos do checklist).
// Conteúdo conferido: IN 111/2017 (arts. 5º, 6º e 19, IV e Anexo I),
// editais recentes de credenciamento (referência: Edital RJ nº 001/2025) e
// a Síntese de Temas para Avaliação de Capacidade Técnica (CONAT/PF,
// 30/12/2020), o roteiro oficial de temas da prova escrita.
// ---------------------------------------------------------------------------
const ESTUDOS_SEMANAS: { titulo: string; foco: string }[] = [
  {
    titulo: "Semana 1 — A norma do credenciamento",
    foco: "Leia a IN 111/2017 inteira, com atenção aos arts. 5º (processo seletivo), 6º (documentos) e 19, IV (curso de formação) e ao Anexo I. Leia também o edital da sua Superintendência do começo ao fim e anote datas, documentos e tempos de prova.",
  },
  {
    titulo: "Semana 2 — Legislação de armas",
    foco: "Lei 10.826/2003 (Estatuto do Desarmamento) e Decreto 11.615/2023, que hoje regula a lei; do Decreto 9.847/2019, estude o que restou em vigor. Feche a semana com a Portaria Conjunta C Ex/DG-PF nº 2/2023 (calibres permitidos e restritos).",
  },
  {
    titulo: "Semana 3 — Armas, peças e munições",
    foco: "Síntese de Temas, parte de armamento: nomenclatura e funcionamento de revólver, pistola e espingarda, tipos de ação, classificação das armas, munições e calibres (como se mede calibre, inclusive o gauge da espingarda).",
  },
  {
    titulo: "Semana 4 — Balística",
    foco: "Balística interna, externa e terminal: trajetória, velocidade e energia, coeficiente balístico, recuo, passo de raia e estabilização, tipos de projétil, agrupamento e MOA. A categoria Balística da guia Guia traz as perguntas e respostas desses temas.",
  },
  {
    titulo: "Semana 5 — As provas do laudo e os comandos",
    foco: "Anexo I da IN 111: os roteiros das provas que o IAT aplica (itens 2.1.1 a 2.2.3), regras de segurança e a sequência de comandos da linha de tiro — decore os comandos treinando em voz alta, porque eles caem na verificação oral.",
  },
  {
    titulo: "Semana 6 — Treino prático nos moldes da prova",
    foco: "Tiro a 7 m nos moldes da verificação da CONAT: revólver em 8 séries de 2 disparos (até 3 s por série) e pistola em 6 séries de 4 (até 6 s por série), mirando acima dos cortes (56/80 e 72/120). Desmontagem e montagem de revólver, pistola e espingarda 12, cronometradas.",
  },
  {
    titulo: "Semana 7 — Simulados da prova escrita",
    foco: "Blocos de questões no estilo da prova — alternativas de A a E, longas e parecidas, e itens afirmativos de I a V — com tempo contado e a conta do desconto (1 acerto a menos a cada 4 erros). Revise cada erro na fonte oficial, não de memória.",
  },
  {
    titulo: "Semana 8 — Reta final",
    foco: "Um simulado completo cronometrado, revisão dos temas em que você mais errou, repetição do treino prático e da desmontagem/montagem, e conferência dos documentos e da logística do dia (local, horário, o que levar).",
  },
];

const ESTUDOS_CHECKLIST: { key: string; label: string }[] = [
  { key: "in111", label: "Li a IN 111/2017 inteira" },
  { key: "edital", label: "Li o edital da minha Superintendência" },
  {
    key: "curso",
    label: "Concluí (ou estou matriculado) no curso de formação de IAT",
  },
  { key: "documentos", label: "Separei os documentos do art. 6º da IN 111" },
  { key: "inscricao", label: "Fiz a inscrição no edital" },
  { key: "sintese", label: "Estudei a Síntese de Temas da CONAT completa" },
  {
    key: "simulados",
    label: "Fiz pelo menos 3 simulados completos da prova escrita",
  },
  {
    key: "tiro",
    label: "Treinei o tiro prático nos moldes da verificação (revólver e pistola a 7 m)",
  },
  {
    key: "desmontagem",
    label: "Treinei desmontagem e montagem das três armas, cronometrado",
  },
  {
    key: "comandos",
    label: "Treinei a sequência de comandos da linha de tiro em voz alta",
  },
  { key: "erros", label: "Revisei os erros dos simulados nas fontes oficiais" },
];

function EstudosCard({
  id,
  icon: Icon,
  tile,
  title,
  desc,
  open,
  onToggle,
  children,
}: {
  id: string;
  icon: LucideIcon;
  tile: string;
  title: string;
  desc: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className="tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex min-h-[104px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
      >
        <span
          aria-hidden="true"
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tile}`}
        >
          <Icon className="h-7 w-7" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
            {title}
          </span>
          <span className="mt-1 block text-sm leading-snug text-[var(--dim)]">
            {desc}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
        >
          <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
        </span>
      </button>
      <div
        id={id}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-[var(--border)] bg-[var(--bg)]/45 px-5 py-5">
            {children}
            <button
              type="button"
              onClick={onToggle}
              className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold transition-colors hover:bg-[var(--bg)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function EstudosView() {
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem("iat-estudos-progresso");
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem("iat-estudos-progresso", JSON.stringify(progress));
  }, [progress]);

  function toggle(key: string) {
    setProgress((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const totalItens = ESTUDOS_SEMANAS.length + ESTUDOS_CHECKLIST.length;
  const feitos =
    ESTUDOS_SEMANAS.filter((_, i) => progress[`semana-${i + 1}`]).length +
    ESTUDOS_CHECKLIST.filter((c) => progress[c.key]).length;

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Plano de estudos — credenciamento de IAT
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
        Estude para o credenciamento de IAT: requisitos, o que cai na prova e
        um plano de 8 semanas com checklist.
      </p>
      <p className="mt-3 text-sm font-semibold" role="status">
        Progresso: {feitos} de {totalItens} itens marcados
      </p>

      <div className="mt-4 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        <EstudosCard
          id="estudos-caminho"
          icon={Map}
          tile="bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200"
          title="O caminho completo"
          desc="Os requisitos e as etapas, da inscrição ao credenciamento"
          open={openCard === "caminho"}
          onToggle={() =>
            setOpenCard(openCard === "caminho" ? null : "caminho")
          }
        >
          <ol className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <li>
              <strong>1. Edital da sua Superintendência.</strong> A
              inscrição é só no estado onde você reside e vai atuar, e o
              credenciamento é <strong>gratuito</strong>. A IN 111/2017
              (art. 5º) prevê processo seletivo semestral, em maio e
              outubro, mas cada Superintendência publica o próprio edital
              em calendário específico — as datas ficam na guia{" "}
              <strong>Cred.</strong>
            </li>
            <li>
              <strong>2. Curso de formação de IAT.</strong> Antes das
              provas, é preciso concluir o curso de formação em empresa
              cadastrada, com a grade mínima do art. 19, IV, da IN
              111/2017 — carga mínima de <strong>80 horas-aula</strong>.
            </li>
            <li>
              <strong>3. Documentos (art. 6º da IN 111/2017).</strong>{" "}
              Reúna a documentação exigida no art. 6º e no edital da sua
              Superintendência e entregue dentro do prazo de inscrição.
            </li>
            <li>
              <strong>4. Análise, investigação social e homologação.</strong>{" "}
              A Polícia Federal confere os documentos e a idoneidade do
              candidato antes de liberá-lo para as verificações.
            </li>
            <li>
              <strong>5. As quatro verificações da CONAT.</strong> Escrita,
              prática de tiro, oral e de comandos e desmontagem/montagem —
              detalhadas no cartão abaixo.
            </li>
            <li>
              <strong>6. Credenciamento.</strong> Aprovado, o credenciamento
              vale por <strong>4 anos</strong>. A renovação pede os
              documentos do art. 6º com pelo menos{" "}
              <strong>60 dias de antecedência</strong> do vencimento.
            </li>
          </ol>
        </EstudosCard>

        <EstudosCard
          id="estudos-verificacoes"
          icon={ClipboardList}
          tile="bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
          title="As quatro verificações da CONAT"
          desc="Escrita, tiro prático, oral e comandos e desmontagem/montagem"
          open={openCard === "verificacoes"}
          onToggle={() =>
            setOpenCard(openCard === "verificacoes" ? null : "verificacoes")
          }
        >
          <ul className="flex flex-col gap-4 text-[15px] leading-relaxed">
            <li>
              <span className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold">
                <PenLine className="h-5 w-5 shrink-0" strokeWidth={2} />
                1. Prova escrita
              </span>
              <span className="mt-1 block">
                Até <strong>100 questões</strong> objetivas, com
                alternativas de A a E. Nos editais recentes (referência: o
                edital do RJ), são <strong>120 minutos</strong> e mínimo de{" "}
                <strong>70% de aproveitamento</strong>; cada{" "}
                <strong>4 erros descontam 1 acerto</strong> e questão em
                branco não penaliza. O estilo conhecido da prova:
                alternativas longas e muito parecidas, com itens afirmativos
                de I a V — a resposta vem no formato “é correto afirmar que
                I, III e V…”. Leia cada item com calma.
              </span>
            </li>
            <li>
              <span className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold">
                <Crosshair className="h-5 w-5 shrink-0" strokeWidth={2} />
                2. Prática de tiro
              </span>
              <span className="mt-1 block">
                <strong>40 disparos a 7 m</strong>: 16 de revólver (8 séries
                de 2, até 3 s por série), com corte de{" "}
                <strong>56 de 80 pontos</strong>, e 24 de pistola (6 séries
                de 4, até 6 s por série), com corte de{" "}
                <strong>72 de 120 pontos</strong>.
              </span>
            </li>
            <li>
              <span className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold">
                <MessagesSquare className="h-5 w-5 shrink-0" strokeWidth={2} />
                3. Oral e de comandos
              </span>
              <span className="mt-1 block">
                Perguntas orais sobre os temas da Síntese e uma{" "}
                <strong>questão sorteada sobre a sequência de comandos da
                linha de tiro</strong> — o candidato comanda a linha como
                faria num laudo de verdade.
              </span>
            </li>
            <li>
              <span className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold">
                <Wrench className="h-5 w-5 shrink-0" strokeWidth={2} />
                4. Desmontagem e montagem
              </span>
              <span className="mt-1 block">
                Desmontar e montar <strong>revólver, pistola e espingarda
                calibre 12</strong>, dentro do tempo definido no edital,
                com segurança e na sequência correta.
              </span>
            </li>
          </ul>
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            O formato acima é o dos editais recentes —{" "}
            <strong>o edital da sua Superintendência é o que vale</strong>{" "}
            para tempos, cortes e sequência das verificações.
          </p>
        </EstudosCard>

        <EstudosCard
          id="estudos-conteudo"
          icon={BookOpen}
          tile="bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200"
          title="Conteúdo programático da prova escrita"
          desc="Os temas da Síntese de Temas da CONAT e da IN 111"
          open={openCard === "conteudo"}
          onToggle={() =>
            setOpenCard(openCard === "conteudo" ? null : "conteudo")
          }
        >
          <p className="text-[15px] leading-relaxed">
            O roteiro oficial do que pode cair é a{" "}
            <strong>Síntese de Temas para Avaliação de Capacidade
            Técnica</strong> (CONAT/PF, 2020), organizada nos temas abaixo —
            baixe o documento completo no cartão de materiais:
          </p>
          <ul className="mt-3 list-disc pl-5 text-[15px] leading-relaxed">
            <li>
              <strong>Legislação de armas:</strong> Lei 10.826/2003, Decreto
              11.615/2023, o que restou em vigor do Decreto 9.847/2019 e a
              Portaria Conjunta C Ex/DG-PF nº 2/2023 (calibres)
            </li>
            <li>
              <strong>IN 111/2017 e o credenciamento:</strong> regras do
              laudo, documentos, prazos e o Anexo I com os roteiros das
              provas
            </li>
            <li>
              <strong>IN 311/2025:</strong> CAC, tiro desportivo e
              habitualidade
            </li>
            <li>
              <strong>Armamento:</strong> nomenclatura, peças, mecanismos,
              tipos de ação e classificação das armas de fogo
            </li>
            <li>
              <strong>Munições e calibres:</strong> componentes do cartucho
              e como se mede o calibre
            </li>
            <li>
              <strong>Balística:</strong> interna, externa e terminal
            </li>
            <li>
              <strong>Segurança:</strong> regras de segurança no manuseio e
              no estande e conduta na linha de tiro
            </li>
            <li>
              <strong>Técnica e instrução de tiro:</strong> fundamentos,
              posições e a sequência de comandos
            </li>
            <li>
              <strong>Manutenção:</strong> limpeza, conservação,
              desmontagem e montagem
            </li>
          </ul>
        </EstudosCard>

        <EstudosCard
          id="estudos-semanas"
          icon={CalendarClock}
          tile="bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-200"
          title="Plano de 8 semanas"
          desc="O que estudar em cada semana — marque as semanas concluídas"
          open={openCard === "semanas"}
          onToggle={() =>
            setOpenCard(openCard === "semanas" ? null : "semanas")
          }
        >
          <p className="text-[15px] leading-relaxed">
            Um ritmo sugerido de preparação. Se o seu edital sair com menos
            tempo, comprima as semanas mantendo a ordem: primeiro a norma e
            a legislação, depois a teoria, por fim simulados e treino
            prático.
          </p>
          <ul className="mt-3 flex flex-col gap-3">
            {ESTUDOS_SEMANAS.map((s, i) => {
              const key = `semana-${i + 1}`;
              const done = progress[key] === true;
              return (
                <li
                  key={key}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggle(key)}
                      aria-label={`Marcar como concluída: ${s.titulo}`}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                    <span>
                      <span
                        className={`block text-sm font-bold ${done ? "line-through opacity-60" : ""}`}
                      >
                        {s.titulo}
                      </span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">
                        {s.foco}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </EstudosCard>

        <EstudosCard
          id="estudos-materiais"
          icon={GraduationCap}
          tile="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
          title="Materiais oficiais para estudar"
          desc="Os documentos da Polícia Federal que sustentam o plano"
          open={openCard === "materiais"}
          onToggle={() =>
            setOpenCard(openCard === "materiais" ? null : "materiais")
          }
        >
          <div className="flex flex-col gap-3">
            <a
              href="https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/orientacao-para-credenciamento/sintese-de-temas-para-avaliacao-de-capacidade-tecnica-30-12-2020.pdf"
              target="_blank"
              rel="noreferrer"
              className="block min-h-12 rounded-xl bg-[var(--accent)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[var(--on-accent)]"
            >
              Síntese de Temas da CONAT (PDF oficial, 111 págs.)
            </a>
            <a
              href="https://www.gov.br/pf/pt-br/assuntos/armas/cartilha-de-armamento-e-tiro.pdf/view"
              target="_blank"
              rel="noreferrer"
              className="block min-h-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Cartilha de Armamento e Tiro da PF (PDF, 27 págs.)
            </a>
            <a
              href="https://www.gov.br/pf/pt-br/assuntos/armas/normativos/legislacao"
              target="_blank"
              rel="noreferrer"
              className="block min-h-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Legislação de armas — página oficial da PF
            </a>
            <a
              href="https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026"
              target="_blank"
              rel="noreferrer"
              className="block min-h-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Editais de credenciamento — página oficial da PF
            </a>
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              Dentro da própria Secretaria Pista Quente, a guia{" "}
              <strong>Guia</strong> traz as respostas completas das provas do
              Anexo I da IN 111 e a categoria Balística ampliada — o mesmo
              conteúdo dos temas 4 e 5 do plano.
            </p>
          </div>
        </EstudosCard>
      </div>

      <section className="tf-card mt-6 overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-5 py-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]">
        <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-extrabold">
          <ListChecks className="h-6 w-6 shrink-0" strokeWidth={2} />
          Checklist de progresso
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]" role="status">
          {feitos} de {totalItens} itens marcados (semanas + marcos abaixo)
        </p>
        <ul className="mt-3 flex flex-col gap-2.5">
          {ESTUDOS_CHECKLIST.map((item) => {
            const done = progress[item.key] === true;
            return (
              <li key={item.key}>
                <label className="flex cursor-pointer items-start gap-3 text-[15px] font-medium">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggle(item.key)}
                    aria-label={`Marcar: ${item.label}`}
                    className="mt-0.5 h-5 w-5 shrink-0"
                  />
                  <span className={done ? "line-through opacity-60" : ""}>
                    {item.label}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {feitos > 0 && (
          <button
            type="button"
            onClick={() => setProgress({})}
            className="mt-4 min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold transition-colors hover:bg-[var(--bg)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          >
            Desmarcar tudo
          </button>
        )}
      </section>

      <p className="mt-3 text-sm text-[var(--dim)]">
        Fontes: IN 111/2017 (arts. 5º, 6º e 19, IV, e Anexo I), Síntese de
        Temas para Avaliação de Capacidade Técnica (CONAT/PF, 30/12/2020) e
        editais recentes de credenciamento de IAT (referência: Edital RJ nº
        001/2025). O edital da sua Superintendência é o que vale.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gerador de montagem (1080x1920, story) — dois modelos:
// "atual" (cartão branco do calendário) e "original" (o da outra página,
// faixa fina do calendário no rodapé). Nos dois, os dias de laudo marcados
// pelo instrutor ficam pintados de verde no calendário.
// ---------------------------------------------------------------------------
const DAY_LABELS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const DAY_SHORT = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
const MONTHS_PT = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function weekDates(offset: number): Date[] {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (monday.getDay() + 6) % 7; // 0 = segunda
  monday.setDate(monday.getDate() - dow + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  start: number,
  weight: number,
  family = "Archivo, Arial, sans-serif",
): number {
  let size = start;
  while (size > 20) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

// Resumo dos dias marcados: "", "QUI", "QUI E SEX", "SEG, QUA E SEX",
// "TODOS OS DIAS"
function daysSummary(selected: boolean[]): string {
  const idx = selected
    .map((s, i) => (s ? i : -1))
    .filter((i) => i >= 0);
  if (idx.length === 0) return "";
  if (idx.length === 7) return "TODOS OS DIAS";
  const names = idx.map((i) => DAY_SHORT[i] ?? "");
  if (names.length === 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} E ${names[names.length - 1] ?? ""}`;
}

// Desenha texto centralizado quebrando em linhas; devolve o Y da última linha.
function wrapCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lineHeight));
  return y + Math.max(0, lines.length - 1) * lineHeight;
}

type MontageModel = "atual" | "original" | "curso";

const WEEKDAYS_PT = [
  "domingo", "segunda-feira", "terça-feira", "quarta-feira",
  "quinta-feira", "sexta-feira", "sábado",
];

function MontageView({ embedded = false }: { embedded?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [model, setModel] = useState<MontageModel>("atual");
  // Modelo de laudo escolhido por último (atual ou original): guardado à
  // parte para, ao ir para a chamada de curso e voltar para a de laudo, a
  // seleção NÃO voltar sozinha para o Modelo 1.
  const [laudoModel, setLaudoModel] = useState<"atual" | "original">("atual");
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [club, setClub] = useState("Clube de Tiro 7.62");
  const [city, setCity] = useState("São Pedro da Aldeia / RJ");
  const [time, setTime] = useState("10:30");
  // Modelo de curso: nome, quem ministra, local, data, hora, armas,
  // munições e valor — a foto de fundo é a mesma foto enviada.
  const [courseName, setCourseName] = useState("");
  const [courseTeacher, setCourseTeacher] = useState("");
  const [coursePlace, setCoursePlace] = useState("");
  const [courseDate, setCourseDate] = useState("");
  const [courseTime, setCourseTime] = useState("09:00");
  const [courseWeapons, setCourseWeapons] = useState("");
  const [courseAmmo, setCourseAmmo] = useState("");
  const [coursePrice, setCoursePrice] = useState("");
  // Modelo de curso: logos do instrutor e do clube (opcionais, ao lado da
  // logo TIRO FÁCIL, nessa ordem) e cores livres da montagem — o instrutor
  // escolhe as cores que quiser, sem ficar preso ao padrão dourado/azul.
  const [instructorLogo, setInstructorLogo] = useState<HTMLImageElement | null>(null);
  const [clubLogo, setClubLogo] = useState<HTMLImageElement | null>(null);
  // Logo oficial da TIRO FÁCIL (arte da marca: alvo laranja com check),
  // carregada uma vez e desenhada dentro do selo das montagens.
  const [brandLogo, setBrandLogo] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const image = new Image();
    image.onload = () => setBrandLogo(image);
    image.src = tiroFacilLogoUrl;
  }, []);
  // Prévia com os dados do instrutor logado: quando ele já salvou o
  // cadastro na guia Minha página, o nome, o clube e a cidade da montagem
  // (e o nome de quem ministra o curso) começam preenchidos com os dados
  // salvos dele — o texto genérico e o clube padrão só aparecem quando
  // não há nada salvo. Só preenche campo ainda no valor inicial: o que o
  // instrutor já digitou nesta tela nunca é sobrescrito.
  const myPageQuery = useQuery({
    queryKey: ["my-page"],
    queryFn: () => api.getMyPage({}),
  });
  const profileFilledRef = useRef(false);
  useEffect(() => {
    const saved = myPageQuery.data?.page;
    if (!saved || profileFilledRef.current) return;
    profileFilledRef.current = true;
    if (saved.nome.trim()) {
      setName((prev) => (prev.trim() ? prev : saved.nome));
      setCourseTeacher((prev) => (prev.trim() ? prev : saved.nome));
    }
    const clubeSalvo = saved.clubes.find((c: string) => c.trim());
    if (clubeSalvo) {
      setClub((prev) => (prev === "Clube de Tiro 7.62" ? clubeSalvo : prev));
    }
    if (saved.cidade.trim()) {
      setCity((prev) =>
        prev === "São Pedro da Aldeia / RJ"
          ? saved.uf.trim()
            ? `${saved.cidade} / ${saved.uf}`
            : saved.cidade
          : prev,
      );
    }
  }, [myPageQuery.data]);
  const [courseAccent, setCourseAccent] = useState("#c9a86a");
  const [coursePriceColor, setCoursePriceColor] = useState("#f59e0b");
  const [courseBgColor, setCourseBgColor] = useState("#0a1931");
  const [weekOffset, setWeekOffset] = useState(0);
  // Dias de laudo (0 = segunda … 6 = domingo); padrão qui/sex, como hoje.
  const [selectedDays, setSelectedDays] = useState<boolean[]>([
    false, false, false, true, true, false, false,
  ]);
  const [fontsReady, setFontsReady] = useState(false);
  // Download da montagem: a imagem gerada fica guardada como URL de blob
  // VIVA (nunca revogada na hora do clique) e aparece como link real +
  // prévia abaixo do botão — no celular, o clique programado em link
  // solto é ignorado/cancelado por vários navegadores e webviews.
  const [exported, setExported] = useState<{ url: string; filename: string } | null>(null);
  const [exportError, setExportError] = useState("");
  const exportedUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    document.fonts?.ready
      .then(() => {
        if (alive) setFontsReady(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    void fontsReady;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = 1080;
    const H = 1920;
    const dates = weekDates(weekOffset);
    const daysTxt = daysSummary(selectedDays);

    function drawPhotoCover(ctx: CanvasRenderingContext2D) {
      if (!img) return;
      const scale = Math.max(W / img.width, H / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    }

    // -----------------------------------------------------------------
    // MODELO ATUAL — selo à esquerda, cartão branco do calendário
    // -----------------------------------------------------------------
    function drawAtual(ctx: CanvasRenderingContext2D) {
      ctx.fillStyle = "#0b2239";
      ctx.fillRect(0, 0, W, H);
      drawPhotoCover(ctx);
      // Degradê sutil no rodapé
      const grad = ctx.createLinearGradient(0, 1000, 0, H);
      grad.addColorStop(0, "rgba(3,17,30,0)");
      grad.addColorStop(1, "rgba(3,17,30,0.9)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 1000, W, H - 1000);

      // Selo TIRO FÁCIL — dentro da área segura do story (abaixo da barra do Instagram)
      const sealY = 250;
      ctx.font = "800 54px Archivo, Arial, sans-serif";
      const sealText = "TIRO FÁCIL";
      const sealW = ctx.measureText(sealText).width + 150;
      ctx.fillStyle = "#0b2239";
      ctx.beginPath();
      ctx.roundRect(54, sealY, sealW, 104, 52);
      ctx.fill();
      // Logo oficial da TIRO FÁCIL (alvo laranja da marca)
      if (brandLogo) {
        ctx.drawImage(brandLogo, 54 + 20, sealY + 16, 72, 72);
      } else {
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(54 + 54, sealY + 52, 33, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(54 + 54, sealY + 52, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.arc(54 + 54, sealY + 52, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(sealText, 54 + 108, sealY + 55);

      // Cartão do calendário — dias marcados pintados de verde
      const cardX = 54;
      const cardW = W - 108;
      const cardY = 1150;
      const cardH = 258;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 36);
      ctx.fill();
      const timeTxt = time.trim();
      const title = `LAUDOS NESTA SEMANA${daysTxt ? ` • ${daysTxt}` : ""}${timeTxt ? ` • ${timeTxt}` : ""}`;
      const titleSize = fitFont(ctx, title, cardW - 72, 46, 800);
      ctx.font = `800 ${titleSize}px Archivo, Arial, sans-serif`;
      ctx.fillStyle = "#0b2239";
      ctx.textAlign = "center";
      ctx.fillText(title, W / 2, cardY + 52);
      const colW = cardW / 7;
      dates.forEach((d, i) => {
        const cx = cardX + colW * i + colW / 2;
        ctx.font = "600 30px Archivo, Arial, sans-serif";
        ctx.fillStyle = "#5b7186";
        ctx.fillText(DAY_LABELS[i] ?? "", cx, cardY + 118);
        const isLaudo = selectedDays[i] === true;
        ctx.fillStyle = isLaudo ? "#16a34a" : "#dbe3ea";
        ctx.beginPath();
        ctx.arc(cx, cardY + 182, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "800 42px Archivo, Arial, sans-serif";
        ctx.fillStyle = isLaudo ? "#ffffff" : "#0b2239";
        ctx.fillText(String(d.getDate()).padStart(2, "0"), cx, cardY + 184);
      });
      ctx.textAlign = "left";

      // Textos do rodapé
      let y = cardY + cardH + 92;
      const headline = "AGENDE SEU LAUDO DE TIRO";
      const headSize = fitFont(ctx, headline, W - 108, 68, 800);
      ctx.font = `800 ${headSize}px Archivo, Arial, sans-serif`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(headline, 54, y);
      y += 76;
      const displayName = (name.trim() || "SEU NOME").toUpperCase();
      const nameSize = fitFont(ctx, `IAT ${displayName}`, W - 108, 62, 800);
      ctx.font = `800 ${nameSize}px Archivo, Arial, sans-serif`;
      ctx.fillStyle = "#f59e0b";
      ctx.fillText(`IAT ${displayName}`, 54, y);
      y += 58;
      ctx.font = "600 38px Archivo, Arial, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("Credenciado na Polícia Federal", 54, y);
      y += 54;
      ctx.font = "600 36px Archivo, Arial, sans-serif";
      ctx.fillStyle = "#dbe7f2";
      ctx.fillText(club.trim() || "Seu clube de tiro", 54, y);
      if (phone.trim()) {
        y += 54;
        ctx.font = "700 40px Archivo, Arial, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`WhatsApp: ${phone.trim()}`, 54, y);
      }
    }

    // -----------------------------------------------------------------
    // MODELO ORIGINAL — o da outra página: selo central com borda dourada,
    // textos centralizados e faixa fina do calendário no rodapé
    // -----------------------------------------------------------------
    function drawOriginal(ctx: CanvasRenderingContext2D) {
      if (img) {
        drawPhotoCover(ctx);
      } else {
        const g0 = ctx.createLinearGradient(0, 0, 0, H);
        g0.addColorStop(0, "#0a1931");
        g0.addColorStop(1, "#13294b");
        ctx.fillStyle = g0;
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.font = "600 40px Barlow, Arial, sans-serif";
        ctx.fillText("Envie sua foto para ela ocupar", W / 2, 900);
        ctx.fillText("a tela cheia do story", W / 2, 952);
      }
      // Degradês sutis para o texto respirar sobre a foto
      const gt = ctx.createLinearGradient(0, 0, 0, 600);
      gt.addColorStop(0, "rgba(7,15,29,.58)");
      gt.addColorStop(1, "rgba(7,15,29,0)");
      ctx.fillStyle = gt;
      ctx.fillRect(0, 0, W, 600);
      const gb = ctx.createLinearGradient(0, 900, 0, H);
      gb.addColorStop(0, "rgba(7,15,29,0)");
      gb.addColorStop(0.45, "rgba(7,15,29,.45)");
      gb.addColorStop(1, "rgba(7,15,29,.88)");
      ctx.fillStyle = gb;
      ctx.fillRect(0, 900, W, H - 900);

      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      // Selo TIRO FÁCIL centralizado, dentro da área segura do story —
      // com a logo oficial da marca (alvo laranja) ao lado do nome
      const sw = brandLogo ? 436 : 356;
      const sx = (W - sw) / 2;
      const sy = 262;
      const sh = 70;
      ctx.fillStyle = "rgba(10,25,49,.85)";
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 35);
      ctx.fill();
      ctx.strokeStyle = "#c9a86a";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, 35);
      ctx.stroke();
      if (brandLogo) {
        ctx.drawImage(brandLogo, sx + 14, sy + 10, 50, 50);
      }
      ctx.font = "700 37px Barlow, Arial, sans-serif";
      const tw = ctx.measureText("TIRO ").width;
      const fw = ctx.measureText("FÁCIL").width;
      const tx = brandLogo
        ? sx + 78 + (sw - 78 - (tw + fw)) / 2
        : W / 2 - (tw + fw) / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("TIRO ", tx, sy + 48);
      ctx.fillStyle = "#c9a86a";
      ctx.fillText("FÁCIL", tx + tw, sy + 48);
      ctx.textAlign = "center";

      // Bloco de texto centralizado sobre o degradê
      ctx.fillStyle = "#c9a86a";
      ctx.font = "700 34px Barlow, Arial, sans-serif";
      ctx.fillText("I N S T R U T O R   C R E D E N C I A D O   N A   P F", W / 2, 1008);
      ctx.fillStyle = "#ffffff";
      ctx.font = '700 92px "Barlow Condensed", Archivo, sans-serif';
      const nameText = (name.trim() || "Instrutor credenciado").toUpperCase();
      const nameEnd = wrapCentered(ctx, nameText, W / 2, 1122, 920, 96);
      ctx.font = "600 46px Barlow, Arial, sans-serif";
      ctx.fillStyle = "#dbe4f0";
      const clubText = club.trim() || "Clube de Tiro";
      const local = city.trim() ? `${clubText} • ${city.trim()}` : clubText;
      const locEnd = wrapCentered(ctx, local, W / 2, nameEnd + 66, 920, 54);
      ctx.strokeStyle = "#c9a86a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(490, locEnd + 34);
      ctx.lineTo(590, locEnd + 34);
      ctx.stroke();
      const titleText = "LAUDOS NESTA SEMANA";
      const titleSize = fitFont(ctx, titleText, 920, 84, 700, '"Barlow Condensed", Archivo, sans-serif');
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${titleSize}px "Barlow Condensed", Archivo, sans-serif`;
      const titleY = locEnd + 42 + titleSize;
      ctx.fillText(titleText, W / 2, titleY);
      const timeTxt = time.trim();
      const subText =
        daysTxt && timeTxt ? `${daysTxt} • ${timeTxt}` : daysTxt || timeTxt;
      const subSize = fitFont(ctx, subText || " ", 920, 58, 700, "Barlow, Arial, sans-serif");
      ctx.fillStyle = "#c9a86a";
      ctx.font = `700 ${subSize}px Barlow, Arial, sans-serif`;
      const subY = titleY + 22 + subSize;
      if (subText) ctx.fillText(subText, W / 2, subY);

      // WhatsApp do instrutor em selo verde, junto dos demais dados
      if (phone.trim()) {
        ctx.font = "700 46px Barlow, Arial, sans-serif";
        const foneLabel = `WHATSAPP  ${phone.trim()}`;
        const pw = ctx.measureText(foneLabel).width + 76;
        const px = (W - pw) / 2;
        const py = subY + 24;
        const ph = 78;
        ctx.fillStyle = "rgba(22,121,74,.96)";
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 39);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, 39);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(foneLabel, W / 2, py + 54);
      }

      // Faixa fina do calendário da semana, perto do rodapé —
      // dias marcados com o fundo verde inteiro
      const bx = 54;
      const bw = W - 108;
      const by = 1568;
      const bh = 196;
      ctx.fillStyle = "rgba(255,255,255,.97)";
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 26);
      ctx.fill();
      const cw = bw / 7;
      for (let i = 0; i < 7; i++) {
        const cx = bx + i * cw;
        const isDay = selectedDays[i] === true;
        const d = dates[i];
        if (isDay) {
          ctx.fillStyle = "#16794a";
          ctx.beginPath();
          ctx.roundRect(cx + 7, by + 10, cw - 14, bh - 20, 18);
          ctx.fill();
        }
        ctx.fillStyle = isDay ? "#ffffff" : "#5b6b82";
        ctx.font = "700 31px Barlow, Arial, sans-serif";
        ctx.fillText(DAY_LABELS[i] ?? "", cx + cw / 2, by + 62);
        ctx.fillStyle = isDay ? "#ffffff" : "#0a1931";
        ctx.font = '700 76px "Barlow Condensed", Archivo, sans-serif';
        ctx.fillText(
          d ? String(d.getDate()).padStart(2, "0") : "",
          cx + cw / 2,
          by + 148,
        );
        const prevDay = i > 0 && selectedDays[i - 1] === true;
        if (i > 0 && !isDay && !prevDay) {
          ctx.strokeStyle = "#e2e7ef";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx, by + 22);
          ctx.lineTo(cx, by + bh - 22);
          ctx.stroke();
        }
      }

      // Rodapé: semana
      const first = dates[0];
      const last = dates[6];
      if (first && last) {
        const weekLabel =
          first.getMonth() === last.getMonth()
            ? `Semana de ${first.getDate()} a ${last.getDate()} de ${MONTHS_PT[first.getMonth()] ?? ""}`
            : `Semana de ${first.getDate()} de ${MONTHS_PT[first.getMonth()] ?? ""} a ${last.getDate()} de ${MONTHS_PT[last.getMonth()] ?? ""}`;
        ctx.fillStyle = "rgba(255,255,255,.92)";
        ctx.font = "600 36px Barlow, Arial, sans-serif";
        ctx.fillText(weekLabel.toUpperCase(), W / 2, 1846);
      }
    }

    // -----------------------------------------------------------------
    // MODELO CURSO — chamada de curso: foto de fundo em tela cheia; no
    // topo, a fileira de logos na ordem logo oficial TIRO FÁCIL →
    // instrutor → clube; e o nome do curso + TODAS as informações (dia,
    // hora, local, quem ministra, armas, munições, valor e WhatsApp) na
    // BASE da arte, no rodapé, alinhados à esquerda sobre um leve
    // esmaecimento (preto/azul-marinho padrão ou a cor que o instrutor
    // escolher). Cores livres: destaque, selo do valor e esmaecimento
    // vêm dos seletores de cor do instrutor.
    // -----------------------------------------------------------------
    function drawCurso(ctx: CanvasRenderingContext2D) {
      const rgbOf = (hex: string): [number, number, number] => {
        const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
        const n = m ? parseInt(m[1] ?? "0a1931", 16) : 0x0a1931;
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      };
      const rgbaOf = (hex: string, a: number) => {
        const [r, g, b] = rgbOf(hex);
        return `rgba(${r},${g},${b},${a})`;
      };
      const textOn = (hex: string): string => {
        const [r, g, b] = rgbOf(hex);
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        return lum > 0.6 ? "#0b2239" : "#ffffff";
      };
      const wrapLeftLines = (text: string, maxWidth: number): string[] => {
        const words = text.split(/\s+/).filter(Boolean);
        const lines: string[] = [];
        let line = "";
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line);
            line = w;
          } else {
            line = test;
          }
        }
        if (line) lines.push(line);
        return lines;
      };

      if (img) {
        drawPhotoCover(ctx);
      } else {
        ctx.fillStyle = courseBgColor;
        ctx.fillRect(0, 0, W, H);
      }

      // ---- Medição do bloco do rodapé: nome do curso e TODAS as
      // informações ficam na BASE da arte, alinhados à esquerda (nada
      // centralizado), sobre o esmaecimento do rodapé ----
      const MX = 72;
      const MW = W - MX * 2;
      const blockBottom = 1864;

      let dateLabel = "";
      if (courseDate) {
        const d = new Date(`${courseDate}T00:00:00`);
        if (!Number.isNaN(d.getTime())) {
          const wd = WEEKDAYS_PT[d.getDay()] ?? "";
          dateLabel = `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${d.getDate()} de ${MONTHS_PT[d.getMonth()] ?? ""} de ${d.getFullYear()}`;
        }
      }
      const rawItems: { label: string; value: string }[] = [];
      if (dateLabel) rawItems.push({ label: "DIA", value: dateLabel });
      if (courseTime.trim()) rawItems.push({ label: "HORA", value: courseTime.trim() });
      if (coursePlace.trim()) rawItems.push({ label: "LOCAL", value: coursePlace.trim() });
      if (courseTeacher.trim()) rawItems.push({ label: "MINISTRADO POR", value: courseTeacher.trim() });
      if (courseWeapons.trim()) rawItems.push({ label: "ARMAS UTILIZADAS", value: courseWeapons.trim() });
      if (courseAmmo.trim()) rawItems.push({ label: "MUNIÇÕES", value: courseAmmo.trim() });

      const titleText = (courseName.trim() || "Nome do curso").toUpperCase();
      const titleSize = fitFont(ctx, titleText, MW, 100, 700, '"Barlow Condensed", Archivo, sans-serif');
      ctx.font = `700 ${titleSize}px "Barlow Condensed", Archivo, sans-serif`;
      const titleLines = wrapLeftLines(titleText, MW);

      const items = rawItems.map((item) => {
        const vSize = fitFont(ctx, item.value, MW, 50, 600, "Barlow, Arial, sans-serif");
        ctx.font = `600 ${vSize}px Barlow, Arial, sans-serif`;
        return { ...item, vSize, lines: wrapLeftLines(item.value, MW) };
      });

      const hasPrice = coursePrice.trim().length > 0;
      const hasPhone = phone.trim().length > 0;
      const priceText = hasPrice
        ? coursePrice.trim().toUpperCase().startsWith("R$")
          ? coursePrice.trim()
          : `R$ ${coursePrice.trim()}`
        : "";

      let totalH = 40 + 14;
      totalH += titleLines.length * (titleSize + 4);
      totalH += 34;
      for (const item of items) {
        totalH += 30 + item.lines.length * (item.vSize + 4) + 18;
      }
      if (hasPrice) totalH += 26 + 112;
      if (hasPhone) totalH += 24 + 48;
      let fy = blockBottom - totalH;
      if (fy < 430) fy = 430;

      // ---- Esmaecimento: leve no topo (para as logos) e forte na base,
      // na cor escolhida pelo instrutor (padrão azul-marinho/preto) ----
      const gt = ctx.createLinearGradient(0, 0, 0, 560);
      gt.addColorStop(0, rgbaOf(courseBgColor, 0.5));
      gt.addColorStop(1, rgbaOf(courseBgColor, 0));
      ctx.fillStyle = gt;
      ctx.fillRect(0, 0, W, 560);
      const fadeTop = Math.max(360, fy - 190);
      const gb = ctx.createLinearGradient(0, fadeTop, 0, H);
      gb.addColorStop(0, rgbaOf(courseBgColor, 0));
      gb.addColorStop(0.35, rgbaOf(courseBgColor, 0.55));
      gb.addColorStop(0.7, rgbaOf(courseBgColor, 0.88));
      gb.addColorStop(1, rgbaOf(courseBgColor, 0.97));
      ctx.fillStyle = gb;
      ctx.fillRect(0, fadeTop, W, H - fadeTop);
      if (!img) {
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,255,255,.55)";
        ctx.font = "600 40px Barlow, Arial, sans-serif";
        ctx.fillText("Envie a foto de fundo para ela ocupar", W / 2, 900);
        ctx.fillText("a tela cheia do story", W / 2, 952);
      }

      // ---- Fileira de logos no topo, na ordem: logo OFICIAL da TIRO
      // FÁCIL (a arte da marca: alvo laranja com check, dentro do selo
      // azul-marinho — não é só o nome escrito), logo do instrutor e
      // logo do clube (as duas últimas, só se enviadas) ----
      const sealH = 84;
      const sealY = 250;
      const gap = 28;
      ctx.font = "800 44px Archivo, Arial, sans-serif";
      const brandTextW = ctx.measureText("TIRO FÁCIL").width;
      const sealW = brandLogo
        ? 30 + 62 + 20 + brandTextW + 40
        : 44 + brandTextW + 44;
      const extraLogos: { image: HTMLImageElement; w: number; h: number }[] = [];
      for (const logo of [instructorLogo, clubLogo]) {
        if (!logo) continue;
        const scale = Math.min(sealH / logo.height, 230 / logo.width);
        extraLogos.push({
          image: logo,
          w: Math.max(1, Math.round(logo.width * scale)),
          h: Math.max(1, Math.round(logo.height * scale)),
        });
      }
      const rowW =
        sealW +
        extraLogos.reduce((acc, l) => acc + l.w, 0) +
        gap * extraLogos.length;
      let lx = (W - rowW) / 2;
      ctx.fillStyle = "#0b2239";
      ctx.beginPath();
      ctx.roundRect(lx, sealY, sealW, sealH, sealH / 2);
      ctx.fill();
      ctx.strokeStyle = courseAccent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(lx, sealY, sealW, sealH, sealH / 2);
      ctx.stroke();
      let tx = lx + 44;
      if (brandLogo) {
        ctx.drawImage(brandLogo, lx + 15, sealY + 11, 62, 62);
        tx = lx + 30 + 62 + 20;
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 44px Archivo, Arial, sans-serif";
      ctx.fillText("TIRO FÁCIL", tx, sealY + sealH / 2 + 2);
      lx += sealW + gap;
      for (const l of extraLogos) {
        ctx.drawImage(l.image, lx, sealY + (sealH - l.h) / 2, l.w, l.h);
        lx += l.w + gap;
      }

      // ---- Rodapé: rótulo, nome do curso, filete, informações, valor e
      // WhatsApp — tudo alinhado à esquerda, terminando na base ----
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      let cy = fy;
      ctx.fillStyle = courseAccent;
      ctx.font = "700 30px Barlow, Arial, sans-serif";
      ctx.fillText("C U R S O", MX, cy + 30);
      cy += 40 + 14;
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${titleSize}px "Barlow Condensed", Archivo, sans-serif`;
      for (const line of titleLines) {
        cy += titleSize;
        ctx.fillText(line, MX, cy);
        cy += 4;
      }
      ctx.strokeStyle = courseAccent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(MX + 2, cy + 16);
      ctx.lineTo(MX + 102, cy + 16);
      ctx.stroke();
      cy += 34;
      for (const item of items) {
        ctx.fillStyle = courseAccent;
        ctx.font = "700 26px Barlow, Arial, sans-serif";
        ctx.fillText(item.label, MX, cy + 26);
        cy += 30;
        ctx.fillStyle = "#ffffff";
        ctx.font = `600 ${item.vSize}px Barlow, Arial, sans-serif`;
        for (const line of item.lines) {
          cy += item.vSize;
          ctx.fillText(line, MX, cy);
          cy += 4;
        }
        cy += 18;
      }
      if (hasPrice) {
        cy += 26;
        ctx.font = '700 80px "Barlow Condensed", Archivo, sans-serif';
        const pw = ctx.measureText(priceText).width + 96;
        const ph = 112;
        ctx.fillStyle = coursePriceColor;
        ctx.beginPath();
        ctx.roundRect(MX, cy, pw, ph, 56);
        ctx.fill();
        ctx.fillStyle = textOn(coursePriceColor);
        ctx.textBaseline = "middle";
        ctx.fillText(priceText, MX + 48, cy + ph / 2 + 4);
        ctx.textBaseline = "alphabetic";
        cy += ph;
      }
      if (hasPhone) {
        cy += 24;
        ctx.font = "700 40px Barlow, Arial, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`INSCRIÇÕES: ${phone.trim()}`, MX, cy + 40);
        cy += 48;
      }
    }
    if (model === "curso") drawCurso(ctx);
    else if (model === "original") drawOriginal(ctx);
    else drawAtual(ctx);
  }, [model, img, name, phone, club, city, time, courseName, courseTeacher, coursePlace, courseDate, courseTime, courseWeapons, courseAmmo, coursePrice, instructorLogo, clubLogo, brandLogo, courseAccent, coursePriceColor, courseBgColor, weekOffset, selectedDays, fontsReady]);

  // Qualquer mudança na arte invalida a imagem gerada para baixar: o
  // link/prévia nunca entregam uma montagem desatualizada.
  useEffect(() => {
    setExported((prev) => {
      if (prev && exportedUrlRef.current === prev.url) {
        URL.revokeObjectURL(prev.url);
        exportedUrlRef.current = null;
      }
      return null;
    });
  }, [model, img, name, phone, club, city, time, courseName, courseTeacher, coursePlace, courseDate, courseTime, courseWeapons, courseAmmo, coursePrice, instructorLogo, clubLogo, courseAccent, coursePriceColor, courseBgColor, weekOffset, selectedDays]);

  function onPhoto(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setImg(image);
    image.src = url;
  }

  function onLogo(
    file: File | undefined,
    setter: (image: HTMLImageElement | null) => void,
  ) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setter(image);
    image.src = url;
  }

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportError("");
    const filename =
      model === "curso"
        ? "montagem-curso-story.png"
        : "montagem-laudo-story.png";
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setExportError(
            "Não consegui gerar a imagem agora. Toque em “Baixar PNG” de novo; se continuar, feche e abra a página.",
          );
          return;
        }
        // Mantém a URL viva enquanto ela estiver na tela (link real e
        // prévia abaixo do botão). A versão anterior revogava a URL no
        // mesmo instante do clique e cancelava o download no celular.
        if (exportedUrlRef.current) {
          URL.revokeObjectURL(exportedUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        exportedUrlRef.current = url;
        setExported({ url, filename });
        // Tentativa automática: link DENTRO do documento (link solto é
        // ignorado por alguns navegadores) e sem revogar em seguida.
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }, "image/png");
    } catch {
      setExportError(
        "Não consegui gerar a imagem agora. Toque em “Baixar PNG” de novo; se continuar, feche e abra a página.",
      );
    }
  }

  // Salvar pela folha do aparelho (iPhone/Android): abre as opções do
  // sistema com o arquivo da imagem, incluindo “Salvar imagem”. É o
  // caminho que funciona dentro de webviews que bloqueiam download.
  async function saveViaShare() {
    if (!exported) return;
    try {
      const res = await fetch(exported.url);
      const blob = await res.blob();
      const file = new File([blob], exported.filename, { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title?: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: exported.filename });
      }
    } catch {
      // Usuário fechou a folha ou o aparelho não aceitou: a prévia e o
      // link de download continuam na tela como alternativa.
    }
  }

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof (navigator as Navigator & { canShare?: unknown }).canShare ===
      "function";

  const allSelected = selectedDays.every(Boolean);
  const inputCls =
    "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";

  return (
    <div className={embedded ? undefined : "px-4 pb-6 pt-5 sm:px-5"}>
      {!embedded && (
        <>
          <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
          <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
            Montagem
          </h2>
          <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
            Crie artes de chamada de laudo e de curso, prontas para o story.
          </p>
        </>
      )}

      <div className={embedded ? "flex flex-col gap-4" : "mt-6 flex flex-col gap-4"}>
        <div>
          <span
            className="font-[family-name:var(--font-display)] text-base font-extrabold"
            id="montage-model-label"
          >
            Tipo de chamada
          </span>
          <div
            className="mt-3 grid grid-cols-2 gap-3"
            role="group"
            aria-labelledby="montage-model-label"
          >
            <div className="flex min-w-0 flex-col">
            <button
              type="button"
              onClick={() => {
                if (model === "curso") setModel(laudoModel);
              }}
              aria-pressed={model !== "curso"}
              className={`tf-card flex min-h-[148px] flex-col gap-3 rounded-[24px] border p-5 text-left shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)] transition-colors ${
                model !== "curso"
                  ? "border-transparent bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  model !== "curso"
                    ? "bg-white/15"
                    : "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200"
                }`}
              >
                <ClipboardList className="h-6 w-6" strokeWidth={2} />
              </span>
              <span>
                <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                  Chamada de laudo
                </span>
                <span className="mt-1 block text-[13px] leading-snug opacity-80">
                  Laudos da semana — dois modelos para escolher, logo abaixo
                </span>
              </span>
            </button>
            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                model !== "curso"
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0"
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <div
                  className="flex flex-col gap-2 pt-2"
                  role="group"
                  aria-label="Modelo da chamada de laudo"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setModel("atual");
                      setLaudoModel("atual");
                    }}
                    aria-pressed={model === "atual"}
                    className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                      model === "atual"
                        ? "border-transparent bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                        : "border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    <span className="block font-[family-name:var(--font-display)] text-sm font-bold">
                      Modelo 1
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModel("original");
                      setLaudoModel("original");
                    }}
                    aria-pressed={model === "original"}
                    className={`rounded-xl border px-3 py-2.5 text-center transition-colors ${
                      model === "original"
                        ? "border-transparent bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                        : "border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    <span className="block font-[family-name:var(--font-display)] text-sm font-bold">
                      Modelo 2
                    </span>
                  </button>
                </div>
              </div>
            </div>
            </div>
            <button
              type="button"
              onClick={() => setModel("curso")}
              aria-pressed={model === "curso"}
              className={`tf-card flex min-h-[148px] flex-col gap-3 rounded-[24px] border p-5 text-left shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)] transition-colors ${
                model === "curso"
                  ? "border-transparent bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                  : "border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  model === "curso"
                    ? "bg-white/15"
                    : "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200"
                }`}
              >
                <GraduationCap className="h-6 w-6" strokeWidth={2} />
              </span>
              <span>
                <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                  Chamada de curso
                </span>
                <span className="mt-1 block text-[13px] leading-snug opacity-80">
                  Nome, dia, hora, local, instrutor, armas, munições e valor
                  sobre a foto
                </span>
              </span>
            </button>
          </div>
        </div>
        <section
          className="tf-card rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
          aria-label="Foto e dados da montagem"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200"
            >
              <Camera className="h-6 w-6" strokeWidth={2} />
            </span>
            <span className="min-w-0">
              <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug">
                Foto e dados
              </span>
              <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
                {model === "curso"
                  ? "A foto de fundo e as informações do curso"
                  : "Sua foto e os dados que aparecem na montagem"}
              </span>
            </span>
          </div>
          <div className="mt-5 flex flex-col gap-4">
        <div>
          <label htmlFor="montage-photo" className="text-sm font-medium">
            {model === "curso" ? "Foto de fundo" : "Sua foto"}
          </label>
          <input
            id="montage-photo"
            type="file"
            accept="image/*"
            aria-label={model === "curso" ? "Foto de fundo do curso" : "Foto do instrutor"}
            onChange={(e) => onPhoto(e.target.files?.[0])}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          />
        </div>
        {model !== "curso" && (
        <div>
          <label htmlFor="montage-name" className="text-sm font-medium">
            Seu nome
          </label>
          <input
            id="montage-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Felipe Cruz"
            maxLength={60}
            className={inputCls}
          />
        </div>
        )}
        <div>
          <label htmlFor="montage-phone" className="text-sm font-medium">
            {model === "curso"
              ? "WhatsApp para inscrições (aparece na montagem)"
              : "Telefone / WhatsApp (aparece na montagem)"}
          </label>
          <input
            id="montage-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Ex.: (22) 98838-8160"
            maxLength={30}
            inputMode="tel"
            className={inputCls}
          />
        </div>
        {model === "curso" && (
          <>
            <div>
              <label htmlFor="montage-course-name" className="text-sm font-medium">
                Nome do curso
              </label>
              <input
                id="montage-course-name"
                value={courseName}
                onChange={(e) => setCourseName(e.target.value)}
                placeholder="Ex.: Curso de Tiro Defensivo"
                maxLength={80}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="montage-course-teacher" className="text-sm font-medium">
                Quem vai ministrar
              </label>
              <input
                id="montage-course-teacher"
                value={courseTeacher}
                onChange={(e) => setCourseTeacher(e.target.value)}
                placeholder="Ex.: IAT Felipe Cruz"
                maxLength={60}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="montage-course-place" className="text-sm font-medium">
                Local do curso
              </label>
              <input
                id="montage-course-place"
                value={coursePlace}
                onChange={(e) => setCoursePlace(e.target.value)}
                placeholder="Ex.: Clube de Tiro 7.62 — São Pedro da Aldeia/RJ"
                maxLength={80}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="montage-course-date" className="text-sm font-medium">
                  Dia do curso
                </label>
                <input
                  id="montage-course-date"
                  type="date"
                  aria-label="Dia do curso"
                  value={courseDate}
                  onChange={(e) => setCourseDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="montage-course-time" className="text-sm font-medium">
                  Hora do curso
                </label>
                <input
                  id="montage-course-time"
                  aria-label="Hora do curso"
                  value={courseTime}
                  onChange={(e) => setCourseTime(e.target.value)}
                  maxLength={5}
                  inputMode="numeric"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label htmlFor="montage-course-weapons" className="text-sm font-medium">
                Tipos de armas utilizadas no curso
              </label>
              <input
                id="montage-course-weapons"
                value={courseWeapons}
                onChange={(e) => setCourseWeapons(e.target.value)}
                placeholder="Ex.: Pistola 9mm e revólver .38 SPL"
                maxLength={80}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="montage-course-ammo" className="text-sm font-medium">
                  Quantidade de munições
                </label>
                <input
                  id="montage-course-ammo"
                  value={courseAmmo}
                  onChange={(e) => setCourseAmmo(e.target.value)}
                  placeholder="Ex.: 100 munições"
                  maxLength={40}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="montage-course-price" className="text-sm font-medium">
                  Valor do curso
                </label>
                <input
                  id="montage-course-price"
                  value={coursePrice}
                  onChange={(e) => setCoursePrice(e.target.value)}
                  placeholder="Ex.: 350,00"
                  maxLength={20}
                  inputMode="decimal"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label htmlFor="montage-instructor-logo" className="text-sm font-medium">
                Sua logo (opcional — aparece ao lado da logo TIRO FÁCIL)
              </label>
              <input
                id="montage-instructor-logo"
                type="file"
                accept="image/*"
                aria-label="Logo do instrutor"
                onChange={(e) => onLogo(e.target.files?.[0], setInstructorLogo)}
                className={inputCls}
              />
              {instructorLogo && (
                <button
                  type="button"
                  onClick={() => setInstructorLogo(null)}
                  className="mt-1 text-sm font-medium text-[var(--dim)] underline"
                >
                  Remover minha logo
                </button>
              )}
            </div>
            <div>
              <label htmlFor="montage-club-logo" className="text-sm font-medium">
                Logo do clube de tiro (opcional — aparece depois da sua logo)
              </label>
              <input
                id="montage-club-logo"
                type="file"
                accept="image/*"
                aria-label="Logo do clube de tiro"
                onChange={(e) => onLogo(e.target.files?.[0], setClubLogo)}
                className={inputCls}
              />
              {clubLogo && (
                <button
                  type="button"
                  onClick={() => setClubLogo(null)}
                  className="mt-1 text-sm font-medium text-[var(--dim)] underline"
                >
                  Remover a logo do clube
                </button>
              )}
            </div>
            <div>
              <p className="text-sm font-medium">
                Cores da montagem — escolha as que quiser
              </p>
              <div className="mt-2 grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="montage-course-accent" className="text-xs font-medium text-[var(--dim)]">
                    Destaque (rótulos e bordas)
                  </label>
                  <input
                    id="montage-course-accent"
                    type="color"
                    aria-label="Cor de destaque da montagem do curso"
                    value={courseAccent}
                    onChange={(e) => setCourseAccent(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                  />
                </div>
                <div>
                  <label htmlFor="montage-course-price-color" className="text-xs font-medium text-[var(--dim)]">
                    Selo do valor
                  </label>
                  <input
                    id="montage-course-price-color"
                    type="color"
                    aria-label="Cor do selo do valor do curso"
                    value={coursePriceColor}
                    onChange={(e) => setCoursePriceColor(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                  />
                </div>
                <div>
                  <label htmlFor="montage-course-bg" className="text-xs font-medium text-[var(--dim)]">
                    Esmaecimento do rodapé
                  </label>
                  <input
                    id="montage-course-bg"
                    type="color"
                    aria-label="Cor do esmaecimento do rodapé da montagem do curso"
                    value={courseBgColor}
                    onChange={(e) => setCourseBgColor(e.target.value)}
                    className="mt-1 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                  />
                </div>
              </div>
              <p className="mt-1 text-xs text-[var(--dim)]">
                No topo da montagem entra a logo oficial da TIRO FÁCIL,
                seguida da sua logo e da logo do clube. O nome do curso e as
                informações ficam na base da arte, no rodapé, alinhados à
                esquerda sobre o esmaecimento — na cor que você escolher
                aqui ao lado.
              </p>
            </div>
          </>
        )}
        {model !== "curso" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="montage-club" className="text-sm font-medium">
              Clube
            </label>
            <input
              id="montage-club"
              aria-label="Clube"
              value={club}
              onChange={(e) => setClub(e.target.value)}
              maxLength={60}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="montage-time" className="text-sm font-medium">
              Horário do laudo
            </label>
            <input
              id="montage-time"
              aria-label="Horário do laudo"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              maxLength={5}
              inputMode="numeric"
              className={inputCls}
            />
            <p className="mt-1 text-xs text-[var(--dim)]">
              Deixe em branco para a montagem sair sem horário nenhum.
            </p>
          </div>
        </div>
        )}
        {model === "original" && (
          <div>
            <label htmlFor="montage-city" className="text-sm font-medium">
              Cidade / UF (aparece junto do clube no modelo original)
            </label>
            <input
              id="montage-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex.: São Pedro da Aldeia / RJ"
              maxLength={60}
              className={inputCls}
            />
          </div>
        )}
          </div>
        </section>
        {model !== "curso" && (
        <section
          className="tf-card rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
          aria-label="Dias de laudo e semana da montagem"
        >
          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
            >
              <CalendarDays className="h-6 w-6" strokeWidth={2} />
            </span>
            <span className="min-w-0">
              <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug">
                Dias de laudo e semana
              </span>
              <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
                Os dias marcados ficam pintados de verde no calendário
              </span>
            </span>
          </div>
          <div className="mt-5">
          <span className="text-sm font-medium" id="montage-days-label">
            Dias de laudo (ficam pintados de verde no calendário)
          </span>
          <button
            type="button"
            onClick={() =>
              setSelectedDays([true, true, true, true, true, true, true])
            }
            aria-pressed={allSelected}
            className={`mt-2 w-full rounded-xl px-4 py-3 font-medium ${
              allSelected
                ? "bg-green-700 text-white"
                : "bg-[var(--surface)]"
            }`}
          >
            Todos os dias
          </button>
          <div
            className="mt-2 grid grid-cols-7 gap-1.5"
            role="group"
            aria-labelledby="montage-days-label"
          >
            {DAY_LABELS.map((label, i) => {
              const on = selectedDays[i] === true;
              return (
                <button
                  key={label}
                  type="button"
                  aria-label={`Dia de laudo: ${label}`}
                  aria-pressed={on}
                  onClick={() =>
                    setSelectedDays((prev) =>
                      prev.map((s, j) => (j === i ? !s : s)),
                    )
                  }
                  className={`min-h-12 rounded-xl px-1 py-3 text-sm font-bold ${
                    on
                      ? "bg-green-600 text-white"
                      : "bg-[var(--surface)] text-[var(--dim)]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          </div>
          <div className="mt-5 flex gap-2" role="group" aria-label="Semana da montagem">
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className={`flex-1 rounded-xl px-4 py-3 font-medium ${
              weekOffset === 0
                ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                : "bg-[var(--surface)]"
            }`}
          >
            Esta semana
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(1)}
            className={`flex-1 rounded-xl px-4 py-3 font-medium ${
              weekOffset === 1
                ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                : "bg-[var(--surface)]"
            }`}
          >
            Próxima semana
          </button>
          </div>
        </section>
        )}
      </div>

      <section
        className="mt-4 tf-card rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
        aria-label="Prévia da montagem"
      >
        <div className="flex items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200"
          >
            <ImageIcon className="h-6 w-6" strokeWidth={2} />
          </span>
          <span className="min-w-0">
            <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug">
              Prévia da montagem
            </span>
            <span className="mt-0.5 block text-sm leading-snug text-[var(--dim)]">
              É assim que a arte vai sair no story, em 1080×1920
            </span>
          </span>
        </div>
        <div className="mx-auto mt-4 w-full max-w-[340px] overflow-hidden rounded-2xl shadow-lg">
          <canvas ref={canvasRef} width={1080} height={1920} className="block h-auto w-full" />
        </div>
      </section>

      <button
        type="button"
        onClick={download}
        className="mt-5 min-h-12 w-full rounded-2xl bg-[var(--brand-orange)] px-4 py-4 font-[family-name:var(--font-display)] text-base font-bold text-[#0b2239]"
      >
        Baixar PNG para o story
      </button>

      {exportError && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
          {exportError}
        </p>
      )}

      {exported && (
        <div className="tf-card-sm mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-sm font-semibold">Imagem gerada e pronta para baixar.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Se o download não começou sozinho, use uma das opções abaixo —
            elas salvam exatamente a montagem que você está vendo.
          </p>
          <a
            href={exported.url}
            download={exported.filename}
            className="mt-3 block w-full rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
          >
            Baixar a imagem agora
          </a>
          {canShareFiles && (
            <button
              type="button"
              onClick={() => void saveViaShare()}
              className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Salvar imagem no aparelho
            </button>
          )}
          <p className="mt-3 text-sm text-[var(--dim)]">
            No iPhone, você também pode tocar na imagem abaixo e segurar até
            aparecer “Salvar imagem”.
          </p>
          <img
            src={exported.url}
            alt="Montagem gerada, pronta para baixar ou salvar"
            className="mx-auto mt-2 w-full max-w-[340px] rounded-xl"
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Circulares — só anexar o PDF
// ---------------------------------------------------------------------------
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Tela "Consulta de processos" da guia "Despachantes" — acompanhamento
// dos processos dos clientes na PF (a guia chamava-se "Processos" até
// 10/12/2026, quando o Felipe pediu para renomear para "Despachantes").
// (pedido do Felipe, 10/12/2026; desenho corrigido por ele em
// 10/12/2026 às 08:38).
//
// CPF e senha gov.br do cliente FICAM salvos na guia, cifrados
// (AES-256-GCM) e so visiveis ao despachante dono da conta, com a
// autorizacao do cliente registrada — o despachante vai so clicar em
// "Consultar". O botao abre o portal oficial da PF em nova aba e mostra
// as credenciais para o despachante usar no login manual; se o gov.br
// pedir verificacao em duas etapas, o cliente envia o codigo e o
// despachante digita uma vez, marcando "salvar navegador". Nao ha
// preenchimento automatico no portal e nenhuma tentativa de burlar
// CAPTCHA, bloqueio ou verificacao do gov.br. So da para consultar um
// processo por vez no mesmo navegador: depois de uma consulta, os
// botoes travam ate zerar o temporizador (padrao 30 min, ajustavel
// aqui — nao ha tempo oficial publicado pela PF ou pelo gov.br, e uma
// estimativa prudente).
// ---------------------------------------------------------------------------
type ProcessoCliente = {
  id: number;
  nome: string;
  cpf: string;
  temSenha: boolean;
  consentimento: string;
  consentimentoEm: string | null;
  tipo: string;
  tipoLabel: string;
  numeroProcesso: string;
  whatsapp: string;
  status: string;
  observacao: string;
  ultimaConsultaEm: string | null;
  // Selo "Verificação em duas etapas" (pedido do Felipe, 10/12/2026
  // às 12:47): só true quando a extensão JÁ VIU a tela do código de
  // 2FA numa consulta deste cliente. Nunca visto = false, sem afirmar
  // que o cliente não tem 2FA.
  temVerificacaoDuasEtapas: boolean;
  verificacaoDetectadaEm: string | null;
  portalUrl: string;
};

type ProcessoCredenciais = {
  id: number;
  nome: string;
  cpf: string;
  senhaGov: string;
  temSenha: boolean;
  consentimento: string;
};

function formatarDataHora(iso: string | null): string {
  if (!iso) return "Nunca consultado";
  const d = new Date(iso);
  return `${d.toLocaleDateString("pt-BR")} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

// "Última consulta" ao lado do status (pedido do Felipe, 10/12/2026 às
// 11:12): formato curto "10/12 às 10:36", sem o ano. Campo automático,
// não editável — a hora é registrada no clique em "Consultar".
function formatarUltimaConsulta(iso: string | null): string {
  if (!iso) return "Nunca consultado";
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm} às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;
}

// Botão "Enviar status no WhatsApp" (pedido do Felipe, 10/12/2026):
// depois da consulta, abre o WhatsApp do cliente com a mensagem
// pronta — status do processo + data/hora da última consulta.
// O número é normalizado para o link wa.me: só dígitos; número
// brasileiro de 10 ou 11 dígitos ganha o DDI 55; com 12 ou 13
// dígitos começando com 55, usa como está.
function normalizarWhatsApp(whatsapp: string): string {
  const digitos = (whatsapp || "").replace(/\D/g, "");
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return digitos;
}

// Rodapé da Tiro Fácil (pedido do Felipe, 10/12/2026): toda mensagem
// enviada ao cliente pelo WhatsApp termina com "Mensagem emitida por
// tirofacil.com.br", para o nome do sistema aparecer mais. Não duplica
// se o texto já trouxer o rodapé. Usado em todos os textos de WhatsApp
// da Secretaria: status do processo, lembrete de turma, plano de
// treino, termo do clube, mensagem do simulado/laudo, posts, ranking,
// ficha do despachante e compartilhamento da página de laudo.
const RODAPE_TIRO_FACIL = "Mensagem emitida por tirofacil.com.br";
function comRodapeTiroFacil(texto: string): string {
  const t = (texto || "").trimEnd();
  if (!t) return t;
  if (t.includes(RODAPE_TIRO_FACIL)) return t;
  return `${t}\n\n— ${RODAPE_TIRO_FACIL}`;
}

// (pedido do Felipe, 10/12/2026 às 12:36): a mensagem diz "Aqui é o
// [nome do assinante]" — o nome do perfil em Configurações (/api/me),
// e não "Aqui é da Tiro Fácil". Se o nome não estiver salvo, a
// saudação não afirma remetente nenhum, para a mensagem nunca dizer
// que é da Tiro Fácil quando quem fala é o assinante.
function mensagemStatusWhatsApp(c: ProcessoCliente, nomeAssinante?: string): string {
  const quem = (nomeAssinante || "").trim();
  const saudacao = quem
    ? `Olá, ${c.nome}! Aqui é o ${quem} — atualização do seu processo na Polícia Federal.`
    : `Olá, ${c.nome}! Atualização do seu processo na Polícia Federal.`;
  const linhas = [
    saudacao,
    "",
    `Status: ${c.status || "sem atualização"}`,
    `Última consulta: ${formatarDataHora(c.ultimaConsultaEm)}`,
  ];
  if (c.numeroProcesso) linhas.push(`Processo: ${c.numeroProcesso}`);
  linhas.push("", "Qualquer dúvida, estou à disposição!");
  return comRodapeTiroFacil(linhas.join("\n"));
}

function formatarContagem(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function ConsultaProcessosView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const queryClient = useQueryClient();
  // Aberta pelo menu do painel da guia Despachante (open/onToggle): sem
  // essas props, a seção abre e fecha sozinha, como antes — mesmo molde
  // da seção da página de despachante no painel do clube.
  const [internalOpen, setInternalOpen] = useState(true);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [agora, setAgora] = useState(() => Date.now());
  const [erro, setErro] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [novoNome, setNovoNome] = useState("");
  const [novoCpf, setNovoCpf] = useState("");
  const [novoTipo, setNovoTipo] = useState("cac");
  const [novoNumero, setNovoNumero] = useState("");
  const [novoWhatsapp, setNovoWhatsapp] = useState("");
  const [novoSenha, setNovoSenha] = useState("");
  const [novoConsentimento, setNovoConsentimento] = useState("");
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [rascunho, setRascunho] = useState({ nome: "", cpf: "", tipo: "cac", numeroProcesso: "", whatsapp: "", status: "", observacao: "", senhaGov: "", consentimento: "" });
  const [espera, setEspera] = useState("");
  // Painel de ajuste do tempo entre consultas, aberto só por botão
  // (pedido do Felipe, 10/12/2026 às 13:15): fechado por padrão.
  const [mostrarAjusteTempo, setMostrarAjusteTempo] = useState(false);
  const [credenciais, setCredenciais] = useState<ProcessoCredenciais | null>(null);
  // De onde veio a visualização das credenciais: "manual" = consulta
  // sem extensão (o portal abre e as credenciais aparecem no topo,
  // para copiar no login manual); "edicao" = dentro de "Editar
  // dados, status e observação" (pedido do Felipe, 10/12/2026: o
  // botão "Ver CPF e senha gov.br salvos" SAI do cartão do cliente e
  // só aparece dentro da edição — só quem abrir a edição vê CPF e
  // senha). Sem origem, nada é mostrado.
  const [credenciaisOrigem, setCredenciaisOrigem] = useState<"manual" | "edicao" | null>(null);
  const [copiado, setCopiado] = useState("");
  // Cadastro fica oculto por padrão (pedido do Felipe, 10/12/2026): a
  // página principal da guia é só a listagem limpa dos clientes.
  const [mostrarCadastro, setMostrarCadastro] = useState(false);
  // Nome do assinante logado (pedido do Felipe, 10/12/2026 às 12:36):
  // a mensagem de status no WhatsApp diz "Aqui é o [nome do
  // assinante]" — o nome do perfil em Configurações, vindo de /api/me
  // (mesma fonte do campo "Nome" das Configurações; para a conta do
  // Felipe o servidor devolve "Felipe Cruz" até ele salvar outro).
  const subQuery = useQuery({
    queryKey: ["my-subscription"],
    queryFn: () => api.getMySubscription(),
  });
  const nomeAssinante = (subQuery.data?.nome || "").trim();
  // Extensão do Chrome "Tiro Fácil — Consulta de Processos" (pedido do
  // Felipe, 10/12/2026): o content script anuncia a extensão para a
  // página. DETECÇÃO (corrigida em 10/12/2026): o content script roda
  // num mundo isolado do Chrome — uma marca em `window` não é visível
  // para a página, e o evento "pronta" disparava no carregamento,
  // antes de abrir a guia Processos. Por isso a detecção lê o
  // MARCADOR NO DOM (document.documentElement.dataset.tiroFacilExtensao,
  // que é compartilhado entre os mundos), verifica na montagem, ouve o
  // evento E verifica de novo a cada 2 s até encontrar (para o caso de
  // a extensão ser instalada com a página já aberta). O botão
  // "Verificar novamente" pede o re-anúncio à extensão.
  const [extensaoInstalada, setExtensaoInstalada] = useState(false);
  const [extensaoAviso, setExtensaoAviso] = useState("");
  const [verificandoExtensao, setVerificandoExtensao] = useState(false);
  function detectarExtensao() {
    const w = window as any;
    const el = document.documentElement as any;
    if (w.__tiroFacilExtensao || el?.dataset?.tiroFacilExtensao) {
      setExtensaoInstalada(true);
      return true;
    }
    return false;
  }
  function verificarExtensao() {
    setVerificandoExtensao(true);
    window.dispatchEvent(new CustomEvent("tiro-facil-verificar-extensao"));
    // O content script re-anuncia na hora; dá uma folga e lê de novo.
    setTimeout(() => {
      if (!detectarExtensao()) {
        setExtensaoAviso("Extensão não detectada nesta página. Recarregue a página (F5) e confira em chrome://extensions se a extensão \"Tiro Fácil — Consulta de Processos\" está ativada e com acesso à Secretaria.");
      }
      setVerificandoExtensao(false);
    }, 800);
  }
  useEffect(() => {
    if (detectarExtensao()) return;
    const pronta = () => detectarExtensao();
    // Verifica de novo a cada 2 s até encontrar — cobre a extensão
    // instalada com a página já aberta (o Chrome só injeta o content
    // script nas páginas carregadas depois da instalação, ou no
    // re-anúncio do botão "Verificar novamente").
    const t = setInterval(() => {
      if (detectarExtensao()) clearInterval(t);
    }, 2000);
    const aviso = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      if (d.estado === "concluido" || d.estado === "erro" || d.estado === "aguardando-verificacao") {
        setExtensaoAviso(d.mensagem || "");
        if (d.estado === "concluido") { setOkMsg(d.mensagem || "Consulta concluída."); recarregar(); }
        if (d.estado === "erro") setErro(d.mensagem || "Não consegui concluir a consulta pela extensão.");
        if (d.estado === "aguardando-verificacao") setOkMsg(d.mensagem || "");
      } else if (d.mensagem) {
        setExtensaoAviso(d.mensagem);
      }
    };
    window.addEventListener("tiro-facil-extensao-pronta", pronta);
    window.addEventListener("tiro-facil-extensao-aviso", aviso);
    return () => {
      clearInterval(t);
      window.removeEventListener("tiro-facil-extensao-pronta", pronta);
      window.removeEventListener("tiro-facil-extensao-aviso", aviso);
    };
  }, []);

  function copiar(texto: string, rotulo: string) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(texto).then(() => {
        setCopiado(rotulo);
        setTimeout(() => setCopiado(""), 2000);
      }).catch(() => setCopiado(""));
    }
  }

  // Relogio do temporizador: atualiza a contagem a cada segundo.
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const lista = useQuery({
    queryKey: ["processos"],
    queryFn: () => api.listProcessos({}),
  });
  const clientes: ProcessoCliente[] = lista.data?.clientes ?? [];
  const esperaMinutos: number = lista.data?.esperaMinutos ?? 30;
  const proximaEm: number | null = lista.data?.proximaConsultaEm
    ? new Date(lista.data.proximaConsultaEm).getTime()
    : null;
  const faltaSegundos = proximaEm ? Math.max(0, Math.ceil((proximaEm - agora) / 1000)) : 0;
  const travado = faltaSegundos > 0;

  useEffect(() => {
    if (lista.data && espera === "") setEspera(String(lista.data.esperaMinutos ?? 30));
  }, [lista.data, espera]);

  function recarregar() {
    queryClient.invalidateQueries({ queryKey: ["processos"] });
  }

  const criar = useMutation({
    mutationFn: async () =>
      await api.createProcesso({ nome: novoNome, cpf: novoCpf, tipo: novoTipo, numeroProcesso: novoNumero, whatsapp: novoWhatsapp, senhaGov: novoSenha, consentimento: novoConsentimento }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setNovoNome(""); setNovoCpf(""); setNovoTipo("cac"); setNovoNumero(""); setNovoWhatsapp(""); setNovoSenha(""); setNovoConsentimento("");
        setMostrarCadastro(false);
        setErro(""); setOkMsg(res.message ?? "Cliente adicionado.");
        recarregar();
      } else {
        setErro(res?.message ?? "Não foi possível adicionar o cliente.");
      }
    },
    onError: () => setErro("Não foi possível adicionar o cliente. Tente de novo."),
  });

  const salvarEdicao = useMutation({
    mutationFn: async () =>
      await api.updateProcesso(editandoId!, { ...rascunho }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setEditandoId(null); setCredenciais(null); setCredenciaisOrigem(null); setErro(""); setOkMsg(res.message ?? "Dados atualizados.");
        recarregar();
      } else {
        setErro(res?.message ?? "Não foi possível salvar.");
      }
    },
    onError: () => setErro("Não foi possível salvar. Tente de novo."),
  });

  const remover = useMutation({
    mutationFn: async (id: number) => await api.removeProcesso(id),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setEditandoId(null); setErro(""); setOkMsg(res.message ?? "Cliente removido.");
        recarregar();
      } else {
        setErro(res?.message ?? "Não foi possível remover.");
      }
    },
    onError: () => setErro("Não foi possível remover. Tente de novo."),
  });

  const salvarConfig = useMutation({
    mutationFn: async () => await api.saveProcessosConfig({ esperaMinutos: Number(espera) }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setErro(""); setOkMsg(res.message ?? "Tempo de espera atualizado.");
        recarregar();
      } else {
        setErro(res?.message ?? "Não foi possível salvar o tempo de espera.");
      }
    },
    onError: () => setErro("Não foi possível salvar o tempo de espera. Tente de novo."),
  });

  // Abre a aba do portal ANTES da resposta (para o navegador nao
  // bloquear o pop-up). O botão NUNCA trava (correção do Felipe,
  // 10/12/2026): um clique só abre o portal para logar — não garante
  // que o processo foi consultado, e o despachante pode precisar
  // clicar de novo. O clique REGISTRA a "Última consulta" do cliente
  // (correção do Felipe, 10/12/2026 às 11:12): a data/hora do clique,
  // automática, sem o despachante digitar — por isso a lista é
  // recarregada depois do clique, para o campo aparecer na hora. O
  // tempo de espera é só uma informação no cartão do topo da guia.
  // Com a extensão instalada, a consulta vai para ela: ela abre o
  // portal numa ABA NORMAL do Chrome e preenche o login gov.br — o
  // servidor é chamado pela própria extensão, e a senha em texto puro
  // não aparece aqui.
  function consultar(cliente: ProcessoCliente) {
    setErro(""); setOkMsg("");
    if (extensaoInstalada) {
      setOkMsg("A extensão abriu o portal da PF numa aba normal do Chrome. Aguarde o login gov.br concluir — se pedir verificação, resolva na aba do portal.");
      window.postMessage({ type: "TF_EXT_CONSULTAR", clienteId: cliente.id }, window.location.origin);
      // O clique registra a "Última consulta" no servidor (via extensão):
      // recarrega a lista para o campo aparecer na hora.
      setTimeout(recarregar, 1500);
      return;
    }
    const aba = window.open("about:blank", "_blank");
    api.consultarProcesso(cliente.id).then((res: any) => {
      if (res?.ok && res.url) {
        if (aba) aba.location.href = res.url;
        if (res.cpf || res.senhaGov) {
          setCredenciais({ id: cliente.id, nome: cliente.nome, cpf: res.cpf ?? "", senhaGov: res.senhaGov ?? "", temSenha: !!res.temSenha, consentimento: cliente.consentimento });
          setCredenciaisOrigem("manual");
        }
        setOkMsg(res.message ?? "Portal aberto em uma nova aba. Depois de ver o resultado, anote o status na observação do cliente.");
        // O clique registra a "Última consulta": recarrega a lista para
        // o campo aparecer na hora.
        recarregar();
      } else {
        if (aba) aba.close();
        setErro(res?.message ?? "Não foi possível abrir o portal. Tente de novo.");
      }
    }).catch(() => {
      if (aba) aba.close();
      setErro("Não foi possível abrir o portal. Tente de novo.");
    });
  }

  function verCredenciais(cliente: ProcessoCliente) {
    setErro(""); setOkMsg("");
    api.getProcessoCredenciais(cliente.id).then((res: any) => {
      if (res?.ok) {
        setCredenciais({ id: cliente.id, nome: cliente.nome, cpf: res.cpf ?? "", senhaGov: res.senhaGov ?? "", temSenha: !!res.temSenha, consentimento: res.consentimento ?? cliente.consentimento });
        setCredenciaisOrigem("edicao");
      } else {
        setCredenciais(null);
        setCredenciaisOrigem(null);
        setErro(res?.message ?? "Não foi possível mostrar as credenciais.");
      }
    }).catch(() => setErro("Não foi possível mostrar as credenciais. Tente de novo."));
  }

  function comecarEdicao(c: ProcessoCliente) {
    setEditandoId(c.id);
    setCredenciais(null); setCredenciaisOrigem(null);
    setRascunho({ nome: c.nome, cpf: c.cpf, tipo: c.tipo, numeroProcesso: c.numeroProcesso, whatsapp: c.whatsapp ?? "", status: c.status, observacao: c.observacao, senhaGov: "", consentimento: c.consentimento });
    setErro(""); setOkMsg("");
  }

  return (
    <section className={`${cursoCardCls} mt-6`} aria-label="Consulta de processos">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          aria-expanded={sectionOpen}
          aria-label="Consulta de processos"
          onClick={toggleSection}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <FileSearch aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
              Consulta de processos
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
              Acompanhe os processos dos clientes na Polícia Federal, um por
              vez, no mesmo navegador.
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
          />
        </button>
        {/* Tempo até a próxima consulta — cartão bem pequenininho no
            canto superior direito (pedido do Felipe, 10/12/2026 às
            13:15): SOMENTE "Próxima consulta em" e o tempo. É só
            INFORMAÇÃO: o botão "Consultar" nunca trava. */}
        <div
          role="timer"
          aria-label={`Próxima consulta em ${formatarContagem(faltaSegundos)}`}
          title="Só uma orientação — o botão Consultar nunca trava."
          className={`w-full rounded-xl border px-3 py-2 text-center shadow-sm sm:w-auto sm:shrink-0 ${travado ? "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20" : "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20"}`}
        >
          <p className={`text-xs font-bold ${travado ? "text-amber-800 dark:text-amber-200" : "text-emerald-800 dark:text-emerald-200"}`}>
            Próxima consulta em
          </p>
          <p className={`font-[family-name:var(--font-display)] text-2xl font-extrabold tabular-nums leading-tight ${travado ? "text-amber-800 dark:text-amber-200" : "text-emerald-800 dark:text-emerald-200"}`}>
            {formatarContagem(faltaSegundos)}
          </p>
          <button
            type="button"
            aria-expanded={mostrarAjusteTempo}
            onClick={() => setMostrarAjusteTempo((v) => !v)}
            className="mt-1 text-xs font-bold underline underline-offset-2"
          >
            {mostrarAjusteTempo ? "Fechar ajuste ▲" : "Ajustar tempo ▼"}
          </button>
        </div>
      </div>
      {sectionOpen && (
      <div className="mt-4">
      {mostrarAjusteTempo && (
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-right shadow-sm">
          <p className="text-left text-xs leading-relaxed text-[var(--dim)]">
            Isto é só uma orientação — o botão não trava: um clique só abre o portal e não garante que o processo foi consultado, então se precisar, clique de novo. Antes de consultar o próximo, saia da conta gov.br do cliente anterior no portal.
          </p>
          <div className="mt-2 flex items-end justify-end gap-2 text-left">
            <div>
              <label htmlFor="processos-espera" className="text-xs font-medium">
                Esperar entre uma consulta e outra (minutos)
              </label>
              <input
                id="processos-espera"
                type="number"
                min={5}
                max={240}
                inputMode="numeric"
                value={espera}
                onChange={(e) => setEspera(e.target.value)}
                className={cursoInputCls}
              />
            </div>
            <button
              type="button"
              disabled={salvarConfig.isPending}
              onClick={() => salvarConfig.mutate()}
              className={`${clubeBtnPrimaryCls} shrink-0`}
            >
              Salvar
            </button>
          </div>
          <p className="mt-1 text-left text-xs leading-relaxed text-[var(--dim)]">
            Não há um tempo oficial publicado pela PF ou pelo gov.br para trocar de conta no mesmo navegador — o valor inicial é de {esperaMinutos} minutos (estimativa prudente). Se na prática o portal liberar antes, ou pedir mais tempo, ajuste aqui.
          </p>
        </div>
      )}

      {/* Extensão do Chrome — consulta automática numa aba normal, sem
          janelinha (pedido do Felipe, 10/12/2026). Sem ela, o botão
          "Consultar" continua abrindo o portal para o login manual. */}
      <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Extensão Tiro Fácil — Consulta de Processos {extensaoInstalada ? "✓ instalada" : ""}
        </h3>
        <p className="mt-1 text-sm font-bold">
          Status: {extensaoInstalada ? "instalada ✓" : "não detectada nesta página"}
        </p>
        {/* Mobile (pedido do Felipe, 11/12/2026): só a frase curta —
            sem passo a passo de instalação nem avisos. */}
        <p className="mt-1 text-sm leading-relaxed sm:hidden">
          Na versão mobile não tem extensão para o Chrome. A consulta automática só funciona no computador!
        </p>
        {/* Computador: sem o texto longo — só o essencial e o botão de baixar. */}
        <div className="hidden sm:block">
          {extensaoInstalada ? (
            <p className="mt-1 text-sm leading-relaxed">
              Extensão instalada. A consulta automática funciona neste computador.
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed">
              Para a consulta automática, instale a extensão no Chrome (computador):{" "}
              <a href="/extensao/tiro-facil-processos.zip?v=0.1.5" download className="font-bold underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4">Baixar extensão — versão 0.1.5</a>
            </p>
          )}
          {!extensaoInstalada && (
            <button
              type="button"
              disabled={verificandoExtensao}
              onClick={verificarExtensao}
              className={`${clubeBtnSecondarySmCls} mt-3`}
            >
              {verificandoExtensao ? "Verificando…" : "Já instalei — verificar novamente"}
            </button>
          )}
        </div>
        {extensaoAviso && (
          <p className="mt-2 hidden text-sm leading-relaxed text-[var(--dim)] sm:block">{extensaoAviso}</p>
        )}
      </div>

      {/* Credenciais da consulta MANUAL (sem extensão): o portal abre
          e elas aparecem aqui em cima, para copiar no login manual.
          Com a extensão, a senha nunca aparece aqui. A visualização
          por botão ("Ver CPF e senha gov.br salvos") fica DENTRO de
          "Editar dados, status e observação" — ver o bloco da edição
          abaixo. */}
      {credenciais && credenciaisOrigem === "manual" && (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-800 dark:bg-amber-900/20">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Credenciais de {credenciais.nome} — use no login do portal
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Só você vê estas credenciais. Não compartilhe a tela com elas abertas.
            {credenciais.consentimento ? ` Autorização registrada: ${credenciais.consentimento}.` : ""}
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2.5">
              <span className="text-sm"><strong>CPF:</strong> {credenciais.cpf || "—"}</span>
              {credenciais.cpf && (
                <button type="button" onClick={() => copiar(credenciais.cpf, "CPF")} className="shrink-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold">
                  {copiado === "CPF" ? "Copiado!" : "Copiar"}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2.5">
              <span className="text-sm"><strong>Senha gov.br:</strong> {credenciais.senhaGov || "—"}</span>
              {credenciais.senhaGov && (
                <button type="button" onClick={() => copiar(credenciais.senhaGov, "senha")} className="shrink-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold">
                  {copiado === "senha" ? "Copiada!" : "Copiar"}
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setCredenciais(null); setCredenciaisOrigem(null); }}
            className={`${clubeBtnSecondarySmCls} mt-3`}
          >
            Esconder credenciais
          </button>
        </div>
      )}

      {erro && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {erro}
        </p>
      )}
      {okMsg && (
        <p className="mt-4 rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-700 dark:bg-green-900/30 dark:text-green-300">
          {okMsg}
        </p>
      )}

      {/* Cadastrar cliente — oculto por padrão, abre com 1 clique, para a
          listagem ficar limpa. */}
      <button
        type="button"
        aria-expanded={mostrarCadastro}
        onClick={() => setMostrarCadastro(!mostrarCadastro)}
        className={`${clubeBtnSecondaryCls} mt-4 w-full`}
      >
        {mostrarCadastro ? "− Fechar cadastro de cliente" : "+ Cadastrar cliente"}
      </button>
      {mostrarCadastro && (
      <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Cadastrar cliente
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="processos-novo-nome" className="text-sm font-medium">Nome do cliente</label>
            <input id="processos-novo-nome" type="text" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Nome completo" className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="processos-novo-cpf" className="text-sm font-medium">CPF (opcional)</label>
            <input id="processos-novo-cpf" type="text" inputMode="numeric" value={novoCpf} onChange={(e) => setNovoCpf(e.target.value)} placeholder="000.000.000-00" className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="processos-novo-tipo" className="text-sm font-medium">Sistema do processo</label>
            <select id="processos-novo-tipo" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value)} className={cursoInputCls}>
              <option value="portal">Portal PF — CAC (serviços novos)</option>
              <option value="cac">Sinarm-CAC (processos CAC antigos)</option>
              <option value="defesa">Sinarm — Defesa Pessoal (posse, porte, aquisição…)</option>
            </select>
          </div>
          <div>
            <label htmlFor="processos-novo-numero" className="text-sm font-medium">Nº do requerimento / processo (opcional)</label>
            <input id="processos-novo-numero" type="text" value={novoNumero} onChange={(e) => setNovoNumero(e.target.value)} placeholder="Número do comprovante" className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="processos-novo-whatsapp" className="text-sm font-medium">WhatsApp do cliente (opcional)</label>
            <input id="processos-novo-whatsapp" type="tel" inputMode="tel" value={novoWhatsapp} onChange={(e) => setNovoWhatsapp(e.target.value)} placeholder="(22) 99999-9999" className={cursoInputCls} />
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              Usado pelo botão “Enviar status no WhatsApp”, depois da consulta.
            </p>
          </div>
          <div>
            <label htmlFor="processos-novo-senha" className="text-sm font-medium">Senha gov.br do cliente</label>
            <CampoSenha id="processos-novo-senha" autoComplete="new-password" value={novoSenha} onChange={(e) => setNovoSenha(e.target.value)} placeholder="Senha da conta gov.br dele" className={cursoInputCls} />
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              Fica cifrada e só você consegue ver. Sem ela, você vai precisar pedir a senha ao cliente a cada consulta.
            </p>
          </div>
          <div>
            <label htmlFor="processos-novo-consentimento" className="text-sm font-medium">Autorização do cliente {novoSenha ? "(obrigatória com senha)" : "(obrigatória se salvar a senha)"}</label>
            <input id="processos-novo-consentimento" type="text" value={novoConsentimento} onChange={(e) => setNovoConsentimento(e.target.value)} placeholder="Ex.: Autorizado pelo cliente no WhatsApp em 10/12/2026" className={cursoInputCls} />
          </div>
          <button
            type="button"
            disabled={!novoNome.trim() || criar.isPending}
            onClick={() => criar.mutate()}
            className={`${clubeBtnPrimaryCls} w-full`}
          >
            {criar.isPending ? "Adicionando…" : "Adicionar cliente"}
          </button>
        </div>
      </div>
      )}

      {/* Lista de clientes. */}
      <h3 className="mt-6 font-[family-name:var(--font-display)] text-base font-bold">
        Clientes ({clientes.length})
      </h3>
      {lista.isPending && <p className="mt-2 text-sm text-[var(--dim)]">Carregando…</p>}
      {lista.data && clientes.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhum cliente cadastrado ainda. Toque em “Cadastrar cliente” acima.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-3">
        {clientes.map((c) => (
          <li key={c.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="font-[family-name:var(--font-display)] text-base font-bold">{c.nome}</p>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {c.tipoLabel}
                  {c.cpf ? ` • CPF ${c.cpf}` : ""}
                  {c.numeroProcesso ? ` • Processo ${c.numeroProcesso}` : ""}
                </p>
                <p className="mt-1 text-sm">
                  {c.temSenha ? "Senha gov.br salva ✓" : "Sem senha salva"} 
                  {c.consentimento ? ` • Autorização: ${c.consentimento}` : ""}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1 sm:shrink-0 sm:items-end sm:text-right">
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${c.status ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                  {c.status || "Sem status"}
                </span>
                {/* Última consulta ao lado do status (pedido do Felipe,
                    10/12/2026 às 11:12): campo automático, não editável —
                    a data/hora da última vez que clicou em "Consultar".
                    O tempo para a próxima consulta fica SOMENTE no cartão
                    do topo da guia, não aqui. */}
                <p className="text-xs text-[var(--dim)]">
                  Última consulta: <strong className="font-semibold text-[var(--text)] tabular-nums">{formatarUltimaConsulta(c.ultimaConsultaEm)}</strong>
                </p>
                {/* Selo de 2FA (pedido do Felipe, 10/12/2026 às 12:47):
                    aparece AUTOMATICAMENTE quando a extensão vê a tela
                    do código de duas etapas do gov.br numa consulta
                    deste cliente. Sem selo não quer dizer que não tem
                    — só que a extensão nunca viu a tela do código. */}
                {c.temVerificacaoDuasEtapas && (
                  <span
                    title={`Verificação em duas etapas detectada pela extensão em ${formatarDataHora(c.verificacaoDetectadaEm)} — o gov.br pede o código do cliente a cada login neste navegador.`}
                    className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                  >
                    Verificação em duas etapas
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => consultar(c)}
              className={`${clubeBtnPrimaryCls} mt-3 w-full`}
            >
              {extensaoInstalada ? "Consultar processo (extensão)" : "Consultar processo no portal da PF"}
            </button>
            <p className="mt-1.5 text-center text-xs text-[var(--dim)]">
              {extensaoInstalada ? "A extensão abre o portal numa aba normal do Chrome e preenche o login gov.br. Se pedir verificação, resolva na aba do portal." : "Abre o portal em uma nova aba. As credenciais salvas aparecem aqui, para usar no login manual. Com a extensão instalada, o login é automático na aba normal."}
            </p>
            {/* O botão "Ver CPF e senha gov.br salvos" NÃO fica mais
                aqui no cartão (pedido do Felipe, 10/12/2026) — ele
                está dentro de "Editar dados, status e observação",
                abaixo. Só quem abrir a edição vê CPF e senha. */}

            {/* Enviar status no WhatsApp (pedido do Felipe, 10/12/2026):
                aparece depois da consulta — abre o WhatsApp do cliente
                com a mensagem pronta (status + data/hora da última
                consulta). Sem WhatsApp cadastrado, avisa para cadastrar
                em "Editar dados" em vez de abrir link quebrado. */}
            {c.ultimaConsultaEm && (
              normalizarWhatsApp(c.whatsapp ?? "") ? (
                <a
                  href={`https://wa.me/${normalizarWhatsApp(c.whatsapp)}?text=${encodeURIComponent(mensagemStatusWhatsApp(c, nomeAssinante))}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`${clubeBtnWhatsCls} mt-2 w-full`}
                >
                  Enviar status no WhatsApp
                </a>
              ) : (
                <p className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-center text-sm text-[var(--dim)]">
                  Cadastre o WhatsApp do cliente em “Editar dados” para enviar o status no WhatsApp.
                </p>
              )
            )}

            {editandoId === c.id ? (
              <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border)] pt-4">
                {/* CPF e senha gov.br salvos — só dentro da edição
                    (pedido do Felipe, 10/12/2026): o botão busca as
                    credenciais decifradas (só o dono logado) e mostra
                    aqui dentro, com copiar. Fora da edição, o cartão
                    só mostra "Senha gov.br salva ✓". */}
                {credenciais?.id === c.id && credenciaisOrigem === "edicao" ? (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-sm dark:border-amber-800 dark:bg-amber-900/20">
                    <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                      Credenciais de {credenciais.nome} — use no login do portal
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                      Só você vê estas credenciais. Não compartilhe a tela com elas abertas.
                      {credenciais.consentimento ? ` Autorização registrada: ${credenciais.consentimento}.` : ""}
                    </p>
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2.5">
                        <span className="text-sm"><strong>CPF:</strong> {credenciais.cpf || "—"}</span>
                        {credenciais.cpf && (
                          <button type="button" onClick={() => copiar(credenciais.cpf, "CPF")} className="shrink-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold">
                            {copiado === "CPF" ? "Copiado!" : "Copiar"}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface)] px-3 py-2.5">
                        <span className="text-sm"><strong>Senha gov.br:</strong> {credenciais.senhaGov || "—"}</span>
                        {credenciais.senhaGov && (
                          <button type="button" onClick={() => copiar(credenciais.senhaGov, "senha")} className="shrink-0 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-bold">
                            {copiado === "senha" ? "Copiada!" : "Copiar"}
                          </button>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setCredenciais(null); setCredenciaisOrigem(null); }}
                      className={`${clubeBtnSecondarySmCls} mt-3`}
                    >
                      Esconder credenciais
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => verCredenciais(c)}
                    className={`${clubeBtnSecondaryCls} w-full`}
                  >
                    Ver CPF e senha gov.br salvos
                  </button>
                )}
                <div>
                  <label htmlFor={`processos-ed-nome-${c.id}`} className="text-sm font-medium">Nome</label>
                  <input id={`processos-ed-nome-${c.id}`} type="text" value={rascunho.nome} onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })} className={cursoInputCls} />
                </div>
                <div>
                  <label htmlFor={`processos-ed-cpf-${c.id}`} className="text-sm font-medium">CPF</label>
                  <input id={`processos-ed-cpf-${c.id}`} type="text" inputMode="numeric" value={rascunho.cpf} onChange={(e) => setRascunho({ ...rascunho, cpf: e.target.value })} className={cursoInputCls} />
                </div>
                <div>
                  <label htmlFor={`processos-ed-tipo-${c.id}`} className="text-sm font-medium">Sistema do processo</label>
                  <select id={`processos-ed-tipo-${c.id}`} value={rascunho.tipo} onChange={(e) => setRascunho({ ...rascunho, tipo: e.target.value })} className={cursoInputCls}>
                    <option value="portal">Portal PF — CAC (serviços novos)</option>
                    <option value="cac">Sinarm-CAC (processos CAC antigos)</option>
                    <option value="defesa">Sinarm — Defesa Pessoal (posse, porte, aquisição…)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={`processos-ed-numero-${c.id}`} className="text-sm font-medium">Nº do requerimento / processo</label>
                  <input id={`processos-ed-numero-${c.id}`} type="text" value={rascunho.numeroProcesso} onChange={(e) => setRascunho({ ...rascunho, numeroProcesso: e.target.value })} className={cursoInputCls} />
                </div>
                <div>
                  <label htmlFor={`processos-ed-whatsapp-${c.id}`} className="text-sm font-medium">WhatsApp do cliente</label>
                  <input id={`processos-ed-whatsapp-${c.id}`} type="tel" inputMode="tel" value={rascunho.whatsapp} onChange={(e) => setRascunho({ ...rascunho, whatsapp: e.target.value })} placeholder="(22) 99999-9999" className={cursoInputCls} />
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                    Usado pelo botão “Enviar status no WhatsApp”, depois da consulta.
                  </p>
                </div>
                <div>
                  <label htmlFor={`processos-ed-senha-${c.id}`} className="text-sm font-medium">Senha gov.br do cliente {c.temSenha ? "(salva — deixe em branco para manter)" : ""}</label>
                  <CampoSenha id={`processos-ed-senha-${c.id}`} autoComplete="new-password" value={rascunho.senhaGov} onChange={(e) => setRascunho({ ...rascunho, senhaGov: e.target.value })} placeholder={c.temSenha ? "Em branco = mantém a senha salva" : "Senha da conta gov.br dele"} className={cursoInputCls} />
                </div>
                <div>
                  <label htmlFor={`processos-ed-consentimento-${c.id}`} className="text-sm font-medium">Autorização do cliente {rascunho.senhaGov ? "(obrigatória com senha nova)" : ""}</label>
                  <input id={`processos-ed-consentimento-${c.id}`} type="text" value={rascunho.consentimento} onChange={(e) => setRascunho({ ...rascunho, consentimento: e.target.value })} placeholder="Ex.: Autorizado pelo cliente no WhatsApp em 10/12/2026" className={cursoInputCls} />
                  {c.consentimento && (
                    <p className="mt-1.5 text-xs text-[var(--dim)]">Autorização registrada: {c.consentimento}</p>
                  )}
                </div>
                <div>
                  <label htmlFor={`processos-ed-status-${c.id}`} className="text-sm font-medium">Status do processo</label>
                  <input id={`processos-ed-status-${c.id}`} type="text" value={rascunho.status} onChange={(e) => setRascunho({ ...rascunho, status: e.target.value })} placeholder="Ex.: Em análise, Exigência, Deferido…" className={cursoInputCls} />
                </div>
                <div>
                  <label htmlFor={`processos-ed-obs-${c.id}`} className="text-sm font-medium">Observação — o que foi visto na consulta</label>
                  <textarea
                    id={`processos-ed-obs-${c.id}`}
                    rows={3}
                    value={rascunho.observacao}
                    onChange={(e) => setRascunho({ ...rascunho, observacao: e.target.value })}
                    placeholder={`Ex.: Consultado em ${formatarDataHora(c.ultimaConsultaEm)} — processo em análise, sem exigência.`}
                    className={cursoInputCls}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={salvarEdicao.isPending}
                    onClick={() => salvarEdicao.mutate()}
                    className={`${clubeBtnPrimaryCls} flex-1`}
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditandoId(null); setCredenciais(null); setCredenciaisOrigem(null); }}
                    className={clubeBtnSecondaryCls}
                  >
                    Cancelar
                  </button>
                </div>
                <button
                  type="button"
                  disabled={remover.isPending}
                  onClick={() => {
                    if (window.confirm(`Remover ${c.nome} da consulta de processos?`)) remover.mutate(c.id);
                  }}
                  className="rounded-xl px-4 py-2 text-sm font-bold text-red-600 underline decoration-red-300 underline-offset-4 disabled:opacity-50"
                >
                  Remover cliente
                </button>
              </div>
            ) : (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                {c.observacao && (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.observacao}</p>
                )}
                <button
                  type="button"
                  onClick={() => comecarEdicao(c)}
                  className={`${clubeBtnSecondaryCls} mt-2`}
                >
                  Editar dados, status e observação
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      </div>
      )}
    </section>
  );
}

// Termo de autorização — uso da senha gov.br pelo despachante e
// ciência do prazo da PF (pedido do Felipe, 10/12/2026, guia
// Despachante). Fluxo IGUAL ao do Termo de Curso do clube (pedido
// dele em 10/12/2026 às 12:32, porque o cliente não consegue assinar
// pelo computador): o despachante fixa o nome e salva a assinatura
// uma vez só, informa só o WhatsApp do cliente e cria o termo —
// nasce um link único (uso único, válido por 72 horas) e o botão abre
// o WhatsApp do cliente com a mensagem pronta. O cliente abre o link
// no celular, preenche nome e CPF, assina com o dedo e envia; o termo
// preenchido volta para o painel abaixo, já com a assinatura do
// cliente, pronto para imprimir — e o PDF baixa com a assinatura do(a)
// despachante já salva. Nada de o cliente assinar no computador do
// despachante. As 5 cláusulas são as mesmas de antes (fonte única em
// client/src/icpSign.ts, TERMO_AUTORIZACAO_GOV_CLAUSULAS).
// ATENÇÃO: o texto do termo não substitui a revisão de um advogado.
function TermoAutorizacaoGovView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const queryClient = useQueryClient();
  const { copied, copy } = useCopyText();
  // Aberta pelo menu do painel da guia Despachante (open/onToggle): sem
  // essas props, a seção abre e fecha sozinha, como antes — mesmo molde
  // da seção do Termo de Curso no painel do clube.
  // Nome do(a) despachante FIXO, definido uma vez só: fica gravado
  // no servidor, entra em todos os termos e o cliente nunca preenche
  // o despachante (ele só informa nome e CPF). Junto fica a assinatura
  // cadastrada do(a) despachante — uma vez só, em todos os termos.
  const [despachante, setDespachante] = useState("");
  const [despachanteMsg, setDespachanteMsg] = useState("");
  const [despachanteError, setDespachanteError] = useState("");
  // Identificação de quem assina pelo(a) despachante / clube de tiro
  // (nos moldes do Termo de Curso): CPF ou CNPJ + CR do clube
  // (opcional). Aparece junto do nome no termo e embaixo da assinatura.
  const [identTipo, setIdentTipo] = useState<"cpf" | "cnpj">("cpf");
  const [identNumero, setIdentNumero] = useState("");
  const [clubeCr, setClubeCr] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoMsg, setLogoMsg] = useState("");
  const [logoError, setLogoError] = useState("");
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [assinaturaUrl, setAssinaturaUrl] = useState<string | null>(null);
  const [sigMsg, setSigMsg] = useState("");
  const [sigError, setSigError] = useState("");
  const assinaturaRef = useRef<SignaturePadHandle>(null);
  const settingsLoadedRef = useRef(false);
  const [whatsapp, setWhatsapp] = useState("");
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState<{ token: string; whatsapp: string } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  // (pedido do Felipe, 10/12/2026 às 14:56): o cadastro do despachante
  // (nome fixo, CPF/CNPJ + CR, logo e assinatura) NÃO fica aberto na
  // tela — fica escondido atrás do botão "Editar dados do despachante".
  // Visíveis ficam só o painel para enviar o termo (WhatsApp + criar)
  // e os termos recebidos. Fechado por padrão.
  const [mostrarCadastroDespachante, setMostrarCadastroDespachante] = useState(false);
  const [internalOpen, setInternalOpen] = useState(true);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [pdfErro, setPdfErro] = useState("");

  const settings = useQuery({
    queryKey: ["gov-term-settings"],
    queryFn: () => api.getGovTermSettings(),
  });

  useEffect(() => {
    if (!settingsLoadedRef.current && settings.data) {
      settingsLoadedRef.current = true;
      setDespachante(settings.data.despachante ?? "");
      setAssinaturaUrl(settings.data.assinaturaUrl ?? null);
      setLogoUrl(settings.data.logoUrl ?? null);
      setIdentTipo(settings.data.identTipo === "cnpj" ? "cnpj" : "cpf");
      setIdentNumero(settings.data.identNumero ?? "");
      setClubeCr(settings.data.clubeCr ?? "");
    }
  }, [settings.data]);

  const saveDespachante = useMutation({
    mutationFn: async () => await api.saveGovTermSettings({ despachante, identTipo, identNumero, clubeCr }),
    onSuccess: (res) => {
      setDespachanteMsg(`Nome do(a) despachante fixado: ${res.despachante}${res.identNumero ? ` — ${formatarIdentDespachante(res.identTipo, res.identNumero, res.clubeCr)}` : ""}. Os termos novos (e os ainda aguardando preenchimento) já saem com ele — o cliente não preenche o despachante.`);
      setDespachanteError("");
      queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
      queryClient.invalidateQueries({ queryKey: ["gov-terms"] });
    },
    onError: (e) =>
      setDespachanteError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível salvar o nome do(a) despachante. Tente de novo.",
      ),
  });

  function handleSaveDespachante() {
    if (!despachante.trim() || despachante.trim().length < 2) {
      setDespachanteError("Informe o nome do(a) despachante para fixar no termo.");
      setDespachanteMsg("");
      return;
    }
    setDespachanteError("");
    setDespachanteMsg("");
    saveDespachante.mutate();
  }

  const uploadLogo = useMutation({
    mutationFn: async (file: File) => await api.uploadGovTermLogo(file),
    onSuccess: (res) => {
      if (res.ok) {
        setLogoUrl(res.logoUrl ?? null);
        setLogoMsg("Logo salva — ela já aparece no termo do cliente e no termo impresso.");
        setLogoError("");
        queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
      } else {
        setLogoError(res.message || "Não foi possível salvar a logo. Tente de novo.");
        setLogoMsg("");
      }
    },
    onError: (e) => {
      setLogoError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a logo. Tente de novo.");
      setLogoMsg("");
    },
  });

  const removeLogo = useMutation({
    mutationFn: async () => await api.removeGovTermLogo(),
    onSuccess: () => {
      setLogoUrl(null);
      setLogoMsg("Logo removida.");
      setLogoError("");
      queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
    },
  });

  const saveAssinatura = useMutation({
    mutationFn: async () => {
      const url = assinaturaRef.current?.toDataURL() ?? "";
      const comma = url.indexOf(",");
      const b64 = comma >= 0 ? url.slice(comma + 1) : url;
      return await api.saveGovTermSignature({ dataBase64: b64 });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setAssinaturaUrl(res.assinaturaUrl ?? null);
        assinaturaRef.current?.clear();
        setSigMsg("Assinatura do(a) despachante / clube de tiro salva — ela já aparece automaticamente em todos os termos, na linha “Despachante / Clube de Tiro”, junto da assinatura do cliente. Não precisa assinar de novo a cada termo.");
        setSigError("");
        queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
      } else {
        setSigError(res.message || "Não foi possível salvar a assinatura. Tente de novo.");
        setSigMsg("");
      }
    },
    onError: (e) => {
      setSigError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a assinatura. Tente de novo.");
      setSigMsg("");
    },
  });

  const removeAssinatura = useMutation({
    mutationFn: async () => await api.removeGovTermSignature(),
    onSuccess: () => {
      setAssinaturaUrl(null);
      setSigMsg("Assinatura do(a) despachante removida — os termos voltam a sair só com a linha em branco para assinar no papel.");
      setSigError("");
      queryClient.invalidateQueries({ queryKey: ["gov-term-settings"] });
    },
  });

  function handleSaveAssinatura() {
    if (!assinaturaRef.current || assinaturaRef.current.isEmpty()) {
      setSigError("Assine na caixa para salvar a assinatura do(a) despachante.");
      setSigMsg("");
      return;
    }
    setSigError("");
    setSigMsg("");
    saveAssinatura.mutate();
  }

  const list = useQuery({
    queryKey: ["gov-terms"],
    queryFn: () => api.listGovTerms({}),
    refetchInterval: 5000,
  });

  const detail = useQuery({
    queryKey: ["gov-term-detail", selectedId],
    queryFn: () => api.getGovTermDetail({ id: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });

  const create = useMutation({
    mutationFn: async () => await api.createGovTerm({ whatsapp }),
    onSuccess: (res) => {
      setCreated({ token: res.token, whatsapp: res.whatsapp });
      setWhatsapp("");
      queryClient.invalidateQueries({ queryKey: ["gov-terms"] });
    },
    onError: (e) =>
      setFormError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível criar o termo. Tente de novo.",
      ),
  });

  const expire = useMutation({
    mutationFn: async (id: number) => await api.closeGovTerm({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gov-terms"] });
    },
  });

  function handleCreate() {
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      setFormError("Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777.");
      return;
    }
    setFormError("");
    setCreated(null);
    create.mutate();
  }

  const createdLink = created ? termoGovLinkPara(created.token) : "";
  // (pedido do Felipe, 10/12/2026 às 12:36, ampliado): a mensagem é
  // enviada pelo(a) despachante ao cliente, então ela se apresenta
  // com o nome dele(a) fixado nas configurações — "Aqui é o [nome]" —
  // e não como mensagem genérica. Sem nome fixado, mantém o texto
  // antigo, para a frase nunca sair quebrada.
  // (pedido do Felipe, 10/12/2026 às 14:51, com print da mensagem):
  // logo depois da apresentação vem "Assine o termo de Autorização",
  // antes de explicar o termo e o link.
  const nomeDespachanteMsg = despachante.trim();
  const createdWaText = created
    ? `Olá! ${nomeDespachanteMsg ? `Aqui é o ${nomeDespachanteMsg} — ` : ""}Assine o termo de Autorização. Para autorizar o uso da sua senha gov.br e confirmar que você entende que o prazo do processo depende da Polícia Federal, preencha o seu termo neste link (ele é único, só seu, e vale por 72 horas): ${createdLink}\n\nPreencha o seu nome completo e o CPF, anexe uma foto do seu documento com foto (CNH ou identidade) e assine com o dedo na tela ou pelo gov.br. O termo preenchido volta para o despachante, já com a sua assinatura — o despachante só imprime.`
    : "";

  const det = detail.data?.found ? detail.data : null;
  const detCpf = (() => {
    if (!det) return "";
    try {
      const p = JSON.parse(det.dados ?? "{}") as Record<string, unknown>;
      return typeof p.cpf === "string" ? p.cpf : "";
    } catch {
      return "";
    }
  })();
  const detDataExtenso = det?.submittedAt
    ? new Date(det.submittedAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })
    : "";

  async function baixarPdfTermo() {
    if (!det) return;
    setPdfErro("");
    setGerandoPdf(true);
    try {
      // Termo + documento com foto na mesma folha A4 (igual ao Termo
      // de Curso): baixa o documento anexado e embute reduzido embaixo.
      let anexo: { bytes: Uint8Array; tipo: string; nome?: string } | null = null;
      let avisoAnexo: string | null = null;
      if (det.documentoUrl) {
        const bytes = await buscarBytesImagem(det.documentoUrl);
        if (bytes) {
          anexo = { bytes, tipo: det.documentoTipo ?? "", nome: det.documentoNome ?? "" };
        } else {
          avisoAnexo = "O documento anexado não pôde ser baixado — o PDF saiu só com o termo. Baixe o documento original e imprima junto.";
        }
      }
      const dados = {
        nome: det.nomeCliente || "",
        cpf: detCpf,
        despachante: det.despachante || "",
        data: detDataExtenso,
        assinaturaClienteUrl: det.assinaturaUrl ?? null,
        assinaturaDespachanteUrl: det.assinaturaDespachanteUrl ?? null,
        tiroFacilLogoUrl,
        logoUrl: det.logoUrl ?? null,
        despachanteIdent: formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr),
      };
      const res = await gerarPdfTermoAutorizacaoGovComAnexo(dados, anexo);
      baixarArquivo(res.bytes, nomeArquivoTermoAutorizacaoGov(det.nomeCliente || "termo"), "application/pdf");
      if (res.aviso || avisoAnexo) setPdfErro(res.aviso || avisoAnexo || "");
    } catch {
      setPdfErro("Não foi possível gerar o PDF. Tente de novo.");
    } finally {
      setGerandoPdf(false);
    }
  }

  return (
    <section className={`${cursoCardCls} mt-6`} aria-label="Contrato / Termo de autorização">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Contrato / Termo de autorização"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <FileText aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Contrato / Termo de autorização
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
      <div className="mt-4">
      <button
        type="button"
        aria-expanded={mostrarCadastroDespachante}
        onClick={() => setMostrarCadastroDespachante(!mostrarCadastroDespachante)}
        className={`${clubeBtnSecondaryCls} mt-4 w-full`}
      >
        {mostrarCadastroDespachante ? "− Fechar dados do despachante" : "Editar dados do despachante"}
      </button>
      {settings.data && !settings.data.despachante && !mostrarCadastroDespachante && (
        <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
          Nenhum despachante fixado ainda — toque em “Editar dados do despachante” para cadastrar o nome, a logo e a assinatura que saem em todos os termos.
        </p>
      )}
      {mostrarCadastroDespachante && (
      <div className="mt-4 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <div>
          <label htmlFor="termo-gov-despachante-fixo" className="text-sm font-bold">
            Nome do(a) despachante (fixo no termo)
          </label>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Você define uma vez só e ele fica fixo em todos os termos — o
            cliente não preenche o despachante, só o nome completo e o CPF.
            Pode editar aqui quando precisar: termos novos e os ainda
            aguardando preenchimento passam a sair com o nome novo.
          </p>
          <input
            id="termo-gov-despachante-fixo"
            type="text"
            value={despachante}
            onChange={(e) => setDespachante(e.target.value)}
            placeholder="Ex.: Ricardo Almeida"
            className={`${cursoInputCls} mt-2`}
          />
          <button
            type="button"
            onClick={handleSaveDespachante}
            disabled={saveDespachante.isPending}
            className={`${clubeBtnPrimaryCls} mt-2`}
          >
            {saveDespachante.isPending ? "Salvando…" : "Fixar nome do(a) despachante"}
          </button>
          {settings.data && !settings.data.despachante && (
            <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
              Nenhum despachante fixado ainda — fixe o nome acima para o termo já sair com ele.
            </p>
          )}
          {despachanteMsg && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {despachanteMsg}
            </p>
          )}
          {despachanteError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {despachanteError}
            </p>
          )}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="termo-gov-ident-tipo" className="text-sm font-medium">
                CPF ou CNPJ de quem assina
              </label>
              <select
                id="termo-gov-ident-tipo"
                value={identTipo}
                onChange={(e) => setIdentTipo(e.target.value === "cnpj" ? "cnpj" : "cpf")}
                className={`${cursoInputCls} mt-1`}
              >
                <option value="cpf">CPF (pessoa física)</option>
                <option value="cnpj">CNPJ (clube de tiro / empresa)</option>
              </select>
            </div>
            <div>
              <label htmlFor="termo-gov-ident-numero" className="text-sm font-medium">
                Número do {identTipo === "cnpj" ? "CNPJ" : "CPF"}
              </label>
              <input
                id="termo-gov-ident-numero"
                type="text"
                inputMode="numeric"
                value={identNumero}
                onChange={(e) => setIdentNumero(e.target.value.replace(/\D/g, "").slice(0, 14))}
                placeholder={identTipo === "cnpj" ? "00.000.000/0000-00" : "000.000.000-00"}
                className={`${cursoInputCls} mt-1`}
              />
            </div>
          </div>
          <div className="mt-3">
            <label htmlFor="termo-gov-clube-cr" className="text-sm font-medium">
              CR do clube de tiro (opcional)
            </label>
            <input
              id="termo-gov-clube-cr"
              type="text"
              value={clubeCr}
              onChange={(e) => setClubeCr(e.target.value.slice(0, 40))}
              placeholder="Ex.: 123456 — só se o despachante for vinculado a um clube de tiro"
              className={`${cursoInputCls} mt-1`}
            />
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Nome, CPF ou CNPJ e CR aparecem junto do nome no termo e
              embaixo da assinatura “Despachante / Clube de Tiro” — nos
              moldes do Termo de Curso. Salve junto com o nome no botão
              acima.
            </p>
          </div>
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <p className="text-sm font-bold">Logo do(a) despachante / clube de tiro / instrutor</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            A logo aparece no topo do termo do cliente e no termo impresso,
            no canto superior direito. Pode ser a logo do despachante, do
            clube de tiro ou do instrutor.
          </p>
          {logoUrl ? (
            <div className="mt-3">
              <img
                src={logoUrl}
                alt="Logo cadastrada do(a) despachante / clube de tiro"
                className="h-16 w-auto max-w-full rounded-lg border border-[var(--border)] bg-white object-contain p-1"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => removeLogo.mutate()}
                  disabled={removeLogo.isPending}
                  className={clubeBtnSecondarySmCls}
                >
                  Remover a logo
                </button>
              </div>
            </div>
          ) : null}
          <label
            htmlFor="termo-gov-logo"
            className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-center text-sm font-semibold"
          >
            {uploadLogo.isPending ? "Enviando a logo…" : "Tocar para enviar a logo (JPG, PNG ou WebP, até 2 MB)"}
          </label>
          <input
            ref={logoInputRef}
            id="termo-gov-logo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Enviar a logo do(a) despachante / clube de tiro"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) uploadLogo.mutate(f);
              if (logoInputRef.current) logoInputRef.current.value = "";
            }}
          />
          {logoMsg && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {logoMsg}
            </p>
          )}
          {logoError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {logoError}
            </p>
          )}
        </div>
        <div className="border-t border-[var(--border)] pt-3">
          <p className="text-sm font-bold">Assinatura do(a) despachante / clube de tiro — salve uma vez só</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Assine uma vez só na caixa abaixo, com o dedo ou o mouse. A
            assinatura fica salva e aparece automaticamente em todos os
            termos, na linha “Despachante / Clube de Tiro” — junto da
            assinatura do cliente, o termo já sai completo para imprimir.
            Sem ela, o termo sai com a linha em branco para assinar no
            papel. O clube pode escolher: assinar pelo dedo aqui (fica
            salva) ou assinar pelo certificado digital ICP-Brasil A1 —
            a assinatura ICP é feita no termo já preenchido, no painel
            abaixo, e o PDF assinado fica guardado junto do termo.
          </p>
          {assinaturaUrl ? (
            <div className="mt-3">
              <img
                src={assinaturaUrl}
                alt="Assinatura cadastrada do(a) despachante"
                className="h-16 w-auto max-w-full rounded-lg border border-[var(--border)] bg-white object-contain"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => removeAssinatura.mutate()}
                  disabled={removeAssinatura.isPending}
                  className={clubeBtnSecondarySmCls}
                >
                  Remover a assinatura
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--dim)]">
                Para trocar, assine de novo na caixa abaixo e toque em
                salvar — a nova assinatura substitui esta em todos os termos.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
              Nenhuma assinatura do(a) despachante / clube de tiro cadastrada ainda — sem ela, o termo
              impresso sai com a linha “Despachante / Clube de Tiro” em branco para assinar
              no papel.
            </p>
          )}
          <div className="mt-3">
            <SignaturePad ref={assinaturaRef} />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => assinaturaRef.current?.clear()}
              className={`${clubeBtnSecondarySmCls} shrink-0`}
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={handleSaveAssinatura}
              disabled={saveAssinatura.isPending}
              className={clubeBtnPrimarySmCls}
            >
              {saveAssinatura.isPending ? "Salvando…" : "Salvar assinatura do(a) despachante"}
            </button>
          </div>
          {sigMsg && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {sigMsg}
            </p>
          )}
          {sigError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {sigError}
            </p>
          )}
        </div>
      </div>
      )}

      <div className="mt-4 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
        <div>
          <label htmlFor="termo-gov-whatsapp" className="text-sm font-medium">
            WhatsApp do cliente (com DDD)
          </label>
          <input
            id="termo-gov-whatsapp"
            type="tel"
            inputMode="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="Ex.: 22 98888-7777"
            className={cursoInputCls}
          />
        </div>
        {formError && (
          <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
            {formError}
          </p>
        )}
        <button
          type="button"
          onClick={handleCreate}
          disabled={create.isPending}
          className={`${clubeBtnPrimaryCls} w-full`}
        >
          {create.isPending ? "Criando o termo…" : "Criar termo de autorização"}
        </button>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className={`${clubeBtnSecondaryCls} w-full`}
        >
          Ver como o cliente vê
        </button>
        <p className="text-xs leading-relaxed text-[var(--dim)]">
          Abre a prévia do formulário que o cliente responde no celular —
          com os campos, a assinatura com o dedo e o botão enviar — sem
          precisar de link único e sem consumir nenhum termo. A prévia é
          só visualização: nada é enviado.
        </p>
      </div>

      {created && (
        <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
            Termo criado para o WhatsApp {created.whatsapp}. Agora envie o
            link único ao cliente:
          </p>
          <p className="mt-2 break-all rounded-lg bg-white/70 px-3 py-2 text-xs text-emerald-900 dark:bg-black/20 dark:text-emerald-100">
            {createdLink}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <a
              href={waMeLink(created.whatsapp, createdWaText)}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]"
            >
              Enviar termo pelo WhatsApp
            </a>
            <button
              type="button"
              onClick={() => void copy("termo-gov-link", createdLink)}
              className={`${clubeBtnSecondaryCls} flex-1`}
            >
              {copied === "termo-gov-link" ? "Link copiado ✓" : "Copiar o link"}
            </button>
          </div>
          <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
            O link é de uso único: depois que o cliente enviar o termo, ele
            expira e não abre mais.
          </p>
        </div>
      )}

      <div className="mt-6 border-t border-[var(--border)] pt-4">
        <h3 className="font-[family-name:var(--font-display)] text-base font-extrabold">
          Painel de termos
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Os termos preenchidos voltam para cá, já com a assinatura do
          cliente, prontos para imprimir.
        </p>
        {list.isLoading && (
          <p className="mt-3 text-sm text-[var(--dim)]">Carregando os termos…</p>
        )}
        {list.data?.terms && list.data.terms.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Nenhum termo criado ainda. Crie o primeiro termo acima com o
            WhatsApp do cliente.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {(list.data?.terms ?? []).map((t: any) => {
            const badge =
              t.status === "preenchido"
                ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100"
                : t.status === "pendente"
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100"
                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
            const isSelected = selectedId === t.id;
            return (
              <li
                key={t.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {t.nomeCliente || `Cliente ${t.whatsapp}`}
                    </p>
                    <p className="text-xs text-[var(--dim)]">
                      WhatsApp {t.whatsapp} • criado em {fmtDateTimeBR(t.createdAt)}
                      {t.status === "pendente" &&
                        ` • link vale até ${fmtDateTimeBR(t.expiresAt)}`}
                      {t.status === "preenchido" &&
                        t.submittedAt &&
                        ` • enviado em ${fmtDateTimeBR(t.submittedAt)}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge}`}>
                    {TERMO_STATUS_LABEL[t.status] ?? t.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.status === "preenchido" && (
                    <button
                      type="button"
                      onClick={() => setSelectedId(isSelected ? null : t.id)}
                      aria-expanded={isSelected}
                      className={clubeBtnPrimarySmCls}
                    >
                      {isSelected ? "Fechar o termo" : "Ver termo e baixar o PDF"}
                    </button>
                  )}
                  {t.status === "pendente" && (
                    <button
                      type="button"
                      onClick={() => expire.mutate(t.id)}
                      disabled={expire.isPending}
                      className={clubeBtnSecondarySmCls}
                    >
                      Encerrar link
                    </button>
                  )}
                </div>
                {isSelected && t.status === "preenchido" && (
                  <div className="mt-3 border-t border-[var(--border)] pt-3">
                    {detail.isLoading && (
                      <p className="text-sm text-[var(--dim)]">Carregando o termo…</p>
                    )}
                    {det && (
                      <div className="flex flex-col gap-3">
                        <div className="rounded-xl bg-white p-4 text-[13px] leading-relaxed text-black shadow-inner sm:p-5">
                          {det.logoUrl ? (
                            <img
                              src={det.logoUrl}
                              alt="Logo do(a) despachante / clube de tiro"
                              className="mb-2 h-12 w-auto max-w-[160px] rounded-lg border border-neutral-200 bg-white object-contain p-0.5"
                            />
                          ) : null}
                          <p className="font-[family-name:var(--font-display)] text-[14px] font-extrabold tracking-wide">
                            TERMO DE AUTORIZAÇÃO
                          </p>
                          <p className="text-[12px] text-neutral-600">
                            Uso da senha gov.br pelo despachante e ciência do prazo da Polícia Federal
                          </p>
                          {det.despachante ? (
                            <p className="mt-1 text-[12px] font-bold">
                              {det.despachante}
                              {formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr)
                                ? ` — ${formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr)}`
                                : ""}
                            </p>
                          ) : null}
                          <p className="mt-2">
                            Eu, <strong>{det.nomeCliente || "—"}</strong>
                            {detCpf ? <>, CPF <strong>{detCpf}</strong></> : null}
                            , autorizo <strong>{det.despachante || "o(a) despachante"}</strong> a usar a senha da minha conta gov.br para os fins abaixo, e declaro que li, entendi e aceito as condições deste termo:
                          </p>
                          <ol className="mt-2 list-decimal space-y-1 pl-5">
                            {TERMO_AUTORIZACAO_GOV_CLAUSULAS.map((c) => (
                              <li key={c.slice(0, 24)}>{c}</li>
                            ))}
                          </ol>
                          <p className="mt-2">Data: <strong>{detDataExtenso || "—"}</strong>.</p>
                          {det.submittedAt && (
                            <p className="mt-1 text-[12px] text-neutral-600">
                              Enviado em: {fmtDateTimeBR(det.submittedAt)} — aceite registrado eletronicamente.
                            </p>
                          )}
                          <div className="mt-4 grid grid-cols-2 gap-4">
                            <div>
                              {det.assinaturaUrl ? (
                                <img src={det.assinaturaUrl} alt="Assinatura do cliente" className="h-12 w-auto max-w-full object-contain" />
                              ) : null}
                              <p className="border-t border-black pt-1 text-[12px] font-bold">{det.nomeCliente || "Cliente"}</p>
                              <p className="text-[11px] text-neutral-600">Assinatura do(a) cliente</p>
                            </div>
                            <div>
                              {det.assinaturaDespachanteUrl ? (
                                <img src={det.assinaturaDespachanteUrl} alt="Assinatura do(a) despachante / clube de tiro" className="h-12 w-auto max-w-full object-contain" />
                              ) : null}
                              <p className="border-t border-black pt-1 text-[12px] font-bold">{det.despachante || "Despachante"}</p>
                              <p className="text-[11px] text-neutral-600">Assinatura do(a) despachante / clube de tiro</p>
                              {formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr) ? (
                                <p className="text-[11px] text-neutral-600">{formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr)}</p>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        {det.documentoUrl &&
                          (det.documentoTipo === "application/pdf" ? (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento com foto anexado ({det.documentoNome})
                              </p>
                              <PdfViewer
                                src={det.documentoUrl}
                                ariaLabel="Documento com foto anexado pelo cliente"
                                labels={{
                                  loading: "Carregando o documento…",
                                  loadError: "Não foi possível carregar o documento.",
                                  pageError: "Não foi possível mostrar esta página do documento.",
                                  previousPage: "Página anterior",
                                  nextPage: "Próxima página",
                                  pageIndicator: (p: number, total: number) => `Página ${p} de ${total}`,
                                  navigationAriaLabel: "Páginas do documento",
                                  pageAriaLabel: (p: number, total: number) => `Página ${p} de ${total} do documento`,
                                }}
                              />
                            </div>
                          ) : (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento com foto anexado ({det.documentoNome})
                              </p>
                              <img
                                src={det.documentoUrl}
                                alt="Documento com foto anexado pelo cliente"
                                className="max-h-96 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
                              />
                            </div>
                          ))}
                        <button
                          type="button"
                          onClick={baixarPdfTermo}
                          disabled={gerandoPdf}
                          className={`${clubeBtnPrimaryCls} w-full`}
                        >
                          {gerandoPdf ? "Gerando PDF…" : "Baixar PDF do termo + documento"}
                        </button>
                        {pdfErro && (
                          <p role="alert" className="text-sm text-red-600">{pdfErro}</p>
                        )}
                        {det.pdfAssinadoGovUrl && (
                          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                              Assinado pelo gov.br ✓
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
                              O cliente assinou no Assinador oficial do gov.br
                              (assinatura digital com login gov.br) e devolveu
                              o PDF já assinado. Este é o documento válido —
                              não gere outro PDF por cima dele.
                            </p>
                            <a
                              href={det.pdfAssinadoGovUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                            >
                              Baixar o PDF assinado pelo gov.br
                            </a>
                            <p className="mt-2 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
                              Para validar a assinatura, confira o PDF em validar.iti.gov.br.
                            </p>
                          </div>
                        )}
                        <IcpTermoSign
                          termId={t.id}
                          titulo="Assinatura digital ICP-Brasil do clube de tiro (certificado A1)"
                          pdfGenerator={async () => {
                            // Mesmo método do botão "Baixar PDF do termo +
                            // documento" (e do Termo de Curso): o PDF que
                            // vai para a assinatura ICP já sai com o
                            // documento com foto do cliente embutido na
                            // mesma folha A4, para o arquivo assinado
                            // ficar completo — termo + documento.
                            let anexo: { bytes: Uint8Array; tipo: string; nome?: string } | null = null;
                            if (det.documentoUrl) {
                              const bytes = await buscarBytesImagem(det.documentoUrl);
                              if (bytes) anexo = { bytes, tipo: det.documentoTipo ?? "", nome: det.documentoNome ?? "" };
                            }
                            const dados = {
                              nome: det.nomeCliente || "",
                              cpf: detCpf,
                              despachante: det.despachante || "",
                              data: detDataExtenso,
                              assinaturaClienteUrl: det.assinaturaUrl ?? null,
                              assinaturaDespachanteUrl: det.assinaturaDespachanteUrl ?? null,
                              tiroFacilLogoUrl,
                              logoUrl: det.logoUrl ?? null,
                              despachanteIdent: formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr),
                            };
                            return (await gerarPdfTermoAutorizacaoGovComAnexo(dados, anexo)).bytes;
                          }}
                          nomeArquivoPdf={nomeArquivoTermoAutorizacaoGov(det.nomeCliente || "termo")}
                          pdfAssinadoIcpUrl={det.pdfAssinadoIcpUrl}
                          pdfAssinadoIcpNome={det.pdfAssinadoIcpNome}
                          pdfAssinadoIcpEm={det.pdfAssinadoIcpEm}
                          onUploadSignedPdf={(file, signerName) =>
                            api.uploadGovTermPdfAssinadoIcp(t.id, file, signerName)
                          }
                          onSigned={() => {
                            void detail.refetch();
                            void list.refetch();
                          }}
                          btnPrimarySmCls={clubeBtnPrimarySmCls}
                          btnSecondarySmCls={clubeBtnSecondarySmCls}
                        />
                        <p className="text-xs leading-relaxed text-[var(--dim)]">
                          O PDF sai em 1 página A4, com as duas assinaturas — a do cliente, feita no celular, e a do(a) despachante / clube de tiro, já salva — e o documento com foto do cliente reduzido na mesma folha. É só imprimir e arquivar. O clube pode assinar pelo dedo (salva uma vez só, acima) ou pelo certificado digital ICP-Brasil A1 (neste bloco): o .pfx e a senha nunca saem deste aparelho, só o PDF já assinado fica guardado junto do termo.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
        Este termo foi redigido como autorização e ciência, sem promessa de prazo ou de resultado. Antes de usar em massa, vale mostrar a um advogado de confiança.
      </p>

      {showPreview && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)]"
          role="dialog"
          aria-modal="true"
          aria-label="Prévia do termo do cliente"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm">
            <p className="min-w-0 text-sm font-bold">
              Prévia — como o cliente vê o termo
            </p>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className={`${clubeBtnPrimarySmCls} shrink-0`}
            >
              Fechar prévia
            </button>
          </div>
          <PublicGovTermView
            token=""
            preview
            previewDespachante={despachante}
            previewLogoUrl={logoUrl}
            previewIdentTipo={identTipo}
            previewIdentNumero={identNumero}
            previewClubeCr={clubeCr}
          />
        </div>
      )}
      </div>
      )}
    </section>
  );
}

// Guia "Despachantes" (antes "Processos", renomeada a pedido do Felipe em
// 10/12/2026 às 11:28): abre enxuta, só com o menu das 2 ferramentas —
// Consulta de processos e Contrato / Termo de autorização — no MESMO
// layout do painel da guia Clube de Tiro ("Painel do clube"): mesmo
// cartão (cursoCardCls), mesmo cabeçalho com ícone, mesmos botões de
// ferramenta com título, descrição e chevron, mesmo botão "Voltar ao menu
// do painel" e mesmos espaçamentos (pedido do Felipe, 10/12/2026).
// Tocar numa ferramenta abre só ela, abaixo do menu; a outra fica
// recolhida aqui. Nenhuma ferramenta fica solta na tela — e nenhuma
// função das duas telas mudou: a consulta continua a mesma de sempre
// (clientes, última consulta automática, observação editável, botão
// Consultar, extensão e temporizador informativo) e o termo continua o
// mesmo (cadastro do despachante recolhido, envio pelo WhatsApp e painel
// de termos).
// ---------------------------------------------------------------------------
// Despachante — Declaração de residência (pedido do Felipe, 10/12/2026,
// com mudança de plano em 11/12/2026): mesmo fluxo do Contrato / Termo
// de autorização — o despachante informa só o WhatsApp do cliente, a
// declaração vai pelo WhatsApp, o cliente preenche no celular (quem
// declara — sempre o proprietário do imóvel —, quem é declarado,
// endereço, vínculo e desde quando mora lá), anexa o documento DO
// DECLARANTE (CNH digital ou RG digital) e envia, SEM assinar no
// formulário. A declaração preenchida volta para o painel; o
// despachante baixa o PDF — com os quadrados "[ assinatura gov aqui ]"
// no lugar de cada assinatura — e envia para declarante e declarado
// assinarem pelo gov.br, fora do formulário. O nome do(a) despachante
// é o mesmo já fixado no termo gov.br (não há um cadastro separado aqui).
// ---------------------------------------------------------------------------
function DeclaracaoResidenciaView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const queryClient = useQueryClient();
  const { copied, copy } = useCopyText();
  const [whatsapp, setWhatsapp] = useState("");
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState<{ token: string; whatsapp: string } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [internalOpen, setInternalOpen] = useState(true);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [pdfErro, setPdfErro] = useState("");

  // Nome/logo/identificação do(a) despachante: os mesmos já fixados
  // no termo gov.br (api.getGovTermSettings) — sem cadastro duplicado.
  const settings = useQuery({
    queryKey: ["gov-term-settings"],
    queryFn: () => api.getGovTermSettings(),
  });

  const list = useQuery({
    queryKey: ["residencia-terms"],
    queryFn: () => api.listResidenciaTerms({}),
    refetchInterval: 5000,
  });

  const detail = useQuery({
    queryKey: ["residencia-term-detail", selectedId],
    queryFn: () => api.getResidenciaTermDetail({ id: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });

  const create = useMutation({
    mutationFn: async () => await api.createResidenciaTerm({ whatsapp }),
    onSuccess: (res) => {
      setCreated({ token: res.token, whatsapp: res.whatsapp });
      setWhatsapp("");
      queryClient.invalidateQueries({ queryKey: ["residencia-terms"] });
    },
    onError: (e) =>
      setFormError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível criar a declaração. Tente de novo.",
      ),
  });

  const expire = useMutation({
    mutationFn: async (id: number) => await api.closeResidenciaTerm({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["residencia-terms"] });
    },
  });

  function handleCreate() {
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      setFormError("Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777.");
      return;
    }
    setFormError("");
    setCreated(null);
    create.mutate();
  }

  const createdLink = created ? declaracaoResidenciaLinkPara(created.token) : "";
  const nomeDespachanteMsg = (settings.data?.despachante ?? "").trim();
  const createdWaText = created
    ? `Olá! ${nomeDespachanteMsg ? `Aqui é o ${nomeDespachanteMsg} — ` : ""}Preencha a sua Declaração de Residência neste link (ele é único, só seu, e vale por 72 horas): ${createdLink}\n\nPreencha quem está declarando (nome, CPF e RG — quem declara é sempre o proprietário do imóvel), quem é declarado (nome, CPF e RG), o endereço completo, o vínculo entre vocês e desde quando a pessoa mora no endereço. Anexe uma foto do documento de quem está declarando (CNH digital ou RG digital) e envie. Depois eu envio a declaração para vocês dois assinarem pelo gov.br.`
    : "";

  const det = detail.data?.found ? detail.data : null;
  const detDados: Record<string, string> = (() => {
    if (!det) return {};
    try {
      return JSON.parse(det.dados ?? "{}") as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const detDataExtenso = det?.submittedAt
    ? new Date(det.submittedAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const detResideDesde = detDados.resideDesde
    ? (() => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(detDados.resideDesde ?? "");
        return m ? `${m[3]}/${m[2]}/${m[1]}` : detDados.resideDesde;
      })()
    : "";
  const detEndereco = [detDados.logradouro, detDados.numero ? `nº ${detDados.numero}` : "", detDados.complemento, detDados.bairro, detDados.cidade && detDados.uf ? `${detDados.cidade}/${detDados.uf}` : detDados.cidade, detDados.cep ? `CEP ${detDados.cep}` : ""].filter(Boolean).join(", ");

  async function baixarPdfDeclaracao() {
    if (!det) return;
    setPdfErro("");
    setGerandoPdf(true);
    try {
      let anexo: { bytes: Uint8Array; tipo: string; nome?: string } | null = null;
      let avisoAnexo: string | null = null;
      if (det.documentoUrl) {
        const bytes = await buscarBytesImagem(det.documentoUrl);
        if (bytes) {
          anexo = { bytes, tipo: det.documentoTipo ?? "", nome: det.documentoNome ?? "" };
        } else {
          avisoAnexo = "O documento anexado não pôde ser baixado — o PDF saiu só com a declaração. Baixe o documento original e imprima junto.";
        }
      }
      const dados = {
        declaranteNome: detDados.declaranteNome || "",
        declaranteCpf: detDados.declaranteCpf || "",
        declaranteRg: detDados.declaranteRg || "",
        declaranteCondicao: detDados.declaranteCondicao || "proprietario",
        declaradoNome: detDados.declaradoNome || "",
        declaradoCpf: detDados.declaradoCpf || "",
        declaradoRg: detDados.declaradoRg || "",
        logradouro: detDados.logradouro || "",
        numero: detDados.numero || "",
        complemento: detDados.complemento || "",
        bairro: detDados.bairro || "",
        cidade: detDados.cidade || "",
        uf: detDados.uf || "",
        cep: detDados.cep || "",
        vinculo: detDados.vinculo || "",
        data: detDataExtenso,
        resideDesde: detDados.resideDesde || "",
        assinaturaDeclaranteUrl: det.assinaturaDeclaranteUrl ?? null,
        assinaturaDeclaradoUrl: det.assinaturaDeclaradoUrl ?? null,
        // O PDF do painel é o que o despachante envia para os dois
        // assinarem pelo gov.br: quadrados "[ assinatura gov aqui ]"
        // no lugar de cada assinatura, sem assinatura de dedo.
        espacoGovBr: true,
        tiroFacilLogoUrl,
        logoUrl: det.logoUrl ?? null,
        despachanteIdent: formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr),
        despachante: det.despachante || "",
      };
      const res = await gerarPdfDeclaracaoResidenciaComAnexo(dados, anexo);
      baixarArquivo(res.bytes, nomeArquivoDeclaracaoResidencia(detDados.declaradoNome || "declaracao"), "application/pdf");
      if (res.aviso || avisoAnexo) setPdfErro(res.aviso || avisoAnexo || "");
    } catch {
      setPdfErro("Não foi possível gerar o PDF. Tente de novo.");
    } finally {
      setGerandoPdf(false);
    }
  }

  return (
    <section className={`${cursoCardCls} mt-6`} aria-label="Declaração de residência">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Declaração de residência"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Home aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Declaração de residência
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            O cliente preenche no celular quem declara e quem é declarado,
            anexa o documento do declarante e envia — a declaração
            preenchida volta para cá; depois você envia o PDF para os
            dois assinarem pelo gov.br.
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
      <div className="mt-4">
      {settings.data && !settings.data.despachante && (
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          O nome do(a) despachante ainda não está fixado — ele aparece na
          declaração. Fixe em “Contrato / Termo de autorização”, no botão
          “Editar dados do despachante”.
        </p>
      )}

      <div className="mt-4">
        <label htmlFor="residencia-whatsapp" className="text-sm font-medium">
          WhatsApp do cliente
        </label>
        <input
          id="residencia-whatsapp"
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="22 98888-7777"
          inputMode="tel"
          className={`${cursoInputCls} mt-1`}
        />
        {formError && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">
            {formError}
          </p>
        )}
        <button
          type="button"
          onClick={handleCreate}
          disabled={create.isPending}
          className={`${clubeBtnPrimaryCls} mt-3 w-full`}
        >
          {create.isPending ? "Criando a declaração…" : "Criar declaração de residência"}
        </button>
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className={`${clubeBtnSecondaryCls} mt-2 w-full`}
        >
          Ver como o cliente vê
        </button>
      </div>

      {created && (
        <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
            Declaração criada ✓
          </p>
          <p className="mt-1 break-all text-sm text-emerald-900 dark:text-emerald-100">
            {createdLink}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
            {createdWaText}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <a
              href={`https://wa.me/${created.whatsapp}?text=${encodeURIComponent(createdWaText)}`}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]"
            >
              Enviar declaração pelo WhatsApp
            </a>
            <button
              type="button"
              onClick={() => void copy("residencia-link", createdLink)}
              className={`${clubeBtnSecondaryCls} flex-1`}
            >
              {copied === "residencia-link" ? "Link copiado ✓" : "Copiar o link"}
            </button>
          </div>
          <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
            O link é de uso único: depois que o cliente enviar a declaração, ele
            expira e não abre mais.
          </p>
        </div>
      )}

      <div className="mt-6 border-t border-[var(--border)] pt-4">
        <h3 className="font-[family-name:var(--font-display)] text-base font-extrabold">
          Painel de declarações
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          As declarações preenchidas voltam para cá, já com as duas
          assinaturas, prontas para imprimir.
        </p>
        {list.isLoading && (
          <p className="mt-3 text-sm text-[var(--dim)]">Carregando as declarações…</p>
        )}
        {list.data?.terms && list.data.terms.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Nenhuma declaração criada ainda. Crie a primeira acima com o
            WhatsApp do cliente.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {(list.data?.terms ?? []).map((t: any) => {
            const badge =
              t.status === "preenchido"
                ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100"
                : t.status === "pendente"
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100"
                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
            const isSelected = selectedId === t.id;
            return (
              <li
                key={t.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {t.declaradoNome || t.declaranteNome || `Cliente ${t.whatsapp}`}
                      {t.declaranteNome && t.declaradoNome ? ` (declarado por ${t.declaranteNome})` : ""}
                    </p>
                    <p className="text-xs text-[var(--dim)]">
                      WhatsApp {t.whatsapp} • criado em {fmtDateTimeBR(t.createdAt)}
                      {t.status === "pendente" &&
                        ` • link vale até ${fmtDateTimeBR(t.expiresAt)}`}
                      {t.status === "preenchido" &&
                        t.submittedAt &&
                        ` • enviado em ${fmtDateTimeBR(t.submittedAt)}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge}`}>
                    {TERMO_STATUS_LABEL[t.status] ?? t.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.status === "preenchido" && (
                    <button
                      type="button"
                      onClick={() => setSelectedId(isSelected ? null : t.id)}
                      aria-expanded={isSelected}
                      className={clubeBtnPrimarySmCls}
                    >
                      {isSelected ? "Fechar a declaração" : "Ver declaração e baixar o PDF"}
                    </button>
                  )}
                  {t.status === "pendente" && (
                    <button
                      type="button"
                      onClick={() => expire.mutate(t.id)}
                      disabled={expire.isPending}
                      className={clubeBtnSecondarySmCls}
                    >
                      Encerrar link
                    </button>
                  )}
                </div>
                {isSelected && t.status === "preenchido" && (
                  <div className="mt-3 border-t border-[var(--border)] pt-3">
                    {detail.isLoading && (
                      <p className="text-sm text-[var(--dim)]">Carregando a declaração…</p>
                    )}
                    {det && (
                      <div className="flex flex-col gap-3">
                        <div className="rounded-xl bg-white p-4 text-[13px] leading-relaxed text-black shadow-inner sm:p-5">
                          {det.logoUrl ? (
                            <img
                              src={det.logoUrl}
                              alt="Logo do(a) despachante / clube de tiro"
                              className="mb-2 h-12 w-auto max-w-[160px] rounded-lg border border-neutral-200 bg-white object-contain p-0.5"
                            />
                          ) : null}
                          <p className="font-[family-name:var(--font-display)] text-[14px] font-extrabold tracking-wide">
                            DECLARAÇÃO DE RESIDÊNCIA
                          </p>
                          {det.despachante ? (
                            <p className="mt-1 text-[12px] font-bold">
                              {det.despachante}
                              {formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr)
                                ? ` — ${formatarIdentDespachante(det.identTipo, det.identNumero, det.clubeCr)}`
                                : ""}
                            </p>
                          ) : null}
                          <p className="mt-2 font-bold">Quem está declarando</p>
                          <p>
                            Eu, <strong>{detDados.declaranteNome || "—"}</strong>, brasileiro(a),
                            portador(a) do CPF nº <strong>{detDados.declaranteCpf || "—"}</strong> e do
                            RG nº <strong>{detDados.declaranteRg || "—"}</strong>,{" "}
                            proprietário(a){" "}
                            do imóvel no endereço abaixo, declaro, para os devidos fins e sob as penas da lei, que:
                          </p>
                          <p className="mt-2 font-bold">Quem é o declarado</p>
                          <p>
                            O(a) Sr(a). <strong>{detDados.declaradoNome || "—"}</strong>, brasileiro(a),
                            portador(a) do CPF nº <strong>{detDados.declaradoCpf || "—"}</strong> e do
                            RG nº <strong>{detDados.declaradoRg || "—"}</strong>, reside no meu endereço, no seguinte local:
                          </p>
                          <p><strong>{detEndereco || "—"}</strong></p>
                          <p className="mt-2 font-bold">Vínculo entre o declarante e o declarado</p>
                          <p>
                            O(a) declarado(a) é meu(minha) <strong>{detDados.vinculo || "—"}</strong> e
                            reside neste endereço desde <strong>{detResideDesde || "—"}</strong>.
                          </p>
                          <p className="mt-2">
                            Declaro ainda que as informações acima são verdadeiras, estando ciente de que a falsidade desta declaração configura crime, nos termos do art. 299 do Código Penal, e da Lei nº 7.115, de 29 de agosto de 1983.
                          </p>
                          <p className="mt-2">Data: <strong>{detDataExtenso || "—"}</strong>.</p>
                          {det.submittedAt && (
                            <p className="mt-1 text-[12px] text-neutral-600">
                              Enviado em: {fmtDateTimeBR(det.submittedAt)} — aceite registrado eletronicamente.
                            </p>
                          )}
                          <div className="mt-4 grid grid-cols-2 gap-4">
                            <div>
                              {det.assinaturaDeclaranteUrl ? (
                                <img src={det.assinaturaDeclaranteUrl} alt="Assinatura do declarante" className="h-12 w-auto max-w-full object-contain" />
                              ) : null}
                              <p className="border-t border-black pt-1 text-[12px] font-bold">{detDados.declaranteNome || "Declarante"}</p>
                              <p className="text-[11px] text-neutral-600">Assinatura do(a) declarante</p>
                            </div>
                            <div>
                              {det.assinaturaDeclaradoUrl ? (
                                <img src={det.assinaturaDeclaradoUrl} alt="Assinatura do declarado" className="h-12 w-auto max-w-full object-contain" />
                              ) : null}
                              <p className="border-t border-black pt-1 text-[12px] font-bold">{detDados.declaradoNome || "Declarado(a)"}</p>
                              <p className="text-[11px] text-neutral-600">Assinatura do(a) declarado(a)</p>
                            </div>
                          </div>
                        </div>
                        {det.documentoUrl &&
                          (det.documentoTipo === "application/pdf" ? (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento do declarante anexado ({det.documentoNome})
                              </p>
                              <PdfViewer
                                src={det.documentoUrl}
                                ariaLabel="Documento do declarante anexado pelo cliente"
                                labels={{
                                  loading: "Carregando o documento…",
                                  loadError: "Não foi possível carregar o documento.",
                                  pageError: "Não foi possível mostrar esta página do documento.",
                                  previousPage: "Página anterior",
                                  nextPage: "Próxima página",
                                  pageIndicator: (p: number, total: number) => `Página ${p} de ${total}`,
                                  navigationAriaLabel: "Páginas do documento",
                                  pageAriaLabel: (p: number, total: number) => `Página ${p} de ${total} do documento`,
                                }}
                              />
                            </div>
                          ) : (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento do declarante anexado ({det.documentoNome})
                              </p>
                              <img
                                src={det.documentoUrl}
                                alt="Documento do declarante anexado pelo cliente"
                                className="max-h-96 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
                              />
                            </div>
                          ))}
                        <button
                          type="button"
                          onClick={baixarPdfDeclaracao}
                          disabled={gerandoPdf}
                          className={`${clubeBtnPrimaryCls} w-full`}
                        >
                          {gerandoPdf ? "Gerando PDF…" : "Baixar PDF da declaração + documento"}
                        </button>
                        {pdfErro && (
                          <p role="alert" className="text-sm text-red-600">{pdfErro}</p>
                        )}
                        {det.pdfAssinadoGovUrl && (
                          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                            <p className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                              Assinado pelo gov.br ✓
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
                              Os dois assinaram no Assinador oficial do gov.br
                              (assinatura digital com login gov.br) e devolveram
                              o PDF já assinado. Este é o documento válido —
                              não gere outro PDF por cima dele.
                            </p>
                            <a
                              href={det.pdfAssinadoGovUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white"
                            >
                              Baixar o PDF assinado pelo gov.br
                            </a>
                            <p className="mt-2 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
                              Para validar as assinaturas, confira o PDF em validar.iti.gov.br.
                            </p>
                          </div>
                        )}
                        <p className="text-xs leading-relaxed text-[var(--dim)]">
                          O PDF sai em 1 página A4, com os dois quadrados "[ assinatura gov aqui ]" — um para quem declara e um para quem é declarado — e o documento do declarante (CNH digital ou RG digital) reduzido na mesma folha. Envie esse PDF para os dois assinarem pelo gov.br.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
        Antes de usar em massa, vale mostrar a um advogado de confiança.
      </p>

      {showPreview && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)]"
          role="dialog"
          aria-modal="true"
          aria-label="Prévia da declaração do cliente"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm">
            <p className="min-w-0 text-sm font-bold">
              Prévia — como o cliente vê a declaração
            </p>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className={`${clubeBtnPrimarySmCls} shrink-0`}
            >
              Fechar prévia
            </button>
          </div>
          <PublicResidenciaView
            token="previa"
            preview
            previewDespachante={settings.data?.despachante ?? ""}
            previewLogoUrl={settings.data?.logoUrl ?? null}
            previewIdentTipo={settings.data?.identTipo}
            previewIdentNumero={settings.data?.identNumero}
            previewClubeCr={settings.data?.clubeCr}
          />
        </div>
      )}
      </div>
      )}
    </section>
  );
}

// Despachante — "Juntar PDFs" e "Compactar PDFs" (pedido do Felipe,
// 11/12/2026): duas ferramentas no painel do despachante, ao lado da
// Declaração de residência. Tudo no navegador — nenhum arquivo é
// enviado ao servidor. Juntar: escolhe vários PDFs e fotos .jpeg,
// ordena com as
// setas, junta num só e baixa. Compactar: escolhe um PDF, escolhe o
// nível (leve/médio/forte), mostra o tamanho antes e depois e baixa o
// menor — para conseguir subir nos sites da PF, que têm limite de
// tamanho. Limites: juntar até 10 arquivos, 30 MB cada, 100 MB no
// total, 500 páginas; compactar até 50 MB por arquivo, e os níveis
// médio/forte aceitam até 50 páginas.
// ---------------------------------------------------------------------------
function JuntarPdfsView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const [internalOpen, setInternalOpen] = useState(true);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [arquivos, setArquivos] = useState<{ file: File; info: ArquivoPdfInfo | null }[]>([]);
  const [erro, setErro] = useState("");
  const [lendo, setLendo] = useState(false);
  const [juntando, setJuntando] = useState(false);
  const [resultado, setResultado] = useState<{ paginas: number; tamanho: number } | null>(null);

  async function adicionar(novos: FileList | null) {
    if (!novos || novos.length === 0) return;
    setErro("");
    setResultado(null);
    const lista = [...novos].filter(
      (f) =>
        f.type === "application/pdf" ||
        f.name.toLowerCase().endsWith(".pdf") ||
        f.type === "image/jpeg" ||
        f.name.toLowerCase().endsWith(".jpg") ||
        f.name.toLowerCase().endsWith(".jpeg"),
    );
    if (lista.length !== novos.length) {
      setErro("Só entram PDFs e fotos .jpeg aqui — os outros foram ignorados.");
    }
    if (arquivos.length + lista.length > PDF_TOOLS_LIMITES.maxArquivosJuntar) {
      setErro(`Dá para juntar no máximo ${PDF_TOOLS_LIMITES.maxArquivosJuntar} arquivos por vez.`);
      return;
    }
    setLendo(true);
    try {
      const comInfo = await Promise.all(
        lista.map(async (file) => {
          try {
            return { file, info: await lerInfoArquivo(file) };
          } catch (e) {
            setErro(e instanceof Error ? e.message : "Não foi possível ler um dos arquivos.");
            return { file, info: null };
          }
        }),
      );
      setArquivos((cur) => [...cur, ...comInfo]);
    } finally {
      setLendo(false);
    }
  }

  function mover(indice: number, delta: number) {
    setArquivos((cur) => {
      const novo = [...cur];
      const destino = indice + delta;
      if (destino < 0 || destino >= novo.length) return cur;
      [novo[indice], novo[destino]] = [novo[destino], novo[indice]];
      return novo;
    });
  }

  async function handleJuntar() {
    setErro("");
    setResultado(null);
    if (arquivos.length < 2) {
      setErro("Escolha pelo menos 2 arquivos para juntar.");
      return;
    }
    if (arquivos.some((a) => !a.info)) {
      setErro("Um dos arquivos não pôde ser lido. Remova-o e tente de novo.");
      return;
    }
    setJuntando(true);
    try {
      const res = await juntarPdfs(arquivos.map((a) => a.file));
      baixarArquivo(res.bytes, res.nome, "application/pdf");
      setResultado({ paginas: res.paginas, tamanho: res.bytes.length });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível juntar os PDFs. Tente de novo.");
    } finally {
      setJuntando(false);
    }
  }

  const totalPaginas = arquivos.reduce((s, a) => s + (a.info?.paginas ?? 0), 0);
  const totalBytes = arquivos.reduce((s, a) => s + a.file.size, 0);

  return (
    <section className={`${cursoCardCls} mt-6`} aria-label="Juntar PDFs">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Juntar PDFs"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Combine aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Juntar PDFs
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            Vários PDFs viram um só, na ordem que você escolher — tudo no
            seu aparelho, sem enviar nada.
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
        <div className="mt-4">
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            Escolha os PDFs, ordene com as setas e toque em juntar. Limite:
            até {PDF_TOOLS_LIMITES.maxArquivosJuntar} arquivos, {formatarTamanho(PDF_TOOLS_LIMITES.maxBytesArquivoJuntar)} cada,{" "}
            {formatarTamanho(PDF_TOOLS_LIMITES.maxBytesTotalJuntar)} no total e{" "}
            {PDF_TOOLS_LIMITES.maxPaginasJuntar} páginas somadas.
          </p>
          <p className="mt-2 text-sm font-medium leading-relaxed">
            Aceita .Jpeg também — cada foto vira uma página do PDF final.
          </p>
          <label className={`${clubeBtnSecondaryCls} mt-4 w-full cursor-pointer`}>
            Escolher PDFs e fotos .jpeg
            <input
              type="file"
              accept="application/pdf,.pdf,image/jpeg,.jpg,.jpeg"
              multiple
              className="hidden"
              aria-label="Escolher PDFs e fotos .jpeg para juntar"
              onChange={(e) => {
                void adicionar(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {arquivos.length > 0 && (
            <ol className="mt-4 flex flex-col gap-2">
              {arquivos.map((a, i) => (
                <li
                  key={`${a.file.name}-${i}`}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg)] text-sm font-extrabold">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{a.file.name}</span>
                    <span className="block text-xs text-[var(--dim)]">
                      {formatarTamanho(a.file.size)}
                      {a.info ? ` • ${a.info.paginas} ${a.info.paginas === 1 ? "página" : "páginas"}` : " • não foi possível ler"}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Subir ${a.file.name}`}
                    disabled={i === 0}
                    onClick={() => mover(i, -1)}
                    className="rounded-lg border border-[var(--border)] px-2 py-1 text-sm font-bold disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Descer ${a.file.name}`}
                    disabled={i === arquivos.length - 1}
                    onClick={() => mover(i, 1)}
                    className="rounded-lg border border-[var(--border)] px-2 py-1 text-sm font-bold disabled:opacity-40"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${a.file.name}`}
                    onClick={() => setArquivos((cur) => cur.filter((_, j) => j !== i))}
                    className="rounded-lg border border-[var(--border)] px-2 py-1 text-sm font-bold"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}
          {arquivos.length > 0 && (
            <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
              {arquivos.length} {arquivos.length === 1 ? "arquivo" : "arquivos"} •{" "}
              {totalPaginas} {totalPaginas === 1 ? "página" : "páginas"} •{" "}
              {formatarTamanho(totalBytes)} no total
            </p>
          )}
          {erro && (
            <p className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
              {erro}
            </p>
          )}
          {resultado && (
            <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
              PDF único baixado: {resultado.paginas} {resultado.paginas === 1 ? "página" : "páginas"} •{" "}
              {formatarTamanho(resultado.tamanho)}.
            </p>
          )}
          <button
            type="button"
            disabled={juntando || lendo || arquivos.length < 2}
            onClick={() => void handleJuntar()}
            className={`${clubeBtnPrimaryCls} mt-4 w-full`}
          >
            {juntando ? "Juntando…" : "Juntar e baixar o PDF único"}
          </button>
        </div>
      )}
    </section>
  );
}

function CompactarPdfsView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const [internalOpen, setInternalOpen] = useState(true);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [info, setInfo] = useState<ArquivoPdfInfo | null>(null);
  const [nivel, setNivel] = useState<NivelCompactacao>("medio");
  const [erro, setErro] = useState("");
  const [compactando, setCompactando] = useState(false);
  const [resultado, setResultado] = useState<{
    antes: number;
    depois: number;
    reducaoPct: number;
    paginas: number;
    devolveuOriginal: boolean;
  } | null>(null);

  async function escolher(file: File | null) {
    setErro("");
    setResultado(null);
    setInfo(null);
    setArquivo(file);
    if (!file) return;
    try {
      setInfo(await lerInfoPdf(file));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler este PDF.");
    }
  }

  async function handleCompactar() {
    setErro("");
    setResultado(null);
    if (!arquivo) {
      setErro("Escolha um PDF para compactar.");
      return;
    }
    if (!info) {
      setErro("Este PDF não pôde ser lido. Escolha outro arquivo.");
      return;
    }
    setCompactando(true);
    try {
      const res = await compactarPdf(arquivo, nivel);
      baixarArquivo(res.bytes, res.nome, "application/pdf");
      setResultado({
        antes: res.tamanhoAntes,
        depois: res.tamanhoDepois,
        reducaoPct: res.reducaoPct,
        paginas: res.paginas,
        devolveuOriginal: res.devolveuOriginal,
      });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível compactar este PDF. Tente de novo.");
    } finally {
      setCompactando(false);
    }
  }

  return (
    <section className={`${cursoCardCls} mt-6`} aria-label="Compactar PDFs">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Compactar PDFs"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Shrink aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Compactar PDFs
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            Deixa o PDF menor para subir nos sites da PF — tudo no seu
            aparelho, sem enviar nada.
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
        <div className="mt-4">
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            Escolha um PDF de até {formatarTamanho(PDF_TOOLS_LIMITES.maxBytesCompactar)} e o nível
            de compressão. Os níveis médio e forte aceitam até{" "}
            {PDF_TOOLS_LIMITES.maxPaginasCompactarImagem} páginas; o leve não tem limite de
            páginas. O arquivo original não é alterado — o compactado é
            baixado com outro nome.
          </p>
          <label className={`${clubeBtnSecondaryCls} mt-4 w-full cursor-pointer`}>
            Escolher PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              aria-label="Escolher PDF para compactar"
              onChange={(e) => {
                void escolher(e.target.files?.[0] ?? null);
                e.target.value = "";
              }}
            />
          </label>
          {arquivo && (
            <p className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
              <span className="block truncate font-medium">{arquivo.name}</span>
              <span className="block text-xs text-[var(--dim)]">
                {formatarTamanho(arquivo.size)}
                {info ? ` • ${info.paginas} ${info.paginas === 1 ? "página" : "páginas"}` : ""}
              </span>
            </p>
          )}
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Nível de compressão</legend>
            <div className="mt-2 flex flex-col gap-2">
              {(Object.keys(NIVEIS_COMPACTACAO) as NivelCompactacao[]).map((n) => (
                <label
                  key={n}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                    nivel === n ? "border-[#0b2239] bg-[var(--bg)] dark:border-[var(--brand-orange)]" : "border-[var(--border)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="nivel-compactacao"
                    checked={nivel === n}
                    onChange={() => setNivel(n)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-bold">{NIVEIS_COMPACTACAO[n].titulo}</span>
                    <span className="block text-xs leading-relaxed text-[var(--dim)]">
                      {NIVEIS_COMPACTACAO[n].descricao}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {erro && (
            <p className="mt-3 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
              {erro}
            </p>
          )}
          {resultado && (
            <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
              {resultado.devolveuOriginal
                ? `Não deu para encolher este PDF — o original (${formatarTamanho(resultado.antes)}) foi baixado de novo, sem perda.`
                : `PDF compactado baixado: de ${formatarTamanho(resultado.antes)} para ${formatarTamanho(resultado.depois)} — ${resultado.reducaoPct}% menor, ${resultado.paginas} ${resultado.paginas === 1 ? "página" : "páginas"}.`}
            </p>
          )}
          <button
            type="button"
            disabled={compactando || !arquivo || !info}
            onClick={() => void handleCompactar()}
            className={`${clubeBtnPrimaryCls} mt-4 w-full`}
          >
            {compactando ? "Compactando…" : "Compactar e baixar"}
          </button>
        </div>
      )}
    </section>
  );
}

function ProcessosView() {
  // Painel da guia Despachante (mesmo molde do painel do clube): abre
  // enxuto, só com o menu das 4 ferramentas. Tocar numa ferramenta abre
  // só ela; a outra fica recolhida no menu.
  // "I Hate PDFs" é o 4º cartão do menu (pedido do Felipe, 11/12/2026:
  // sem botão flutuante): tocar nele abre as duas ferramentas de PDF —
  // Juntar PDFs e Compactar PDFs.
  type PdfFerramenta = "juntar" | "compactar";
  const [pdfFerramenta, setPdfFerramenta] = useState<PdfFerramenta | null>(null);
  type DespachanteTool = "consulta" | "termo" | "residencia" | "pdfs";
  const [activeTool, setActiveTool] = useState<DespachanteTool | null>(null);
  function toggleTool(tool: DespachanteTool) {
    setPdfFerramenta(null);
    setActiveTool((cur) => (cur === tool ? null : tool));
  }

  // Itens do menu do painel do despachante: só ícone e título de cada
  // ferramenta (pedido do Felipe, 11/12/2026: sem texto explicativo
  // nos cartões, para um visual limpo) — no mesmo molde dos itens do
  // menu do painel do clube.
  const despachanteMenuItems: {
    id: DespachanteTool;
    titulo: string;
    badge: string;
    Icon: LucideIcon;
  }[] = [
    {
      id: "consulta",
      titulo: "Consulta de processos",
      badge: "",
      Icon: FileSearch,
    },
    {
      id: "termo",
      titulo: "Contrato / Termo de autorização",
      badge: "",
      Icon: FileText,
    },
    {
      id: "residencia",
      titulo: "Declaração de residência",
      badge: "",
      Icon: Home,
    },
    {
      id: "pdfs",
      titulo: "I Hate PDFs",
      badge: "",
      Icon: HeartCrack,
    },
  ];

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Despachantes
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        Acompanhe os processos dos clientes na Polícia Federal, um por
        vez, no mesmo navegador.
      </p>

      {/* Painel do despachante: menu das 4 ferramentas. Abre enxuto —
          tocar numa ferramenta abre só ela; a outra fica recolhida aqui. */}
      <section className={`${cursoCardCls} mt-6`} aria-label="Painel do despachante — menu de ferramentas">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <FileSearch aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
              Painel do despachante
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
              Escolha uma ferramenta abaixo — só ela abre; a outra fica
              aqui no menu
            </span>
          </span>
        </div>
        <div className="mt-4 flex flex-col gap-2" role="group" aria-label="Ferramentas do despachante">
          {despachanteMenuItems.map((item) => {
            const active = activeTool === item.id;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-expanded={active}
                aria-label={item.titulo}
                disabled={item.id === "whatsapp"}
                onClick={() => toggleTool(item.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left ${
                  active
                    ? "border-[#0b2239] bg-[var(--bg)] dark:border-[var(--brand-orange)]"
                    : "border-[var(--border)] bg-[var(--surface)]"
                }`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
                  <ItemIcon aria-hidden="true" className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                    {item.titulo}
                    {item.badge ? ` • ${item.badge}` : ""}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${active ? "rotate-180" : ""}`}
                />
              </button>
            );
          })}
        </div>
        {activeTool === null && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Nenhuma ferramenta aberta — toque em uma acima para usar.
          </p>
        )}
      </section>

      {activeTool !== null && (
        <button
          type="button"
          onClick={() => {
            setPdfFerramenta(null);
            setActiveTool(null);
          }}
          className={`${clubeBtnSecondaryCls} mt-5 w-full`}
        >
          ← Voltar ao menu do painel
        </button>
      )}

      {activeTool === "consulta" && (
        <ConsultaProcessosView open onToggle={() => toggleTool("consulta")} />
      )}
      {activeTool === "termo" && (
        <TermoAutorizacaoGovView open onToggle={() => toggleTool("termo")} />
      )}
      {activeTool === "residencia" && (
        <DeclaracaoResidenciaView open onToggle={() => toggleTool("residencia")} />
      )}

      {/* "I Hate PDFs" é o 4º cartão do menu (pedido do Felipe,
          11/12/2026): tocar nele abre as duas ferramentas de PDF —
          Juntar PDFs e Compactar PDFs, sem texto explicativo, no mesmo
          molde dos outros cartões. Não há botão flutuante. */}
      {activeTool === "pdfs" && pdfFerramenta === null && (
        <section className={`${cursoCardCls} mt-5`} aria-label="I Hate PDFs — ferramentas de PDF">
          <div className="flex flex-col gap-2" role="group" aria-label="Ferramentas de PDF">
            <button
              type="button"
              aria-label="Juntar PDFs"
              onClick={() => setPdfFerramenta("juntar")}
              className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
                <Combine aria-hidden="true" className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                  Juntar PDFs
                </span>
              </span>
              <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 -rotate-90 text-[var(--dim)]" />
            </button>
            <button
              type="button"
              aria-label="Compactar PDFs"
              onClick={() => setPdfFerramenta("compactar")}
              className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
                <Shrink aria-hidden="true" className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                  Compactar PDFs
                </span>
              </span>
              <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 -rotate-90 text-[var(--dim)]" />
            </button>
          </div>
        </section>
      )}

      {pdfFerramenta === "juntar" && (
        <JuntarPdfsView open onToggle={() => setPdfFerramenta(null)} />
      )}
      {pdfFerramenta === "compactar" && (
        <CompactarPdfsView open onToggle={() => setPdfFerramenta(null)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Circulares — antes guia própria; desde 11/12/2026, por pedido do Felipe,
// vivem no rodapé da Guia do instrutor. Mesmo conteúdo de antes: anexar o
// PDF da circular para revisão e lista das enviadas.
// ---------------------------------------------------------------------------
function CircularesSection() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const list = useQuery({
    queryKey: ["circulars"],
    queryFn: () => api.listCirculars({}),
  });

  const submit = useMutation({
    mutationFn: async (f: File) =>
      await api.submitCircular({
        filename: f.name,
        dataBase64: await fileToBase64(f),
      }),
    onSuccess: () => {
      setFile(null);
      setDone(true);
      queryClient.invalidateQueries({ queryKey: ["circulars"] });
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar. Tente de novo.",
      ),
  });

  return (
    <section className="mt-6 rounded-[24px] border border-[var(--border)] bg-[var(--surface)] px-5 py-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
        Circulares
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Circulares e normas da PF — envie o PDF de uma circular nova para
        revisão e inclusão na base.
      </p>

      <div className="mt-4 tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
        <label htmlFor="circular-pdf" className="text-sm font-medium">
          Anexar circular em PDF
        </label>
        <input
          id="circular-pdf"
          type="file"
          accept="application/pdf,.pdf"
          aria-label="Anexar circular em PDF"
          onChange={(e) => {
            setError("");
            setDone(false);
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > 10 * 1024 * 1024) {
              setError("O PDF tem mais de 10 MB. Envie um arquivo menor.");
              setFile(null);
              return;
            }
            setFile(f);
          }}
          className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-base bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
        />
        {file && (
          <p className="mt-2 text-sm text-[var(--dim)]">
            {file.name} • {(file.size / 1024).toFixed(0)} KB
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {error}
          </p>
        )}
        {done && (
          <p className="mt-2 text-sm font-medium text-green-700 dark:text-green-400">
            Recebido! A circular entrou na fila de revisão.
          </p>
        )}
        <button
          type="button"
          disabled={!file || submit.isPending}
          onClick={() => file && submit.mutate(file)}
          className="mt-3 w-full rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] disabled:opacity-50"
        >
          {submit.isPending ? "Enviando…" : "Enviar para revisão"}
        </button>
      </div>

      <h3 className="mt-6 font-[family-name:var(--font-display)] text-base font-bold">
        Enviadas
      </h3>
      {list.isPending && <p className="mt-2 text-sm text-[var(--dim)]">Carregando…</p>}
      {list.data?.circulars && list.data.circulars.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhuma circular enviada ainda.
        </p>
      )}
      <ul className="mt-2 flex flex-col gap-2">
        {list.data?.circulars.map((c: any) => (
          <li
            key={c.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface)] px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium">{c.filename}</p>
              <p className="text-xs text-[var(--dim)]">
                {new Date(c.createdAt).toLocaleDateString("pt-BR")} •{" "}
                {(c.sizeBytes / 1024).toFixed(0)} KB
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
              Aguardando revisão
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Minha página — cadastro da página personalizada do instrutor
// ---------------------------------------------------------------------------
type PagePhoto = { blobKey: string; url: string };
type PageArmaState = { nome: string; foto: PagePhoto | null };

const TERMO_USO_PAGINA = [
  "Criação e manutenção da sua página personalizada de agendamento de laudo pela Tiro Fácil, no seu endereço próprio em tirofacil.com.br.",
  "Assinatura de R$ 17,77 por mês ou R$ 177,70 por ano (2 meses grátis). Em caso de atraso, a página é suspensa até a regularização.",
  "A Tiro Fácil não opera a sua conta em outros sistemas, não agenda laudos por você e não acessa os dados dos seus alunos — a página só monta a ficha que o aluno envia para o seu WhatsApp.",
  "Você autoriza o uso das fotos enviadas neste cadastro (foto de perfil, foto de capa e fotos das armas) na sua página.",
  "Nas vendas dos simulados e produtos digitais feitas pelo seu link de afiliado, você recebe comissão de 20%, paga pela Kiwify. A sua página segue o layout padrão único da Tiro Fácil — o mesmo da página premium do instrutor Felipe Cruz, para todos os instrutores — e a prateleira de produtos dela usa os seus links de afiliado salvos na guia Simulado.",
  "Você pode cancelar a assinatura a qualquer momento, sem multa; a página permanece no ar até o fim do período já pago.",
];

function slugPreview(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function PagePhotoField({
  id,
  label,
  hint,
  photo,
  uploading,
  onPick,
}: {
  id: string;
  label: string;
  hint: string;
  photo: PagePhoto | null;
  uploading: boolean;
  onPick: (file: File | undefined) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <p className="text-xs text-[var(--dim)]">{hint}</p>
      {photo && photo.url && (
        <img
          src={photo.url}
          alt=""
          className="mt-2 h-32 w-full rounded-xl object-cover"
        />
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={label}
        onChange={(e) => {
          onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
        className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-base bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
      />
      {uploading && (
        <p className="mt-1 text-sm text-[var(--dim)]">Enviando foto…</p>
      )}
      {photo && !uploading && (
        <p className="mt-1 text-sm font-medium text-green-700 dark:text-green-400">
          Foto salva ✓ — para trocar, é só escolher outra.
        </p>
      )}
    </div>
  );
}


// Prévia da página pronta — destaque com o link final e, quando
// possível, a prévia real da página (iframe da URL gerada no
// mesmo servidor, /paginas/<slug>/, que pode ser embutida).
// Quando a página pronta mora fora (link de artefato, por
// exemplo), o iframe costuma vir bloqueado e NÃO há prévia
// embutida: inventar um bloco com inicial, nome e armas não é
// a página dele. Nesse caso não há seção de prévia — só o link
// e o botão para abrir a página completa.
function isIframeablePageUrl(url: string): boolean {
  return url.startsWith("/") || url.includes("secretaria.tirofacil.com.br");
}

function PageReadyPreview({
  titulo,
  linkFinal,
  previewUrl,
  copied,
  onCopy,
  abrirLabel,
  whatsappHref,
}: {
  titulo: string;
  linkFinal: string;
  previewUrl: string;
  copied: boolean;
  onCopy: () => void;
  abrirLabel: string;
  whatsappHref?: string;
}) {
  const showIframe = isIframeablePageUrl(previewUrl);
  return (
    <div className="mt-4 rounded-2xl border-2 border-[var(--brand-orange)] bg-[var(--surface)] p-4">
      <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
        {titulo}
      </h3>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Sua página está pronta e no ar. Envie este link aos seus alunos.
      </p>
      <a
        href={linkFinal}
        target="_blank"
        rel="noreferrer"
        className="mt-2 block break-all font-[family-name:var(--font-display)] text-lg font-bold text-[var(--brand-orange)] underline"
      >
        {linkFinal}
      </a>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onCopy}
          className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
        >
          {copied ? "Link copiado ✓" : "Copiar o link"}
        </button>
        <a
          href={linkFinal}
          target="_blank"
          rel="noreferrer"
          className="flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
        >
          {abrirLabel}
        </a>
      </div>
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noreferrer"
          className="mt-2 block rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
        >
          Enviar pelo WhatsApp
        </a>
      )}
      {showIframe ? (
        <div className="mt-4">
          <p className="text-sm font-bold">Prévia da sua página</p>
          <iframe
            src={previewUrl}
            title="Prévia da sua página"
            loading="lazy"
            className="mt-2 h-[520px] w-full rounded-xl border border-[var(--border)] bg-white"
          />
          <p className="mt-1 text-xs text-[var(--dim)]">
            Se a prévia não carregar aqui, toque em “{abrirLabel}”.
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Para ver a página completa, toque em “{abrirLabel}”.
        </p>
      )}
    </div>
  );
}

function MyPageView({ email }: { email: string }) {
  const queryClient = useQueryClient();
  const pageQuery = useQuery({
    queryKey: ["my-page"],
    queryFn: () => api.getMyPage({}),
    // Enquanto a Lume estiver criando a página, confere o status sozinho.
    refetchInterval: (query) =>
      query.state.data?.page?.creationStatus === "criando" ? 4000 : false,
  });
  const page = pageQuery.data?.page ?? null;

  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [portaria, setPortaria] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [clubes, setClubes] = useState<string[]>([""]);
  const [armas, setArmas] = useState<PageArmaState[]>([
    { nome: "", foto: null },
  ]);
  const [fotoPerfil, setFotoPerfil] = useState<PagePhoto | null>(null);
  const [fotoCapa, setFotoCapa] = useState<PagePhoto | null>(null);
  const [termo, setTermo] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState<{ link: string; status: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [creationError, setCreationError] = useState("");
  const [creationMessage, setCreationMessage] = useState("");
  const hydratedRef = useRef(false);

  // A guia abre sempre no topo (antes podia abrir já rolada até o termo,
  // no fim do formulário, herdando a rolagem da guia anterior).
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    if (hydratedRef.current) return;
    if (pageQuery.isPending || !pageQuery.data) return;
    hydratedRef.current = true;
    if (!page) {
      // Ainda não há página salva: se quem está logado é o Felipe Cruz,
      // pré-preenche o formulário com os dados conhecidos dele, para ele
      // só conferir, enviar as fotos, aceitar o termo e concluir. Nada é
      // salvo automaticamente e dado já salvo nunca é sobrescrito (este
      // ramo só roda quando NÃO existe página salva).
      if (email.trim().toLowerCase() === "iatfelipecruz@gmail.com") {
        setNome("Felipe Cruz");
        setSlug("instrutorfelipecruz");
        setWhatsapp("22 98838-8160");
        setInstagram("@instrutorfelipecruz");
        setPortaria("Port. 164/2026 DREX/SR/PF/RJ");
        setCidade("São Pedro da Aldeia");
        setUf("RJ");
        setClubes(["Clube de Tiro 7.62"]);
        setArmas([
          { nome: "Pistola Israelense IWI MASSADA", foto: null },
          { nome: "Revólver TAURUS RT66", foto: null },
          { nome: "Carabina / Fuzil CBC PUMA 24 Polegadas", foto: null },
          { nome: "Espingarda CAL.12", foto: null },
        ]);
      }
      return;
    }
    setNome(page.nome);
    setSlug(page.slug);
    setWhatsapp(page.whatsapp);
    setInstagram(page.instagram);
    setPortaria(page.portaria);
    setCidade(page.cidade);
    setUf(page.uf);
    setClubes(page.clubes.length > 0 ? page.clubes : [""]);
    setArmas(
      page.armas.length > 0
        ? page.armas.map((a: any) => ({
            nome: a.nome,
            foto: a.fotoBlobKey
              ? { blobKey: a.fotoBlobKey, url: a.fotoUrl ?? "" }
              : null,
          }))
        : [{ nome: "", foto: null }],
    );
    if (page.fotoPerfilBlobKey) {
      setFotoPerfil({
        blobKey: page.fotoPerfilBlobKey,
        url: page.fotoPerfilUrl ?? "",
      });
    }
    if (page.fotoCapaBlobKey) {
      setFotoCapa({
        blobKey: page.fotoCapaBlobKey,
        url: page.fotoCapaUrl ?? "",
      });
    }
    setTermo(true);
  }, [page, pageQuery.isPending, pageQuery.data, email]);

  const upload = useMutation({
    mutationFn: async (file: File) =>
      await api.uploadPagePhoto({ dataBase64: await fileToBase64(file) }),
    onError: () =>
      setFormError("Não foi possível enviar a foto. Tente de novo."),
  });

  async function pickPhoto(
    slot: string,
    file: File | undefined,
    apply: (p: PagePhoto) => void,
  ) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFormError("A foto tem mais de 10 MB. Escolha uma menor.");
      return;
    }
    setFormError("");
    const previewUrl = URL.createObjectURL(file);
    setUploadingSlot(slot);
    try {
      const res = await upload.mutateAsync(file);
      apply({ blobKey: res.blobKey, url: previewUrl });
    } catch {
      // O erro já aparece pelo onError da mutação.
    } finally {
      setUploadingSlot(null);
    }
  }

  const save = useMutation({
    mutationFn: async () =>
      await api.saveInstructorPage({
        nome: nome.trim(),
        slug: slugPreview(slug),
        whatsapp: whatsapp.trim(),
        instagram: instagram.trim(),
        portaria: portaria.trim(),
        cidade: cidade.trim(),
        uf: uf.trim().toUpperCase(),
        clubes: clubes.map((c) => c.trim()).filter(Boolean),
        armas: armas
          .filter((a) => a.nome.trim())
          .map((a) => ({
            nome: a.nome.trim(),
            fotoBlobKey: a.foto?.blobKey ?? "",
          })),
        fotoPerfilBlobKey: fotoPerfil?.blobKey ?? "",
        fotoCapaBlobKey: fotoCapa?.blobKey ?? "",
        termoAceito: true,
      }),
    onSuccess: (data) => {
      setSaved({ link: data.link, status: data.status });
      setFormError("");
      queryClient.invalidateQueries({ queryKey: ["my-page"] });
      window.scrollTo({ top: 0 });
    },
    onError: (e) =>
      setFormError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível salvar o cadastro. Tente de novo.",
      ),
  });

  const createPage = useMutation({
    mutationFn: async () => await api.requestPageCreation({}),
    onSuccess: (data) => {
      setCreationError("");
      setCreationMessage(data.message);
      queryClient.invalidateQueries({ queryKey: ["my-page"] });
    },
    onError: (e) =>
      setCreationError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível pedir a criação da página. Tente de novo.",
      ),
  });

  function validate(): string {
    if (nome.trim().length < 3) return "Preencha o seu nome completo.";
    if (slugPreview(slug).length < 3)
      return "Escolha o nome para o link da sua página (mínimo de 3 letras).";
    if (whatsapp.replace(/\D/g, "").length < 10)
      return "Preencha o seu WhatsApp com DDD.";
    if (portaria.trim().length < 3)
      return "Preencha a sua portaria de credenciamento na PF.";
    if (cidade.trim().length < 2) return "Preencha a sua cidade.";
    if (uf.trim().length !== 2) return "Preencha a UF com 2 letras (ex.: RJ).";
    if (clubes.every((c) => !c.trim()))
      return "Informe pelo menos um clube onde você aplica os laudos.";
    if (armas.every((a) => !a.nome.trim()))
      return "Informe pelo menos uma arma que você usa nos laudos.";
    // Pagina ja existente (a premium do Felipe, ja publicada): as fotos
    // dela ja estao na pagina no ar — nao exigir enviar de novo para
    // salvar/atualizar o cadastro aqui.
    if (!page?.paginaExistente) {
      if (!fotoPerfil) return "Envie a sua foto de perfil (obrigatória).";
      if (!fotoCapa) return "Envie a sua foto de capa (obrigatória).";
    }
    if (!termo) return "Para concluir, marque que leu e aceita o termo de uso.";
    return "";
  }

  const currentLink = saved?.link ?? page?.link ?? null;
  const currentStatus = saved?.status ?? page?.status ?? null;
  const creationStatus = page?.creationStatus ?? "";
  const creationNote = page?.creationNote ?? "";
  const createdPageUrl = page?.createdPageUrl ?? "";
  const isPronta =
    creationStatus === "pronta" || currentStatus === "publicada";
  const readyLink = createdPageUrl || (isPronta ? currentLink : null);
  const inputCls =
    "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";

  async function copyLink() {
    if (!currentLink) return;
    try {
      await navigator.clipboard.writeText(currentLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFormError("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  return (
    <div className="px-4 py-4">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
        Minha página
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Sua página de agendamento para o aluno preencher a ficha e ela chegar
        no seu WhatsApp — preencha o cadastro abaixo e o link aparece aqui.
      </p>

      {pageQuery.isPending && (
        <p className="mt-3 text-sm text-[var(--dim)]">Carregando…</p>
      )}

      {currentLink && !isPronta && (
        <div className="mt-4 rounded-2xl border-2 border-[var(--brand-orange)] bg-[var(--surface)] p-4">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            O link da sua página de agendamento
          </h3>
          <p className="mt-2 break-all font-[family-name:var(--font-display)] text-lg font-bold text-[var(--brand-orange)]">
            {currentLink}
          </p>
          <p className="mt-2">
            <span
              className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                isPronta
                  ? "bg-green-100 text-green-800 dark:bg-green-900/60 dark:text-green-200"
                  : creationStatus === "criando"
                    ? "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
              }`}
            >
              {isPronta
                ? "Status: pronta ✓"
                : creationStatus === "criando"
                  ? "Status: criando sua página…"
                  : "Status: em preparação"}
            </span>
          </p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            {isPronta
              ? "Sua página está pronta e no ar. Envie este link aos seus alunos."
              : creationStatus === "criando"
                ? "A Lume está criando a sua página agora, com tudo do seu cadastro. O link pronto aparece aqui assim que ela terminar — pode deixar esta guia aberta, ela atualiza sozinha."
                : "Cadastro recebido — sua página está em preparação e ficará pronta em até 24 horas. Toque em “Criar minha página agora” aqui embaixo e a Lume cria a sua página na hora, com tudo do seu cadastro. Você pode atualizar os dados no formulário abaixo quando quiser."}
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={copyLink}
              className="flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
            >
              {copied ? "Link copiado ✓" : "Copiar o link"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(comRodapeTiroFacil(`Agende seu laudo de tiro comigo: ${currentLink}`))}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Enviar pelo WhatsApp
            </a>
          </div>
        </div>
      )}

      {currentLink && isPronta && (
        <PageReadyPreview
          titulo="Sua página está pronta ✓"
          linkFinal={currentLink}
          previewUrl={readyLink ?? currentLink}
          copied={copied}
          onCopy={() => void copyLink()}
          abrirLabel="Abrir minha página"
          whatsappHref={`https://wa.me/?text=${encodeURIComponent(comRodapeTiroFacil(`Agende seu laudo de tiro comigo: ${currentLink}`))}`}
        />
      )}

      {/* Página pronta: sem segundo cartão — o cartão acima já traz link,
          copiar, abrir, WhatsApp e prévia. Só fica aqui o que só o cartão
          "Criar a sua página pública" tinha de único: a nota da criação e
          o botão de recriar (quando a página não é a premium existente). */}
      {currentLink && isPronta && (creationNote || !page?.paginaExistente) && (
        <div className="mt-3">
          {creationNote && (
            <p className="text-sm text-[var(--dim)]">{creationNote}</p>
          )}
          {!page?.paginaExistente && (
            <button
              type="button"
              disabled={createPage.isPending}
              onClick={() => {
                setCreationError("");
                setCreationMessage("");
                createPage.mutate();
              }}
              className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold disabled:opacity-50 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              {createPage.isPending
                ? "Enviando para a Lume…"
                : "Recriar minha página com os dados atuais"}
            </button>
          )}
          {creationMessage && creationStatus !== "criando" && (
            <p className="mt-2 text-sm text-[var(--dim)]" role="status">
              {creationMessage}
            </p>
          )}
          {creationError && (
            <p className="mt-2 text-sm font-medium text-red-600" role="alert">
              {creationError}
            </p>
          )}
        </div>
      )}

      {currentLink && !isPronta && (
        <div className="tf-card-sm mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Criar a sua página pública
          </h3>
          {creationStatus === "criando" ? (
            <>
              <p className="mt-1 text-sm text-[var(--dim)]" role="status">
                A Lume está criando a sua página agora, no modelo oficial
                único — o mesmo layout da página premium do instrutor Felipe
                Cruz, incluindo o topo: selo “LAUDOS: Clube de Tiro” com o
                seu clube, subtítulo curto com a função e a portaria, e os
                botões “Preencher a ficha” e “Comprar o simulado” inteiros
                no fim do topo — com o seu nome, link, WhatsApp, Instagram,
                portaria, cidade, clubes, armas, fotos e o termo de uso do
                seu cadastro. Assim que ela terminar, o status muda para{" "}
                <strong>pronta</strong> e o link aparece aqui.
              </p>
              <button
                type="button"
                disabled
                className="mt-3 w-full rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] opacity-60"
              >
                Criando sua página…
              </button>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Cadastro terminado? Toque no botão e a Secretaria Pista Quente envia o seu
                cadastro completo para a Lume, que cria a sua página pública.
                Quando ela terminar, o status muda de{" "}
                <strong>em preparação</strong> para <strong>pronta</strong> e
                o link fica aqui.
              </p>
              <p className="mt-2 text-sm text-[var(--dim)]">
                <strong>Um único layout padrão para todos:</strong> toda
                página criada pela Secretaria Pista Quente é idêntica à página premium do
                instrutor Felipe Cruz — mesmas seções, mesma ordem, mesmos
                textos e mesmo padrão visual, sem exceção. Da sua página,
                mudam só o seu nome, os seus dados, as suas fotos, o clube e
                as armas.
              </p>
              {(creationStatus === "falha_ao_acionar" ||
                creationStatus === "nao_concluida") && (
                <p className="mt-2 text-sm font-medium text-red-600" role="alert">
                  A última tentativa não concluiu
                  {creationNote ? `: ${creationNote}` : "."} Toque no botão
                  para tentar de novo.
                </p>
              )}
              <button
                type="button"
                disabled={createPage.isPending}
                onClick={() => {
                  setCreationError("");
                  setCreationMessage("");
                  createPage.mutate();
                }}
                className="mt-3 w-full rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-50"
              >
                {createPage.isPending
                  ? "Enviando para a Lume…"
                  : creationStatus === "falha_ao_acionar" ||
                      creationStatus === "nao_concluida"
                    ? "Tentar criar minha página de novo"
                    : "Criar minha página agora"}
              </button>
            </>
          )}
          {creationMessage && creationStatus !== "criando" && (
            <p className="mt-2 text-sm text-[var(--dim)]" role="status">
              {creationMessage}
            </p>
          )}
          {creationError && (
            <p className="mt-2 text-sm font-medium text-red-600" role="alert">
              {creationError}
            </p>
          )}
        </div>
      )}

      {currentLink && (
        <div className="mt-4 tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            A prateleira da sua página rende 20% para você
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Como no modelo oficial (a página premium do instrutor Felipe
            Cruz), a sua página tem a prateleira de produtos na seção
            “Prepare-se para o dia do laudo”. Salve os seus links de afiliado
            de cada produto na <strong>guia Simulado</strong>: eles entram
            nos botões de compra da sua página, e cada venda pelo seu link
            rende <strong>20% de comissão</strong> para você, paga pela
            Kiwify. Na guia Simulado também fica a mensagem pronta para
            enviar ao aluno depois do agendamento concluído.
          </p>
        </div>
      )}

      {isPronta && !formOpen && (
        <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Seus dados
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Seus dados estão salvos e a página está no ar. Para mudar algo,
            abra o cadastro — ao salvar, a página volta para “em preparação”
            até ser recriada com os dados novos.
          </p>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="mt-3 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          >
            Editar meus dados
          </button>
        </div>
      )}
      {isPronta && formOpen && (
        <button
          type="button"
          onClick={() => setFormOpen(false)}
          className="mt-4 text-left text-sm font-bold text-[var(--brand-orange)]"
        >
          ↑ Recolher o cadastro
        </button>
      )}

      {(!isPronta || formOpen) && (
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const err = validate();
          if (err) {
            setFormError(err);
            return;
          }
          setFormError("");
          save.mutate();
        }}
      >
        <div className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Seus dados
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label htmlFor="mp-nome" className="text-sm font-medium">
                Nome completo (como aparece na página)
              </label>
              <input
                id="mp-nome"
                {...FIELDS.saveInstructorPage.nome}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className={inputCls}
                autoComplete="name"
              />
            </div>
            <div>
              <label htmlFor="mp-slug" className="text-sm font-medium">
                Nome para o link da sua página
              </label>
              <input
                id="mp-slug"
                {...FIELDS.saveInstructorPage.slug}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className={inputCls}
                placeholder="instrutorjoao"
                autoCapitalize="none"
                autoCorrect="off"
              />
              <p className="mt-1 text-sm text-[var(--dim)]">
                Seu link vai ficar:{" "}
                <strong className="break-all">
                  tirofacil.com.br/{slugPreview(slug) || "seu-nome"}
                </strong>
              </p>
            </div>
            <div>
              <label htmlFor="mp-whatsapp" className="text-sm font-medium">
                WhatsApp que recebe as fichas dos alunos (com DDD)
              </label>
              <input
                id="mp-whatsapp"
                {...FIELDS.saveInstructorPage.whatsapp}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className={inputCls}
                placeholder="22 98888-7777"
                inputMode="tel"
                autoComplete="tel"
              />
            </div>
            <div>
              <label htmlFor="mp-instagram" className="text-sm font-medium">
                Instagram profissional (opcional)
              </label>
              <input
                id="mp-instagram"
                {...FIELDS.saveInstructorPage.instagram}
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className={inputCls}
                placeholder="@instrutorjoao"
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>
            <div>
              <label htmlFor="mp-portaria" className="text-sm font-medium">
                Portaria de credenciamento na PF
              </label>
              <input
                id="mp-portaria"
                {...FIELDS.saveInstructorPage.portaria}
                value={portaria}
                onChange={(e) => setPortaria(e.target.value)}
                className={inputCls}
                placeholder="Port. 000/2026 DREX/SR/PF/UF"
              />
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label htmlFor="mp-cidade" className="text-sm font-medium">
                  Cidade
                </label>
                <input
                  id="mp-cidade"
                  {...FIELDS.saveInstructorPage.cidade}
                  value={cidade}
                  onChange={(e) => setCidade(e.target.value)}
                  className={inputCls}
                  autoComplete="address-level2"
                />
              </div>
              <div className="w-24">
                <label htmlFor="mp-uf" className="text-sm font-medium">
                  UF
                </label>
                <input
                  id="mp-uf"
                  {...FIELDS.saveInstructorPage.uf}
                  value={uf}
                  onChange={(e) => setUf(e.target.value.toUpperCase())}
                  className={inputCls}
                  placeholder="RJ"
                  autoCapitalize="characters"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Clubes onde você aplica os laudos
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            O primeiro é o clube principal, que aparece no topo da página. Se
            aplicar em outros, adicione todos.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {clubes.map((clube, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="flex-1">
                  <label
                    htmlFor={`mp-clube-${i}`}
                    className="text-sm font-medium"
                  >
                    {i === 0 ? "Clube principal" : `Clube ${i + 1}`}
                  </label>
                  <input
                    id={`mp-clube-${i}`}
                    maxLength={120}
                    value={clube}
                    onChange={(e) =>
                      setClubes((prev) =>
                        prev.map((c, j) => (j === i ? e.target.value : c)),
                      )
                    }
                    className={inputCls}
                    placeholder="Clube de Tiro Exemplo"
                  />
                </div>
                {clubes.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remover clube ${i + 1}`}
                    onClick={() =>
                      setClubes((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="rounded-xl border border-[var(--border)] px-3 py-3 text-sm font-bold text-[var(--dim)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                  >
                    Remover
                  </button>
                )}
              </div>
            ))}
          </div>
          {clubes.length < 8 && (
            <button
              type="button"
              onClick={() => setClubes((prev) => [...prev, ""])}
              className="mt-3 rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              + Adicionar outro clube
            </button>
          )}
        </div>

        <div className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Armas que você usa nos laudos
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Escreva o nome exato de cada arma, do jeito que o aluno vai ver. A
            foto de cada arma é opcional — se a arma não tiver personalização
            nenhuma, não precisa enviar foto, pois usamos as fotos oficiais.
          </p>
          <div className="mt-3 flex flex-col gap-4">
            {armas.map((arma, i) => (
              <div
                key={i}
                className="rounded-xl border border-[var(--border)] p-3"
              >
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label
                      htmlFor={`mp-arma-${i}`}
                      className="text-sm font-medium"
                    >
                      Arma {i + 1}
                    </label>
                    <input
                      id={`mp-arma-${i}`}
                      maxLength={120}
                      value={arma.nome}
                      onChange={(e) =>
                        setArmas((prev) =>
                          prev.map((a, j) =>
                            j === i ? { ...a, nome: e.target.value } : a,
                          ),
                        )
                      }
                      className={inputCls}
                      placeholder="Pistola IWI Masada 9mm"
                    />
                  </div>
                  {armas.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remover arma ${i + 1}`}
                      onClick={() =>
                        setArmas((prev) => prev.filter((_, j) => j !== i))
                      }
                      className="rounded-xl border border-[var(--border)] px-3 py-3 text-sm font-bold text-[var(--dim)] bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                    >
                      Remover
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-3">
                  {arma.foto && arma.foto.url && (
                    <img
                      src={arma.foto.url}
                      alt=""
                      className="h-16 w-16 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="flex-1">
                    <label
                      htmlFor={`mp-arma-foto-${i}`}
                      className="text-xs font-medium text-[var(--dim)]"
                    >
                      Foto desta arma (opcional)
                    </label>
                    <input
                      id={`mp-arma-foto-${i}`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label={`Foto da arma ${i + 1} (opcional)`}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        void pickPhoto(`arma-${i}`, f, (p) =>
                          setArmas((prev) =>
                            prev.map((a, j) =>
                              j === i ? { ...a, foto: p } : a,
                            ),
                          ),
                        );
                      }}
                      className="mt-1 w-full rounded-xl border border-[var(--border)] px-3 py-2 text-sm bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                    />
                    {uploadingSlot === `arma-${i}` && (
                      <p className="mt-1 text-xs text-[var(--dim)]">
                        Enviando foto…
                      </p>
                    )}
                    {arma.foto && uploadingSlot !== `arma-${i}` && (
                      <p className="mt-1 text-xs font-medium text-green-700 dark:text-green-400">
                        Foto da arma salva ✓
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {armas.length < 10 && (
            <button
              type="button"
              onClick={() =>
                setArmas((prev) => [...prev, { nome: "", foto: null }])
              }
              className="mt-3 rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              + Adicionar outra arma
            </button>
          )}
        </div>

        <div className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Suas fotos
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Fotos com qualidade e luz boa, sem filtro. A foto da arma deve
            mostrar a arma inteira, em superfície limpa.
          </p>
          <div className="mt-3 flex flex-col gap-4">
            <PagePhotoField
              id="mp-foto-perfil"
              label="Foto de perfil (obrigatória)"
              hint="Você, de preferência de meio corpo — é a foto que o aluno vê ao abrir a página."
              photo={fotoPerfil}
              uploading={uploadingSlot === "perfil"}
              onPick={(f) => void pickPhoto("perfil", f, setFotoPerfil)}
            />
            <PagePhotoField
              id="mp-foto-capa"
              label="Foto de capa (obrigatória)"
              hint="Foto horizontal (deitada): você no estande ou em aula. É o fundo do topo da página."
              photo={fotoCapa}
              uploading={uploadingSlot === "capa"}
              onPick={(f) => void pickPhoto("capa", f, setFotoCapa)}
            />
          </div>
        </div>

        <div className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]">
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Termo de uso da página personalizada
          </h3>
          <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-sm text-[var(--dim)]">
            {TERMO_USO_PAGINA.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
          <label
            htmlFor="mp-termo"
            className="mt-3 flex cursor-pointer items-start gap-3 text-sm font-medium"
          >
            <input
              id="mp-termo"
              type="checkbox"
              checked={termo}
              onChange={(e) => setTermo(e.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            Li e aceito o termo de uso da página personalizada.
          </label>
        </div>

        {formError && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {formError}
          </p>
        )}
        <button
          type="submit"
          disabled={save.isPending || uploadingSlot !== null}
          className="w-full rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] disabled:opacity-50"
        >
          {save.isPending
            ? "Salvando…"
            : uploadingSlot !== null
              ? "Aguarde o envio da foto…"
              : page
                ? "Salvar alterações"
                : "Concluir cadastro e ver meu link"}
        </button>
      </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Simulado — produtos do Felipe, comissão de afiliado e mensagem ao aluno
// ---------------------------------------------------------------------------
type ProductKey = "essencial" | "avancado" | "video" | "combo";

const SIMULADO_PRODUCTS: {
  key: ProductKey;
  nome: string;
  descricao: string;
  preco: string;
  comissao: string;
  checkout: string;
  invite?: string;
}[] = [
  {
    key: "essencial",
    nome: "Simulado Essencial",
    descricao:
      "250 questões no padrão da IN 111, com explicações, placar, aprovação com mínimo de 12 de 20 por bloco, opção de refazer o bloco e revisão dos erros.",
    preco: "R$ 49,97",
    comissao: "R$ 9,99",
    checkout: "https://pay.kiwify.com.br/GXoQADC",
    invite: "https://dashboard.kiwify.com/join/affiliate/Q3Lxp61M",
  },
  {
    key: "avancado",
    nome: "Simulado Avançado",
    descricao:
      "Mais 250 questões, de nível mais difícil, para o aluno que quer ir além do Essencial.",
    preco: "R$ 49,97",
    comissao: "R$ 9,99",
    checkout: "https://pay.kiwify.com.br/kbCeZsX",
    invite: "https://dashboard.kiwify.com/join/affiliate/tjF5ut42",
  },
  {
    key: "video",
    nome: "Vídeo “No Dia da Prova”",
    descricao:
      "Vídeo de preparação para o dia da prova: o que esperar e como chegar pronto.",
    preco: "R$ 49,97",
    comissao: "R$ 9,99",
    checkout: "https://pay.kiwify.com.br/VX1sM6k",
    invite: "https://dashboard.kiwify.com/join/affiliate/dDUR6dQp",
  },
  {
    key: "combo",
    nome: "Combo Completo",
    descricao:
      "Simulado Essencial + Simulado Avançado + vídeo “No Dia da Prova”, em um só pacote.",
    preco: "R$ 87,97",
    comissao: "R$ 17,59",
    checkout: "https://pay.kiwify.com.br/AsA5kxZ",
    invite: "https://dashboard.kiwify.com/join/affiliate/SA5DK8lk",
  },
];

// (pedido do Felipe, 10/12/2026 às 12:36, ampliado): a mensagem é
// enviada pelo instrutor ao aluno, então ela se apresenta com o nome
// dele — "Aqui é o [nome]" — e não como mensagem genérica. Sem nome
// na página, mantém o texto antigo.
function studentMessage(productNome: string, link: string, nomeInstrutor?: string): string {
  const quem = (nomeInstrutor || "").trim();
  return comRodapeTiroFacil(
    [
      quem
        ? `Olá! Aqui é o ${quem} — seu agendamento do laudo de tiro foi concluído ✅`
        : "Olá! Seu agendamento do laudo de tiro foi concluído ✅",
      "",
      `Para se preparar para a prova teórica, está disponível o ${productNome}: ${link}`,
      "",
      "É opcional, mas ajuda bastante a chegar mais seguro no dia do laudo. Qualquer dúvida, estou à disposição!",
    ].join("\n"),
  );
}

function SimuladoView() {
  const queryClient = useQueryClient();
  const pageQuery = useQuery({
    queryKey: ["my-page"],
    queryFn: () => api.getMyPage({}),
  });
  const page = pageQuery.data?.page ?? null;
  const [openKey, setOpenKey] = useState<ProductKey | null>(null);

  const emptyLinks: Record<ProductKey, string> = {
    essencial: "",
    avancado: "",
    video: "",
    combo: "",
  };
  const [links, setLinks] = useState<Record<ProductKey, string>>(emptyLinks);
  const [errors, setErrors] = useState<Record<ProductKey, string>>(emptyLinks);
  const [savedFlags, setSavedFlags] = useState<Record<ProductKey, boolean>>({
    essencial: false,
    avancado: false,
    video: false,
    combo: false,
  });
  const [copiedKey, setCopiedKey] = useState<ProductKey | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!page || hydratedRef.current) return;
    hydratedRef.current = true;
    setLinks({ ...page.affiliateLinks });
    setSavedFlags({
      essencial: !!page.affiliateLinks.essencial,
      avancado: !!page.affiliateLinks.avancado,
      video: !!page.affiliateLinks.video,
      combo: !!page.affiliateLinks.combo,
    });
  }, [page]);

  const saveLink = useMutation({
    mutationFn: async (v: { product: ProductKey; link: string }) =>
      await api.saveProductAffiliateLink({
        product: v.product,
        linkAfiliado: v.link,
      }),
    onSuccess: (_data, v) => {
      setSavedFlags((prev) => ({ ...prev, [v.product]: true }));
      setErrors((prev) => ({ ...prev, [v.product]: "" }));
      queryClient.invalidateQueries({ queryKey: ["my-page"] });
    },
    onError: (e, v) =>
      setErrors((prev) => ({
        ...prev,
        [v.product]:
          e instanceof Error && e.message
            ? e.message
            : "Não foi possível salvar o link. Tente de novo.",
      })),
  });

  async function copyMessage(key: ProductKey, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      setErrors((prev) => ({
        ...prev,
        [key]: "Não foi possível copiar. Selecione a mensagem e copie manualmente.",
      }));
    }
  }

  const inputCls =
    "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";

  return (
    <div className="px-4 py-4">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
        Simulado
      </h2>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Ofereça o simulado ao aluno após o agendamento e receba{" "}
        <strong>20%</strong> de comissão por venda, paga pela Kiwify.
      </p>
      {!page && pageQuery.isSuccess && (
        <p className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
          Conclua primeiro o cadastro na guia Minha página para salvar os
          links de afiliado.
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
        {SIMULADO_PRODUCTS.map((product) => {
          const link = links[product.key];
          const isSaved = savedFlags[product.key] && !!link.trim();
          const isSaving =
            saveLink.isPending && saveLink.variables?.product === product.key;
          const open = openKey === product.key;
          return (
            <section
              key={product.key}
              className="tf-card-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]"
              aria-label={product.nome}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                  {product.nome}
                </h3>
                <p className="shrink-0 text-right">
                  <span className="font-[family-name:var(--font-display)] text-base font-bold">
                    {product.preco}
                  </span>
                  <span className="block text-xs font-semibold text-green-700 dark:text-green-400">
                    comissão 20% • {product.comissao}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenKey(open ? null : product.key)}
                aria-expanded={open}
                className="mt-3 w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-[var(--on-accent)]"
              >
                {open ? "Fechar passo a passo" : "Passo a passo de afiliado"}
              </button>
              {open && (
              <div>
              <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-[var(--dim)]">
                <li>Crie sua conta gratuita na Kiwify (ou entre na sua).</li>
                <li>
                  {product.invite ? (
                    <a
                      href={product.invite}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[var(--brand-orange)] underline"
                    >
                      Aceite a afiliação deste produto
                    </a>
                  ) : (
                    "Na Kiwify, solicite a afiliação deste produto."
                  )}
                </li>
                <li>Copie seu link de afiliado no painel da Kiwify.</li>
                <li>Cole o link abaixo e salve.</li>
              </ol>

              <form
                className="mt-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  setErrors((prev) => ({ ...prev, [product.key]: "" }));
                  if (!link.trim()) {
                    setErrors((prev) => ({
                      ...prev,
                      [product.key]:
                        "Cole o seu link de afiliado deste produto para salvar.",
                    }));
                    return;
                  }
                  saveLink.mutate({
                    product: product.key,
                    link: link.trim(),
                  });
                }}
              >
                <label
                  htmlFor={`sim-link-${product.key}`}
                  className="text-sm font-medium"
                >
                  Seu link de afiliado — {product.nome}
                </label>
                <input
                  id={`sim-link-${product.key}`}
                  {...FIELDS.saveProductAffiliateLink.linkAfiliado}
                  value={link}
                  onChange={(e) => {
                    setLinks((prev) => ({
                      ...prev,
                      [product.key]: e.target.value,
                    }));
                    setSavedFlags((prev) => ({
                      ...prev,
                      [product.key]: false,
                    }));
                  }}
                  className={inputCls}
                  placeholder="https://pay.kiwify.com.br/…"
                  autoCapitalize="none"
                  autoCorrect="off"
                  inputMode="url"
                />
                {errors[product.key] && (
                  <p role="alert" className="mt-2 text-sm text-red-600">
                    {errors[product.key]}
                  </p>
                )}
                {isSaved && (
                  <p className="mt-2 text-sm font-medium text-green-700 dark:text-green-400">
                    Link salvo ✓ — é ele que vai na mensagem ao aluno.
                  </p>
                )}
                <button
                  type="submit"
                  disabled={isSaving}
                  className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold disabled:opacity-50 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                >
                  {isSaving
                    ? "Salvando…"
                    : isSaved
                      ? "Atualizar link"
                      : "Salvar link de afiliado"}
                </button>
              </form>

              {isSaved && (
                <button
                  type="button"
                  onClick={() =>
                    void copyMessage(
                      product.key,
                      studentMessage(product.nome, link.trim(), page?.nome),
                    )
                  }
                  className="mt-3 w-full rounded-xl border border-[var(--border)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                >
                  {copiedKey === product.key
                    ? "Mensagem copiada ✓"
                    : "Copiar mensagem para o aluno"}
                </button>
              )}
              </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cursos — área do instrutor de clube, de curso e de treino (NÃO precisa
// de credenciamento na Polícia Federal). Três recursos numa guia só:
// Agenda e Turmas, Modelos prontos e Plano de treino (Certificados e
// Marketing foram para a guia Marketing em 2026-12-08). Turmas e
// progresso do treino ficam salvos no aparelho do instrutor
// (localStorage).
// ---------------------------------------------------------------------------

function useCopyText() {
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setCopied(null);
    }
  }
  return { copied, copy };
}

function fmtDateLong(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const wd = WEEKDAYS_PT[d.getDay()] ?? "";
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${d.getDate()} de ${MONTHS_PT[d.getMonth()] ?? ""} de ${d.getFullYear()}`;
}

function fmtDateShort(iso: string): string {
  if (!iso) return "";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

// Baixa um arquivo de texto (.txt) gerado na página — mesmo cuidado do
// download das montagens: link dentro do documento e revogação adiada.
function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const cursoInputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const cursoCardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";

// Padrão ÚNICO de botões da guia Clube de Tiro: as três ferramentas da
// guia (Termo de Curso, Acervo de Competições e Página de despachante),
// abertas pelo menu do painel, usam exatamente os
// mesmos botões — ação principal azul-marinho (âmbar no modo escuro),
// ação secundária com borda, WhatsApp verde e a versão pequena para
// listas e painéis. Nada de botão solto fora deste padrão na guia.
const clubeBtnPrimaryCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const clubeBtnSecondaryCls =
  "flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[var(--text)] disabled:opacity-60";
const clubeBtnWhatsCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]";
const clubeBtnPrimarySmCls =
  "flex items-center justify-center gap-2 rounded-lg bg-[#0b2239] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const clubeBtnSecondarySmCls =
  "flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-[var(--text)] disabled:opacity-60";

// --- 1. Agenda e Turmas ----------------------------------------------------
type TurmaAluno = { nome: string; whatsapp?: string; presente: boolean };

// Link wa.me a partir do telefone digitado: só dígitos; número brasileiro
// sem código do país (10/11 dígitos com DDD) ganha o prefixo 55.
// Toda mensagem ganha o rodapé da Tiro Fácil (pedido do Felipe,
// 10/12/2026): lembrete de turma, plano de treino e link do termo do
// clube passam por aqui.
function waMeLink(phone: string, text: string) {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(comRodapeTiroFacil(text))}`;
}
type Turma = {
  id: string;
  curso: string;
  data: string;
  hora: string;
  local: string;
  alunos: TurmaAluno[];
};

function loadTurmas(): Turma[] {
  try {
    const raw = localStorage.getItem("iat-turmas");
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is Turma =>
        typeof t === "object" && t !== null && "id" in t && "curso" in t,
    );
  } catch {
    return [];
  }
}

function TurmasSection() {
  const { copied, copy } = useCopyText();
  // Nome do assinante logado (pedido do Felipe, 10/12/2026 às 12:36,
  // ampliado): o lembrete é enviado pelo instrutor ao aluno, então ele
  // se apresenta com o nome dele — "Aqui é o [nome]" — e não como
  // mensagem genérica. Mesma fonte do campo "Nome" das Configurações.
  const subQuery = useQuery({
    queryKey: ["my-subscription"],
    queryFn: () => api.getMySubscription(),
  });
  const nomeAssinante = (subQuery.data?.nome || "").trim();
  const [turmas, setTurmas] = useState<Turma[]>(loadTurmas);
  const [curso, setCurso] = useState("");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("09:00");
  const [local, setLocal] = useState("");
  const [formError, setFormError] = useState("");
  const [newStudent, setNewStudent] = useState<Record<string, string>>({});
  const [newStudentPhone, setNewStudentPhone] = useState<Record<string, string>>({});
  const [addError, setAddError] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      localStorage.setItem("iat-turmas", JSON.stringify(turmas));
    } catch {
      // armazenamento cheio/indisponível: a lista segue na tela
    }
  }, [turmas]);

  function addTurma() {
    if (!curso.trim()) {
      setFormError("Dê um nome ao curso da turma para criar.");
      return;
    }
    setFormError("");
    setTurmas((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        curso: curso.trim(),
        data,
        hora: hora.trim(),
        local: local.trim(),
        alunos: [],
      },
      ...prev,
    ]);
    setCurso("");
    setData("");
    setLocal("");
  }

  function updateTurma(id: string, fn: (t: Turma) => Turma) {
    setTurmas((prev) => prev.map((t) => (t.id === id ? fn(t) : t)));
  }

  function reminderText(t: Turma, alunoNome?: string) {
    const quando = t.data
      ? `${fmtDateLong(t.data)}${t.hora ? `, às ${t.hora}` : ""}`
      : "na data combinada";
    const onde = t.local ? `, no ${t.local}` : "";
    const ola = alunoNome ? `Olá, ${alunoNome.split(" ")[0]}! ` : "Olá! ";
    const quem = nomeAssinante ? `Aqui é o ${nomeAssinante}. ` : "";
    return `${ola}${quem}Passando para lembrar da sua aula de ${t.curso}: ${quando}${onde}. Chegue 15 minutos antes e traga um documento com foto. Qualquer dúvida, é só chamar por aqui. Até lá! 🎯`;
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={cursoCardCls} aria-label="Montar turma">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Montar turma
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="turma-curso" className="text-sm font-medium">
              Nome do curso
            </label>
            <input
              id="turma-curso"
              value={curso}
              onChange={(e) => setCurso(e.target.value)}
              placeholder="Ex.: Curso Básico de Tiro"
              maxLength={80}
              className={cursoInputCls}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="turma-data" className="text-sm font-medium">
                Data
              </label>
              <input
                id="turma-data"
                type="date"
                aria-label="Data da turma"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={`${cursoInputCls} min-w-0`}
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="turma-hora" className="text-sm font-medium">
                Hora
              </label>
              <input
                id="turma-hora"
                aria-label="Hora da turma"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                maxLength={5}
                inputMode="numeric"
                className={`${cursoInputCls} min-w-0`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="turma-local" className="text-sm font-medium">
              Local
            </label>
            <input
              id="turma-local"
              value={local}
              onChange={(e) => setLocal(e.target.value)}
              placeholder="Ex.: Clube de Tiro 7.62 — São Pedro da Aldeia/RJ"
              maxLength={80}
              className={cursoInputCls}
            />
          </div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <button
            type="button"
            onClick={addTurma}
            className="w-full rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
          >
            Criar turma
          </button>
        </div>
      </section>

      {turmas.length === 0 && (
        <p className="text-sm text-[var(--dim)]">
          Nenhuma turma criada ainda. Monte a primeira turma acima e adicione
          os alunos para fazer a lista de presença e enviar o lembrete.
        </p>
      )}

      {turmas.map((t) => {
        const presentes = t.alunos.filter((a) => a.presente).length;
        return (
          <section key={t.id} className={cursoCardCls} aria-label={`Turma ${t.curso}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                  {t.curso}
                </h3>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {[fmtDateShort(t.data), t.hora, t.local]
                    .filter(Boolean)
                    .join(" • ") || "Data e local a combinar"}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTurmas((prev) => prev.filter((x) => x.id !== t.id))
                }
                aria-label={`Excluir turma ${t.curso}`}
                className="shrink-0 text-sm font-medium text-[var(--dim)] underline"
              >
                Excluir
              </button>
            </div>

            <p className="mt-3 text-sm font-semibold">
              Lista de presença — {presentes} de {t.alunos.length} presente(s)
            </p>
            {t.alunos.length === 0 && (
              <p className="mt-1 text-sm text-[var(--dim)]">
                Nenhum aluno ainda. Adicione nome e WhatsApp abaixo.
              </p>
            )}
            <ul className="mt-2 flex flex-col gap-2">
              {t.alunos.map((a, i) => (
                <li
                  key={`${a.nome}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-3 py-2 bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={a.presente}
                      onChange={() =>
                        updateTurma(t.id, (x) => ({
                          ...x,
                          alunos: x.alunos.map((al, j) =>
                            j === i ? { ...al, presente: !al.presente } : al,
                          ),
                        }))
                      }
                      aria-label={`Marcar presença de ${a.nome}`}
                      className="h-5 w-5 shrink-0"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{a.nome}</span>
                      <span className="truncate text-xs font-normal text-[var(--dim)]">
                        {a.whatsapp ? a.whatsapp : "sem WhatsApp"}
                      </span>
                    </span>
                  </label>
                  {a.whatsapp ? (
                    <a
                      href={waMeLink(a.whatsapp, reminderText(t, a.nome))}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Enviar lembrete no WhatsApp de ${a.nome}`}
                      className="shrink-0 rounded-lg bg-[#25d366] px-2.5 py-1.5 text-xs font-bold text-[#06351b]"
                    >
                      WhatsApp
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void copy(`lembrete-${t.id}-${i}`, reminderText(t, a.nome))}
                      className="shrink-0 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold"
                    >
                      {copied === `lembrete-${t.id}-${i}` ? "Copiado ✓" : "Lembrete"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      updateTurma(t.id, (x) => ({
                        ...x,
                        alunos: x.alunos.filter((_, j) => j !== i),
                      }))
                    }
                    aria-label={`Remover ${a.nome} da turma`}
                    className="shrink-0 text-xs font-medium text-[var(--dim)] underline"
                  >
                    Remover
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  value={newStudent[t.id] ?? ""}
                  onChange={(e) =>
                    setNewStudent((prev) => ({ ...prev, [t.id]: e.target.value }))
                  }
                  placeholder="Nome do aluno"
                  aria-label={`Nome do aluno para a turma ${t.curso}`}
                  maxLength={80}
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                />
                <input
                  value={newStudentPhone[t.id] ?? ""}
                  onChange={(e) =>
                    setNewStudentPhone((prev) => ({ ...prev, [t.id]: e.target.value }))
                  }
                  placeholder="WhatsApp (com DDD)"
                  aria-label={`WhatsApp do aluno para a turma ${t.curso}`}
                  type="tel"
                  inputMode="tel"
                  maxLength={20}
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
                />
              </div>
              {addError[t.id] && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                  {addError[t.id]}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  const nome = (newStudent[t.id] ?? "").trim();
                  const whatsapp = (newStudentPhone[t.id] ?? "").trim();
                  if (!nome || !whatsapp) {
                    setAddError((prev) => ({
                      ...prev,
                      [t.id]: "Informe o nome e o WhatsApp do aluno.",
                    }));
                    return;
                  }
                  setAddError((prev) => ({ ...prev, [t.id]: "" }));
                  updateTurma(t.id, (x) => ({
                    ...x,
                    alunos: [...x.alunos, { nome, whatsapp, presente: false }],
                  }));
                  setNewStudent((prev) => ({ ...prev, [t.id]: "" }));
                  setNewStudentPhone((prev) => ({ ...prev, [t.id]: "" }));
                }}
                className="w-full rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
              >
                Adicionar
              </button>
            </div>
            <button
              type="button"
              onClick={() => void copy(`lembrete-geral-${t.id}`, reminderText(t))}
              className="mt-3 w-full rounded-xl border border-[var(--border)] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              {copied === `lembrete-geral-${t.id}`
                ? "Lembrete copiado ✓"
                : "Copiar lembrete geral da turma"}
            </button>
          </section>
        );
      })}
    </div>
  );
}

// --- 2. Certificados ---------------------------------------------------------

// Fotos de fundo prontas do certificado (fotos reais de estande/alvo,
// baixadas para os assets do artefato — ver DATA-PLAN.md). O instrutor
// também pode enviar a foto dele.
type CertBgKey = "nenhum" | "interno" | "externo" | "alvo" | "propria";
const CERT_BG_OPTIONS: { key: CertBgKey; label: string; url: string }[] = [
  { key: "interno", label: "Estande interno", url: certBgIndoorUrl },
  { key: "externo", label: "Estande externo", url: certBgOutdoorUrl },
  { key: "alvo", label: "Alvo de papel", url: certBgTargetUrl },
];

// Desenha a imagem cobrindo o retângulo inteiro (recorte central, sem
// distorcer), como foto de fundo do certificado.
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function CertificadosSection() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [aluno, setAluno] = useState("");
  const [curso, setCurso] = useState("");
  const [data, setData] = useState("");
  const [horas, setHoras] = useState("");
  const [instrutor, setInstrutor] = useState("");
  const [local, setLocal] = useState("");
  const [brandLogo, setBrandLogo] = useState<HTMLImageElement | null>(null);
  const [instructorLogo, setInstructorLogo] = useState<HTMLImageElement | null>(null);
  const [clubLogo, setClubLogo] = useState<HTMLImageElement | null>(null);
  const [bgKey, setBgKey] = useState<CertBgKey>("nenhum");
  const [bgImages, setBgImages] = useState<Partial<Record<CertBgKey, HTMLImageElement>>>({});
  const [ownBg, setOwnBg] = useState<HTMLImageElement | null>(null);
  const [exported, setExported] = useState<{ url: string; filename: string } | null>(null);
  const [exportError, setExportError] = useState("");
  const exportedUrlRef = useRef<string | null>(null);
  const exportedCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setBrandLogo(image);
    image.src = tiroFacilLogoUrl;
  }, []);

  // Carrega as fotos de fundo prontas uma única vez.
  useEffect(() => {
    for (const opt of CERT_BG_OPTIONS) {
      const image = new Image();
      image.onload = () =>
        setBgImages((prev) => ({ ...prev, [opt.key]: image }));
      image.src = opt.url;
    }
  }, []);

  function onCertImage(
    file: File | undefined,
    setter: (image: HTMLImageElement | null) => void,
  ) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => setter(image);
    image.src = url;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = 1600;
    const H = 1131;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    // Foto de fundo (opcional): cobre o certificado inteiro e recebe um véu
    // branco forte por cima, para o texto continuar perfeitamente legível.
    const bgImg =
      bgKey === "propria" ? ownBg : bgKey === "nenhum" ? null : (bgImages[bgKey] ?? null);
    if (bgImg) {
      drawCover(ctx, bgImg, 0, 0, W, H);
      ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
      ctx.fillRect(0, 0, W, H);
    }
    ctx.strokeStyle = "#0b2239";
    ctx.lineWidth = 8;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.strokeStyle = "#c9a86a";
    ctx.lineWidth = 3;
    ctx.strokeRect(58, 58, W - 116, H - 116);

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    // Fileira de logos no topo, na mesma ordem das montagens: a logo do
    // instrutor, a logo TIRO FÁCIL no centro e a logo do clube.
    const logoRow: { img: HTMLImageElement; maxW: number }[] = [];
    if (instructorLogo) logoRow.push({ img: instructorLogo, maxW: 300 });
    if (brandLogo) logoRow.push({ img: brandLogo, maxW: 110 });
    if (clubLogo) logoRow.push({ img: clubLogo, maxW: 300 });
    if (logoRow.length > 0) {
      const logoH = 110;
      const gap = 40;
      const widths = logoRow.map(({ img, maxW }) =>
        Math.min((img.naturalWidth / img.naturalHeight) * logoH, maxW),
      );
      const totalW =
        widths.reduce((acc, w) => acc + w, 0) + gap * (logoRow.length - 1);
      let lx = W / 2 - totalW / 2;
      logoRow.forEach(({ img }, i) => {
        const w = widths[i] ?? logoH;
        const h = (img.naturalHeight / img.naturalWidth) * w;
        ctx.drawImage(img, lx, 96 + (logoH - h) / 2, w, h);
        lx += w + gap;
      });
    }
    ctx.fillStyle = "#0b2239";
    ctx.font = "800 96px Archivo, Arial, sans-serif";
    ctx.fillText("CERTIFICADO", W / 2, 330);
    ctx.fillStyle = "#5b7186";
    ctx.font = "600 36px Barlow, Arial, sans-serif";
    ctx.fillText("Certificamos que", W / 2, 420);

    const nomeTxt = (aluno.trim() || "Nome do aluno").toUpperCase();
    const nomeSize = fitFont(ctx, nomeTxt, W - 240, 120, 700, '"Barlow Condensed", Archivo, sans-serif');
    ctx.fillStyle = "#0b2239";
    ctx.font = `700 ${nomeSize}px "Barlow Condensed", Archivo, sans-serif`;
    ctx.fillText(nomeTxt, W / 2, 560);
    ctx.strokeStyle = "#c9a86a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 90, 606);
    ctx.lineTo(W / 2 + 90, 606);
    ctx.stroke();

    const corpo =
      `concluiu com aproveitamento o curso ${curso.trim() || "________________"}, ` +
      `realizado em ${data ? fmtDateLong(data).toLowerCase() : "________________"}, ` +
      `com carga horária total de ${horas.trim() || "____"} horas` +
      (local.trim() ? `, no ${local.trim()}` : "") +
      ".";
    ctx.fillStyle = "#233447";
    ctx.font = "600 42px Barlow, Arial, sans-serif";
    wrapCentered(ctx, corpo, W / 2, 700, W - 320, 58);

    const baseY = 950;
    ctx.textAlign = "left";
    ctx.fillStyle = "#233447";
    ctx.font = "600 34px Barlow, Arial, sans-serif";
    const cidadeData = `${local.trim() || "Local"}, ${data ? fmtDateShort(data) : "__/__/____"}`;
    ctx.fillText(cidadeData, 150, baseY);
    ctx.strokeStyle = "#0b2239";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W - 620, baseY - 14);
    ctx.lineTo(W - 150, baseY - 14);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#0b2239";
    ctx.font = "700 38px Barlow, Arial, sans-serif";
    ctx.fillText(instrutor.trim() || "Instrutor responsável", W - 385, baseY + 42);
    ctx.fillStyle = "#5b7186";
    ctx.font = "600 30px Barlow, Arial, sans-serif";
    ctx.fillText("Instrutor responsável", W - 385, baseY + 84);
    ctx.textAlign = "left";
  }, [aluno, curso, data, horas, instrutor, local, brandLogo, instructorLogo, clubLogo, bgKey, bgImages, ownBg]);

  // Editar qualquer campo invalida a imagem já gerada para baixar.
  useEffect(() => {
    setExported((prev) => {
      if (prev && exportedUrlRef.current === prev.url) {
        URL.revokeObjectURL(prev.url);
        exportedUrlRef.current = null;
      }
      return null;
    });
    setExportError("");
  }, [aluno, curso, data, horas, instrutor, local, instructorLogo, clubLogo, bgKey, ownBg]);

  // Quando o certificado fica pronto, rola até o cartão de download para
  // ele aparecer na tela (no celular ele nasce abaixo da dobra e o toque
  // parecia não fazer nada).
  useEffect(() => {
    if (exported) {
      exportedCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [exported]);

  function downloadCert() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportError("");
    const slug =
      aluno
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "aluno";
    const filename = `certificado-${slug}.png`;
    const fail = () =>
      setExportError(
        "Não consegui gerar a imagem do certificado agora. Toque em “Baixar certificado” de novo; se você enviou uma logo ou foto de fundo, remova e tente outra vez — se continuar, feche e abra a página.",
      );
    const finish = (blob: Blob | null) => {
      if (!blob) {
        fail();
        return;
      }
      // Mantém a URL viva enquanto ela estiver na tela (link real e
      // prévia abaixo do botão); revogar no mesmo instante do clique
      // cancelava o download no celular.
      if (exportedUrlRef.current) {
        URL.revokeObjectURL(exportedUrlRef.current);
      }
      const url = URL.createObjectURL(blob);
      exportedUrlRef.current = url;
      setExported({ url, filename });
      // Tentativa automática: link DENTRO do documento (link solto é
      // ignorado por alguns navegadores) e sem revogar em seguida.
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    try {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(finish, "image/png");
      } else {
        // Webviews antigos sem toBlob: gera pelo data URL.
        void fetch(canvas.toDataURL("image/png"))
          .then((res) => res.blob())
          .then(finish)
          .catch(fail);
      }
    } catch {
      fail();
    }
  }

  // Salvar pela folha do aparelho (iPhone/Android): abre as opções do
  // sistema com o arquivo da imagem, incluindo “Salvar imagem”. É o
  // caminho que funciona dentro de webviews que bloqueiam o download
  // direto de blob (onde o botão de baixar parecia não fazer nada).
  async function saveCertViaShare() {
    if (!exported) return;
    try {
      const res = await fetch(exported.url);
      const blob = await res.blob();
      const file = new File([blob], exported.filename, { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (data: { files: File[] }) => boolean;
        share?: (data: { files: File[]; title?: string }) => Promise<void>;
      };
      if (nav.canShare?.({ files: [file] }) && nav.share) {
        await nav.share({ files: [file], title: exported.filename });
      }
    } catch {
      // Usuário fechou a folha ou o aparelho não aceitou: a prévia e o
      // link de download continuam na tela como alternativa.
    }
  }

  const canShareCertFiles =
    typeof navigator !== "undefined" &&
    typeof (navigator as Navigator & { canShare?: unknown }).canShare ===
      "function";

  return (
    <div className="flex flex-col gap-4">
      <section className={cursoCardCls} aria-label="Dados do certificado">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Dados do certificado
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="cert-aluno" className="text-sm font-medium">Nome do aluno</label>
            <input id="cert-aluno" value={aluno} onChange={(e) => setAluno(e.target.value)} placeholder="Ex.: Maria Silva" maxLength={80} className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="cert-curso" className="text-sm font-medium">Curso concluído</label>
            <input id="cert-curso" value={curso} onChange={(e) => setCurso(e.target.value)} placeholder="Ex.: Curso Básico de Tiro" maxLength={80} className={cursoInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cert-data" className="text-sm font-medium">Data</label>
              <input id="cert-data" type="date" aria-label="Data do curso do certificado" value={data} onChange={(e) => setData(e.target.value)} className={cursoInputCls} />
            </div>
            <div>
              <label htmlFor="cert-horas" className="text-sm font-medium">Carga horária (horas)</label>
              <input id="cert-horas" value={horas} onChange={(e) => setHoras(e.target.value)} placeholder="Ex.: 8" maxLength={4} inputMode="numeric" className={cursoInputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="cert-instrutor" className="text-sm font-medium">Instrutor responsável</label>
            <input id="cert-instrutor" value={instrutor} onChange={(e) => setInstrutor(e.target.value)} placeholder="Ex.: Instrutor Carlos Mendes" maxLength={80} className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="cert-local" className="text-sm font-medium">Clube / cidade</label>
            <input id="cert-local" value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: Clube de Tiro 7.62 — São Pedro da Aldeia/RJ" maxLength={80} className={cursoInputCls} />
          </div>
        </div>
      </section>

      <section className={cursoCardCls} aria-label="Logos e foto de fundo do certificado">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Logos e foto de fundo (opcional)
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="cert-logo-instrutor" className="text-sm font-medium">
              Sua logo — aparece no topo do certificado, ao lado da logo TIRO FÁCIL
            </label>
            <input
              id="cert-logo-instrutor"
              type="file"
              accept="image/*"
              aria-label="Logo do instrutor no certificado"
              onClick={(e) => {
                e.currentTarget.value = "";
              }}
              onChange={(e) => onCertImage(e.target.files?.[0], setInstructorLogo)}
              className={cursoInputCls}
            />
            {instructorLogo && (
              <button
                type="button"
                onClick={() => setInstructorLogo(null)}
                className="mt-1 text-sm font-medium text-[var(--dim)] underline"
              >
                Remover minha logo
              </button>
            )}
          </div>
          <div>
            <label htmlFor="cert-logo-clube" className="text-sm font-medium">
              Logo do clube — aparece no topo, depois da logo TIRO FÁCIL
            </label>
            <input
              id="cert-logo-clube"
              type="file"
              accept="image/*"
              aria-label="Logo do clube no certificado"
              onClick={(e) => {
                e.currentTarget.value = "";
              }}
              onChange={(e) => onCertImage(e.target.files?.[0], setClubLogo)}
              className={cursoInputCls}
            />
            {clubLogo && (
              <button
                type="button"
                onClick={() => setClubLogo(null)}
                className="mt-1 text-sm font-medium text-[var(--dim)] underline"
              >
                Remover a logo do clube
              </button>
            )}
          </div>
          <div>
            <p className="text-sm font-medium" id="cert-bg-label">
              Foto de fundo do certificado
            </p>
            <div
              className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
              role="radiogroup"
              aria-labelledby="cert-bg-label"
            >
              <button
                type="button"
                role="radio"
                aria-checked={bgKey === "nenhum"}
                onClick={() => setBgKey("nenhum")}
                className={`rounded-xl border-2 p-1.5 text-left ${bgKey === "nenhum" ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}
              >
                <span className="block h-14 rounded-lg border border-[var(--border)] bg-white" />
                <span className="mt-1 block text-xs font-semibold">Sem foto (branco)</span>
              </button>
              {CERT_BG_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={bgKey === opt.key}
                  onClick={() => setBgKey(opt.key)}
                  className={`rounded-xl border-2 p-1.5 text-left ${bgKey === opt.key ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}
                >
                  <img
                    src={opt.url}
                    alt=""
                    className="block h-14 w-full rounded-lg object-cover"
                  />
                  <span className="mt-1 block text-xs font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
            <label htmlFor="cert-bg-propria" className="mt-3 block text-sm font-medium">
              Ou envie a sua própria foto de fundo
            </label>
            <input
              id="cert-bg-propria"
              type="file"
              accept="image/*"
              aria-label="Sua própria foto de fundo do certificado"
              onClick={(e) => {
                e.currentTarget.value = "";
              }}
              onChange={(e) => {
                onCertImage(e.target.files?.[0], (img) => {
                  setOwnBg(img);
                  if (img) setBgKey("propria");
                });
              }}
              className={cursoInputCls}
            />
            {bgKey === "propria" && ownBg && (
              <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                Usando a sua foto de fundo.{" "}
                <button
                  type="button"
                  onClick={() => setBgKey("nenhum")}
                  className="font-medium underline"
                >
                  Voltar para o fundo branco
                </button>
              </p>
            )}
            <p className="mt-2 text-sm text-[var(--dim)]">
              A foto entra clareada atrás do texto, para o certificado
              continuar fácil de ler e de imprimir.
            </p>
          </div>
        </div>
      </section>

      <div className="overflow-hidden rounded-2xl shadow-lg">
        <canvas ref={canvasRef} width={1600} height={1131} className="block h-auto w-full" />
      </div>
      <p className="text-sm text-[var(--dim)]">
        Baixe o certificado em imagem para enviar ao aluno pelo WhatsApp ou
        imprimir.
      </p>
      <button
        type="button"
        onClick={downloadCert}
        className="w-full rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[#0b2239]"
      >
        Baixar certificado (PNG)
      </button>
      {exportError && (
        <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
          {exportError}
        </p>
      )}
      {exported && (
        <div ref={exportedCardRef} className={cursoCardCls}>
          <p className="text-sm font-semibold">Certificado gerado e pronto para baixar.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Se o download não começou sozinho, use uma das opções abaixo —
            elas salvam exatamente o certificado que você está vendo.
          </p>
          <a
            href={exported.url}
            download={exported.filename}
            className="mt-3 block w-full rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
          >
            Baixar o certificado agora
          </a>
          {canShareCertFiles && (
            <button
              type="button"
              onClick={() => void saveCertViaShare()}
              className="mt-2 w-full rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Salvar imagem no aparelho
            </button>
          )}
          <p className="mt-3 text-sm text-[var(--dim)]">
            No iPhone, você também pode tocar na imagem abaixo e segurar até
            aparecer “Salvar imagem”.
          </p>
          <img
            src={exported.url}
            alt="Certificado gerado, pronto para baixar ou salvar"
            className="mt-3 w-full rounded-xl"
          />
        </div>
      )}
    </div>
  );
}

// --- 3. Modelos prontos ------------------------------------------------------
type ModeloKey = "ficha" | "termo" | "contrato" | "autorizacao";

function ModelosSection() {
  const { copied, copy } = useCopyText();
  const [modelo, setModelo] = useState<ModeloKey>("ficha");
  const [aluno, setAluno] = useState("");
  const [cpf, setCpf] = useState("");
  const [telefone, setTelefone] = useState("");
  const [curso, setCurso] = useState("");
  const [data, setData] = useState("");
  const [valor, setValor] = useState("");
  const [instrutor, setInstrutor] = useState("");
  const [local, setLocal] = useState("");

  const v = {
    aluno: aluno.trim() || "________________________________",
    cpf: cpf.trim() || "________________",
    telefone: telefone.trim() || "________________",
    curso: curso.trim() || "________________________________",
    data: data ? fmtDateLong(data).toLowerCase() : "____/____/________",
    valor: valor.trim() ? `R$ ${valor.trim()}` : "R$ ____________",
    instrutor: instrutor.trim() || "________________________________",
    local: local.trim() || "________________________________",
  };

  const textos: Record<ModeloKey, { titulo: string; corpo: string }> = {
    ficha: {
      titulo: "Ficha de inscrição",
      corpo:
        `FICHA DE INSCRIÇÃO\n\n` +
        `Nome completo: ${v.aluno}\nCPF: ${v.cpf}\nTelefone/WhatsApp: ${v.telefone}\n\n` +
        `Curso: ${v.curso}\nData: ${v.data}\nLocal: ${v.local}\nValor: ${v.valor}\nInstrutor: ${v.instrutor}\n\n` +
        `Declaro que as informações acima são verdadeiras e que estou ciente das regras de segurança do local, que seguirei integralmente durante todo o curso.\n\n` +
        `Data: ____/____/________\n\nAssinatura do aluno: ________________________________`,
    },
    termo: {
      titulo: "Termo de responsabilidade",
      corpo:
        `TERMO DE RESPONSABILIDADE\n\n` +
        `Eu, ${v.aluno}, CPF ${v.cpf}, inscrito(a) no curso ${v.curso}, a ser realizado em ${v.data}, no ${v.local}, sob instrução de ${v.instrutor}, declaro que:\n\n` +
        `1. Estou ciente de que a prática de tiro exige atenção integral às regras de segurança e às instruções do instrutor, que seguirei sem exceção.\n` +
        `2. Usarei os equipamentos de proteção individual (óculos e protetor auricular) durante toda a prática.\n` +
        `3. Não farei uso de bebida alcoólica ou de qualquer substância que altere minha percepção antes ou durante o curso.\n` +
        `4. Assumo a responsabilidade pelos meus atos durante a prática, respondendo por danos que eu causar por descumprimento das regras de segurança.\n` +
        `5. Em caso de qualquer mal-estar ou dúvida, comunicarei imediatamente o instrutor e interromperei a prática.\n\n` +
        `Data: ____/____/________\n\nAssinatura do aluno: ________________________________\nAssinatura do instrutor: ________________________________`,
    },
    contrato: {
      titulo: "Contrato de prestação de serviços",
      corpo:
        `CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE INSTRUÇÃO DE TIRO\n\n` +
        `CONTRATANTE: ${v.aluno}, CPF ${v.cpf}, telefone ${v.telefone}.\n` +
        `CONTRATADO: ${v.instrutor}.\n\n` +
        `1. OBJETO: prestação de serviços de instrução no curso ${v.curso}, a ser realizado em ${v.data}, no ${v.local}.\n` +
        `2. VALOR: ${v.valor}, pagos na forma combinada entre as partes.\n` +
        `3. OBRIGAÇÕES DO CONTRATADO: ministrar o conteúdo do curso com segurança, fornecer as orientações de manuseio e acompanhar o aluno durante toda a prática.\n` +
        `4. OBRIGAÇÕES DO CONTRATANTE: comparecer no dia e horário combinados, seguir as regras de segurança e as instruções do instrutor e utilizar os equipamentos de proteção individual.\n` +
        `5. REAGENDAMENTO: poderá ser feito uma única vez, com aviso prévio mínimo de 48 horas, sem custo adicional.\n` +
        `6. Este contrato é assinado em duas vias de igual teor.\n\n` +
        `Data: ____/____/________\n\nAssinatura do contratante: ________________________________\nAssinatura do contratado: ________________________________`,
    },
    autorizacao: {
      titulo: "Autorização de uso de imagem",
      corpo:
        `AUTORIZAÇÃO DE USO DE IMAGEM\n\n` +
        `Eu, ${v.aluno}, CPF ${v.cpf}, autorizo ${v.instrutor} a utilizar a minha imagem e voz, captadas em fotos e vídeos durante o curso ${v.curso}, realizado em ${v.data}, no ${v.local}, para divulgação do curso e do trabalho do instrutor em redes sociais, sites e materiais de divulgação.\n\n` +
        `Esta autorização é gratuita e pode ser revogada a qualquer momento, por escrito.\n\n` +
        `Data: ____/____/________\n\nAssinatura: ________________________________`,
    },
  };

  const atual = textos[modelo];

  return (
    <div className="flex flex-col gap-4">
      <section className={cursoCardCls} aria-label="Dados para os modelos">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Dados do aluno e do curso
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="mod-aluno" className="text-sm font-medium">Nome do aluno</label>
            <input id="mod-aluno" value={aluno} onChange={(e) => setAluno(e.target.value)} maxLength={80} className={cursoInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mod-cpf" className="text-sm font-medium">CPF</label>
              <input id="mod-cpf" value={cpf} onChange={(e) => setCpf(e.target.value)} maxLength={14} inputMode="numeric" className={cursoInputCls} />
            </div>
            <div>
              <label htmlFor="mod-telefone" className="text-sm font-medium">Telefone/WhatsApp</label>
              <input id="mod-telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} maxLength={20} inputMode="tel" className={cursoInputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="mod-curso" className="text-sm font-medium">Curso</label>
            <input id="mod-curso" value={curso} onChange={(e) => setCurso(e.target.value)} maxLength={80} className={cursoInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mod-data" className="text-sm font-medium">Data</label>
              <input id="mod-data" type="date" aria-label="Data do curso dos modelos" value={data} onChange={(e) => setData(e.target.value)} className={cursoInputCls} />
            </div>
            <div>
              <label htmlFor="mod-valor" className="text-sm font-medium">Valor (R$)</label>
              <input id="mod-valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 350,00" maxLength={12} inputMode="decimal" className={cursoInputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="mod-instrutor" className="text-sm font-medium">Instrutor</label>
            <input id="mod-instrutor" value={instrutor} onChange={(e) => setInstrutor(e.target.value)} maxLength={80} className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="mod-local" className="text-sm font-medium">Local</label>
            <input id="mod-local" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={80} className={cursoInputCls} />
          </div>
        </div>
      </section>

      <div>
        <span className="text-sm font-medium" id="modelo-label">Escolha o modelo</span>
        <div className="mt-1 flex flex-wrap gap-2" role="group" aria-labelledby="modelo-label">
          {(Object.keys(textos) as ModeloKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setModelo(key)}
              aria-pressed={modelo === key}
              className={`rounded-xl px-3.5 py-2.5 text-sm font-bold ${
                modelo === key
                  ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                  : "bg-[var(--surface)]"
              }`}
            >
              {textos[key].titulo}
            </button>
          ))}
        </div>
      </div>

      <section className={cursoCardCls} aria-label={`Modelo: ${atual.titulo}`}>
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">{atual.titulo}</h3>
        <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed">{atual.corpo}</pre>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => void copy(`modelo-${modelo}`, atual.corpo)}
            className="flex-1 rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
          >
            {copied === `modelo-${modelo}` ? "Copiado ✓" : "Copiar texto"}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${modelo === "ficha" ? "ficha-de-inscricao" : modelo === "termo" ? "termo-de-responsabilidade" : modelo === "contrato" ? "contrato" : "autorizacao-de-imagem"}.txt`,
                atual.corpo,
              )
            }
            className="flex-1 rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          >
            Baixar .txt para imprimir
          </button>
        </div>
      </section>
    </div>
  );
}

// --- 4. Plano de treino --------------------------------------------------------
type NivelKey = "iniciante" | "intermediario" | "avancado";

const TRAINING_PLANS: Record<
  NivelKey,
  {
    titulo: string;
    objetivo: string;
    sessoes: { titulo: string; detalhes: string; meta: string }[];
    avaliacao: string[];
  }
> = {
  iniciante: {
    titulo: "Iniciante — fundamentos e segurança",
    objetivo:
      "Construir a base: manuseio seguro, empunhadura, postura, visada e acionamento, sem pressa e com supervisão total.",
    sessoes: [
      {
        titulo: "Sessão 1 — Segurança e manuseio",
        detalhes:
          "Regras de segurança, inspeção da arma, manuseio seguro, posição de espera e comandos da linha de tiro.",
        meta: "Executar todo o manuseio sem nenhuma falha de segurança.",
      },
      {
        titulo: "Sessão 2 — Fundamentos do tiro",
        detalhes:
          "Empunhadura, postura, alinhamento de visada e respiração; séries curtas e calmas a 5 m.",
        meta: "Agrupar 10 disparos em até 20 cm a 5 m.",
      },
      {
        titulo: "Sessão 3 — Controle do acionamento",
        detalhes:
          "Acionamento progressivo do gatilho, sem antecipar o recuo; séries a 5 e 7 m com correção individual.",
        meta: "Agrupamento de até 15 cm a 7 m, sem disparos fora do alvo.",
      },
      {
        titulo: "Sessão 4 — Consolidação e avaliação",
        detalhes:
          "Revisão completa dos fundamentos e avaliação final a 7 m, com registro do resultado.",
        meta: "Pelo menos 80% dos disparos na zona central do alvo.",
      },
    ],
    avaliacao: [
      "Nenhuma falha de segurança em todo o ciclo",
      "Agrupamento dentro da meta do nível",
      "Aluno explica as regras de segurança com as próprias palavras",
    ],
  },
  intermediario: {
    titulo: "Intermediário — precisão e cadência",
    objetivo:
      "Ganhar precisão a distâncias maiores e cadência controlada, com recargas e solução de panes no repertório.",
    sessoes: [
      {
        titulo: "Sessão 1 — Precisão a distâncias variadas",
        detalhes:
          "Séries de precisão a 7, 10 e 15 m, com análise do agrupamento a cada distância.",
        meta: "Agrupamento de até 12 cm a 10 m.",
      },
      {
        titulo: "Sessão 2 — Cadência controlada",
        detalhes:
          "Pares controlados e transições simples entre dois alvos, mantendo a visada entre os disparos.",
        meta: "Par controlado em até 2,5 s, com os dois disparos na zona central a 7 m.",
      },
      {
        titulo: "Sessão 3 — Recarga e solução de panes",
        detalhes:
          "Recarga de emergência e recarga tática, solução das panes mais comuns — sempre com o dedo fora do gatilho e a arma apontada para o alvo.",
        meta: "Recarga completa em até 5 s, sem falha de segurança.",
      },
      {
        titulo: "Sessão 4 — Avaliação em percurso curto",
        detalhes:
          "Percurso curto no estande com alvos entre 7 e 15 m, unindo precisão, cadência e recarga.",
        meta: "90% dos disparos na zona pontuável e nenhum erro de segurança.",
      },
    ],
    avaliacao: [
      "Precisão mantida ao aumentar a distância",
      "Cadência sem perda de agrupamento",
      "Recargas e panes resolvidas com segurança",
    ],
  },
  avancado: {
    titulo: "Avançado — desempenho sob pressão",
    objetivo:
      "Atirar bem sob tempo e pressão: séries cronometradas, múltiplos alvos, movimentação e avaliação completa.",
    sessoes: [
      {
        titulo: "Sessão 1 — Tiro sob tempo",
        detalhes:
          "Séries cronometradas a 7 e 10 m, com tempos-alvo progressivos e registro de cada série.",
        meta: "5 disparos na zona central em até 5 s a 7 m.",
      },
      {
        titulo: "Sessão 2 — Múltiplos alvos e distâncias",
        detalhes:
          "Transições entre alvos a 5, 10 e 20 m, priorizando o alvo mais próximo e mantendo o controle da visada.",
        meta: "Transição de até 1 s entre alvos, mantendo os acertos na zona central.",
      },
      {
        titulo: "Sessão 3 — Movimentação e posições",
        detalhes:
          "Deslocamento lateral, tiro ajoelhado e uso de cobertura no estande, com segurança reforçada e supervisão direta.",
        meta: "Concluir o exercício sem falhas de segurança e com 85% de acertos.",
      },
      {
        titulo: "Sessão 4 — Avaliação final cronometrada",
        detalhes:
          "Percurso completo cronometrado, comparando o desempenho com o início do ciclo.",
        meta: "Melhorar o próprio tempo em 10%, mantendo 90% de acertos.",
      },
    ],
    avaliacao: [
      "Tempo dentro da meta sem perda de precisão",
      "Transições rápidas com visada controlada",
      "Segurança perfeita mesmo sob pressão",
    ],
  },
};

// Aluno do plano de treino: cadastro só com nome e WhatsApp. Cada vez que
// o instrutor edita e salva, nasce uma nova versão do plano com a data —
// e o botão "Enviar pelo WhatsApp" manda a versão atual (treinos, metas
// e avaliação) direto na conversa do aluno.
type PlanoVersao = {
  numero: number;
  data: string; // ISO yyyy-mm-dd do salvamento
  nivel: NivelKey;
  arma: string;
  concluidas: Record<string, boolean>;
};

type PlanoAluno = {
  id: string;
  nome: string;
  whatsapp: string;
  versoes: PlanoVersao[];
};

const NIVEL_LABELS: Record<NivelKey, string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  avancado: "Avançado",
};

function loadPlanoAlunos(): PlanoAluno[] {
  try {
    const raw = localStorage.getItem("iat-treino-alunos");
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: PlanoAluno[] = [];
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      const o = item as Record<string, unknown>;
      if (
        typeof o.nome !== "string" ||
        typeof o.whatsapp !== "string" ||
        !Array.isArray(o.versoes)
      )
        continue;
      const versoes: PlanoVersao[] = [];
      for (const v of o.versoes) {
        if (typeof v !== "object" || v === null) continue;
        const vo = v as Record<string, unknown>;
        versoes.push({
          numero:
            typeof vo.numero === "number" ? vo.numero : versoes.length + 1,
          data: typeof vo.data === "string" ? vo.data : "",
          nivel:
            vo.nivel === "intermediario" || vo.nivel === "avancado"
              ? vo.nivel
              : "iniciante",
          arma: typeof vo.arma === "string" ? vo.arma : "",
          concluidas:
            typeof vo.concluidas === "object" && vo.concluidas !== null
              ? (vo.concluidas as Record<string, boolean>)
              : {},
        });
      }
      if (versoes.length === 0) continue;
      out.push({
        id: typeof o.id === "string" ? o.id : `aluno-${out.length + 1}`,
        nome: o.nome,
        whatsapp: o.whatsapp,
        versoes,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function todayISODate(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// Texto completo do plano que vai na conversa do aluno: treinos com
// detalhes e metas, avaliação do nível e o que já foi concluído.
// (pedido do Felipe, 10/12/2026 às 12:36, ampliado): o plano é
// enviado pelo instrutor ao aluno, então ele se apresenta com o nome
// dele — "Aqui é o [nome]" — e não como mensagem genérica. Sem nome,
// mantém o texto antigo.
function planoTextoWhatsApp(aluno: PlanoAluno, versao: PlanoVersao, nomeInstrutor?: string): string {
  const plan = TRAINING_PLANS[versao.nivel];
  const quem = (nomeInstrutor || "").trim();
  const linhas: string[] = [
    quem ? `Olá, ${aluno.nome}! Aqui é o ${quem}.` : `Olá, ${aluno.nome}!`,
    "",
    `🎯 Segue o seu *plano de treino* — ${plan.titulo} (versão ${versao.numero}, de ${fmtDateShort(versao.data)}).`,
    "",
    `*Objetivo:* ${plan.objetivo}`,
    `*Arma do treino:* ${versao.arma.trim() || "a do aluno"}`,
    "",
    "*Treinos:*",
  ];
  plan.sessoes.forEach((s, i) => {
    const done = versao.concluidas[`${versao.nivel}-sessao-${i}`] === true;
    linhas.push(
      "",
      `${done ? "✅" : "▫️"} *${s.titulo}*`,
      s.detalhes,
      `Meta: ${s.meta}`,
    );
  });
  linhas.push("", "*Avaliação do nível:*");
  plan.avaliacao.forEach((item, i) => {
    const done = versao.concluidas[`${versao.nivel}-avaliacao-${i}`] === true;
    linhas.push(`${done ? "✅" : "▫️"} ${item}`);
  });
  linhas.push("", "Bons treinos! Qualquer dúvida, é só chamar. 💪");
  return linhas.join("\n");
}

function TreinoSection() {
  // Nome do assinante logado (pedido do Felipe, 10/12/2026 às 12:36,
  // ampliado): o plano de treino é enviado pelo instrutor ao aluno,
  // então ele se apresenta com o nome dele. Mesma fonte do campo
  // "Nome" das Configurações.
  const subQuery = useQuery({
    queryKey: ["my-subscription"],
    queryFn: () => api.getMySubscription(),
  });
  const nomeAssinante = (subQuery.data?.nome || "").trim();
  const [alunos, setAlunos] = useState<PlanoAluno[]>(loadPlanoAlunos);
  const [formNome, setFormNome] = useState("");
  const [formWhats, setFormWhats] = useState("");
  const [formNivel, setFormNivel] = useState<NivelKey>("iniciante");
  const [formArma, setFormArma] = useState("Pistola");
  const [formError, setFormError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftNivel, setDraftNivel] = useState<NivelKey>("iniciante");
  const [draftArma, setDraftArma] = useState("Pistola");
  const [draftProgress, setDraftProgress] = useState<Record<string, boolean>>(
    {},
  );
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("iat-treino-alunos", JSON.stringify(alunos));
    } catch {
      // segue só na tela
    }
  }, [alunos]);

  const selected = alunos.find((a) => a.id === selectedId) ?? null;
  const currentVersion = selected
    ? selected.versoes[selected.versoes.length - 1]
    : undefined;
  const draftPlan = TRAINING_PLANS[draftNivel];
  const previewPlan = TRAINING_PLANS[formNivel];
  const dirty =
    selected !== null &&
    currentVersion !== undefined &&
    (draftNivel !== currentVersion.nivel ||
      draftArma !== currentVersion.arma ||
      JSON.stringify(draftProgress) !==
        JSON.stringify(currentVersion.concluidas));

  function selectAluno(a: PlanoAluno) {
    const v = a.versoes[a.versoes.length - 1];
    setSelectedId(a.id);
    setSavedNote("");
    if (v) {
      setDraftNivel(v.nivel);
      setDraftArma(v.arma);
      setDraftProgress({ ...v.concluidas });
    }
  }

  function cadastrar() {
    const nome = formNome.trim();
    const whatsapp = formWhats.trim();
    if (!nome || whatsapp.replace(/\D/g, "").length < 10) {
      setFormError("Informe o nome e o WhatsApp do aluno (com DDD).");
      return;
    }
    setFormError("");
    const aluno: PlanoAluno = {
      id: `aluno-${Date.now()}`,
      nome,
      whatsapp,
      versoes: [
        {
          numero: 1,
          data: todayISODate(),
          nivel: formNivel,
          arma: formArma.trim() || "Pistola",
          concluidas: {},
        },
      ],
    };
    setAlunos((prev) => [...prev, aluno]);
    setFormNome("");
    setFormWhats("");
    selectAluno(aluno);
  }

  function salvarNovaVersao() {
    if (!selected || !currentVersion) return;
    const nova: PlanoVersao = {
      numero: currentVersion.numero + 1,
      data: todayISODate(),
      nivel: draftNivel,
      arma: draftArma,
      concluidas: { ...draftProgress },
    };
    setAlunos((prev) =>
      prev.map((a) =>
        a.id === selected.id ? { ...a, versoes: [...a.versoes, nova] } : a,
      ),
    );
    setSavedNote(
      `Versão ${nova.numero} salva em ${fmtDateShort(nova.data)} ✓ — envie pelo WhatsApp para o aluno receber o plano atualizado.`,
    );
  }

  function toggleDraft(key: string) {
    setDraftProgress((prev) => ({ ...prev, [key]: !prev[key] }));
    setSavedNote("");
  }

  function nivelButtons(
    value: NivelKey,
    onChange: (n: NivelKey) => void,
    labelId: string,
  ) {
    return (
      <div className="mt-1 flex gap-2" role="group" aria-labelledby={labelId}>
        {(
          [
            ["iniciante", "Iniciante"],
            ["intermediario", "Intermediário"],
            ["avancado", "Avançado"],
          ] as [NivelKey, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            aria-pressed={value === key}
            className={`flex-1 rounded-xl px-3 py-2.5 text-sm font-bold ${
              value === key
                ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                : "bg-[var(--bg)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={cursoCardCls} aria-label="Cadastrar aluno do plano de treino">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Cadastrar aluno
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Só nome e WhatsApp: escolha o nível e o plano já fica montado para
          enviar ao aluno.
        </p>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="treino-nome" className="text-sm font-medium">
              Nome do aluno
            </label>
            <input
              id="treino-nome"
              value={formNome}
              onChange={(e) => setFormNome(e.target.value)}
              placeholder="Ex.: Maria Silva"
              maxLength={80}
              className={cursoInputCls}
            />
          </div>
          <div>
            <label htmlFor="treino-whats" className="text-sm font-medium">
              WhatsApp (com DDD)
            </label>
            <input
              id="treino-whats"
              value={formWhats}
              onChange={(e) => setFormWhats(e.target.value)}
              placeholder="Ex.: 22 98888-7777"
              type="tel"
              inputMode="tel"
              maxLength={20}
              className={cursoInputCls}
            />
          </div>
          <div>
            <span className="text-sm font-medium" id="treino-form-nivel-label">
              Nível do aluno
            </span>
            {nivelButtons(formNivel, setFormNivel, "treino-form-nivel-label")}
          </div>
          <div>
            <label htmlFor="treino-form-arma" className="text-sm font-medium">
              Arma do treino
            </label>
            <input
              id="treino-form-arma"
              value={formArma}
              onChange={(e) => setFormArma(e.target.value)}
              placeholder="Ex.: Pistola 9mm"
              maxLength={40}
              className={cursoInputCls}
            />
          </div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <button
            type="button"
            onClick={cadastrar}
            className="w-full rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
          >
            Cadastrar e montar o plano
          </button>
        </div>
        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <p className="text-sm font-bold">{previewPlan.titulo}</p>
          <p className="mt-1 text-sm text-[var(--dim)]">{previewPlan.objetivo}</p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {previewPlan.sessoes.map((s) => (
              <li key={s.titulo} className="text-sm">
                <span className="font-semibold">{s.titulo}</span>
                <span className="text-[var(--dim)]"> — meta: {s.meta}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={cursoCardCls} aria-label="Alunos com plano de treino">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Alunos e planos
        </h3>
        {alunos.length === 0 && (
          <p className="mt-2 text-sm text-[var(--dim)]">
            Nenhum aluno ainda. Cadastre o primeiro aluno acima para montar o
            plano dele.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-3">
          {alunos.map((a) => {
            const v = a.versoes[a.versoes.length - 1];
            if (!v) return null;
            return (
              <li
                key={a.id}
                className="rounded-xl border border-[var(--border)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{a.nome}</p>
                    <p className="truncate text-xs text-[var(--dim)]">
                      {a.whatsapp}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[var(--dim)]">
                      Nível {NIVEL_LABELS[v.nivel]} • Versão {v.numero} de{" "}
                      {fmtDateShort(v.data)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAlunos((prev) => prev.filter((x) => x.id !== a.id));
                      if (selectedId === a.id) setSelectedId(null);
                    }}
                    aria-label={`Excluir aluno ${a.nome}`}
                    className="shrink-0 text-sm font-medium text-[var(--dim)] underline"
                  >
                    Excluir
                  </button>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => selectAluno(a)}
                    aria-pressed={selectedId === a.id}
                    className={`flex-1 rounded-xl px-3 py-2.5 text-sm font-bold ${
                      selectedId === a.id
                        ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                        : "border border-[var(--border)]"
                    }`}
                  >
                    Editar plano
                  </button>
                  <a
                    href={waMeLink(a.whatsapp, planoTextoWhatsApp(a, v, nomeAssinante))}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Enviar o plano de treino de ${a.nome} pelo WhatsApp`}
                    className="flex-1 rounded-xl bg-[#25d366] px-3 py-2.5 text-center text-sm font-bold text-[#06351b]"
                  >
                    Enviar pelo WhatsApp
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {selected && currentVersion && (
        <section
          className={cursoCardCls}
          aria-label={`Plano de treino de ${selected.nome}`}
        >
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
            Plano de {selected.nome}
          </h3>
          <p className="mt-1 text-sm text-[var(--dim)]">
            Versão atual: {currentVersion.numero} — salva em{" "}
            {fmtDateShort(currentVersion.data)}. Edite o nível, a arma e o
            andamento e salve: uma nova versão é criada com a data de hoje.
          </p>
          <div className="mt-3">
            <span className="text-sm font-medium" id="treino-edit-nivel-label">
              Nível do aluno
            </span>
            {nivelButtons(
              draftNivel,
              (n) => {
                setDraftNivel(n);
                setDraftProgress({});
                setSavedNote("");
              },
              "treino-edit-nivel-label",
            )}
          </div>
          <div className="mt-3">
            <label htmlFor="treino-edit-arma" className="text-sm font-medium">
              Arma do treino
            </label>
            <input
              id="treino-edit-arma"
              value={draftArma}
              onChange={(e) => {
                setDraftArma(e.target.value);
                setSavedNote("");
              }}
              placeholder="Ex.: Pistola 9mm"
              maxLength={40}
              className={cursoInputCls}
            />
          </div>

          <h4 className="mt-4 font-[family-name:var(--font-display)] text-sm font-bold">
            {draftPlan.titulo}
          </h4>
          <p className="mt-1 text-sm text-[var(--dim)]">{draftPlan.objetivo}</p>
          <ul className="mt-3 flex flex-col gap-3">
            {draftPlan.sessoes.map((s, i) => {
              const key = `${draftNivel}-sessao-${i}`;
              const done = draftProgress[key] === true;
              return (
                <li
                  key={key}
                  className="rounded-xl border border-[var(--border)] p-3"
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleDraft(key)}
                      aria-label={`Marcar como concluída: ${s.titulo}`}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                    <span>
                      <span
                        className={`block text-sm font-bold ${done ? "line-through opacity-60" : ""}`}
                      >
                        {s.titulo}
                      </span>
                      <span className="mt-0.5 block text-sm text-[var(--dim)]">
                        {s.detalhes}
                      </span>
                      <span className="mt-1 block text-sm font-semibold">
                        Meta: {s.meta}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <h4 className="mt-4 font-[family-name:var(--font-display)] text-sm font-bold">
            Avaliação do nível
          </h4>
          <ul className="mt-2 flex flex-col gap-2">
            {draftPlan.avaliacao.map((item, i) => {
              const key = `${draftNivel}-avaliacao-${i}`;
              const done = draftProgress[key] === true;
              return (
                <li key={key}>
                  <label className="flex cursor-pointer items-start gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleDraft(key)}
                      aria-label={`Critério de avaliação: ${item}`}
                      className="mt-0.5 h-5 w-5 shrink-0"
                    />
                    <span className={done ? "line-through opacity-60" : ""}>
                      {item}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          {dirty && (
            <p className="mt-4 text-sm font-medium text-[var(--dim)]">
              Você tem alterações não salvas — salve para criar a nova versão
              antes de enviar.
            </p>
          )}
          {savedNote && (
            <p className="mt-4 text-sm font-semibold" role="status">
              {savedNote}
            </p>
          )}
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={salvarNovaVersao}
              className="w-full rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              Salvar nova versão do plano
            </button>
            <a
              href={waMeLink(
                selected.whatsapp,
                planoTextoWhatsApp(selected, currentVersion, nomeAssinante),
              )}
              target="_blank"
              rel="noreferrer"
              aria-label={`Enviar a versão ${currentVersion.numero} do plano de ${selected.nome} pelo WhatsApp`}
              className="w-full rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]"
            >
              Enviar pelo WhatsApp (versão {currentVersion.numero})
            </a>
          </div>

          <div className="mt-4 border-t border-[var(--border)] pt-3">
            <h4 className="font-[family-name:var(--font-display)] text-sm font-bold">
              Versões do plano
            </h4>
            <ul className="mt-2 flex flex-col gap-1">
              {[...selected.versoes].reverse().map((v) => (
                <li key={v.numero} className="text-sm text-[var(--dim)]">
                  Versão {v.numero} — {fmtDateShort(v.data)} — nível{" "}
                  {NIVEL_LABELS[v.nivel]}
                  {v.numero === currentVersion.numero ? " (atual)" : ""}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}

// --- 5. Marketing ---------------------------------------------------------------
function MarketingSection({ onOpenMontage }: { onOpenMontage: () => void }) {
  const { copied, copy } = useCopyText();
  const [curso, setCurso] = useState("");
  const [data, setData] = useState("");
  const [local, setLocal] = useState("");
  const [valor, setValor] = useState("");
  const [contato, setContato] = useState("");

  const cursoTxt = curso.trim() || "Curso de Tiro";
  const quandoTxt = data ? fmtDateLong(data).toLowerCase() : "data a confirmar";
  const localTxt = local.trim() || "clube de tiro";
  const valorTxt = valor.trim() ? `Investimento: R$ ${valor.trim()}. ` : "";
  const contatoTxt = contato.trim()
    ? `Chama no WhatsApp: ${contato.trim()}`
    : "Chama no WhatsApp para garantir a sua vaga";

  const posts: { key: string; titulo: string; texto: string }[] = [
    {
      key: "turma-nova",
      titulo: "Turma nova aberta",
      texto:
        `🎯 TURMA NOVA ABERTA!\n\n${cursoTxt}\n📅 ${quandoTxt}\n📍 ${localTxt}\n${valorTxt}\nTurma pequena, acompanhamento de perto do começo ao fim — do manuseio seguro aos primeiros disparos.\n\n${contatoTxt} e garanta a sua vaga!\n\n— Mensagem emitida por tirofacil.com.br`,
    },
    {
      key: "ultimas-vagas",
      titulo: "Últimas vagas",
      texto:
        `⏳ ÚLTIMAS VAGAS!\n\nA turma de ${cursoTxt} está quase fechada.\n📅 ${quandoTxt}\n📍 ${localTxt}\n${valorTxt}\nQuem deixa para depois fica de fora — as vagas são limitadas para manter a qualidade e a segurança do treino.\n\n${contatoTxt}!\n\n— Mensagem emitida por tirofacil.com.br`,
    },
    {
      key: "iniciante",
      titulo: "Convite para iniciantes",
      texto:
        `Nunca atirou? Comece do jeito certo. 🔰\n\nNo ${cursoTxt} você aprende desde o zero: regras de segurança, manuseio, postura e os primeiros disparos, tudo com acompanhamento individual.\n\n📅 ${quandoTxt}\n📍 ${localTxt}\n${valorTxt}\n${contatoTxt} e tire suas dúvidas!\n\n— Mensagem emitida por tirofacil.com.br`,
    },
    {
      key: "treino-continuo",
      titulo: "Treino contínuo",
      texto:
        `Quem já atira sabe: habilidade se mantém treinando. 💪\n\nTurma de treino contínuo aberta para praticar precisão, cadência e controle, com metas claras a cada sessão.\n\n📅 ${quandoTxt}\n📍 ${localTxt}\n${valorTxt}\n${contatoTxt} e reserve seu horário!\n\n— Mensagem emitida por tirofacil.com.br`,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section className={cursoCardCls} aria-label="Dados da divulgação">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Dados da divulgação
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="mkt-curso" className="text-sm font-medium">Curso ou turma</label>
            <input id="mkt-curso" value={curso} onChange={(e) => setCurso(e.target.value)} placeholder="Ex.: Curso Básico de Tiro" maxLength={80} className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="mkt-data" className="text-sm font-medium">Data</label>
            <input id="mkt-data" type="date" aria-label="Data da divulgação" value={data} onChange={(e) => setData(e.target.value)} className={cursoInputCls} />
          </div>
          <div>
            <label htmlFor="mkt-local" className="text-sm font-medium">Local</label>
            <input id="mkt-local" value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: Clube de Tiro 7.62 — São Pedro da Aldeia/RJ" maxLength={80} className={cursoInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mkt-valor" className="text-sm font-medium">Valor (R$)</label>
              <input id="mkt-valor" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 350,00" maxLength={12} inputMode="decimal" className={cursoInputCls} />
            </div>
            <div>
              <label htmlFor="mkt-contato" className="text-sm font-medium">WhatsApp de contato</label>
              <input id="mkt-contato" value={contato} onChange={(e) => setContato(e.target.value)} placeholder="Ex.: (22) 98838-8160" maxLength={20} inputMode="tel" className={cursoInputCls} />
            </div>
          </div>
        </div>
      </section>

      <section className={cursoCardCls} aria-label="Montagem para divulgar">
        <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
          Montagem do curso
        </h3>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A arte de chamada de curso em tamanho de story (1080×1920) fica
          nas Artes de chamada, aqui em cima nesta guia: foto de fundo, nome
          do curso, dia, hora, local, armas, munições e valor.
        </p>
        <button
          type="button"
          onClick={onOpenMontage}
          className="mt-3 w-full rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
        >
          Abrir as artes de chamada
        </button>
      </section>

      {posts.map((p) => (
        <section key={p.key} className={cursoCardCls} aria-label={`Post pronto: ${p.titulo}`}>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">{p.titulo}</h3>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed">{p.texto}</pre>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => void copy(`post-${p.key}`, p.texto)}
              className="flex-1 rounded-xl bg-[#0b2239] px-4 py-2.5 font-[family-name:var(--font-display)] text-sm font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              {copied === `post-${p.key}` ? "Copiado ✓" : "Copiar texto"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(p.texto)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-xl border border-[var(--border)] px-4 py-2.5 text-center font-[family-name:var(--font-display)] text-sm font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
            >
              Enviar no WhatsApp
            </a>
          </div>
        </section>
      ))}
    </div>
  );
}

// Ícone de pistola (o Lucide não tem ícone de arma): mesmo estilo dos
// ícones do Lucide — traço, cor atual, cantos arredondados — para usar
// como logo do "Plano de treino" na guia Cursos.
function PistolIcon({
  className,
  strokeWidth = 2,
}: {
  className?: string;
  strokeWidth?: number | string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="4" rx="1" />
      <path d="M5 5V3.8" />
      <path d="M19 5V3.8" />
      <path d="M15 9 13 17.5H9.8L11 9" />
      <path d="M8.5 9.5 7.7 13h2.9L11.2 9.5" />
      <path d="M10.2 10.2 9.8 12" />
    </svg>
  );
}

// --- Guia Cursos (reúne 3 recursos) -------------------------------------------
// Certificados e textos de Marketing moravam aqui; em 2026-12-08 foram
// para a guia Marketing (que substituiu a guia Arte), junto das artes de
// chamada — nada foi perdido, só mudou de guia.
type CursoSection = "turmas" | "modelos" | "treino";

export function CursosView() {
  // Um recurso aberto por vez: o conteúdo abre dentro do próprio cartão,
  // de forma suave, igual às categorias da Guia. As seções ficam sempre
  // montadas (só recolhidas), para não perder o que já foi preenchido.
  // Todos os cartões iniciam fechados (2026-12-11, pedido do Felipe:
  // "Agenda e Turmas" sempre iniciava aberto) — só abrem ao tocar.
  const [openSection, setOpenSection] = useState<CursoSection | null>(
    null,
  );
  const sections: {
    key: CursoSection;
    label: string;
    desc: string;
    Icon: LucideIcon;
    tile: string;
    content: ReactNode;
  }[] = [
    {
      key: "treino",
      label: "Plano de treino",
      desc: "Planos por nível e por aluno, com versões e envio no WhatsApp",
      Icon: PistolIcon as unknown as LucideIcon,
      tile: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200",
      content: <TreinoSection />,
    },
    {
      key: "turmas",
      label: "Agenda e Turmas",
      desc: "Monte turmas, salve os alunos e controle a presença",
      Icon: CalendarDays,
      tile: "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
      content: <TurmasSection />,
    },
    {
      key: "modelos",
      label: "Modelos prontos",
      desc: "Ficha de inscrição, termo, contrato e autorização de imagem",
      Icon: FileText,
      tile: "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200",
      content: <ModelosSection />,
    },
  ];

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Cursos e turmas
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        Monte turmas, use modelos prontos e monte o plano de treino de cada
        aluno dos seus cursos.
      </p>
      <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        {sections.map(({ key, label, desc, Icon, tile, content }) => {
          const isOpen = openSection === key;
          const panelId = `cursos-secao-${key}`;
          return (
            <section
              key={key}
              className="tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)]"
            >
              <button
                type="button"
                onClick={() => setOpenSection(isOpen ? null : key)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex min-h-[104px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tile}`}
                >
                  <Icon className="h-7 w-7" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
                    {label}
                  </span>
                  <span className="mt-1 block text-sm leading-snug text-[var(--dim)]">
                    {desc}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
                    isOpen ? "rotate-180" : ""
                  }`}
                >
                  <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
                </span>
              </button>
              <div
                id={panelId}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="border-t border-[var(--border)] bg-[var(--bg)]/45 px-3.5 py-4 sm:px-4">
                    {content}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// --- Guia Marketing (substitui a guia Arte) -----------------------------------
// Reúne tudo de divulgação num lugar só: as artes de chamada de laudo e
// de curso (a antiga guia Arte/Montagem, com os modelos atual e original
// do laudo), o gerador de certificado e os textos prontos de marketing —
// os dois últimos vieram da guia Cursos, sem perder nada. As seções ficam
// sempre montadas (só recolhidas), para não perder o que já foi
// preenchido.
type MarketingTabSection = "artes" | "certificado" | "textos";

export function MarketingView() {
  const [openSection, setOpenSection] =
    useState<MarketingTabSection | null>(null);

  // Atalho dos textos prontos: abre as Artes de chamada (aqui em cima,
  // nesta mesma guia) e rola até elas.
  function openArtes() {
    setOpenSection("artes");
    window.setTimeout(() => {
      document
        .getElementById("marketing-artes")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  const sections: {
    key: MarketingTabSection;
    label: string;
    desc: string;
    Icon: LucideIcon;
    tile: string;
    content: ReactNode;
  }[] = [
    {
      key: "artes",
      label: "Artes de chamada",
      desc: "Chamada de laudo (modelos atual e original) e chamada de curso, prontas para o story",
      Icon: ImageIcon,
      tile: "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
      content: <MontageView embedded />,
    },
    {
      key: "certificado",
      label: "Certificado",
      desc: "Gere o certificado do aluno com nome, data e carga horária",
      Icon: Award,
      tile: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200",
      content: <CertificadosSection />,
    },
    {
      key: "textos",
      label: "Textos prontos",
      desc: "Posts prontos para divulgar os seus cursos, com envio pelo WhatsApp",
      Icon: Megaphone,
      tile: "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200",
      content: <MarketingSection onOpenMontage={openArtes} />,
    },
  ];

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight">
        Marketing
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--dim)]">
        Divulgue o seu trabalho: artes de chamada de laudo e de curso, o
        certificado dos alunos e textos prontos para postar.
      </p>
      <div className="mt-6 flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        {sections.map(({ key, label, desc, Icon, tile, content }) => {
          const isOpen = openSection === key;
          const panelId = `marketing-secao-${key}`;
          return (
            <section
              key={key}
              id={key === "artes" ? "marketing-artes" : undefined}
              className={`tf-card overflow-hidden rounded-[24px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_1px_2px_rgba(11,34,57,0.05),0_18px_38px_-20px_rgba(11,34,57,0.45)] ${
                isOpen && key === "artes" ? "lg:col-span-2" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenSection(isOpen ? null : key)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="flex min-h-[104px] w-full items-center gap-4 px-5 py-5 text-left transition-colors hover:bg-[var(--bg)]/50 active:bg-[var(--bg)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${tile}`}
                >
                  <Icon className="h-7 w-7" strokeWidth={2} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-[family-name:var(--font-display)] text-[17px] font-extrabold leading-snug sm:text-lg">
                    {label}
                  </span>
                  <span className="mt-1 block text-sm leading-snug text-[var(--dim)]">
                    {desc}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] transition-transform duration-300 motion-reduce:transition-none ${
                    isOpen ? "rotate-180" : ""
                  }`}
                >
                  <ChevronDown className="h-5 w-5" strokeWidth={2.25} />
                </span>
              </button>
              <div
                id={panelId}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="border-t border-[var(--border)] bg-[var(--bg)]/45 px-3.5 py-4 sm:px-4">
                    {content}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Guia Clube de Tiro — Termo de Curso de Fundamentos Práticos
// O clube informa só o WhatsApp do cliente e toca em enviar: a Secretaria
// cria o termo com um link único (uso único, válido por 72 horas) e abre
// o wa.me do cliente com a mensagem pronta. O cliente abre o link,
// preenche os dados, anexa o documento com foto, assina com o dedo
// na tela e envia; o termo preenchido volta para o painel do clube,
// já com a assinatura do aluno, pronto para imprimir. O link usado
// ou vencido não abre mais para ninguém.
// ---------------------------------------------------------------------------
const TERMO_CLAUSULAS = [
  "Participarei do Curso de Fundamentos Práticos de Tiro do clube, com teoria e prática em estande, sempre sob supervisão do instrutor responsável.",
  "Cumprirei as regras de segurança do estande e os comandos do instrutor: manusear a arma só na linha de tiro e sob comando, dedo fora do gatilho até o comando de fogo, arma sempre apontada para o alvo/berma e óculos e protetor auricular durante toda a prática.",
  "Não usarei bebida alcoólica nem substância que altere a percepção antes ou durante o curso, e informarei ao instrutor qualquer condição de saúde ou medicamento que possa interferir na prática.",
  "Sei que o descumprimento das regras de segurança pode encerrar minha participação no curso, sem devolução de valores, e que respondo pelos meus atos durante a instrução.",
  "Autorizo o registro dos meus dados neste termo, para controle interno do clube e comprovação da minha participação no curso.",
];

type TermoDados = {
  nome: string;
  cpf: string;
  clube: string;
  aceite: boolean;
};

function parseTermoDados(raw: string): TermoDados {
  const base: TermoDados = {
    nome: "", cpf: "", clube: "", aceite: false,
  };
  try {
    const p: unknown = JSON.parse(raw);
    if (p && typeof p === "object") {
      const rec = p as Record<string, unknown>;
      for (const k of Object.keys(base) as (keyof TermoDados)[]) {
        const v = rec[k];
        if (k === "aceite") base.aceite = v === true;
        else if (typeof v === "string") base[k] = v;
      }
    }
  } catch {
    // dados ilegíveis: devolve vazio
  }
  return base;
}

function termoLinkPara(token: string): string {
  const url = new URL(window.location.href);
  url.search = `?termo=${token}`;
  url.hash = "";
  return url.toString();
}

function termoGovLinkPara(token: string): string {
  const url = new URL(window.location.href);
  url.search = `?termo-gov=${token}`;
  url.hash = "";
  return url.toString();
}

function declaracaoResidenciaLinkPara(token: string): string {
  const url = new URL(window.location.href);
  url.search = `?declaracao-residencia=${token}`;
  url.hash = "";
  return url.toString();
}

function fmtDateTimeBR(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

// Caixa de assinatura manual com o dedo na tela do celular (canvas):
// funciona com toque (Pointer Events) e com mouse, em fundo branco.
// O pai lê a assinatura por ref (isEmpty/toDataURL) e limpa por ref.
// O desenho é salvo como PNG e vai junto do termo — no termo impresso
// a imagem aparece no lugar da linha em branco do aluno.
export type SignaturePadHandle = {
  isEmpty: () => boolean;
  toDataURL: () => string;
  clear: () => void;
};

const SignaturePad = forwardRef<SignaturePadHandle>(function SignaturePad(
  _props,
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);

  function paintWhite(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }

  // Redimensiona para a largura real da tela (com devicePixelRatio para
  // o traço não ficar serrilhado) e preserva o que já foi assinado.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const prev = hasInkRef.current ? canvas.toDataURL("image/png") : "";
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      paintWhite(ctx, w, h);
      if (prev) {
        const img = new Image();
        // Redesenha o que já foi assinado com encaixe "contain" e
        // centralizado — antes era drawImage(img, 0, 0, w, h), que
        // esticava/achatava o traço quando a caixa mudava de
        // proporção (ex.: girar o celular), distorcendo a assinatura
        // já na origem, antes mesmo de ir para o PDF.
        img.onload = () => {
          const dw = img.naturalWidth / dpr;
          const dh = img.naturalHeight / dpr;
          const escala = Math.min(w / dw, h / dh);
          ctx.drawImage(img, (w - dw * escala) / 2, (h - dh * escala) / 2, dw * escala, dh * escala);
        };
        img.src = prev;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    isEmpty: () => !hasInkRef.current,
    toDataURL: () => canvasRef.current?.toDataURL("image/png") ?? "",
    clear: () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      paintWhite(ctx, canvas.clientWidth, canvas.clientHeight);
      hasInkRef.current = false;
      lastRef.current = null;
    },
  }));

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function strokeTo(ctx: CanvasRenderingContext2D, p: { x: number; y: number }) {
    const last = lastRef.current;
    ctx.strokeStyle = "#111111";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (last) ctx.moveTo(last.x, last.y);
    else ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
    hasInkRef.current = true;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label="Caixa de assinatura: assine com o dedo na tela"
      className="h-60 w-full cursor-crosshair touch-none rounded-xl border-2 border-[var(--border)] bg-white"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drawingRef.current = true;
        const ctx = e.currentTarget.getContext("2d");
        if (ctx) strokeTo(ctx, point(e));
      }}
      onPointerMove={(e) => {
        if (!drawingRef.current) return;
        e.preventDefault();
        const ctx = e.currentTarget.getContext("2d");
        if (ctx) strokeTo(ctx, point(e));
      }}
      onPointerUp={() => {
        drawingRef.current = false;
        lastRef.current = null;
      }}
      onPointerCancel={() => {
        drawingRef.current = false;
        lastRef.current = null;
      }}
      onPointerLeave={() => {
        drawingRef.current = false;
        lastRef.current = null;
      }}
    />
  );
});

// Imprimir UM documento só (termo, ranking ou regras): marca no <html>
// qual é, para o CSS de impressão esconder todo o resto com
// display: none, e tira a marca no afterprint (com um prazo de
// segurança, porque no iOS o afterprint nem sempre dispara). Sem a
// marca, o print do navegador imprimiria os três documentos juntos e
// o conteúdo escondido com visibility voltaria a gerar páginas em
// branco — foi o que deu 5 páginas no iPhone do Felipe.
function imprimirDocumento(classe: "print-termo" | "print-ranking" | "print-regras"): void {
  const raiz = document.documentElement;
  raiz.classList.add(classe);
  const limpar = () => raiz.classList.remove(classe);
  window.addEventListener("afterprint", limpar, { once: true });
  window.setTimeout(limpar, 8000);
  window.print();
}

// O documento do termo já preenchido, formatado para impressão (1 pág.
// A4): dados do cliente, cláusulas aceitas e linhas de assinatura.
// Fonte e espaçamento compactos para caber numa folha só, com as duas
// assinaturas na mesma página. Mostra a logo do clube (se houver), o
// nome do clube com CNPJ e CR, a assinatura do aluno feita com o dedo
// e a assinatura cadastrada do instrutor/clube. O anexo do documento
// com foto (prop `anexo`, renderizado por TermoDocumentoAnexo) sai
// depois do termo, numa página nova, e não conta na página do termo.
function TermDocument({
  dados,
  whatsapp,
  submittedAt,
  assinaturaUrl,
  clubeLogoUrl,
  clubeCnpj,
  clubeCr,
  assinaturaInstrutorUrl,
  assinaturasInstrutores,
  assinaturaClube,
  nomeInstrutor,
  anexo,
}: {
  dados: TermoDados;
  whatsapp: string;
  submittedAt: string;
  assinaturaUrl?: string | null;
  clubeLogoUrl?: string | null;
  clubeCnpj?: string;
  clubeCr?: string;
  assinaturaInstrutorUrl?: string | null;
  // Assinaturas cadastradas: até 5 instrutores (nome + url) e 1 do
  // clube (rótulo + url). A assinatura única antiga
  // (assinaturaInstrutorUrl) vale como o 1º instrutor.
  assinaturasInstrutores?: { nome: string; url: string | null }[] | null;
  assinaturaClube?: { rotulo: string; url: string | null } | null;
  // Nome real do instrutor logado (do perfil em Configurações):
  // aparece embaixo da assinatura dele quando a cadastrada não tem
  // nome, só tem o genérico "Instrutor responsável" da migração
  // antiga, ou foi pré-preenchida com o nome do clube (12/12/2026).
  nomeInstrutor?: string;
  anexo?: ReactNode;
}) {
  const resolverNomeInstrutor = (nome: string | null | undefined): string => {
    const gravado = nome?.trim() || "";
    const perfil = nomeInstrutor?.trim() || "";
    const substituir = !gravado || gravado === "Instrutor responsável"
      || (perfil && gravado !== perfil && gravado === (dados.clube || "").trim());
    return substituir ? (perfil || "Instrutor responsável") : gravado;
  };
  const clubeIdent = [
    dados.clube || "",
    clubeCnpj ? `CNPJ ${clubeCnpj}` : "",
    clubeCr ? `CR ${clubeCr}` : "",
  ].filter(Boolean).join(" — ");
  const instrutores: { nome: string; url: string | null }[] =
    assinaturasInstrutores && assinaturasInstrutores.length > 0
      ? assinaturasInstrutores.map((i) => ({ nome: resolverNomeInstrutor(i.nome), url: i.url }))
      : assinaturaInstrutorUrl
        ? [{ nome: resolverNomeInstrutor(null), url: assinaturaInstrutorUrl }]
        : [];
  const clube: { nome: string; url: string | null } | null =
    assinaturaClube && assinaturaClube.url
      ? { nome: assinaturaClube.rotulo || "Assinatura do clube", url: assinaturaClube.url }
      : null;
  const segundo = instrutores[0] ?? clube;
  const extras: { nome: string; url: string | null; rotulo: string }[] = [
    ...instrutores.slice(1).map((i) => ({ nome: i.nome, url: i.url, rotulo: "Assinatura do instrutor" })),
    ...(clube && instrutores[0] ? [{ nome: clube.nome, url: clube.url, rotulo: "Assinatura do clube" }] : []),
  ];
  return (
    <div className="termo-print-area rounded-xl bg-white p-4 text-[12px] leading-snug text-black shadow-inner sm:p-5">
      <div className="termo-cabecalho flex items-center gap-3 border-b-2 border-black pb-2">
        <img
          src={tiroFacilLogoUrl}
          alt="Logo da Tiro Fácil"
          className="h-9 w-9 rounded-full bg-white ring-1 ring-black/20"
        />
        {clubeLogoUrl ? (
          <img
            src={clubeLogoUrl}
            alt="Logo do clube de tiro"
            className="h-9 w-auto max-w-[72px] bg-white object-contain"
          />
        ) : null}
        <div>
          <p className="font-[family-name:var(--font-display)] text-[13px] font-extrabold tracking-wide">
            TERMO DE CURSO DE FUNDAMENTOS PRÁTICOS DE TIRO
          </p>
          <p className="text-[11px]">Clube de tiro — termo de ciência e responsabilidade do aluno</p>
          {clubeIdent ? (
            <p className="mt-0.5 text-[11px] font-semibold">{clubeIdent}</p>
          ) : null}
        </div>
      </div>
      <p className="mt-2">
        Eu, <strong>{dados.nome || "—"}</strong>
        {dados.cpf ? <>, CPF <strong>{dados.cpf}</strong></> : null}
        , aluno do Curso de Fundamentos Práticos de Tiro realizado no{" "}
        {clubeIdent ? <strong>{clubeIdent}</strong> : "clube de tiro"},
        declaro que li e aceito as condições abaixo para participar do curso:
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {TERMO_CLAUSULAS.map((c) => (
          <li key={c.slice(0, 24)}>{c}</li>
        ))}
      </ol>
      <p className="mt-2">
        Documento com foto anexado pelo aluno neste termo.{" "}
        <strong>Enviado em:</strong>{" "}
        {fmtDateTimeBR(submittedAt) || "—"} — data e hora registradas
        automaticamente no envio; aceite registrado eletronicamente,
        junto da assinatura feita com o dedo na tela do celular.
      </p>
      <div className="termo-assinaturas mt-6 grid gap-6 sm:grid-cols-2">
        <div className="text-center">
          {assinaturaUrl ? (
            <img
              src={assinaturaUrl}
              alt="Assinatura do aluno feita com o dedo na tela do celular"
              className="mx-auto h-12 w-auto max-w-full bg-white object-contain"
            />
          ) : null}
          <div className="border-t border-black pt-1">
            <p className="font-semibold">{dados.nome || "Aluno(a)"}</p>
            <p className="text-[11px]">Assinatura do(a) aluno(a)</p>
          </div>
        </div>
        <div className="text-center">
          {segundo?.url ? (
            <img
              src={segundo.url}
              alt={instrutores[0] ? "Assinatura cadastrada do instrutor" : "Assinatura cadastrada do clube"}
              className="mx-auto h-12 w-auto max-w-full bg-white object-contain"
            />
          ) : assinaturaUrl ? (
            <div aria-hidden="true" className="h-12" />
          ) : null}
          <div className="border-t border-black pt-1">
            <p className="font-semibold">{segundo?.nome ?? resolverNomeInstrutor(null)}</p>
            <p className="text-[11px]">{instrutores[0] ? "Assinatura do instrutor" : "Assinatura do instrutor / clube"}</p>
          </div>
        </div>
      </div>
      {extras.length > 0 ? (
        <div className="termo-assinaturas-extras mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {extras.map((e) => (
            <div key={`${e.rotulo}-${e.nome}`} className="text-center">
              {e.url ? (
                <img
                  src={e.url}
                  alt={e.rotulo}
                  className="mx-auto h-8 w-auto max-w-full bg-white object-contain"
                />
              ) : null}
              <div className="border-t border-black pt-1">
                <p className="text-[11px] font-semibold">{e.nome}</p>
                <p className="text-[10px]">{e.rotulo}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-black/20 pt-2 text-[10px] text-neutral-600">
        <img src={tiroFacilLogoUrl} alt="" className="h-4 w-4 rounded-full bg-white object-contain ring-1 ring-black/10" />
        <span>Documento emitido por tirofacil.com.br</span>
      </div>
      {anexo}
    </div>
  );
}

// Anexo do documento com foto para a impressão do termo. Se for
// imagem, imprime a imagem numa página nova, depois do termo. Se for
// PDF, NÃO tenta renderizar aqui: a conversão com pdfjs-dist falhava
// no iOS e só saía a mensagem de erro, sem a foto da CNH — foi o que
// da CNH — foi o que o Felipe viu no iPhone. O documento em PDF segue
// junto no botão "Baixar PDF do termo + documento" (páginas originais
// copiadas com pdf-lib); na impressão sai só um aviso curto, sem
// quebra de página, apontando para o botão. Na tela o anexo fica
// escondido (hidden print:block) porque o documento já aparece no
// visualizador abaixo do termo; na impressão ele aparece.
function TermoDocumentoAnexo({
  documentoUrl,
  documentoTipo,
  documentoNome,
}: {
  documentoUrl: string | null | undefined;
  documentoTipo: string | null | undefined;
  documentoNome: string | null | undefined;
}) {
  const isPdf = documentoTipo === "application/pdf";
  const isImagem = !!documentoTipo && documentoTipo.startsWith("image/");
  if (!documentoUrl || (!isImagem && !isPdf)) return null;
  if (isImagem) {
    return (
      <div className="termo-anexo hidden print:block">
        <p className="mb-2 text-[11px] font-bold">Anexo — documento com foto ({documentoNome || "anexado pelo aluno"})</p>
        <div className="termo-anexo-pagina">
          <img src={documentoUrl} alt="Documento com foto anexado pelo aluno" className="mx-auto bg-white object-contain" />
        </div>
      </div>
    );
  }
  return (
    <p className="mt-2 hidden text-[11px] print:block">
      Anexo — documento com foto em PDF ({documentoNome || "PDF anexado pelo aluno"}): o documento segue junto no PDF baixado com o botão “Baixar PDF do termo + documento” — imprima esse arquivo, que já vem com o termo e o documento.
    </p>
  );
}

// Botão "Baixar PDF do termo + documento": gera UM único PDF para
// baixar — página 1 é o termo completo em A4 e as páginas seguintes
// são o documento anexado do aluno (PDF copiado página a página com
// pdf-lib, imagem embutida escalada para A4). É o caminho recomendado
// no iPhone: o Felipe imprime esse PDF pronto, em vez de usar o print
// do navegador. Se o documento não estiver disponível, baixa só o
// termo e avisa — nunca falha silenciosamente.
function BaixarPdfTermoButton({
  termo,
  documentoUrl,
  documentoTipo,
  documentoNome,
  btnSecondaryCls,
}: {
  termo: TermoPdfDados;
  documentoUrl: string | null | undefined;
  documentoTipo: string | null | undefined;
  documentoNome: string | null | undefined;
  btnSecondaryCls: string;
}) {
  const [estado, setEstado] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const handleClick = async () => {
    setErro("");
    setEstado("");
    setOcupado(true);
    try {
      let anexo: { bytes: Uint8Array; tipo: string; nome?: string } | null = null;
      let semDocumento = false;
      if (documentoUrl) {
        setEstado("Baixando o documento anexado…");
        const bytes = await buscarBytesImagem(documentoUrl);
        if (bytes) {
          anexo = { bytes, tipo: documentoTipo ?? "", nome: documentoNome ?? "" };
        } else {
          semDocumento = true;
        }
      } else {
        semDocumento = true;
      }
      setEstado("Gerando o PDF do termo + documento…");
      const res = await gerarPdfTermoComAnexo(termo, anexo);
      baixarArquivo(res.bytes, nomeArquivoTermoPdf(termo.nome), "application/pdf");
      if (res.aviso) {
        setEstado(`PDF do termo baixado. ${res.aviso}`);
      } else if (res.paginasAnexo > 0) {
        setEstado(`PDF baixado: termo + documento na mesma folha (1 página). Imprima este arquivo — não use o botão Imprimir do navegador.`);
      } else if (semDocumento) {
        setEstado("PDF do termo baixado (sem documento anexado — nenhum arquivo estava junto deste termo). Imprima este arquivo.");
      } else {
        setEstado("PDF do termo baixado. Imprima este arquivo.");
      }
    } catch {
      setErro("Não foi possível gerar o PDF. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div>
      <button type="button" onClick={() => void handleClick()} disabled={ocupado} className={`${btnSecondaryCls} w-full`}>
        <Download aria-hidden="true" className="h-5 w-5" />
        {ocupado ? "Gerando o PDF…" : "Baixar PDF do termo + documento"}
      </button>
      {estado && (
        <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">{estado}</p>
      )}
      {erro && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{erro}</p>
      )}
    </div>
  );
}

const TERMO_STATUS_LABEL: Record<string, string> = {
  pendente: "Aguardando preenchimento",
  preenchido: "Preenchido — pronto para imprimir",
  expirado: "Link expirado / encerrado",
};

// ---------------------------------------------------------------------------
// Acervo de competições do clube (guia Clube de Tiro) — provas simples no
// modelo de prova regional de clube: modalidades com alvo a 7 metros,
// passo a passo da prova na plataforma e, abaixo, o alvo da modalidade
// para baixar/imprimir em A4 nas provas de anéis e círculos — o alvo
// ocupa quase a folha inteira, com só um espaço pequeno para nome, data
// e pontuação. Silhueta e quatro cores NÃO têm versão A4: são alvos
// padrão SAT de prova de laudo de tiro (o de quatro cores mede 46 cm x
// 64 cm) e usam o alvo oficial. Todo alvo A4 sai com o rodapé da
// marca: logo da Tiro Fácil + tirofacil.com.br. Cada modalidade tem o
// botão "Imprimir regras da prova / salvar em PDF": sai um documento só
// com as regras (passo a passo + pontuação, nome do clube e rodapé da
// marca, classe regras-print-area no CSS de impressão). Em cada
// modalidade o clube pode (opcionalmente) registrar os inscritos da
// prova — nome, data de início e término e pontuação — e gerar o ranking
// pronto para publicar: texto de WhatsApp, imagem de Story (1080×1920) e
// documento para imprimir/salvar em PDF. As provas ficam salvas neste
// aparelho. TODOS os botões da guia Clube (esta ferramenta e o Termo de
// Curso) usam o padrão único clubeBtn*Cls definido junto de cursoCardCls.
// ---------------------------------------------------------------------------
type AlvoTipo =
  | "precisao"
  | "relampago"
  | "centro"
  | "silhueta"
  | "cores"
  | "circulos";

type ModalidadeProva = {
  id: string;
  nome: string;
  arma: string;
  tiros: string;
  tempo: string;
  resumo: string;
  passos: string[];
  pontuacao: string;
  alvo: AlvoTipo;
  alvoNome: string;
  alvoA4: boolean;
  alvoOficial?: string;
};

const MODALIDADES_PROVA: ModalidadeProva[] = [
  {
    id: "precisao-classica",
    nome: "Precisão Clássica",
    arma: "Pistola ou revólver",
    tiros: "10 tiros",
    tempo: "2 séries de 5, até 5 min por série",
    resumo:
      "A prova de precisão pura do clube: agrupar e somar pontos no alvo de anéis, sem pressa de cronômetro.",
    passos: [
      "Fixe o alvo A4 de precisão no suporte, a 7 metros da linha de tiro, na altura dos olhos do atirador.",
      "Explique a prova: são 10 tiros em 2 séries de 5, com até 5 minutos por série. Vale a soma dos anéis (5 a 10).",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda apontada para o alvo, dedo fora do gatilho.",
      "Ao comando “fogo”, ele dispara os 5 tiros da série no seu ritmo, dentro do tempo da série.",
      "Ao fim da série: arma descarregada e aberta sobre a mesa. Confira e demarque os furos antes da segunda série.",
      "Repita a segunda série de 5 tiros, some os anéis das duas séries e anote a pontuação do atirador (máximo 100 pontos).",
    ],
    pontuacao:
      "Soma dos valores dos anéis atingidos (5 a 10). Furo que corta a linha divisória vale o anel maior. Máximo: 100 pontos. Desempate: maior número de furos no 10; persistindo, no 9.",
    alvo: "precisao",
    alvoNome: "Alvo de precisão de anéis (5 a 10)",
    alvoA4: true,
  },
  {
    id: "serie-relampago",
    nome: "Série Relâmpago",
    arma: "Pistola ou revólver",
    tiros: "5 tiros",
    tempo: "1 série única, até 10 segundos",
    resumo:
      "Cinco tiros contra o relógio em anéis grandes: velocidade com controle, no formato que anima qualquer etapa regional.",
    passos: [
      "Fixe o alvo A4 relâmpago (anéis grandes 5, 8 e 10) a 7 metros da linha de tiro.",
      "Explique a prova: é 1 série única de 5 tiros em até 10 segundos, contados do comando “fogo” ao último disparo.",
      "Ao comando “carregar”, o atirador alimenta a arma e assume a posição, arma apontada para o alvo.",
      "Ao comando “fogo”, dispare os 5 tiros sem parar. O cronômetro fecha aos 10 segundos.",
      "Tiro disparado depois dos 10 segundos não conta: desconte o furo de maior valor do alvo.",
      "Arma descarregada e aberta sobre a mesa. Some os anéis dos furos válidos e anote a pontuação (máximo 50 pontos).",
    ],
    pontuacao:
      "Soma dos anéis (5, 8 ou 10) dos tiros dentro do tempo. Tiro após os 10 s anula o furo de maior valor. Máximo: 50 pontos. Desempate: menor tempo da série.",
    alvo: "relampago",
    alvoNome: "Alvo relâmpago de anéis grandes (5, 8 e 10)",
    alvoA4: true,
  },
  {
    id: "desafio-do-centro",
    nome: "Desafio do Centro",
    arma: "Pistola ou revólver",
    tiros: "5 tiros",
    tempo: "1 série, até 3 minutos",
    resumo:
      "Poucos tiros e muita mira: vence quem mais se aproxima do X central do alvo.",
    passos: [
      "Fixe o alvo A4 do Desafio do Centro a 7 metros, com o X bem visível no meio da folha.",
      "Explique a prova: são só 5 tiros, com até 3 minutos. Conta a soma dos anéis e cada furo no X vale bônus.",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda o comando de fogo.",
      "Ao comando “fogo”, ele dispara os 5 tiros no seu ritmo, buscando o centro do alvo.",
      "Ao fim: arma descarregada e aberta sobre a mesa. Meça e demarque cada furo com o atirador olhando.",
      "Some os anéis (6 a 10) e acrescente 5 pontos por furo dentro do círculo do X. Anote a pontuação final.",
    ],
    pontuacao:
      "Soma dos anéis (6 a 10) + 5 pontos por furo no círculo do X. Máximo: 75 pontos. Desempate: furo mais próximo do centro do X, medido com régua.",
    alvo: "centro",
    alvoNome: "Alvo de centro com X (anéis 6 a 10 + bônus do X)",
    alvoA4: true,
  },
  {
    id: "duelo-silhueta",
    nome: "Duelo na Silhueta",
    arma: "Pistola",
    tiros: "10 tiros",
    tempo: "2 séries de 5, até 20 s por série",
    resumo:
      "Silhueta humanoide padrão SAT de prova de laudo de tiro: acertos na zona central valem mais, no ritmo de um duelo regional.",
    passos: [
      "Use o alvo de silhueta humanoide oficial, tamanho padrão SAT de prova de laudo de tiro, a 7 metros da linha de tiro, bem preso para não balançar. Ele não cabe em folha A4 — diminuir a silhueta para caber em A4 muda o tamanho das zonas e não tem sentido para a prova.",
      "Explique as zonas: elipse central vale 10, restante da silhueta vale 5 e fora da silhueta não pontua.",
      "Ao comando “carregar”, o atirador alimenta a pistola e aguarda apontado para o alvo.",
      "Ao comando “fogo”, ele dispara 5 tiros em até 20 segundos, buscando a zona central.",
      "Ao fim da série: arma descarregada e aberta sobre a mesa. Demarque os furos antes da segunda série.",
      "Repita a segunda série, some os pontos das duas e anote a pontuação (máximo 100 pontos).",
    ],
    pontuacao:
      "10 pontos por furo na elipse central, 5 por furo no restante da silhueta, 0 fora dela. Máximo: 100 pontos. Desempate: maior número de furos na zona central.",
    alvo: "silhueta",
    alvoNome: "Alvo de silhueta humanoide padrão SAT — tamanho de prova de laudo (não cabe em A4)",
    alvoA4: false,
    alvoOficial:
      "Silhueta humanoide padrão SAT/ANP/PF, zonas de pontuação de 5 a 0 pontos — tamanho padrão de prova de laudo de tiro. Não existe versão em folha A4: diminuir a silhueta para caber em A4 muda o tamanho das zonas e não tem sentido para a prova. Use o alvo oficial.",
  },
  {
    id: "quatro-cores",
    nome: "Quatro Cores sob Comando",
    arma: "Pistola ou revólver",
    tiros: "12 tiros",
    tempo: "4 séries de 3, cor sorteada por série",
    resumo:
      "O instrutor comanda a cor e o atirador responde: atenção, leitura do alvo e tiro certo na cor certa.",
    passos: [
      "Use o alvo oficial de quatro cores (amarelo, vermelho, azul e verde), tamanho padrão SAT/ANP de 46 cm x 64 cm, a 7 metros da linha de tiro. Ele não cabe em folha A4 — diminuir para caber em A4 muda o tamanho dos quadrantes e não tem sentido para a prova.",
      "Explique a prova: 4 séries de 3 tiros. Antes de cada série, o instrutor sorteia e anuncia UMA cor.",
      "Ao comando “carregar”, o atirador alimenta a arma e aguarda. O instrutor anuncia a cor da série (ex.: “COR: AZUL!”).",
      "Ao comando “fogo”, o atirador dispara os 3 tiros somente no quadrante da cor anunciada.",
      "Ao fim de cada série: arma descarregada e aberta, furos demarcados e nova cor sorteada para a série seguinte.",
      "Ao fim das 4 séries, some: 10 pontos por furo na cor certa e 5 no círculo central. Furo em cor errada não pontua. Anote o total (máximo 120 pontos).",
    ],
    pontuacao:
      "10 pontos por furo no quadrante da cor comandada, 5 por furo no círculo central, 0 em cor errada ou fora do alvo. Máximo: 120 pontos. Desempate: menos furos em cor errada.",
    alvo: "cores",
    alvoNome: "Alvo de quatro cores padrão SAT/ANP — 46 cm x 64 cm (não cabe em A4)",
    alvoA4: false,
    alvoOficial:
      "Alvo de quatro cores, tipo fogo central, padrão SAT/ANP, medindo 46 cm x 64 cm — tamanho padrão de prova de laudo de tiro. Não existe versão em folha A4: diminuir para caber em A4 muda o tamanho dos quadrantes e não tem sentido para a prova. Use o alvo oficial.",
  },
  {
    id: "caca-circulos",
    nome: "Caça-Círculos",
    arma: "Pistola ou revólver",
    tiros: "10 tiros",
    tempo: "1 série, até 4 minutos",
    resumo:
      "Dez círculos com valores diferentes na mesma folha: um tiro por círculo, estratégia e mira fina.",
    passos: [
      "Fixe o alvo A4 Caça-Círculos a 7 metros: são 10 círculos com valores de 1 a 10 espalhados pela folha.",
      "Explique a regra de ouro: vale UM tiro por círculo. Segundo furo no mesmo círculo não conta nada.",
      "Ao comando “carregar”, o atirador alimenta a arma e estuda a folha: ele escolhe a ordem dos círculos.",
      "Ao comando “fogo”, ele dispara os 10 tiros, um em cada círculo, em até 4 minutos.",
      "Ao fim: arma descarregada e aberta sobre a mesa. Confira círculo por círculo junto com o atirador.",
      "Some os valores dos círculos furados uma única vez e anote a pontuação (máximo 55 pontos).",
    ],
    pontuacao:
      "Soma dos valores dos círculos atingidos com um único furo (valores de 1 a 10). Segundo furo no mesmo círculo vale 0. Máximo: 55 pontos. Desempate: maior círculo atingido.",
    alvo: "circulos",
    alvoNome: "Alvo com 10 círculos de valores (1 a 10)",
    alvoA4: true,
  },
];

// Desenho do alvo (string SVG) em folha A4 de 1240×1754 px (150 dpi):
// cabeçalho com a modalidade, o alvo da prova, linhas de nome/data e o
// rodapé oficial — logo da Tiro Fácil (embutida como data URL) +
// tirofacil.com.br. A mesma string serve à prévia na tela e ao PNG A4.
function buildTargetSvg(m: ModalidadeProva, logoDataUrl: string): string {
  const cx = 620;
  const cy = 750;
  let desenho = "";
  if (m.alvo === "precisao" || m.alvo === "relampago") {
    const aneis =
      m.alvo === "precisao"
        ? [
            { r: 520, v: "5", fill: "#ffffff" },
            { r: 416, v: "6", fill: "#ffffff" },
            { r: 312, v: "7", fill: "#111111" },
            { r: 208, v: "8", fill: "#111111" },
            { r: 104, v: "9", fill: "#111111" },
          ]
        : [
            { r: 520, v: "5", fill: "#ffffff" },
            { r: 342, v: "8", fill: "#ffffff" },
            { r: 163, v: "", fill: "#111111" },
          ];
    desenho = aneis
      .map(
        (a) =>
          `<circle cx="${cx}" cy="${cy}" r="${a.r}" fill="${a.fill}" stroke="#111111" stroke-width="4"/>`,
      )
      .join("");
    // Lógica da pontuação: cada número fica CENTRADO no meio do anel
    // que ele vale — entre as duas linhas que delimitam aquele anel —
    // e não encostado na borda de cima dele, como estava antes (o 9
    // ficava colado no círculo do 10). O raio interno do último anel
    // numerado é o círculo do 10.
    const raioCentro = m.alvo === "precisao" ? 50 : 55;
    desenho += aneis
      .map((a, i) => {
        if (!a.v) return "";
        const dark = a.fill === "#111111";
        const raioInterno = aneis[i + 1]?.r ?? raioCentro;
        const meio = (a.r + raioInterno) / 2;
        const fonte = a.v === "9" ? 54 : 60;
        const y = Math.round(cy - meio + fonte * 0.35);
        return `<text x="${cx}" y="${y}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="${fonte}" font-weight="700" fill="${dark ? "#ffffff" : "#111111"}">${a.v}</text>`;
      })
      .join("");
    desenho += `<circle cx="${cx}" cy="${cy}" r="${raioCentro}" fill="${m.alvo === "precisao" ? "#111111" : "#ffffff"}" stroke="${m.alvo === "precisao" ? "#ffffff" : "#111111"}" stroke-width="3"/><text x="${cx}" y="${cy + 19}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="56" font-weight="800" fill="${m.alvo === "precisao" ? "#ffffff" : "#111111"}">10</text>`;
  } else if (m.alvo === "centro") {
    // Mesma lógica da precisão: cada número centrado no meio do seu
    // anel, entre as duas linhas dele. O "X = +5" NÃO fica mais colado
    // embaixo do círculo do X (cy + 185 queimava a linha do anel 9):
    // ele vai para o meio da faixa do anel 9 abaixo do X, a 212 px do
    // centro (meio entre os raios 165 e 260), fonte 48 — reto, legível
    // e sem tocar nenhuma linha (a linha do 9 passa a ~888 e a do 8 a
    // ~994 nessa altura; o texto ocupa ~946–980).
    const aneisCentro = [
      { r: 520, v: "6" },
      { r: 390, v: "7" },
      { r: 260, v: "8" },
      { r: 165, v: "9" },
    ];
    desenho = aneisCentro
      .map((a, i) => {
        const raioInterno = aneisCentro[i + 1]?.r ?? 90;
        const meio = (a.r + raioInterno) / 2;
        const y = Math.round(cy - meio + 58 * 0.35);
        return `<circle cx="${cx}" cy="${cy}" r="${a.r}" fill="#ffffff" stroke="#111111" stroke-width="4"/><text x="${cx}" y="${y}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="58" font-weight="700" fill="#111111">${a.v}</text>`;
      })
      .join("");
    desenho += `<circle cx="${cx}" cy="${cy}" r="90" fill="#ffffff" stroke="#b91c1c" stroke-width="5"/><line x1="${cx - 62}" y1="${cy - 62}" x2="${cx + 62}" y2="${cy + 62}" stroke="#b91c1c" stroke-width="12"/><line x1="${cx - 62}" y1="${cy + 62}" x2="${cx + 62}" y2="${cy - 62}" stroke="#b91c1c" stroke-width="12"/><text x="${cx}" y="${cy + 230}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="48" font-weight="800" fill="#b91c1c">X = +5</text>`;
  } else if (m.alvo === "silhueta" || m.alvo === "cores") {
    // Sem versão em folha A4: silhueta e quatro cores são alvos
    // padrão SAT de prova de laudo de tiro (o de quatro cores mede
    // 46 cm x 64 cm) — diminuir para caber em A4 não tem sentido.
    throw new Error("alvo sem versão em folha A4: usar o alvo oficial");
  } else {
    // circulos: 10 círculos com valores 1..10 espalhados pela folha
    const valores = [5, 10, 6, 9, 3, 8, 4, 7, 2, 1];
    const pos: Array<[number, number]> = [
      [285, 350],
      [620, 350],
      [955, 350],
      [285, 640],
      [620, 640],
      [955, 640],
      [285, 930],
      [620, 930],
      [955, 930],
      [620, 1175],
    ];
    desenho = pos
      .map(([x, y], i) => {
        const v = valores[i] ?? 0;
        const destaque = v >= 9;
        return `<circle cx="${x}" cy="${y}" r="118" fill="${destaque ? "#111111" : "#ffffff"}" stroke="#111111" stroke-width="4"/><circle cx="${x}" cy="${y}" r="72" fill="none" stroke="${destaque ? "#ffffff" : "#111111"}" stroke-width="2.5"/><text x="${x}" y="${y + 22}" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="64" font-weight="800" fill="${destaque ? "#ffffff" : "#111111"}">${v}</text>`;
      })
      .join("");
  }
  const logo = logoDataUrl
    ? `<image href="${logoDataUrl}" x="92" y="1588" width="92" height="92"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1754" viewBox="0 0 1240 1754">
<rect x="0" y="0" width="1240" height="1754" fill="#ffffff"/>
<rect x="38" y="38" width="1164" height="1678" fill="none" stroke="#0b2239" stroke-width="4"/>
<text x="620" y="128" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="56" font-weight="800" fill="#0b2239">${m.nome.toUpperCase()}</text>
<text x="620" y="178" text-anchor="middle" font-family="Archivo, Arial, sans-serif" font-size="31" font-weight="600" fill="#54687c">PROVA REGIONAL DE CLUBE • ALVO A 7 METROS • FOLHA A4</text>
${desenho}
<text x="92" y="1340" font-family="Archivo, Arial, sans-serif" font-size="30" fill="#0b2239">Nome do atirador: ______________________________________</text>
<text x="92" y="1392" font-family="Archivo, Arial, sans-serif" font-size="30" fill="#0b2239">Data: ____/____/________    Pontuação: __________</text>
<text x="92" y="1438" font-family="Archivo, Arial, sans-serif" font-size="27" fill="#54687c">${m.alvoNome} • ${m.tiros} • ${m.tempo}</text>
<line x1="70" y1="1548" x2="1170" y2="1548" stroke="#d9a441" stroke-width="5"/>
${logo}
<text x="208" y="1632" font-family="Archivo, Arial, sans-serif" font-size="42" font-weight="800" fill="#0b2239">TIRO FÁCIL</text>
<text x="208" y="1682" font-family="Archivo, Arial, sans-serif" font-size="35" font-weight="700" fill="#b45309">tirofacil.com.br</text>
<text x="1170" y="1658" text-anchor="end" font-family="Archivo, Arial, sans-serif" font-size="27" fill="#54687c">Imprima em folha A4</text>
</svg>`;
}

type InscritoProva = { participante: string; pontos: string };
type ProvaClube = {
  dataInicio: string;
  dataTermino: string;
  inscritos: InscritoProva[];
};

const PROVA_VAZIA: ProvaClube = { dataInicio: "", dataTermino: "", inscritos: [] };

function fmtDiaBR(iso: string): string {
  const [y = "", mo = "", d = ""] = iso.split("-");
  if (!y || !mo || !d) return "";
  return `${d}/${mo}/${y}`;
}

function rankingDaProva(prova: ProvaClube): InscritoProva[] {
  return [...prova.inscritos].sort(
    (a, b) => (parseFloat(b.pontos) || 0) - (parseFloat(a.pontos) || 0),
  );
}

function textoRankingWhatsApp(
  m: ModalidadeProva,
  prova: ProvaClube,
  clubeNome: string,
): string {
  const ranking = rankingDaProva(prova);
  const medalhas = ["🥇", "🥈", "🥉"];
  const linhas = ranking.map((ins, i) => {
    const pts = (parseFloat(ins.pontos) || 0).toLocaleString("pt-BR");
    return `${medalhas[i] ?? `${i + 1}º`} ${ins.participante} — ${pts} pts`;
  });
  const periodo =
    prova.dataInicio || prova.dataTermino
      ? `\n📅 ${fmtDiaBR(prova.dataInicio) || "…"} a ${fmtDiaBR(prova.dataTermino) || "…"}`
      : "";
  return `🏆 *RANKING — ${m.nome.toUpperCase()}*\n${clubeNome || "Clube de tiro"} • Prova regional a 7 metros${periodo}\n\n${linhas.join("\n")}\n\n— Mensagem emitida por tirofacil.com.br`;
}

// Imagem de Story (1080×1920) com o ranking, no padrão visual da marca:
// fundo azul-marinho, filete dourado, logo oficial e tirofacil.com.br no
// rodapé. Devolve o canvas pronto para baixar/compartilhar.
async function desenharStoryRanking(
  m: ModalidadeProva,
  prova: ProvaClube,
  clubeNome: string,
): Promise<HTMLCanvasElement> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#061627");
  grad.addColorStop(0.5, "#0b2239");
  grad.addColorStop(1, "#173d5f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const logo = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = tiroFacilLogoUrl;
  });
  if (logo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 190, 92, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, W / 2 - 92, 98, 184, 184);
    ctx.restore();
  }
  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(W / 2 - 90, 322, 180, 6);

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 64px Archivo, Arial, sans-serif";
  ctx.fillText("RANKING", W / 2, 420);
  ctx.font = "800 56px Archivo, Arial, sans-serif";
  ctx.fillStyle = "#f59e0b";
  const nomeMod = m.nome.toUpperCase();
  ctx.fillText(
    nomeMod.length > 24 ? `${nomeMod.slice(0, 23)}…` : nomeMod,
    W / 2,
    492,
  );
  ctx.font = "600 36px Archivo, Arial, sans-serif";
  ctx.fillStyle = "#cfe0ee";
  if (clubeNome) ctx.fillText(clubeNome, W / 2, 552);
  const periodo =
    prova.dataInicio || prova.dataTermino
      ? `${fmtDiaBR(prova.dataInicio) || "…"} a ${fmtDiaBR(prova.dataTermino) || "…"} • 7 metros`
      : "Prova regional • 7 metros";
  ctx.font = "500 32px Archivo, Arial, sans-serif";
  ctx.fillStyle = "#9db4c6";
  ctx.fillText(periodo, W / 2, 606);

  const ranking = rankingDaProva(prova).slice(0, 12);
  const medalhaCor = ["#f59e0b", "#c0c8d0", "#d08a4e"];
  let y = 720;
  ranking.forEach((ins, i) => {
    const cor = medalhaCor[i];
    ctx.textAlign = "left";
    if (cor) {
      ctx.beginPath();
      ctx.arc(120, y - 16, 34, 0, Math.PI * 2);
      ctx.fillStyle = cor;
      ctx.fill();
      ctx.fillStyle = "#0b2239";
      ctx.font = "800 38px Archivo, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), 120, y - 3);
      ctx.textAlign = "left";
    } else {
      ctx.fillStyle = "#9db4c6";
      ctx.font = "800 38px Archivo, Arial, sans-serif";
      ctx.fillText(`${i + 1}º`, 92, y - 3);
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 42px Archivo, Arial, sans-serif";
    const nome = ins.participante.length > 24 ? `${ins.participante.slice(0, 23)}…` : ins.participante;
    ctx.fillText(nome, 185, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f59e0b";
    ctx.font = "800 42px Archivo, Arial, sans-serif";
    ctx.fillText(
      `${(parseFloat(ins.pontos) || 0).toLocaleString("pt-BR")} pts`,
      W - 80,
      y,
    );
    ctx.textAlign = "left";
    y += 86;
  });
  if (rankingDaProva(prova).length > 12) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#9db4c6";
    ctx.font = "500 30px Archivo, Arial, sans-serif";
    ctx.fillText(
      `+ ${rankingDaProva(prova).length - 12} participantes no ranking completo`,
      W / 2,
      y + 6,
    );
  }

  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(W / 2 - 90, H - 218, 180, 6);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 46px Archivo, Arial, sans-serif";
  ctx.fillText("TIRO FÁCIL", W / 2, H - 148);
  ctx.fillStyle = "#f59e0b";
  ctx.font = "700 40px Archivo, Arial, sans-serif";
  ctx.fillText("tirofacil.com.br", W / 2, H - 92);
  return canvas;
}

// Painel de uma modalidade aberta: passo a passo, alvo A4 para baixar e
// o registro opcional da prova (datas, inscritos e pontuação) com o
// ranking pronto para WhatsApp, Story e PDF.
function ModalidadePanel({
  mod,
  clubeNome,
  prova,
  onProvaChange,
  logoDataUrl,
}: {
  mod: ModalidadeProva;
  clubeNome: string;
  prova: ProvaClube;
  onProvaChange: (p: ProvaClube) => void;
  logoDataUrl: string;
}) {
  const { copied, copy } = useCopyText();
  const [atirador, setAtirador] = useState("");
  const [novoPontos, setNovoPontos] = useState("");
  const [inscError, setInscError] = useState("");
  const [alvoImg, setAlvoImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [storyImg, setStoryImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [gerando, setGerando] = useState("");
  const [genError, setGenError] = useState("");
  const [printRegras, setPrintRegras] = useState(false);
  const storyRef = useRef<HTMLDivElement | null>(null);

  // Imprimir as regras: o documento das regras (regras-print-area) só
  // entra na tela quando o botão é tocado; a impressão abre em seguida
  // e o documento sai da tela no "afterprint", para nunca vazar para a
  // impressão do ranking ou do termo.
  // A logo do cabeçalho é a única imagem do documento e a área fica
  // oculta na tela (hidden) até imprimir: sem esperar, o window.print()
  // abria no frame seguinte e a impressão saía com o círculo da logo
  // vazio, porque a imagem ainda não tinha carregado. Espera a logo
  // carregar (ou 2 s no máximo, para nunca travar) antes de imprimir.
  useEffect(() => {
    if (!printRegras) return;
    document.documentElement.classList.add("print-regras");
    let cancelado = false;
    let imprimiu = false;
    let raf = 0;
    const abrirImpressao = () => {
      if (cancelado || imprimiu) return;
      imprimiu = true;
      window.print();
    };
    const logo = new Image();
    logo.src = tiroFacilLogoUrl;
    if (logo.complete) {
      raf = requestAnimationFrame(abrirImpressao);
    } else {
      logo.onload = abrirImpressao;
      logo.onerror = abrirImpressao;
    }
    const prazoLogo = window.setTimeout(abrirImpressao, 2000);
    const done = () => {
      document.documentElement.classList.remove("print-regras");
      setPrintRegras(false);
    };
    window.addEventListener("afterprint", done);
    const prazo = window.setTimeout(done, 8000);
    return () => {
      cancelado = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(prazoLogo);
      window.clearTimeout(prazo);
      window.removeEventListener("afterprint", done);
    };
  }, [printRegras]);

  const ranking = rankingDaProva(prova);
  const alvoSvg = mod.alvoA4 ? buildTargetSvg(mod, logoDataUrl) : "";
  const alvoPreviewUrl = mod.alvoA4
    ? `data:image/svg+xml;utf8,${encodeURIComponent(alvoSvg)}`
    : "";

  async function gerarAlvoPng() {
    setGerando("alvo");
    setGenError("");
    try {
      const svgBlob = new Blob([alvoSvg], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("svg"));
        el.src = svgUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(svgUrl);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("blob");
      if (alvoImg) URL.revokeObjectURL(alvoImg.url);
      setAlvoImg({ url: URL.createObjectURL(blob), blob });
    } catch {
      setGenError(
        "Não consegui gerar a imagem do alvo agora. Toque de novo para tentar outra vez.",
      );
    } finally {
      setGerando("");
    }
  }

  async function gerarStory() {
    setGerando("story");
    setGenError("");
    try {
      const canvas = await desenharStoryRanking(mod, prova, clubeNome);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("blob");
      if (storyImg) URL.revokeObjectURL(storyImg.url);
      setStoryImg({ url: URL.createObjectURL(blob), blob });
      requestAnimationFrame(() =>
        storyRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    } catch {
      setGenError(
        "Não consegui gerar a imagem do ranking agora. Toque de novo para tentar outra vez.",
      );
    } finally {
      setGerando("");
    }
  }

  async function compartilhar(img: { url: string; blob: Blob }, nomeArquivo: string) {
    const file = new File([img.blob], nomeArquivo, { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (data: { files: File[] }) => boolean;
    };
    if (nav.canShare?.({ files: [file] }) && navigator.share) {
      try {
        await navigator.share({ files: [file] });
      } catch {
        // compartilhamento cancelado pelo usuário: nada a fazer
      }
    }
  }

  function adicionarInscrito() {
    const nome = atirador.trim();
    const pontos = novoPontos.trim().replace(",", ".");
    if (!nome) {
      setInscError("Informe o nome do inscrito.");
      return;
    }
    if (!pontos || Number.isNaN(parseFloat(pontos))) {
      setInscError("Informe a pontuação do inscrito (só números).");
      return;
    }
    setInscError("");
    onProvaChange({
      ...prova,
      inscritos: [...prova.inscritos, { participante: nome, pontos }],
    });
    setAtirador("");
    setNovoPontos("");
  }

  const textoWhats = textoRankingWhatsApp(mod, prova, clubeNome);

  return (
    <div className="mt-4 border-t border-[var(--border)] pt-4">
      <h4 className="font-[family-name:var(--font-display)] text-base font-extrabold">
        Passo a passo da prova
      </h4>
      <ol className="mt-2 flex list-none flex-col gap-2">
        {mod.passos.map((p, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b2239] font-[family-name:var(--font-display)] text-xs font-extrabold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              {i + 1}
            </span>
            <span>{p}</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
        <p className="text-sm leading-relaxed">
          <strong>Pontuação:</strong> {mod.pontuacao}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setPrintRegras(true)}
        className={`${clubeBtnSecondaryCls} mt-3 w-full`}
      >
        <Printer aria-hidden="true" className="h-4 w-4" />
        Imprimir regras da prova / salvar em PDF
      </button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        Sai um documento só com as regras desta modalidade — passo a passo
        e pontuação, com o nome do clube e a marca da Tiro Fácil — para
        imprimir, salvar em PDF ou afixar no estande no dia da prova.
      </p>
      {printRegras && (
        <div className="regras-print-area hidden rounded-xl bg-white p-5 text-black shadow-inner print:block">
          <div className="flex items-center gap-3 border-b-2 border-black pb-3">
            <img
              src={tiroFacilLogoUrl}
              alt="Logo da Tiro Fácil"
              className="h-11 w-11 rounded-full bg-white ring-1 ring-black/20"
            />
            <div>
              <p className="font-[family-name:var(--font-display)] text-base font-extrabold tracking-wide">
                REGRAS DA PROVA — {mod.nome.toUpperCase()}
              </p>
              <p className="text-xs">
                {clubeNome || "Clube de tiro"} • Prova regional •{" "}
                {mod.alvoA4 ? "Alvo em folha A4 a 7 metros" : "Alvo oficial SAT a 7 metros"}
              </p>
            </div>
          </div>
          <p className="mt-3 text-sm">
            <strong>Arma:</strong> {mod.arma} • <strong>Tiros:</strong>{" "}
            {mod.tiros} • <strong>Tempo:</strong> {mod.tempo} •{" "}
            <strong>Alvo:</strong> {mod.alvoNome}
          </p>
          <p className="mt-2 text-sm leading-relaxed">{mod.resumo}</p>
          <p className="mt-4 font-[family-name:var(--font-display)] text-sm font-extrabold">
            PASSO A PASSO DA PROVA
          </p>
          <ol className="mt-2 flex list-none flex-col gap-1.5 text-sm leading-relaxed">
            {mod.passos.map((p, i) => (
              <li key={i} className="flex gap-2">
                <strong className="shrink-0">{i + 1}.</strong>
                <span>{p}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 font-[family-name:var(--font-display)] text-sm font-extrabold">
            PONTUAÇÃO
          </p>
          <p className="mt-1 text-sm leading-relaxed">{mod.pontuacao}</p>
          <p className="mt-4 border-t border-black/30 pt-2 text-center text-xs font-bold">
            TIRO FÁCIL • tirofacil.com.br
          </p>
        </div>
      )}

      {mod.alvoA4 ? (
        <>
          <h4 className="mt-5 font-[family-name:var(--font-display)] text-base font-extrabold">
            Alvo da prova — folha A4
          </h4>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {mod.alvoNome}, para atirar a 7 metros. Imprima em folha A4 comum: o
            alvo ocupa quase a folha inteira e o rodapé já sai com a logo da
            Tiro Fácil e o site tirofacil.com.br.
          </p>
          <div className="mx-auto mt-3 max-w-[340px] rounded-lg border border-[var(--border)] bg-white p-2 shadow-sm">
            <img
              src={alvoPreviewUrl}
              alt={`Alvo A4 da prova ${mod.nome}, com rodapé da Tiro Fácil e o site tirofacil.com.br`}
              className="w-full"
            />
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void gerarAlvoPng()}
              disabled={gerando === "alvo"}
              className={`${clubeBtnPrimaryCls} flex-1`}
            >
              {gerando === "alvo" ? "Gerando o alvo…" : "Gerar alvo A4 para baixar"}
            </button>
          </div>
          {alvoImg && (
            <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <p className="text-sm font-semibold">Alvo gerado em tamanho A4:</p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <a
                  href={alvoImg.url}
                  download={`alvo-a4-${mod.id}.png`}
                  className={`${clubeBtnPrimaryCls} flex-1`}
                >
                  Baixar o alvo agora
                </a>
                <button
                  type="button"
                  onClick={() => void compartilhar(alvoImg, `alvo-a4-${mod.id}.png`)}
                  className={`${clubeBtnSecondaryCls} flex-1`}
                >
                  Salvar imagem no aparelho
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--dim)]">
                No iPhone, você também pode tocar e segurar a prévia do alvo
                acima para salvar a imagem.
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <h4 className="mt-5 font-[family-name:var(--font-display)] text-base font-extrabold">
            Alvo da prova — tamanho padrão SAT
          </h4>
          <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <p className="text-sm font-semibold">Sem versão em folha A4</p>
            <p className="mt-1 text-sm leading-relaxed">{mod.alvoOficial}</p>
          </div>
        </>
      )}

      <h4 className="mt-6 font-[family-name:var(--font-display)] text-base font-extrabold">
        Inscrições e ranking desta prova (opcional)
      </h4>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Se quiser, registre a prova do seu clube: datas de início e término,
        nome e pontuação de cada inscrito. O ranking se monta sozinho, do
        maior para o menor, pronto para publicar.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`prova-inicio-${mod.id}`} className="text-sm font-medium">
            Data de início
          </label>
          <input
            id={`prova-inicio-${mod.id}`}
            type="date"
            aria-label={`Data de início da prova ${mod.nome}`}
            value={prova.dataInicio}
            onChange={(e) => onProvaChange({ ...prova, dataInicio: e.target.value })}
            className={cursoInputCls}
          />
        </div>
        <div>
          <label htmlFor={`prova-termino-${mod.id}`} className="text-sm font-medium">
            Data de término
          </label>
          <input
            id={`prova-termino-${mod.id}`}
            type="date"
            aria-label={`Data de término da prova ${mod.nome}`}
            value={prova.dataTermino}
            onChange={(e) => onProvaChange({ ...prova, dataTermino: e.target.value })}
            className={cursoInputCls}
          />
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor={`inscrito-atirador-${mod.id}`} className="text-sm font-medium">
            Inscrito
          </label>
          <input
            id={`inscrito-atirador-${mod.id}`}
            value={atirador}
            onChange={(e) => setAtirador(e.target.value)}
            placeholder="Ex.: Carlos Mendes"
            className={cursoInputCls}
          />
        </div>
        <div className="sm:w-32">
          <label htmlFor={`inscrito-pontuacao-${mod.id}`} className="text-sm font-medium">
            Pontuação
          </label>
          <input
            id={`inscrito-pontuacao-${mod.id}`}
            value={novoPontos}
            onChange={(e) => setNovoPontos(e.target.value)}
            placeholder="Pontos"
            inputMode="decimal"
            className={cursoInputCls}
          />
        </div>
        <button
          type="button"
          onClick={adicionarInscrito}
          className={clubeBtnPrimaryCls}
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          Adicionar
        </button>
      </div>
      {inscError && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">
          {inscError}
        </p>
      )}

      {prova.inscritos.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Nenhum inscrito registrado ainda nesta prova.
        </p>
      ) : (
        <>
          <ol className="mt-3 flex flex-col gap-2">
            {ranking.map((ins, i) => (
              <li
                key={`${ins.participante}-${i}`}
                className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-extrabold ${
                    i === 0
                      ? "bg-[var(--brand-orange)] text-[#0b2239]"
                      : "bg-[var(--bg)] text-[var(--dim)]"
                  }`}
                >
                  {i + 1}º
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold">
                  {ins.participante}
                </span>
                <span className="shrink-0 text-sm font-extrabold">
                  {(parseFloat(ins.pontos) || 0).toLocaleString("pt-BR")} pts
                </span>
                <button
                  type="button"
                  aria-label={`Remover ${ins.participante} da prova ${mod.nome}`}
                  onClick={() =>
                    onProvaChange({
                      ...prova,
                      inscritos: prova.inscritos.filter((x) => x !== ins),
                    })
                  }
                  className="shrink-0 rounded-lg border border-[var(--border)] p-2 text-[var(--dim)]"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ol>

          <div className={`ranking-print-area mt-4 rounded-xl bg-white p-5 text-black shadow-inner ${printRegras ? "print:hidden" : ""}`}>
            <div className="flex items-center gap-3 border-b-2 border-black pb-3">
              <img
                src={tiroFacilLogoUrl}
                alt="Logo da Tiro Fácil"
                className="h-11 w-11 rounded-full bg-white ring-1 ring-black/20"
              />
              <div>
                <p className="font-[family-name:var(--font-display)] text-base font-extrabold tracking-wide">
                  RANKING — {mod.nome.toUpperCase()}
                </p>
                <p className="text-xs">
                  {clubeNome || "Clube de tiro"} • Prova regional a 7 metros
                  {prova.dataInicio || prova.dataTermino
                    ? ` • ${fmtDiaBR(prova.dataInicio) || "…"} a ${fmtDiaBR(prova.dataTermino) || "…"}`
                    : ""}
                </p>
              </div>
            </div>
            <ol className="mt-3 flex flex-col gap-1.5 text-sm">
              {ranking.map((ins, i) => (
                <li key={`doc-${ins.participante}-${i}`} className="flex items-baseline gap-2">
                  <strong className="w-8 shrink-0">{i + 1}º</strong>
                  <span className="flex-1">{ins.participante}</span>
                  <strong>{(parseFloat(ins.pontos) || 0).toLocaleString("pt-BR")} pts</strong>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-black/30 pt-2 text-center text-xs font-bold">
              TIRO FÁCIL • tirofacil.com.br
            </p>
          </div>

          <div className="mt-3 flex flex-col gap-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => void copy(`ranking-${mod.id}`, textoWhats)}
                className={`${clubeBtnSecondaryCls} flex-1`}
              >
                {copied === `ranking-${mod.id}` ? "Ranking copiado ✓" : "Copiar ranking (WhatsApp)"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(textoWhats)}`}
                target="_blank"
                rel="noreferrer"
                className={`${clubeBtnWhatsCls} flex-1`}
              >
                Enviar ranking no WhatsApp
              </a>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => void gerarStory()}
                disabled={gerando === "story"}
                className={`${clubeBtnPrimaryCls} flex-1`}
              >
                {gerando === "story" ? "Gerando a imagem…" : "Gerar imagem do ranking (Story)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (printRegras) {
                    setPrintRegras(false);
                    window.setTimeout(() => imprimirDocumento("print-ranking"), 60);
                  } else {
                    imprimirDocumento("print-ranking");
                  }
                }}
                className={`${clubeBtnSecondaryCls} flex-1`}
              >
                <Printer aria-hidden="true" className="h-4 w-4" />
                Imprimir ranking / salvar em PDF
              </button>
            </div>
            <button
              type="button"
              onClick={() => onProvaChange(PROVA_VAZIA)}
              className={`${clubeBtnSecondarySmCls} self-start`}
            >
              Limpar esta prova (datas e inscritos)
            </button>
          </div>

          {storyImg && (
            <div ref={storyRef} className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <p className="text-sm font-semibold">
                Imagem do ranking pronta, no formato de Story (1080×1920):
              </p>
              <img
                src={storyImg.url}
                alt={`Imagem de Story com o ranking da prova ${mod.nome}`}
                className="mx-auto mt-2 max-h-[420px] w-auto rounded-lg shadow"
              />
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <a
                  href={storyImg.url}
                  download={`ranking-story-${mod.id}.png`}
                  className={`${clubeBtnPrimaryCls} flex-1`}
                >
                  Baixar a imagem agora
                </a>
                <button
                  type="button"
                  onClick={() => void compartilhar(storyImg, `ranking-story-${mod.id}.png`)}
                  className={`${clubeBtnSecondaryCls} flex-1`}
                >
                  Salvar imagem no aparelho
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {genError && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
          {genError}
        </p>
      )}
    </div>
  );
}

// Seção do acervo de competições dentro da guia Clube de Tiro: cartões
// grandes recolhíveis, um por modalidade, no mesmo padrão das guias
// Cursos e Marketing. As provas registradas ficam neste aparelho
// (localStorage "iat-competicoes-clube").
function CompeticoesSection({
  clubeNome,
  open,
  onToggle,
}: {
  clubeNome: string;
  open?: boolean;
  onToggle?: () => void;
}) {
  // Aberta pelo menu do painel da guia Clube de Tiro (open/onToggle):
  // sem essas props, o cartão abre e fecha sozinho, como antes.
  const [internalOpen, setInternalOpen] = useState(false);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [openId, setOpenId] = useState<string>("");
  // Cartão pai "Tipos de provas" (11/12/2026, pedido do Felipe):
  // agrupa as 6 modalidades; começa fechado, como todos os cartões.
  const [tiposOpen, setTiposOpen] = useState(false);
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [provas, setProvas] = useState<Record<string, ProvaClube>>(() => {
    try {
      const raw = window.localStorage.getItem("iat-competicoes-clube");
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return parsed as Record<string, ProvaClube>;
        }
      }
    } catch {
      // sem provas salvas
    }
    return {};
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "iat-competicoes-clube",
        JSON.stringify(provas),
      );
    } catch {
      // aparelho sem espaço de salvamento: a prova vale só nesta abertura
    }
  }, [provas]);

  // A logo entra no rodapé do alvo embutida como data URL, para o SVG
  // (prévia e PNG) ser um arquivo completo, sem depender de endereço.
  useEffect(() => {
    let vivo = true;
    fetch(tiroFacilLogoUrl)
      .then((r) => r.blob())
      .then(
        (blob) =>
          new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => resolve("");
            reader.readAsDataURL(blob);
          }),
      )
      .then((dataUrl) => {
        if (vivo && dataUrl) setLogoDataUrl(dataUrl);
      })
      .catch(() => {
        // sem a logo embutida, o rodapé do alvo sai só com o nome e o site
      });
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <section className={`${cursoCardCls} mt-5`} aria-label="Acervo de competições do clube">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Acervo de competições — provas regionais do clube"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Trophy aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Acervo de competições — provas regionais do clube
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            Modalidades a 7 metros — alvo em folha A4 nas provas de
            anéis e círculos e alvo oficial SAT na silhueta e nas quatro
            cores — regras para imprimir e ranking pronto para publicar
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
      <div className="mt-4">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Modalidades simples para o clube montar a sua prova regional:
        todas a 7 metros, com passo a passo pronto na tela, as regras de
        cada prova para imprimir e o alvo para baixar e imprimir nas
        provas de anéis e círculos — o alvo ocupa quase a folha A4
        inteira. Na silhueta e nas quatro cores, usa-se o alvo oficial
        em tamanho padrão SAT de prova de laudo de tiro, que não cabe em
        folha A4. Em cada modalidade, você pode registrar os inscritos
        com datas e pontuação e gerar o ranking pronto para publicar no
        WhatsApp e no Story.
      </p>
      <CampanhasClubeView
        clubeNome={clubeNome}
        modalidades={MODALIDADES_PROVA.map((m) => ({ id: m.id, nome: m.nome }))}
      />
      {/* Cartão pai "Tipos de provas" (11/12/2026, pedido do Felipe):
          agrupa as 6 modalidades — Precisão Clássica, Série Relâmpago,
          Desafio do Centro, Duelo na Silhueta, Quatro Cores sob Comando
          e Caça-Círculos — sem mudar nada dentro de cada uma. O cartão
          "Campanhas mensais de competição" continua separado, acima. */}
      <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <button
          type="button"
          aria-expanded={tiposOpen}
          aria-label="Tipos de provas"
          onClick={() => setTiposOpen((o) => !o)}
          className="flex w-full items-center gap-3 px-4 py-4 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <Target aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
              Tipos de provas
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${tiposOpen ? "rotate-180" : ""}`}
          />
        </button>
        {tiposOpen && (
        <div className="px-4 pb-4">
      <div className="flex flex-col gap-3">
        {MODALIDADES_PROVA.map((m) => {
          const open = openId === m.id;
          const prova = provas[m.id] ?? PROVA_VAZIA;
          const nInscritos = prova.inscritos.length;
          return (
            <div
              key={m.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm"
            >
              <button
                type="button"
                aria-expanded={open}
                aria-label={`${m.nome} — ${m.arma}`}
                onClick={() => setOpenId(open ? "" : m.id)}
                className="flex w-full items-center gap-3 px-4 py-4 text-left"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
                  <Target aria-hidden="true" className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
                    {m.nome}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
                    {m.arma} • {m.tiros} • {m.tempo} •{" "}
                    {m.alvoA4 ? "alvo A4 a 7 m" : "alvo oficial SAT a 7 m"}
                    {nInscritos > 0 ? ` • ${nInscritos} inscrito(s) registrado(s)` : ""}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`}
                />
              </button>
              {open && (
                <div className="px-4 pb-4">
                  <p className="text-sm leading-relaxed text-[var(--dim)]">{m.resumo}</p>
                  <ModalidadePanel
                    mod={m}
                    clubeNome={clubeNome}
                    prova={prova}
                    logoDataUrl={logoDataUrl}
                    onProvaChange={(p) =>
                      setProvas((prev) => ({ ...prev, [m.id]: p }))
                    }
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
        </div>
        )}
      </div>
      </div>
      )}
    </section>
  );
}

// Página de despachante — ferramenta do menu do painel da guia Clube
// de Tiro, no mesmo padrão recolhível do Termo e das Competições. É o
// mesmo formulário de cadastro de despachante (Google Forms), aqui
// dentro da Secretaria: não precisa de segunda página de venda só para
// despachante. Ao concluir, o cadastro fica salvo no servidor como
// "em preparação" e a Lume é notificada na hora por e-mail.
// Google Drive do despachante — cartão dentro de "Criar minha página
// de despachante" (guia Clube de Tiro). O despachante conecta o Drive
// DELE em um toque: o botão leva ao Google (GET /api/drive/connect) e
// na volta o servidor redireciona para /?drive=conectado. Conectado, os
// anexos que o cliente envia na página do despachante sobem para a
// pasta "Tiro Fácil" no Drive dele, organizados por cliente e serviço,
// com o arquivo renomeado pelo item do checklist. Sem conexão, nada
// quebra: os anexos ficam só na prévia e a ficha vai pelo WhatsApp.
function DispatcherDriveCard() {
  const queryClient = useQueryClient();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const driveQuery = useQuery({
    queryKey: ["drive-status"],
    queryFn: () => api.getDriveStatus({}),
  });
  // Volta do Google: ?drive=conectado ou ?drive=erro&msg=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const d = params.get("drive");
    if (!d) return;
    if (d === "conectado") {
      setMsg("Google Drive conectado ✓ Os documentos dos clientes agora vão para o seu Drive, na pasta “Tiro Fácil”.");
      setErr("");
    } else {
      setErr(params.get("msg") || "Não foi possível conectar o Google Drive. Tente de novo.");
      setMsg("");
    }
    window.history.replaceState({}, "", window.location.pathname);
    queryClient.invalidateQueries({ queryKey: ["drive-status"] });
  }, [queryClient]);
  const disconnect = useMutation({
    mutationFn: () => api.disconnectDrive(),
    onSuccess: (data) => {
      setMsg(data?.message ?? "Google Drive desconectado.");
      setErr("");
      queryClient.invalidateQueries({ queryKey: ["drive-status"] });
    },
    onError: () => setErr("Não foi possível desconectar. Tente de novo."),
  });
  const status = driveQuery.data ?? {};
  const connected = !!status.connected;
  const configured = status.configured !== false;
  return (
    <div className="mt-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-sm font-bold">Google Drive — documentos dos clientes</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        Conecte o seu Google Drive para os documentos que o cliente anexar
        na sua página irem direto para uma pasta no seu Drive, organizados
        por cliente e serviço. Os arquivos ficam na sua conta, não na da
        Tiro Fácil. Sem conectar, a página continua funcionando: o
        documento fica na prévia e segue pelo WhatsApp.
      </p>
      {driveQuery.isPending && (
        <p className="mt-2 text-sm text-[var(--dim)]">Verificando a conexão…</p>
      )}
      {!driveQuery.isPending && connected && (
        <p className="mt-2">
          <span className="inline-block rounded-full px-3 py-1 text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
            Conectado ✓ {status.googleEmail ? `— ${status.googleEmail}` : ""}
          </span>
        </p>
      )}
      {!driveQuery.isPending && !connected && (
        <p className="mt-2">
          <span className="inline-block rounded-full px-3 py-1 text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
            Não conectado
          </span>
        </p>
      )}
      {!driveQuery.isPending && !connected && !configured && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          A conexão com o Google ainda está sendo configurada pela Tiro
          Fácil. Assim que estiver pronta, o botão abaixo vai funcionar.
        </p>
      )}
      {msg && <p className="mt-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">{msg}</p>}
      {err && <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">{err}</p>}
      {connected ? (
        <button
          type="button"
          onClick={() => { setMsg(""); setErr(""); disconnect.mutate(); }}
          disabled={disconnect.isPending}
          className={`${clubeBtnSecondaryCls} mt-3 w-full`}
        >
          {disconnect.isPending ? "Desconectando…" : "Desconectar o Google Drive"}
        </button>
      ) : (
        <button
          type="button"
          disabled={!configured}
          onClick={() => { window.location.href = "/api/drive/connect"; }}
          className={`${clubeBtnPrimaryCls} mt-3 w-full`}
        >
          Conectar meu Google Drive
        </button>
      )}
    </div>
  );
}

function DispatcherPageSection({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const queryClient = useQueryClient();
  // Aberta pelo menu do painel da guia Clube de Tiro (open/onToggle):
  // sem essas props, o cartão abre e fecha sozinho, como antes.
  const [internalOpen, setInternalOpen] = useState(false);
  const sectionOpen = open ?? internalOpen;
  function toggleSection() {
    if (onToggle) onToggle();
    else setInternalOpen((o) => !o);
  }
  const [nome, setNome] = useState("");
  const [slug, setSlug] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [instagram, setInstagram] = useState("");
  const [cidade, setCidade] = useState("");
  const [uf, setUf] = useState("");
  const [servicos, setServicos] = useState("");
  const [linkAfiliado, setLinkAfiliado] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [fotoPerfil, setFotoPerfil] = useState<PagePhoto | null>(null);
  const [fotoCapa, setFotoCapa] = useState<PagePhoto | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState<{ link: string; status: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedReady, setCopiedReady] = useState(false);
  const hydratedRef = useRef(false);
  const openedProntaRef = useRef(false);

  const pageQuery = useQuery({
    queryKey: ["dispatcher-page"],
    queryFn: () => api.getDispatcherPage({}),
  });
  const page = pageQuery.data?.page ?? null;

  useEffect(() => {
    if (hydratedRef.current) return;
    if (pageQuery.isPending || !pageQuery.data || !page) return;
    hydratedRef.current = true;
    setNome(page.nome);
    setSlug(page.slug);
    setWhatsapp(page.whatsapp);
    setInstagram(page.instagram);
    setCidade(page.cidade);
    setUf(page.uf);
    setServicos(page.servicos);
    setLinkAfiliado(page.linkAfiliado);
    setObservacoes(page.observacoes);
    if (page.fotoPerfilBlobKey) {
      setFotoPerfil({ blobKey: page.fotoPerfilBlobKey, url: page.fotoPerfilUrl ?? "" });
    }
    if (page.fotoCapaBlobKey) {
      setFotoCapa({ blobKey: page.fotoCapaBlobKey, url: page.fotoCapaUrl ?? "" });
    }
  }, [page, pageQuery.isPending, pageQuery.data]);

  const upload = useMutation({
    mutationFn: async (file: File) =>
      await api.uploadPagePhoto({ dataBase64: await fileToBase64(file) }),
    onError: () =>
      setFormError("Não foi possível enviar a foto. Tente de novo."),
  });

  async function pickPhoto(
    slot: string,
    file: File | undefined,
    apply: (p: PagePhoto) => void,
  ) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFormError("A foto tem mais de 10 MB. Escolha uma menor.");
      return;
    }
    setFormError("");
    const previewUrl = URL.createObjectURL(file);
    setUploadingSlot(slot);
    try {
      const res = await upload.mutateAsync(file);
      apply({ blobKey: res.blobKey, url: previewUrl });
    } catch {
      // O erro já aparece pelo onError da mutação.
    } finally {
      setUploadingSlot(null);
    }
  }

  const save = useMutation({
    mutationFn: async () =>
      await api.saveDispatcherPage({
        nome: nome.trim(),
        slug: slugPreview(slug),
        whatsapp: whatsapp.trim(),
        instagram: instagram.trim(),
        cidade: cidade.trim(),
        uf: uf.trim().toUpperCase(),
        servicos: servicos.trim(),
        linkAfiliado: linkAfiliado.trim(),
        observacoes: observacoes.trim(),
        fotoPerfilBlobKey: fotoPerfil?.blobKey ?? "",
        fotoCapaBlobKey: fotoCapa?.blobKey ?? "",
      }),
    onSuccess: (data) => {
      setSaved({ link: data.link, status: data.status });
      setFormError("");
      queryClient.invalidateQueries({ queryKey: ["dispatcher-page"] });
    },
    onError: (e) =>
      setFormError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível salvar o cadastro. Tente de novo.",
      ),
  });

  function validate(): string {
    if (nome.trim().length < 3) return "Preencha o seu nome completo.";
    if (slugPreview(slug).length < 3)
      return "Escolha o nome para o link da sua página (mínimo de 3 letras).";
    if (whatsapp.replace(/\D/g, "").length < 10)
      return "Preencha o seu WhatsApp com DDD.";
    if (cidade.trim().length < 2) return "Preencha a sua cidade.";
    if (uf.trim().length !== 2) return "Preencha a UF com 2 letras (ex.: RJ).";
    if (servicos.trim().length < 3) return "Informe os serviços que você atende.";
    if (!fotoPerfil) return "Envie a sua foto de perfil (obrigatória).";
    if (!fotoCapa) return "Envie a sua foto de capa (obrigatória).";
    return "";
  }

  function handleSave() {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError("");
    save.mutate();
  }

  const currentLink = saved?.link ?? page?.link ?? null;
  const currentStatus = saved?.status ?? page?.status ?? null;
  const creationStatus = page?.creationStatus ?? "";
  const createdPageUrl = page?.createdPageUrl ?? "";
  const isPronta =
    creationStatus === "pronta" || currentStatus === "publicada";
  const readyLink = createdPageUrl || (isPronta ? currentLink : null);
  const inputCls = cursoInputCls;

  // Quando a página já está pronta e a seção abre sozinha (só no modo
  // sem menu), o destaque (link + prévia) aparece sem precisar
  // procurar. No painel com menu, quem abre é o menu — nada abre
  // sozinho ao entrar na guia.
  useEffect(() => {
    if (onToggle) return;
    if (openedProntaRef.current || pageQuery.isPending || !page) return;
    if (page.creationStatus === "pronta" || page.status === "publicada") {
      openedProntaRef.current = true;
      setInternalOpen(true);
    }
  }, [page, pageQuery.isPending]);

  async function copyLink() {
    if (!currentLink) return;
    try {
      await navigator.clipboard.writeText(currentLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFormError("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  async function copyReadyLink() {
    if (!currentLink) return;
    try {
      await navigator.clipboard.writeText(currentLink);
      setCopiedReady(true);
      window.setTimeout(() => setCopiedReady(false), 2500);
    } catch {
      setFormError("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  }

  return (
    <section className={`${cursoCardCls} mt-5`} aria-label="Criar minha página de despachante">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Criar minha página de despachante"
        onClick={toggleSection}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <ClipboardList aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Criar minha página de despachante
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            O mesmo cadastro do despachante, aqui dentro — sem segunda
            página de venda
            {currentLink
              ? isPronta
                ? " • página pronta ✓"
                : " • cadastro salvo"
              : ""}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`}
        />
      </button>
      {sectionOpen && (
        <div className="mt-4">
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            Preencha o cadastro abaixo e a sua página de despachante fica
            pronta em até 24 horas — com os seus serviços, o seu WhatsApp e
            a demonstração para o cliente. É o mesmo cadastro que era feito
            no formulário do Google, agora direto aqui na Secretaria.
          </p>
          <DispatcherDriveCard />
          {pageQuery.isPending && (
            <p className="mt-3 text-sm text-[var(--dim)]">Carregando…</p>
          )}
          <div className="mt-4 flex flex-col gap-3">
            <div>
              <label htmlFor="dp-nome" className="text-sm font-medium">Nome completo</label>
              <input id="dp-nome" {...FIELDS.saveDispatcherPage.nome} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome completo" className={inputCls} autoComplete="name" />
            </div>
            <div>
              <label htmlFor="dp-slug" className="text-sm font-medium">Nome para o link</label>
              <input id="dp-slug" {...FIELDS.saveDispatcherPage.slug} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="Ex.: despachantejoao" className={inputCls} />
              <p className="mt-1 text-xs text-[var(--dim)]">
                Sua página vai ficar em: tirofacil.com.br/{slugPreview(slug) || "seu-nome"}
              </p>
            </div>
            <div>
              <label htmlFor="dp-whatsapp" className="text-sm font-medium">WhatsApp</label>
              <input id="dp-whatsapp" {...FIELDS.saveDispatcherPage.whatsapp} type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="Ex.: 22 98888-7777" className={inputCls} />
            </div>
            <div>
              <label htmlFor="dp-instagram" className="text-sm font-medium">Instagram (opcional)</label>
              <input id="dp-instagram" {...FIELDS.saveDispatcherPage.instagram} value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="Ex.: @seudespachante" className={inputCls} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_96px]">
              <div>
                <label htmlFor="dp-cidade" className="text-sm font-medium">Cidade</label>
                <input id="dp-cidade" {...FIELDS.saveDispatcherPage.cidade} value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: São Pedro da Aldeia" className={inputCls} />
              </div>
              <div>
                <label htmlFor="dp-uf" className="text-sm font-medium">UF</label>
                <input id="dp-uf" {...FIELDS.saveDispatcherPage.uf} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} placeholder="RJ" maxLength={2} className={inputCls} />
              </div>
            </div>
            <div>
              <label htmlFor="dp-servicos" className="text-sm font-medium">Serviços que atende</label>
              <textarea id="dp-servicos" {...FIELDS.saveDispatcherPage.servicos} value={servicos} onChange={(e) => setServicos(e.target.value)} placeholder="Ex.: CR, CRAF, renovação, transferência, porte…" rows={3} className={inputCls} />
            </div>
            <div>
              <label htmlFor="dp-link-afiliado" className="text-sm font-medium">Link de afiliado do Combo (opcional)</label>
              <input id="dp-link-afiliado" {...FIELDS.saveDispatcherPage.linkAfiliado} type="url" value={linkAfiliado} onChange={(e) => setLinkAfiliado(e.target.value)} placeholder="Cole aqui o seu link de afiliado do Combo" className={inputCls} />
            </div>
            <div>
              <label htmlFor="dp-observacoes" className="text-sm font-medium">Observações (opcional)</label>
              <textarea id="dp-observacoes" {...FIELDS.saveDispatcherPage.observacoes} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Algo mais que a equipe precise saber?" rows={2} className={inputCls} />
            </div>
            <PagePhotoField
              id="dp-foto-perfil"
              label="Foto de perfil (obrigatória)"
              hint="Foto reconhecível, com boa luz — é a foto que aparece na sua página."
              photo={fotoPerfil}
              uploading={uploadingSlot === "dp-perfil"}
              onPick={(file) => void pickPhoto("dp-perfil", file, setFotoPerfil)}
            />
            <PagePhotoField
              id="dp-foto-capa"
              label="Foto de capa (obrigatória)"
              hint="Foto larga para o topo da sua página."
              photo={fotoCapa}
              uploading={uploadingSlot === "dp-capa"}
              onPick={(file) => void pickPhoto("dp-capa", file, setFotoCapa)}
            />
            {formError && (
              <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                {formError}
              </p>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={save.isPending}
              className={`${clubeBtnPrimaryCls} w-full`}
            >
              {save.isPending ? "Salvando…" : "Concluir cadastro e ver meu link"}
            </button>
            {currentLink && isPronta && (
              <PageReadyPreview
                titulo="Sua página de despachante está pronta ✓"
                linkFinal={currentLink}
                previewUrl={readyLink ?? currentLink}
                copied={copiedReady}
                onCopy={() => void copyReadyLink()}
                abrirLabel="Abrir minha página"
              />
            )}
            {currentLink && !isPronta && (
              <div className="rounded-2xl border-2 border-[var(--brand-orange)] bg-[var(--surface)] p-4">
                <p>
                  <span className="inline-block rounded-full px-3 py-1 text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                    Status: em preparação
                  </span>
                </p>
                <p className="mt-2 text-sm font-bold">
                  Cadastro salvo — sua página ficará pronta em até 24 horas.
                </p>
                <p className="mt-1 break-all text-sm text-[var(--dim)]">{currentLink}</p>
                <button type="button" onClick={() => void copyLink()} className={`${clubeBtnSecondaryCls} mt-3 w-full`}>
                  {copied ? "Link copiado ✓" : "Copiar o link"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ClubeView() {
  const queryClient = useQueryClient();
  const [whatsapp, setWhatsapp] = useState("");
  const [formError, setFormError] = useState("");
  const [created, setCreated] = useState<{ token: string; whatsapp: string } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  // Painel da guia Clube de Tiro (pedido do responsável): abre enxuto,
  // só com o menu das 3 ferramentas — Termo de Curso, Competições e
  // Página de despachante. Tocar numa ferramenta abre só ela; as outras
  // ficam recolhidas no menu. Nenhuma ferramenta fica solta na tela.
  type ClubeTool = "termo" | "cha-fraldas" | "atleta-competicoes" | "competicoes" | "despachante" | "whatsapp";
  const [activeTool, setActiveTool] = useState<ClubeTool | null>(null);
  const termoOpen = activeTool === "termo";
  function toggleTool(tool: ClubeTool) {
    setActiveTool((cur) => (cur === tool ? null : tool));
  }
  const { copied, copy } = useCopyText();

  // Nome do clube FIXO, definido uma vez só pelo assinante dono da área:
  // fica gravado no servidor, entra em todos os termos e o cliente nunca
  // preenche clube (ele só informa nome e CPF). Junto do nome ficam o
  // CNPJ e o CR do clube, a logo do clube e a assinatura cadastrada do
  // instrutor/clube — tudo aparece no termo do cliente e no impresso.
  const [clubeFixo, setClubeFixo] = useState("");
  const [clubeCnpj, setClubeCnpj] = useState("");
  const [clubeCr, setClubeCr] = useState("");
  const [clubeLogoUrl, setClubeLogoUrl] = useState<string | null>(null);
  // (pedido do Felipe, 11/12/2026): os dados do clube (nome, CNPJ, CR,
  // logo e assinaturas) NÃO ficam abertos na tela do Termo de Curso —
  // ficam escondidos atrás do botão "Editar dados do clube", igual ao
  // termo de autorização do despachante. Visíveis ficam só o WhatsApp
  // do cliente e o botão de criar o termo. Fechado por padrão.
  const [mostrarDadosClube, setMostrarDadosClube] = useState(false);
  // Assinaturas do termo: até 5 de instrutores (cada uma com o nome
  // do instrutor) + 1 do clube (com rótulo). A 1ª da lista é a
  // assinatura que já existia (a única antiga); as demais ficam
  // recolhidas na lista compacta abaixo, com Remover. Nenhuma é
  // obrigatória — o termo sai com 0, 1 ou várias.
  type AssinaturaInstrutorCad = { id: number; nome: string; url: string };
  type AssinaturaClubeCad = { id: number; rotulo: string; url: string };
  const [instrutorSigUrl, setInstrutorSigUrl] = useState<string | null>(null);
  const [instrutorSigId, setInstrutorSigId] = useState<number | null>(null);
  const [instrutorSigNome, setInstrutorSigNome] = useState("");
  const [instrutoresExtras, setInstrutoresExtras] = useState<AssinaturaInstrutorCad[]>([]);
  const [assinaturaClube, setAssinaturaClube] = useState<AssinaturaClubeCad | null>(null);
  const [mostrarNovoInstrutor, setMostrarNovoInstrutor] = useState(false);
  const [novoInstrutorNome, setNovoInstrutorNome] = useState("");
  const novoInstrutorSigRef = useRef<SignaturePadHandle>(null);
  const [clubeSigRotulo, setClubeSigRotulo] = useState("Assinatura do clube");
  const [editandoClubeSig, setEditandoClubeSig] = useState(false);
  const clubeSigRef = useRef<SignaturePadHandle>(null);
  const [clubeMsg, setClubeMsg] = useState("");
  const [clubeError, setClubeError] = useState("");
  const [logoMsg, setLogoMsg] = useState("");
  const [logoError, setLogoError] = useState("");
  const [instrutorSigMsg, setInstrutorSigMsg] = useState("");
  const [instrutorSigError, setInstrutorSigError] = useState("");
  const clubeLoadedRef = useRef(false);
  const instrutorSignatureRef = useRef<SignaturePadHandle>(null);
  const clubeLogoInputRef = useRef<HTMLInputElement>(null);

  const fixedClub = useQuery({
    queryKey: ["fixed-club-name"],
    queryFn: () => api.getFixedClubName({}),
  });

  // Nome real do instrutor logado: primeiro o nome do perfil em
  // Configurações (é o que a tela promete para embaixo da assinatura
  // no termo), depois o nome da Minha página. O servidor já resolve
  // isso nas respostas; aqui é o fallback no aparelho, para o termo
  // em HTML e no PDF não mostrarem o genérico nem o nome do clube
  // mesmo com dados antigos em cache (12/12/2026).
  const myPageQuery = useQuery({
    queryKey: ["my-page"],
    queryFn: () => api.getMyPage({}),
  });
  const subQuery = useQuery({
    queryKey: ["my-subscription"],
    queryFn: () => api.getMySubscription(),
  });
  const nomeInstrutorPadrao =
    (subQuery.data?.nome || "").trim() || myPageQuery.data?.page?.nome?.trim() || "";

  // Aplica a lista de assinaturas que o servidor devolve (GET
  // /api/club/settings e as respostas de salvar/remover): a 1ª é a
  // assinatura principal do instrutor; o resto vai para a lista
  // compacta; o clube fica no bloco próprio.
  function aplicarAssinaturasDoServidor(res: {
    assinaturasInstrutores?: { id: number; nome: string; url: string }[];
    assinaturaClube?: { id: number; rotulo: string; url: string } | null;
    assinaturaInstrutorUrl?: string | null;
  }) {
    const lista = res.assinaturasInstrutores ?? [];
    const primeira = lista[0];
    setInstrutorSigUrl(primeira?.url ?? res.assinaturaInstrutorUrl ?? null);
    setInstrutorSigId(primeira?.id ?? null);
    setInstrutorSigNome(primeira?.nome ?? "");
    setInstrutoresExtras(lista.slice(1));
    setAssinaturaClube(res.assinaturaClube ?? null);
    setClubeSigRotulo(res.assinaturaClube?.rotulo ?? "Assinatura do clube");
  }

  useEffect(() => {
    if (!clubeLoadedRef.current && fixedClub.data) {
      clubeLoadedRef.current = true;
      setClubeFixo(fixedClub.data.clube ?? "");
      setClubeCnpj(fixedClub.data.cnpj ?? "");
      setClubeCr(fixedClub.data.cr ?? "");
      setClubeLogoUrl(fixedClub.data.logoUrl ?? null);
      aplicarAssinaturasDoServidor(fixedClub.data);
    }
  }, [fixedClub.data]);

  const saveClub = useMutation({
    mutationFn: async () => await api.saveFixedClubName({ clube: clubeFixo, cnpj: clubeCnpj, cr: clubeCr }),
    onSuccess: (res) => {
      setClubeMsg(`Dados do clube fixados: ${res.clube}${res.cnpj ? ` — CNPJ ${res.cnpj}` : ""}${res.cr ? ` — CR ${res.cr}` : ""}. Os termos novos (e os ainda aguardando preenchimento) já saem com eles — o cliente não preenche o clube.`);
      setClubeError("");
      queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
      queryClient.invalidateQueries({ queryKey: ["course-terms"] });
    },
    onError: (e) =>
      setClubeError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível salvar os dados do clube. Tente de novo.",
      ),
  });

  function handleSaveClub() {
    if (!clubeFixo.trim() || clubeFixo.trim().length < 2) {
      setClubeError("Informe o nome do clube de tiro para fixar no termo.");
      setClubeMsg("");
      return;
    }
    setClubeError("");
    setClubeMsg("");
    saveClub.mutate();
  }

  const uploadLogo = useMutation({
    mutationFn: async (file: File) => await api.uploadClubLogo(file),
    onSuccess: (res) => {
      if (res.ok) {
        setClubeLogoUrl(res.logoUrl ?? null);
        setLogoMsg("Logo do clube salva — ela já aparece no termo do cliente e no termo impresso.");
        setLogoError("");
        queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
      } else {
        setLogoError(res.message || "Não foi possível salvar a logo. Tente de novo.");
        setLogoMsg("");
      }
    },
    onError: (e) => {
      setLogoError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a logo. Tente de novo.");
      setLogoMsg("");
    },
  });

  const removeLogo = useMutation({
    mutationFn: async () => await api.removeClubLogo(),
    onSuccess: () => {
      setClubeLogoUrl(null);
      setLogoMsg("Logo do clube removida.");
      setLogoError("");
      queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
    },
  });

  const saveInstrutorSig = useMutation({
    mutationFn: async () => {
      const url = instrutorSignatureRef.current?.toDataURL() ?? "";
      const comma = url.indexOf(",");
      const b64 = comma >= 0 ? url.slice(comma + 1) : url;
      return await api.saveClubSignatureExtra({
        ...(instrutorSigId ? { id: instrutorSigId } : {}),
        kind: "instrutor",
        nome: instrutorSigNome.trim() || "Instrutor responsável",
        dataBase64: b64,
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        aplicarAssinaturasDoServidor(res);
        instrutorSignatureRef.current?.clear();
        setInstrutorSigMsg("Assinatura do instrutor salva — ela já aparece automaticamente no termo impresso, na linha do instrutor, junto da assinatura do aluno.");
        setInstrutorSigError("");
        queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
      } else {
        setInstrutorSigError(res.message || "Não foi possível salvar a assinatura. Tente de novo.");
        setInstrutorSigMsg("");
      }
    },
    onError: (e) => {
      setInstrutorSigError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a assinatura. Tente de novo.");
      setInstrutorSigMsg("");
    },
  });

  const removeInstrutorSig = useMutation({
    mutationFn: async () =>
      instrutorSigId
        ? await api.removeClubSignatureById(instrutorSigId)
        : await api.removeClubSignature(),
    onSuccess: (res) => {
      if (res && res.assinaturasInstrutores !== undefined) aplicarAssinaturasDoServidor(res);
      else {
        setInstrutorSigUrl(null);
        setInstrutorSigId(null);
        setInstrutorSigNome("");
      }
      setInstrutorSigMsg("Assinatura do instrutor removida — os termos voltam a sair só com a linha em branco para assinar no papel.");
      setInstrutorSigError("");
      queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
    },
  });

  // Mais uma assinatura de instrutor (até 5 no total): o botãozinho
  // "+ Adicionar mais uma assinatura de instrutor" abre só uma caixinha
  // com nome + SignaturePad; depois de salva, ela fica recolhida na
  // lista compacta, com Remover.
  const saveExtraInstrutorSig = useMutation({
    mutationFn: async () => {
      const url = novoInstrutorSigRef.current?.toDataURL() ?? "";
      const comma = url.indexOf(",");
      const b64 = comma >= 0 ? url.slice(comma + 1) : url;
      return await api.saveClubSignatureExtra({
        kind: "instrutor",
        nome: novoInstrutorNome.trim() || "Instrutor responsável",
        dataBase64: b64,
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        aplicarAssinaturasDoServidor(res);
        novoInstrutorSigRef.current?.clear();
        setNovoInstrutorNome("");
        setMostrarNovoInstrutor(false);
        setInstrutorSigMsg("Mais uma assinatura de instrutor salva — ela já aparece no termo impresso, com o nome do instrutor embaixo.");
        setInstrutorSigError("");
        queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
      } else {
        setInstrutorSigError(res.message || "Não foi possível salvar a assinatura. Tente de novo.");
        setInstrutorSigMsg("");
      }
    },
    onError: (e) => {
      setInstrutorSigError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a assinatura. Tente de novo.");
      setInstrutorSigMsg("");
    },
  });

  const removeExtraInstrutorSig = useMutation({
    mutationFn: async (id: number) => await api.removeClubSignatureById(id),
    onSuccess: (res) => {
      if (res.ok) aplicarAssinaturasDoServidor(res);
      setInstrutorSigMsg("Assinatura de instrutor removida.");
      setInstrutorSigError("");
      queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
    },
  });

  function handleSaveExtraInstrutorSig() {
    if (!novoInstrutorSigRef.current || novoInstrutorSigRef.current.isEmpty()) {
      setInstrutorSigError("Assine na caixa para salvar a assinatura do instrutor.");
      setInstrutorSigMsg("");
      return;
    }
    setInstrutorSigError("");
    setInstrutorSigMsg("");
    saveExtraInstrutorSig.mutate();
  }

  // Assinatura do clube (1 só, com rótulo): fica embaixo no termo,
  // na grade de assinaturas, com o rótulo embaixo da assinatura.
  const saveClubeSig = useMutation({
    mutationFn: async () => {
      const url = clubeSigRef.current?.toDataURL() ?? "";
      const comma = url.indexOf(",");
      const b64 = comma >= 0 ? url.slice(comma + 1) : url;
      return await api.saveClubSignatureExtra({
        ...(assinaturaClube ? { id: assinaturaClube.id } : {}),
        kind: "clube",
        rotulo: clubeSigRotulo.trim() || "Assinatura do clube",
        dataBase64: b64,
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        aplicarAssinaturasDoServidor(res);
        clubeSigRef.current?.clear();
        setEditandoClubeSig(false);
        setInstrutorSigMsg("Assinatura do clube salva — ela já aparece no termo impresso, embaixo, com o rótulo.");
        setInstrutorSigError("");
        queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
      } else {
        setInstrutorSigError(res.message || "Não foi possível salvar a assinatura do clube. Tente de novo.");
        setInstrutorSigMsg("");
      }
    },
    onError: (e) => {
      setInstrutorSigError(e instanceof Error && e.message ? e.message : "Não foi possível salvar a assinatura do clube. Tente de novo.");
      setInstrutorSigMsg("");
    },
  });

  const removeClubeSig = useMutation({
    mutationFn: async () =>
      assinaturaClube ? await api.removeClubSignatureById(assinaturaClube.id) : Promise.resolve({ ok: true }),
    onSuccess: (res) => {
      if (res && (res as any).assinaturasInstrutores !== undefined) aplicarAssinaturasDoServidor(res as any);
      else setAssinaturaClube(null);
      setInstrutorSigMsg("Assinatura do clube removida.");
      setInstrutorSigError("");
      queryClient.invalidateQueries({ queryKey: ["fixed-club-name"] });
    },
  });

  function handleSaveClubeSig() {
    if (!clubeSigRef.current || clubeSigRef.current.isEmpty()) {
      setInstrutorSigError("Assine na caixa para salvar a assinatura do clube.");
      setInstrutorSigMsg("");
      return;
    }
    setInstrutorSigError("");
    setInstrutorSigMsg("");
    saveClubeSig.mutate();
  }

  function handleSaveInstrutorSig() {
    if (!instrutorSignatureRef.current || instrutorSignatureRef.current.isEmpty()) {
      setInstrutorSigError("Assine na caixa para salvar a assinatura do instrutor.");
      setInstrutorSigMsg("");
      return;
    }
    setInstrutorSigError("");
    setInstrutorSigMsg("");
    saveInstrutorSig.mutate();
  }

  const list = useQuery({
    queryKey: ["course-terms"],
    queryFn: () => api.listCourseTerms({}),
    refetchInterval: 5000,
  });

  const detail = useQuery({
    queryKey: ["course-term-detail", selectedId],
    queryFn: () => api.getCourseTermDetail({ id: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });

  const create = useMutation({
    mutationFn: async () => await api.createCourseTerm({ whatsapp }),
    onSuccess: (res) => {
      setCreated({ token: res.token, whatsapp: res.whatsapp });
      setWhatsapp("");
      queryClient.invalidateQueries({ queryKey: ["course-terms"] });
    },
    onError: (e) =>
      setFormError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível criar o termo. Tente de novo.",
      ),
  });

  const expire = useMutation({
    mutationFn: async (id: number) => await api.expireCourseTerm({ id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["course-terms"] });
    },
  });

  function handleCreate() {
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 10) {
      setFormError("Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777.");
      return;
    }
    setFormError("");
    setCreated(null);
    create.mutate();
  }

  const createdLink = created ? termoLinkPara(created.token) : "";
  // (pedido do Felipe, 10/12/2026 às 12:36, ampliado): a mensagem é
  // enviada pela secretaria do clube ao cliente, então ela se apresenta
  // com o nome do clube fixado — "Aqui é da secretaria do [clube]" —
  // e não como mensagem genérica. Sem clube fixado, mantém o texto
  // antigo, para a frase nunca sair quebrada.
  const nomeClubeMsg = clubeFixo.trim();
  const createdWaText = created
    ? `Olá! ${nomeClubeMsg ? `Aqui é da secretaria do ${nomeClubeMsg} — ` : ""}Para participar do Curso de Fundamentos Práticos de Tiro, preencha o seu termo neste link (ele é único, só seu, e vale por 72 horas): ${createdLink}\n\nPreencha os seus dados, anexe uma foto do seu documento, assine com o dedo na tela e toque em enviar. O termo preenchido volta para a secretaria do clube, já com a sua assinatura — o clube só imprime. 🎯`
    : "";

  const detailDados = detail.data?.found
    ? parseTermoDados(detail.data.dados)
    : null;

  // Itens do menu do painel do clube: só ícone e título de cada
  // ferramenta (pedido do Felipe, 11/12/2026: sem texto explicativo
  // nos cartões, para um visual limpo). Exceção, pedido do Felipe
  // em 11/12/2026: só o Termo de Curso traz uma explicação curta.
  const clubeMenuItems: {
    id: ClubeTool;
    titulo: string;
    descricao?: string;
    Icon:
      | LucideIcon
      | ComponentType<{
          className?: string;
          strokeWidth?: number;
          "aria-hidden"?: boolean | "true" | "false";
        }>;
  }[] = [
    {
      id: "termo",
      titulo: "Termo de Curso de Fundamentos Práticos",
      descricao: "O cliente preenche o formulário que vai pro WhatsApp dele e você só baixa e imprime.",
      Icon: FileText,
    },
    {
      id: "cha-fraldas",
      titulo: "Prova Interna Chá de Fraldas",
      descricao: "Nome, tempo e pontuação — ranking automático.",
      Icon: Trophy,
    },
    {
      id: "atleta-competicoes",
      titulo: "Competições e aplicativo do atleta",
      descricao: "Cadastre provas, publique para os atletas e lance resultados.",
      Icon: Trophy,
    },
    {
      id: "competicoes",
      titulo: "Campanha mensal — acervo de competições",
      Icon: Trophy,
    },
    {
      id: "despachante",
      titulo: "Criar minha página de despachante",
      Icon: ClipboardList,
    },
    {
      id: "whatsapp",
      titulo: "Gerenciador Tiro Fácil WhatsApp — em breve",
      descricao: "Em preparação. Ainda não está liberado para uso.",
      // Logo personalizada da Tiro Fácil (pedido do Felipe, 11/12/2026):
      // balão de conversa do WhatsApp com o alvo da marca dentro, no
      // lugar do ícone genérico de mensagens.
      Icon: TiroFacilWhatsAppIcon,
    },
  ];

  // Nome do clube cadastrado (club_settings, via GET /api/club/settings):
  // o painel da guia se chama "Painel [nome do clube cadastrado]" —
  // ex.: "Painel Clube de Tiro Evolution". Sem clube cadastrado, cai
  // para "Painel de Tiro".
  const nomeClubePainel =
    (fixedClub.data?.clube ?? clubeFixo).trim() || "Clube de Tiro";

  return (
    <div className="px-4 pb-6 pt-5 sm:px-5">
      <span aria-hidden="true" className="mb-3 block h-1.5 w-12 rounded-full bg-gradient-to-r from-[var(--brand-orange)] to-[var(--gold)]" />
      <h2 className="font-[family-name:var(--font-display)] text-[22px] font-extrabold leading-tight">
        Clube de Tiro
      </h2>
      {/* Painel de Tiro no estilo da guia Despachantes (pedido do Felipe,
          11/12/2026, com foto): um cartão maior (claro) contendo os 4
          cartões menores dentro dele. O cartão maior é o "Painel [nome do
          clube cadastrado]" e não abre ferramenta nenhuma sozinho; quem
          abre é cada cartão menor ao tocar. Os cartões menores mantêm o
          layout de cores do Clube — azul-marinho cheio, círculo laranja
          em cima, título branco centralizado — e o tamanho reduzido da
          última entrega. Em 11/12/2026 o Felipe pediu os cartões ainda
          mais finos e compactos (altura ~56px, círculo 32px). */}
      <section className={`${cursoCardCls} mt-6`} aria-label="Painel de Tiro — menu de ferramentas">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <Building2 aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
              Painel {nomeClubePainel}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
              Escolha uma ferramenta abaixo — só ela abre; as outras ficam
              aqui no menu
            </span>
          </span>
        </div>
        <div className="mt-3 flex flex-col gap-2" role="group" aria-label="Ferramentas do clube">
          {clubeMenuItems.map((item) => {
            const active = activeTool === item.id;
            const ItemIcon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-expanded={active}
                aria-label={item.titulo}
                disabled={item.id === "whatsapp"}
                onClick={() => toggleTool(item.id)}
                className={`flex min-h-[56px] w-full flex-col items-center justify-center gap-1 rounded-[14px] px-3 py-2 text-center text-white shadow-[0_1px_2px_rgba(11,34,57,0.2),0_18px_38px_-20px_rgba(11,34,57,0.6)] transition-colors ${
                  item.id === "whatsapp"
                    ? "cursor-not-allowed bg-[#0b2239] opacity-40"
                    : active
                      ? "bg-[#123252] ring-2 ring-[var(--brand-orange)]"
                      : "bg-[#0b2239] hover:bg-[#123252]"
                }`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-orange)] text-[#0b2239]">
                  <ItemIcon aria-hidden="true" className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <span className="font-[family-name:var(--font-display)] text-[13px] font-extrabold leading-snug">
                  {item.titulo}
                </span>
                {item.descricao && (
                  <span className="text-[11px] font-medium leading-snug text-white/75">
                    {item.descricao}
                  </span>
                )}
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3.5 w-3.5 shrink-0 text-white/70 transition-transform ${active ? "rotate-180" : ""}`}
                />
              </button>
            );
          })}
        </div>
        {activeTool === null && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
            Nenhuma ferramenta aberta — toque em uma acima para usar.
          </p>
        )}
      </section>

      {activeTool !== null && (
        <button
          type="button"
          onClick={() => setActiveTool(null)}
          className={`${clubeBtnSecondaryCls} mt-5 w-full`}
        >
          ← Voltar ao Painel de Tiro
        </button>
      )}

      {activeTool === "termo" && (
      <section className={`${cursoCardCls} mt-6`} aria-label="Termo de Curso de Fundamentos Práticos">
        <button
          type="button"
          aria-expanded={termoOpen}
          aria-label="Termo de Curso de Fundamentos Práticos"
          onClick={() => toggleTool("termo")}
          className="flex w-full items-center gap-3 text-left"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
            <FileText aria-hidden="true" className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
              Termo de Curso de Fundamentos Práticos
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${termoOpen ? "rotate-180" : ""}`}
          />
        </button>
        {termoOpen && (
        <div className="mt-4">
        <button
          type="button"
          aria-expanded={mostrarDadosClube}
          onClick={() => setMostrarDadosClube(!mostrarDadosClube)}
          className={`${clubeBtnSecondaryCls} mt-4 w-full`}
        >
          {mostrarDadosClube ? "− Fechar dados do clube" : "Editar dados do clube"}
        </button>
        {fixedClub.data && !fixedClub.data.clube && !mostrarDadosClube && (
          <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
            Nenhum clube fixado ainda — toque em “Editar dados do clube” para cadastrar o nome, o CNPJ, o CR, a logo e as assinaturas que saem em todos os termos.
          </p>
        )}
        {mostrarDadosClube && (
        <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-4">
          <label htmlFor="termo-clube-fixo" className="text-sm font-bold">
            Nome do clube de tiro (fixo no termo)
          </label>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Você define uma vez só e ele fica fixo em todos os termos — o
            cliente não preenche o clube, só o nome completo e o CPF. Pode
            editar aqui quando precisar: termos novos e os ainda aguardando
            preenchimento passam a sair com os dados novos.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <input
              id="termo-clube-fixo"
              {...FIELDS.saveFixedClubName.clube}
              value={clubeFixo}
              onChange={(e) => setClubeFixo(e.target.value)}
              placeholder="Ex.: Clube de Tiro 7.62"
              className={cursoInputCls}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <label htmlFor="termo-clube-cnpj" className="text-sm font-medium">
                  CNPJ do clube
                </label>
                <input
                  id="termo-clube-cnpj"
                  {...FIELDS.saveFixedClubName.cnpj}
                  value={clubeCnpj}
                  onChange={(e) => setClubeCnpj(e.target.value)}
                  placeholder="Ex.: 12.345.678/0001-90"
                  inputMode="numeric"
                  className={`${cursoInputCls} mt-1`}
                />
              </div>
              <div className="flex-1">
                <label htmlFor="termo-clube-cr" className="text-sm font-medium">
                  CR do clube
                </label>
                <input
                  id="termo-clube-cr"
                  {...FIELDS.saveFixedClubName.cr}
                  value={clubeCr}
                  onChange={(e) => setClubeCr(e.target.value)}
                  placeholder="Ex.: CR 123456 — PF"
                  className={`${cursoInputCls} mt-1`}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleSaveClub}
              disabled={saveClub.isPending}
              className={clubeBtnPrimaryCls}
            >
              {saveClub.isPending ? "Salvando…" : "Fixar dados do clube"}
            </button>
          </div>
          {fixedClub.data && !fixedClub.data.clube && (
            <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
              Nenhum clube fixado ainda — fixe o nome acima para o termo já
              sair com o seu clube.
            </p>
          )}
          {clubeMsg && (
            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {clubeMsg}
            </p>
          )}
          {clubeError && (
            <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
              {clubeError}
            </p>
          )}
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <p className="text-sm font-bold">Logo do clube</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              A logo aparece no termo do cliente e no topo do termo impresso,
              ao lado da logo da Tiro Fácil.
            </p>
            {clubeLogoUrl ? (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={clubeLogoUrl}
                  alt="Logo do clube cadastrada"
                  className="h-16 w-auto max-w-[160px] rounded-lg border border-[var(--border)] bg-white object-contain p-1"
                />
                <button
                  type="button"
                  onClick={() => removeLogo.mutate()}
                  disabled={removeLogo.isPending}
                  className={clubeBtnSecondarySmCls}
                >
                  Remover a logo
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <label
                  htmlFor="termo-clube-logo"
                  className="block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
                >
                  {uploadLogo.isPending ? "Enviando a logo…" : "Tocar para enviar a logo do clube (JPG, PNG ou WebP, até 2 MB)"}
                </label>
                <input
                  ref={clubeLogoInputRef}
                  id="termo-clube-logo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Enviar a logo do clube"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadLogo.mutate(f);
                    e.target.value = "";
                  }}
                />
              </div>
            )}
            {logoMsg && (
              <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {logoMsg}
              </p>
            )}
            {logoError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {logoError}
              </p>
            )}
          </div>
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <p className="text-sm font-bold">Assinaturas do termo — instrutores e clube</p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Assine uma vez só na caixa abaixo, com o dedo ou o mouse. A
              assinatura fica cadastrada e aparece automaticamente em todos
              os termos impressos, na linha do instrutor — junto da
              assinatura do aluno, o termo já sai completo para imprimir.
              Dá para cadastrar até 5 instrutores (cada um com o nome
              embaixo da assinatura) e 1 assinatura do clube. Nenhuma é
              obrigatória: sem elas, o termo sai com a linha em branco
              para assinar no papel.
            </p>
            <div className="mt-3">
              <label htmlFor="termo-instrutor-nome" className="text-sm font-medium">
                Nome do instrutor (aparece no termo, embaixo da assinatura)
              </label>
              <input
                id="termo-instrutor-nome"
                value={instrutorSigNome}
                onChange={(e) => setInstrutorSigNome(e.target.value)}
                placeholder="Ex.: Felipe Cruz"
                maxLength={80}
                className={`${cursoInputCls} mt-1`}
              />
            </div>
            {instrutorSigUrl ? (
              <div className="mt-3">
                <img
                  src={instrutorSigUrl}
                  alt="Assinatura cadastrada do instrutor"
                  className="h-16 w-auto max-w-full rounded-lg border border-[var(--border)] bg-white object-contain"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => removeInstrutorSig.mutate()}
                    disabled={removeInstrutorSig.isPending}
                    className={clubeBtnSecondarySmCls}
                  >
                    Remover a assinatura
                  </button>
                </div>
                <p className="mt-2 text-xs text-[var(--dim)]">
                  Para trocar, assine de novo na caixa abaixo e toque em
                  salvar — a nova assinatura substitui esta em todos os termos.
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-amber-700 dark:text-amber-300">
                Nenhuma assinatura de instrutor cadastrada ainda — sem ela, o termo
                impresso sai com a linha do instrutor em branco para assinar
                no papel.
              </p>
            )}
            <div className="mt-3">
              <SignaturePad ref={instrutorSignatureRef} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => instrutorSignatureRef.current?.clear()}
                className={`${clubeBtnSecondarySmCls} shrink-0`}
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={handleSaveInstrutorSig}
                disabled={saveInstrutorSig.isPending}
                className={clubeBtnPrimarySmCls}
              >
                {saveInstrutorSig.isPending ? "Salvando…" : "Salvar assinatura do instrutor"}
              </button>
            </div>
            {instrutoresExtras.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-2">
                {instrutoresExtras.map((extra) => (
                  <li key={extra.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                    <img
                      src={extra.url}
                      alt={`Assinatura cadastrada de ${extra.nome}`}
                      className="h-10 w-auto max-w-[120px] rounded bg-white object-contain"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{extra.nome}</span>
                    <button
                      type="button"
                      onClick={() => removeExtraInstrutorSig.mutate(extra.id)}
                      disabled={removeExtraInstrutorSig.isPending}
                      className={clubeBtnSecondarySmCls}
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {1 + instrutoresExtras.length < 5 && !mostrarNovoInstrutor ? (
              <button
                type="button"
                onClick={() => setMostrarNovoInstrutor(true)}
                className={`${clubeBtnSecondarySmCls} mt-3`}
              >
                + Adicionar mais uma assinatura de instrutor
              </button>
            ) : null}
            {mostrarNovoInstrutor ? (
              <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                <label htmlFor="termo-novo-instrutor-nome" className="text-sm font-medium">
                  Nome do instrutor
                </label>
                <input
                  id="termo-novo-instrutor-nome"
                  value={novoInstrutorNome}
                  onChange={(e) => setNovoInstrutorNome(e.target.value)}
                  placeholder="Ex.: Ana Souza"
                  maxLength={80}
                  className={`${cursoInputCls} mt-1`}
                />
                <div className="mt-3">
                  <SignaturePad ref={novoInstrutorSigRef} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => novoInstrutorSigRef.current?.clear()}
                    className={`${clubeBtnSecondarySmCls} shrink-0`}
                  >
                    Limpar
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarNovoInstrutor(false);
                        setNovoInstrutorNome("");
                        setInstrutorSigError("");
                      }}
                      className={clubeBtnSecondarySmCls}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveExtraInstrutorSig}
                      disabled={saveExtraInstrutorSig.isPending}
                      className={clubeBtnPrimarySmCls}
                    >
                      {saveExtraInstrutorSig.isPending ? "Salvando…" : "Salvar esta assinatura"}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
            {1 + instrutoresExtras.length >= 5 ? (
              <p className="mt-2 text-xs text-[var(--dim)]">
                5 assinaturas de instrutores cadastradas (o máximo) — remova uma para adicionar outra.
              </p>
            ) : null}
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <p className="text-sm font-bold">Assinatura do clube</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                A assinatura do clube sai embaixo no termo, com o rótulo
                embaixo dela. Assine na caixa com o dedo ou o mouse.
              </p>
              <div className="mt-3">
                <label htmlFor="termo-clube-rotulo" className="text-sm font-medium">
                  Rótulo (aparece embaixo da assinatura do clube)
                </label>
                <input
                  id="termo-clube-rotulo"
                  value={clubeSigRotulo}
                  onChange={(e) => setClubeSigRotulo(e.target.value)}
                  placeholder="Ex.: Assinatura do clube"
                  maxLength={80}
                  className={`${cursoInputCls} mt-1`}
                />
              </div>
              {assinaturaClube && !editandoClubeSig ? (
                <div className="mt-3">
                  <img
                    src={assinaturaClube.url}
                    alt="Assinatura cadastrada do clube"
                    className="h-16 w-auto max-w-full rounded-lg border border-[var(--border)] bg-white object-contain"
                  />
                  <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Assinatura do clube cadastrada ✓ — {assinaturaClube.rotulo}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditandoClubeSig(true)}
                      className={clubeBtnSecondarySmCls}
                    >
                      Trocar assinatura do clube
                    </button>
                    <button
                      type="button"
                      onClick={() => removeClubeSig.mutate()}
                      disabled={removeClubeSig.isPending}
                      className={clubeBtnSecondarySmCls}
                    >
                      Remover
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <SignaturePad ref={clubeSigRef} />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => clubeSigRef.current?.clear()}
                      className={`${clubeBtnSecondarySmCls} shrink-0`}
                    >
                      Limpar
                    </button>
                    <div className="flex gap-2">
                      {editandoClubeSig ? (
                        <button
                          type="button"
                          onClick={() => setEditandoClubeSig(false)}
                          className={clubeBtnSecondarySmCls}
                        >
                          Manter a atual
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={handleSaveClubeSig}
                        disabled={saveClubeSig.isPending}
                        className={clubeBtnPrimarySmCls}
                      >
                        {saveClubeSig.isPending ? "Salvando…" : "Salvar assinatura do clube"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            {instrutorSigMsg && (
              <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                {instrutorSigMsg}
              </p>
            )}
            {instrutorSigError && (
              <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                {instrutorSigError}
              </p>
            )}
          </div>
        </div>
        )}
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <label htmlFor="termo-whatsapp" className="text-sm font-medium">
              WhatsApp do cliente (com DDD)
            </label>
            <input
              id="termo-whatsapp"
              {...FIELDS.createCourseTerm.whatsapp}
              type="tel"
              inputMode="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Ex.: 22 98888-7777"
              className={cursoInputCls}
            />
          </div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <button
            type="button"
            onClick={handleCreate}
            disabled={create.isPending}
            className={`${clubeBtnPrimaryCls} w-full`}
          >
            {create.isPending ? "Criando o termo…" : "Criar termo do curso"}
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className={`${clubeBtnSecondaryCls} w-full`}
          >
            <Eye aria-hidden="true" className="h-5 w-5" />
            Ver como o cliente vê
          </button>
        </div>

        {created && (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
              Termo criado para o WhatsApp {created.whatsapp}. Agora envie o
              link único ao cliente:
            </p>
            <p className="mt-2 break-all rounded-lg bg-white/70 px-3 py-2 text-xs text-emerald-900 dark:bg-black/20 dark:text-emerald-100">
              {createdLink}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <a
                href={waMeLink(created.whatsapp, createdWaText)}
                target="_blank"
                rel="noreferrer"
                className={`${clubeBtnWhatsCls} flex-1`}
              >
                Enviar termo pelo WhatsApp
              </a>
              <button
                type="button"
                onClick={() => void copy("termo-link", createdLink)}
                className={`${clubeBtnSecondaryCls} flex-1`}
              >
                {copied === "termo-link" ? "Link copiado ✓" : "Copiar o link"}
              </button>
            </div>
            <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
              O link é de uso único: depois que o cliente enviar o termo, ele
              expira e não abre mais.
            </p>
          </div>
        )}

        <div className="mt-6 border-t border-[var(--border)] pt-4">
        <h4 className="font-[family-name:var(--font-display)] text-base font-extrabold">
          Painel de termos
        </h4>
        {list.isLoading && (
          <p className="mt-3 text-sm text-[var(--dim)]">Carregando os termos…</p>
        )}
        {list.data?.terms && list.data.terms.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Nenhum termo criado ainda. Crie o primeiro termo acima com o
            WhatsApp do cliente.
          </p>
        )}
        <ul className="mt-3 flex flex-col gap-2">
          {(list.data?.terms ?? []).map((t: any) => {
            const badge =
              t.status === "preenchido"
                ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100"
                : t.status === "pendente"
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100"
                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
            const isSelected = selectedId === t.id;
            return (
              <li
                key={t.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {t.nomeCliente || `Cliente ${t.whatsapp}`}
                    </p>
                    <p className="text-xs text-[var(--dim)]">
                      WhatsApp {t.whatsapp} • criado em {fmtDateTimeBR(t.createdAt)}
                      {t.status === "pendente" &&
                        ` • link vale até ${fmtDateTimeBR(t.expiresAt)}`}
                      {t.status === "preenchido" &&
                        t.submittedAt &&
                        ` • enviado em ${fmtDateTimeBR(t.submittedAt)}`}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge}`}>
                    {TERMO_STATUS_LABEL[t.status] ?? t.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {t.status === "preenchido" && (
                    <button
                      type="button"
                      onClick={() => setSelectedId(isSelected ? null : t.id)}
                      aria-expanded={isSelected}
                      className={clubeBtnPrimarySmCls}
                    >
                      {isSelected ? "Fechar o termo" : "Ver termo e imprimir"}
                    </button>
                  )}
                  {t.status === "pendente" && (
                    <button
                      type="button"
                      onClick={() => expire.mutate(t.id)}
                      disabled={expire.isPending}
                      className={clubeBtnSecondarySmCls}
                    >
                      Encerrar link
                    </button>
                  )}
                </div>
                {isSelected && t.status === "preenchido" && (
                  <div className="mt-3 border-t border-[var(--border)] pt-3">
                    {detail.isLoading && (
                      <p className="text-sm text-[var(--dim)]">Carregando o termo…</p>
                    )}
                    {detail.data?.found && detailDados && (
                      <div className="flex flex-col gap-3">
                        <TermDocument
                          dados={detailDados}
                          whatsapp={detail.data.whatsapp}
                          submittedAt={detail.data.submittedAt}
                          assinaturaUrl={detail.data.assinaturaUrl}
                          clubeLogoUrl={detail.data.clubeLogoUrl}
                          clubeCnpj={detail.data.clubeCnpj}
                          clubeCr={detail.data.clubeCr}
                          assinaturaInstrutorUrl={detail.data.assinaturaInstrutorUrl}
                          assinaturasInstrutores={detail.data.assinaturasInstrutores}
                          assinaturaClube={detail.data.assinaturaClube}
                          nomeInstrutor={nomeInstrutorPadrao}
                          anexo={
                            <TermoDocumentoAnexo
                              documentoUrl={detail.data.documentoUrl}
                              documentoTipo={detail.data.documentoTipo}
                              documentoNome={detail.data.documentoNome}
                            />
                          }
                        />
                        {detail.data.documentoUrl &&
                          (detail.data.documentoTipo === "application/pdf" ? (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento com foto anexado ({detail.data.documentoNome})
                              </p>
                              <PdfViewer
                                src={detail.data.documentoUrl}
                                ariaLabel="Documento com foto anexado pelo aluno"
                                labels={{
                                  loading: "Carregando o documento…",
                                  loadError: "Não foi possível carregar o documento.",
                                  pageError: "Não foi possível mostrar esta página do documento.",
                                  previousPage: "Página anterior",
                                  nextPage: "Próxima página",
                                  pageIndicator: (p: number, total: number) => `Página ${p} de ${total}`,
                                  navigationAriaLabel: "Páginas do documento",
                                  pageAriaLabel: (p: number, total: number) => `Página ${p} de ${total} do documento`,
                                }}
                              />
                            </div>
                          ) : (
                            <div>
                              <p className="mb-1 text-sm font-semibold">
                                Documento com foto anexado ({detail.data.documentoNome})
                              </p>
                              <img
                                src={detail.data.documentoUrl}
                                alt="Documento com foto anexado pelo aluno"
                                className="max-h-96 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
                              />
                            </div>
                          ))}
                        <button
                          type="button"
                          onClick={() => imprimirDocumento("print-termo")}
                          className={`${clubeBtnPrimaryCls} w-full`}
                        >
                          <Printer aria-hidden="true" className="h-5 w-5" />
                          Imprimir / salvar o termo em PDF
                        </button>
                        <BaixarPdfTermoButton
                          termo={{
                            nome: detailDados.nome,
                            cpf: detailDados.cpf,
                            whatsapp: detail.data.whatsapp,
                            clube: detailDados.clube || detail.data.clubeNome || "",
                            clubeCnpj: detail.data.clubeCnpj || "",
                            clubeCr: detail.data.clubeCr || "",
                            submittedAt: detail.data.submittedAt,
                            clausulas: TERMO_CLAUSULAS,
                            assinaturaAlunoUrl: detail.data.assinaturaUrl,
                            assinaturaInstrutorUrl: detail.data.assinaturaInstrutorUrl,
                            assinaturasInstrutores: detail.data.assinaturasInstrutores,
                            assinaturaClube: detail.data.assinaturaClube,
                            nomeInstrutor: nomeInstrutorPadrao,
                            clubeLogoUrl: detail.data.clubeLogoUrl,
                            tiroFacilLogoUrl,
                          }}
                          documentoUrl={detail.data.documentoUrl}
                          documentoTipo={detail.data.documentoTipo}
                          documentoNome={detail.data.documentoNome}
                          btnSecondaryCls={clubeBtnSecondaryCls}
                        />
                        <p className="text-xs text-[var(--dim)]">
                          No iPhone, prefira “Baixar PDF do termo +
                          documento”: o arquivo já vem pronto para
                          imprimir, com o termo e o documento reduzido na
                          mesma folha (1 página). O botão Imprimir também sai só o
                          termo
                          {detail.data.assinaturaInstrutorUrl || detail.data.assinaturaClube
                            ? " — ele já sai com a assinatura do aluno feita na tela do celular e com as assinaturas cadastradas (instrutores e clube), pronto para arquivar, sem assinar de novo no papel."
                            : " — ele já sai com a assinatura do aluno feita na tela do celular; só falta a assinatura do instrutor no papel — cadastre as assinaturas no bloco do clube acima para o termo já sair assinado."}{" "}
                          Confira o documento anexado.
                        </p>
                        <IcpTermoSign
                          termId={t.id}
                          termo={{
                            nome: detailDados.nome,
                            cpf: detailDados.cpf,
                            whatsapp: detail.data.whatsapp,
                            clube: detailDados.clube || detail.data.clubeNome || "",
                            clubeCnpj: detail.data.clubeCnpj || "",
                            clubeCr: detail.data.clubeCr || "",
                            submittedAt: detail.data.submittedAt,
                            clausulas: TERMO_CLAUSULAS,
                            assinaturaAlunoUrl: detail.data.assinaturaUrl,
                            assinaturaInstrutorUrl: detail.data.assinaturaInstrutorUrl,
                            assinaturasInstrutores: detail.data.assinaturasInstrutores,
                            assinaturaClube: detail.data.assinaturaClube,
                            nomeInstrutor: nomeInstrutorPadrao,
                            clubeLogoUrl: detail.data.clubeLogoUrl,
                            tiroFacilLogoUrl,
                          }}
                          pdfAssinadoIcpUrl={detail.data.pdfAssinadoIcpUrl}
                          pdfAssinadoIcpNome={detail.data.pdfAssinadoIcpNome}
                          pdfAssinadoIcpEm={detail.data.pdfAssinadoIcpEm}
                          onUploadSignedPdf={(file, signerName) =>
                            api.uploadTermoPdfAssinadoIcp(t.id, file, signerName)
                          }
                          onSigned={() => {
                            void detail.refetch();
                            void list.refetch();
                          }}
                          btnPrimarySmCls={clubeBtnPrimarySmCls}
                          btnSecondarySmCls={clubeBtnSecondarySmCls}
                        />
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </div>
        </div>
        )}
      </section>)}

      <div hidden={activeTool !== "cha-fraldas"}>
        <ChaFraldasView
          open={activeTool === "cha-fraldas"}
          onToggle={() => toggleTool("cha-fraldas")}
        />
      </div>

      <div hidden={activeTool !== "atleta-competicoes"}>
        <ClubeCompeticoesView
          open={activeTool === "atleta-competicoes"}
          onToggle={() => toggleTool("atleta-competicoes")}
        />
      </div>

      <div hidden={activeTool !== "competicoes"}>
        <CompeticoesSection
          clubeNome={fixedClub.data?.clube ?? clubeFixo}
          open={activeTool === "competicoes"}
          onToggle={() => toggleTool("competicoes")}
        />
      </div>

      <div hidden={activeTool !== "despachante"}>
        <DispatcherPageSection
          open={activeTool === "despachante"}
          onToggle={() => toggleTool("despachante")}
        />
      </div>

      <div hidden={activeTool !== "whatsapp"}>
        <WhatsAppManagerView
          open={activeTool === "whatsapp"}
          onToggle={() => toggleTool("whatsapp")}
        />
      </div>

      {showPreview && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg)]"
          role="dialog"
          aria-modal="true"
          aria-label="Prévia do formulário do cliente"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 shadow-sm">
            <p className="min-w-0 text-sm font-bold">
              Prévia — como o cliente vê o formulário
            </p>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className={`${clubeBtnPrimarySmCls} shrink-0`}
            >
              <X aria-hidden="true" className="h-4 w-4" />
              Fechar prévia
            </button>
          </div>
          <PublicTermView token="" preview previewClubeInfo={{ clube: fixedClub.data?.clube ?? clubeFixo, cnpj: fixedClub.data?.cnpj ?? clubeCnpj, cr: fixedClub.data?.cr ?? clubeCr, logoUrl: fixedClub.data?.logoUrl ?? clubeLogoUrl }} />
        </div>
      )}
    </div>
  );
}

// Página pública do termo: aberta pelo cliente a partir do link único
// (?termo=<token>), sem login. Mostra o formulário só enquanto o link
// está válido e ainda não foi usado.
function PublicTermView({ token, preview = false, previewClubeInfo }: { token: string; preview?: boolean; previewClubeInfo?: { clube: string; cnpj: string; cr: string; logoUrl: string | null } }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    nome: "", cpf: "",
  });
  const [aceite, setAceite] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const signatureRef = useRef<SignaturePadHandle>(null);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");

  const status = useQuery({
    queryKey: ["course-term-token", token],
    queryFn: () => api.getCourseTermByToken({ token }),
    enabled: !preview,
  });

  const submit = useMutation({
    mutationFn: async (f: File) => {
      // Foto do documento grande (3–12 MB da câmera do celular) caía
      // no meio do upload no 4G ("Failed to fetch" no termo gov.br,
      // 10/12/2026 — mesma correção aplicada aqui ao Termo de Curso):
      // comprime antes de virar base64, senão o JSON do envio fica
      // ~33% maior que a foto. PDF e foto pequena voltam como estão.
      const comprimido = await comprimirFotoDocumento(f);
      return api.submitCourseTerm({
        token,
        nome: form.nome,
        cpf: form.cpf,
        aceite: true,
        documentoNome: comprimido.name,
        documentoBase64: await fileToBase64(comprimido),
        assinaturaBase64: (() => {
          const url = signatureRef.current?.toDataURL() ?? "";
          const comma = url.indexOf(",");
          return comma >= 0 ? url.slice(comma + 1) : url;
        })(),
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setDoneMessage(res.message);
        queryClient.invalidateQueries({ queryKey: ["course-term-token", token] });
      } else {
        setError(res.message);
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar o termo. Tente de novo.",
      ),
  });

  function setField(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit() {
    if (preview) {
      setError("");
      setPreviewNotice(
        "Isto é só uma prévia: nenhum dado foi enviado e nenhum termo foi consumido. Feche a prévia para voltar ao painel do clube.",
      );
      return;
    }
    if (!form.nome.trim() || form.nome.trim().length < 3) {
      setError("Informe o seu nome completo.");
      return;
    }
    if (form.cpf.replace(/\D/g, "").length < 11) {
      setError("Informe o seu CPF completo.");
      return;
    }
    if (!file) {
      setError("Anexe uma foto do seu documento (ou o PDF dele) para enviar.");
      return;
    }
    if (!signatureRef.current || signatureRef.current.isEmpty()) {
      setError("Assine com o dedo na caixa de assinatura para enviar o termo.");
      return;
    }
    if (!aceite) {
      setError("Marque o aceite do termo para enviar.");
      return;
    }
    setError("");
    submit.mutate(file);
  }

  const inputCls = cursoInputCls;
  const isLoading = !preview && status.isLoading;
  const st = preview ? "pendente" : status.data?.status;

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-5">
      <div className="tf-brand-band overflow-hidden rounded-[24px] shadow-[0_20px_38px_-22px_rgba(11,34,57,0.7)] ring-1 ring-white/10">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:gap-3.5 sm:px-5 sm:py-4">
          <img
            src={tiroFacilLogoUrl}
            alt="Logo da Tiro Fácil"
            className="h-9 w-9 shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[var(--brand-orange)] sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[0.18em] text-white sm:text-base">
              TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#b9cbdc]">
              Termo de Curso de Fundamentos Práticos
            </p>
          </div>
        </div>
        <div aria-hidden="true" className="tf-gold-rule h-1 w-full" />
      </div>

      {isLoading && (
        <p className="mt-6 text-sm text-[var(--dim)]">Conferindo o seu link…</p>
      )}

      {!isLoading && doneMessage && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Termo enviado">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Termo enviado ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Este link era só seu e já expirou — ele não pode ser usado de novo.
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st && st !== "pendente" && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Link indisponível">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {st === "preenchido"
              ? "Este termo já foi enviado"
              : st === "expirado"
                ? "Este link expirou"
                : "Link não encontrado"}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {st === "preenchido"
              ? "O termo deste link já foi preenchido e enviado ao clube. O link era de uso único e não abre mais. Se precisar de um termo novo, peça um link novo ao clube."
              : st === "expirado"
                ? "O prazo deste link acabou (ele vale por 72 horas) ou o clube encerrou o link. Peça um link novo ao clube para preencher o termo."
                : "Este link de termo não é válido. Confira se você abriu o link completo que o clube enviou, ou peça um link novo ao clube."}
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st === "pendente" && (
        <>
          {preview && (
            <div
              role="note"
              className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              Prévia do formulário do cliente — é exatamente assim que ele
              vê e preenche o termo. Você pode tocar nos campos e anexar um
              documento para conferir, mas nada aqui é enviado e nenhum
              termo é consumido.
            </div>
          )}
          <section className={`${cursoCardCls} mt-6`} aria-label="Seus dados">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              Preencha o seu termo
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {preview
                ? "Preencha só o seu nome completo e o CPF, anexe uma foto do seu documento e envie — o termo preenchido volta para a secretaria do clube, que imprime já com a sua assinatura. O nome do clube já vem fixado no termo e a data e a hora do envio são registradas automaticamente pelo sistema."
                : "Este link é único e só seu. Preencha só o seu nome completo e o CPF, anexe uma foto do seu documento e envie — o termo preenchido volta para a secretaria do clube, que imprime já com a sua assinatura. O nome do clube já vem fixado no termo e a data e a hora do envio são registradas automaticamente pelo sistema."}
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label htmlFor="pt-nome" className="text-sm font-medium">Nome completo</label>
                <input id="pt-nome" {...FIELDS.submitCourseTerm.nome} value={form.nome} onChange={(e) => setField("nome", e.target.value)} className={inputCls} autoComplete="name" />
              </div>
              <div>
                <label htmlFor="pt-cpf" className="text-sm font-medium">CPF</label>
                <input id="pt-cpf" {...FIELDS.submitCourseTerm.cpf} value={form.cpf} onChange={(e) => setField("cpf", e.target.value)} placeholder="000.000.000-00" inputMode="numeric" className={inputCls} />
              </div>
              {(() => {
                const info = preview
                  ? previewClubeInfo
                  : {
                      clube: status.data?.clube ?? "",
                      cnpj: status.data?.clubeCnpj ?? "",
                      cr: status.data?.clubeCr ?? "",
                      logoUrl: status.data?.clubeLogoUrl ?? null,
                    };
                if (!info?.clube) return null;
                const ident = [info.cnpj ? `CNPJ ${info.cnpj}` : "", info.cr ? `CR ${info.cr}` : ""].filter(Boolean).join(" — ");
                return (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                    <p className="text-xs font-medium text-[var(--dim)]">Clube de tiro (já fixado no termo)</p>
                    <div className="mt-1 flex items-center gap-3">
                      {info.logoUrl ? (
                        <img
                          src={info.logoUrl}
                          alt="Logo do clube de tiro"
                          className="h-11 w-auto max-w-[88px] rounded-lg border border-[var(--border)] bg-white object-contain p-0.5"
                        />
                      ) : null}
                      <div>
                        <p className="text-sm font-bold">{info.clube}</p>
                        {ident ? <p className="mt-0.5 text-xs text-[var(--dim)]">{ident}</p> : null}
                      </div>
                    </div>
                  </div>
                );
              })()}
              <p className="text-xs leading-relaxed text-[var(--dim)]">
                Você não precisa informar o clube, a data nem a hora: o nome
                do clube já está fixado no termo pelo clube, e o sistema
                registra automaticamente a data e a hora do momento do envio
                — elas aparecem no termo impresso.
              </p>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Documento com foto">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Documento com foto
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Anexe uma foto legível do seu documento com foto (RG, CNH ou
              outro documento oficial) ou o PDF dele. Ele vai junto do termo
              para a secretaria do clube.
            </p>
            <label
              htmlFor="pt-documento"
              className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
            >
              {file ? `Documento escolhido: ${file.name}` : "Tocar para anexar o documento"}
            </label>
            <input
              id="pt-documento"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              aria-label="Anexar documento com foto"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file && file.type.startsWith("image/") && (
              <img
                src={URL.createObjectURL(file)}
                alt="Prévia do documento anexado"
                className="mt-3 max-h-64 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
              />
            )}
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Sua assinatura">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Sua assinatura
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Assine com o dedo na caixa em branco abaixo, na própria tela
              do celular. A sua assinatura vai no termo impresso — o clube
              só imprime, você não precisa assinar de novo no papel.
            </p>
            <div className="mt-3">
              <SignaturePad ref={signatureRef} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--dim)]">
                Assine como no seu documento. Errou? Toque em Limpar e assine de novo.
              </p>
              <button
                type="button"
                onClick={() => signatureRef.current?.clear()}
                className={`${clubeBtnSecondarySmCls} shrink-0`}
              >
                Limpar
              </button>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Termo e aceite">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Termo de Curso de Fundamentos Práticos de Tiro
            </h3>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
              {TERMO_CLAUSULAS.map((c) => (
                <li key={c.slice(0, 24)}>{c}</li>
              ))}
            </ol>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => setAceite(e.target.checked)}
                aria-label="Li e aceito o Termo de Curso de Fundamentos Práticos de Tiro"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <span>
                Li e aceito o termo acima e confirmo que a assinatura feita
                na caixa acima é minha.
              </span>
            </label>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {previewNotice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
              >
                {previewNotice}
              </p>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submit.isPending}
              className="mt-4 w-full rounded-xl bg-[#0b2239] px-4 py-3.5 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              {submit.isPending ? "Enviando o termo…" : "Enviar o termo preenchido"}
            </button>
            {preview && (
              <p className="mt-2 text-center text-xs text-[var(--dim)]">
                Na prévia, o botão Enviar não envia nada — ele só mostra este
                aviso.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}

// Converte o data URL do SignaturePad (PNG) em File, para subir a
// assinatura do cliente no envio do termo gov.br.
function dataUrlParaArquivo(dataUrl: string, nome: string): File | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  try {
    const bin = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], nome, { type: "image/png" });
  } catch {
    return null;
  }
}

// Página pública do termo de autorização gov.br: aberta pelo cliente a
// partir do link único (?termo-gov=<token>), sem login. Mesmo fluxo da
// página pública do termo do curso: mostra o formulário só enquanto o
// link está válido e ainda não foi usado. O cliente confere o nome
// do(a) despachante (já fixado), preenche nome e CPF, assina com o
// dedo na tela do celular e envia — sem anexo de documento, sem data
// para informar (a data e a hora do envio são registradas
// automaticamente pelo sistema).
function PublicGovTermView({ token, preview = false, previewDespachante, previewLogoUrl, previewIdentTipo, previewIdentNumero, previewClubeCr }: { token: string; preview?: boolean; previewDespachante?: string; previewLogoUrl?: string | null; previewIdentTipo?: string; previewIdentNumero?: string; previewClubeCr?: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    nome: "", cpf: "",
  });
  const [aceite, setAceite] = useState(false);
  // Documento com foto do cliente (CNH ou identidade) — obrigatório,
  // igual ao Termo de Curso: foto ou PDF, até 10 MB.
  const [documento, setDocumento] = useState<File | null>(null);
  // Como o cliente assina: "dedo" (assinatura na tela, padrão) ou
  // "govbr" (baixa o PDF, assina no Assinador oficial do gov.br e
  // devolve o PDF assinado). Integração direta com a API de assinatura
  // do gov.br NÃO existe para empresa privada: a API só atende órgãos
  // da administração pública, com Login Único e credenciais liberadas
  // pela SGD — por isso o fluxo gov.br passa pelo portal oficial.
  const [modoAssinatura, setModoAssinatura] = useState<"dedo" | "govbr">("dedo");
  const [arquivoGovBr, setArquivoGovBr] = useState<File | null>(null);
  const [baixandoPdfGovBr, setBaixandoPdfGovBr] = useState(false);
  const signatureRef = useRef<SignaturePadHandle>(null);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");

  const status = useQuery({
    queryKey: ["gov-term-token", token],
    queryFn: () => api.getPublicGovTerm(token),
    enabled: !preview,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const arquivo = dataUrlParaArquivo(signatureRef.current?.toDataURL() ?? "", "assinatura.png");
      if (!arquivo) throw new Error("Assinatura inválida.");
      if (!documento) throw new Error("Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar.");
      return await api.submitPublicGovTerm({
        token,
        nome: form.nome,
        cpf: form.cpf,
        assinatura: arquivo,
        documento: await comprimirFotoDocumento(documento),
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setDoneMessage(res.message);
        queryClient.invalidateQueries({ queryKey: ["gov-term-token", token] });
      } else {
        setError(res.message);
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar o termo. Tente de novo.",
      ),
  });

  const submitGovBr = useMutation({
    mutationFn: async (arquivo: File) => {
      if (!documento) throw new Error("Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar.");
      return await api.submitPublicGovTermGovBr({
        token,
        nome: form.nome,
        cpf: form.cpf,
        arquivo,
        documento: await comprimirFotoDocumento(documento),
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setDoneMessage(res.message);
        queryClient.invalidateQueries({ queryKey: ["gov-term-token", token] });
      } else {
        setError(res.message);
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar o termo. Tente de novo.",
      ),
  });

  function validarDadosBasicos(): string {
    if (!form.nome.trim() || form.nome.trim().length < 3) return "Informe o seu nome completo.";
    if (form.cpf.replace(/\D/g, "").length < 11) return "Informe o seu CPF completo.";
    if (!documento) return "Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar.";
    if (!aceite) return "Marque o aceite do termo para enviar.";
    return "";
  }

  // PDF do termo sem assinatura, para o cliente assinar no Assinador
  // oficial do gov.br. A data é a de hoje, por extenso.
  async function baixarPdfParaGovBr() {
    if (preview) {
      setPreviewNotice(
        "Isto é só uma prévia: nenhum dado foi enviado e nenhum termo foi consumido. Feche a prévia para voltar ao painel do despachante.",
      );
      return;
    }
    const erroDados = validarDadosBasicos();
    if (erroDados) {
      setError(erroDados);
      return;
    }
    setError("");
    setBaixandoPdfGovBr(true);
    try {
      const dataHoje = new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
      const bytes = await gerarPdfTermoAutorizacaoGov({
        nome: form.nome.trim(),
        cpf: form.cpf.trim(),
        despachante: despachante || "",
        data: dataHoje,
        assinaturaClienteUrl: null,
        assinaturaDespachanteUrl: null,
        tiroFacilLogoUrl,
        logoUrl: logoGov,
        despachanteIdent: identGov,
      });
      baixarArquivo(bytes, nomeArquivoTermoAutorizacaoGov(form.nome.trim() || "termo"), "application/pdf");
    } catch {
      setError("Não foi possível gerar o PDF. Tente de novo.");
    } finally {
      setBaixandoPdfGovBr(false);
    }
  }

  function handleSubmitGovBr() {
    if (preview) {
      setPreviewNotice(
        "Isto é só uma prévia: nenhum dado foi enviado e nenhum termo foi consumido. Feche a prévia para voltar ao painel do despachante.",
      );
      return;
    }
    const erroDados = validarDadosBasicos();
    if (erroDados) {
      setError(erroDados);
      return;
    }
    if (!arquivoGovBr) {
      setError("Anexe o PDF que você baixou já assinado no Assinador gov.br.");
      return;
    }
    setError("");
    submitGovBr.mutate(arquivoGovBr);
  }

  function setField(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit() {
    if (preview) {
      setError("");
      setPreviewNotice(
        "Isto é só uma prévia: nenhum dado foi enviado e nenhum termo foi consumido. Feche a prévia para voltar ao painel do despachante.",
      );
      return;
    }
    if (!form.nome.trim() || form.nome.trim().length < 3) {
      setError("Informe o seu nome completo.");
      return;
    }
    if (form.cpf.replace(/\D/g, "").length < 11) {
      setError("Informe o seu CPF completo.");
      return;
    }
    if (!documento) {
      setError("Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar.");
      return;
    }
    if (!signatureRef.current || signatureRef.current.isEmpty()) {
      setError("Assine com o dedo na caixa de assinatura para enviar o termo.");
      return;
    }
    if (!aceite) {
      setError("Marque o aceite do termo para enviar.");
      return;
    }
    setError("");
    submit.mutate();
  }

  const inputCls = cursoInputCls;
  const isLoading = !preview && status.isLoading;
  const st = preview ? "pendente" : status.data?.status;
  const despachante = preview ? (previewDespachante ?? "") : (status.data?.despachante ?? "");
  // Logo e identificação de quem assina (CPF/CNPJ + CR do clube) —
  // nos moldes do Termo de Curso.
  const logoGov = preview ? (previewLogoUrl ?? null) : (status.data?.logoUrl ?? null);
  const identGov = formatarIdentDespachante(
    preview ? previewIdentTipo : status.data?.identTipo,
    preview ? previewIdentNumero : status.data?.identNumero,
    preview ? previewClubeCr : status.data?.clubeCr,
  );

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-5">
      <div className="tf-brand-band overflow-hidden rounded-[24px] shadow-[0_20px_38px_-22px_rgba(11,34,57,0.7)] ring-1 ring-white/10">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:gap-3.5 sm:px-5 sm:py-4">
          <img
            src={tiroFacilLogoUrl}
            alt="Logo da Tiro Fácil"
            className="h-9 w-9 shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[var(--brand-orange)] sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[0.18em] text-white sm:text-base">
              TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#b9cbdc]">
              Termo de Autorização — uso da senha gov.br
            </p>
          </div>
        </div>
        <div aria-hidden="true" className="tf-gold-rule h-1 w-full" />
      </div>

      {isLoading && (
        <p className="mt-6 text-sm text-[var(--dim)]">Conferindo o seu link…</p>
      )}

      {!isLoading && doneMessage && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Termo enviado">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Termo enviado ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Este link era só seu e já expirou — ele não pode ser usado de novo.
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st && st !== "pendente" && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Link indisponível">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {st === "preenchido"
              ? "Este termo já foi enviado"
              : st === "expirado"
                ? "Este link expirou"
                : "Link não encontrado"}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {st === "preenchido"
              ? "O termo deste link já foi preenchido e enviado ao despachante. O link era de uso único e não abre mais. Se precisar de um termo novo, peça um link novo ao despachante."
              : st === "expirado"
                ? "O prazo deste link acabou (ele vale por 72 horas) ou o despachante encerrou o link. Peça um link novo ao despachante para preencher o termo."
                : "Este link de termo não é válido. Confira se você abriu o link completo que o despachante enviou, ou peça um link novo ao despachante."}
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st === "pendente" && (
        <>
          {preview && (
            <div
              role="note"
              className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              Prévia do formulário do cliente — é exatamente assim que ele
              vê e preenche o termo no celular. Você pode tocar nos campos e
              assinar na caixa para conferir, mas nada aqui é enviado e
              nenhum termo é consumido.
            </div>
          )}
          <section className={`${cursoCardCls} mt-6`} aria-label="Seus dados">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              Preencha o seu termo
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {preview
                ? "Este link é único e só seu. Preencha só o seu nome completo e o CPF, anexe uma foto do seu documento com foto (CNH ou identidade) e escolha como assinar: com o dedo na tela ou pelo gov.br. O termo preenchido volta para o despachante, já com a sua assinatura. O nome do(a) despachante já vem fixado no termo e a data e a hora do envio são registradas automaticamente pelo sistema."
                : "Este link é único e só seu. Preencha só o seu nome completo e o CPF, anexe uma foto do seu documento com foto (CNH ou identidade) e escolha como assinar: com o dedo na tela ou pelo gov.br. O termo preenchido volta para o despachante, já com a sua assinatura. O nome do(a) despachante já vem fixado no termo e a data e a hora do envio são registradas automaticamente pelo sistema."}
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label htmlFor="pt-gov-nome" className="text-sm font-medium">Nome completo</label>
                <input id="pt-gov-nome" value={form.nome} onChange={(e) => setField("nome", e.target.value)} className={inputCls} autoComplete="name" />
              </div>
              <div>
                <label htmlFor="pt-gov-cpf" className="text-sm font-medium">CPF</label>
                <input id="pt-gov-cpf" value={form.cpf} onChange={(e) => setField("cpf", e.target.value)} placeholder="000.000.000-00" inputMode="numeric" className={inputCls} />
              </div>
              {despachante ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                  <p className="text-xs font-medium text-[var(--dim)]">Despachante / Clube de Tiro (já fixado no termo)</p>
                  <div className="mt-1 flex items-center gap-3">
                    {logoGov ? (
                      <img
                        src={logoGov}
                        alt="Logo do(a) despachante / clube de tiro"
                        className="h-11 w-auto max-w-[88px] rounded-lg border border-[var(--border)] bg-white object-contain p-0.5"
                      />
                    ) : null}
                    <div>
                      <p className="text-sm font-bold">{despachante}</p>
                      {identGov ? <p className="mt-0.5 text-xs text-[var(--dim)]">{identGov}</p> : null}
                    </div>
                  </div>
                </div>
              ) : null}
              <p className="text-xs leading-relaxed text-[var(--dim)]">
                Você não precisa informar o despachante, a data nem a hora:
                o nome do(a) despachante já está fixado no termo, e o sistema
                registra automaticamente a data e a hora do momento do envio
                — elas aparecem no termo impresso.
              </p>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Documento com foto">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Documento com foto
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Anexe uma foto legível do seu documento com foto (CNH ou
              identidade) ou o PDF dele. Ele vai junto do termo para o
              despachante, na mesma folha do termo impresso.
            </p>
            <label
              htmlFor="pt-gov-documento"
              className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
            >
              {documento ? `Documento escolhido: ${documento.name}` : "Tocar para anexar o documento (CNH ou identidade)"}
            </label>
            <input
              id="pt-gov-documento"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              aria-label="Anexar documento com foto (CNH ou identidade)"
              className="sr-only"
              onChange={(e) => setDocumento(e.target.files?.[0] ?? null)}
            />
            {documento && documento.type.startsWith("image/") && (
              <img
                src={URL.createObjectURL(documento)}
                alt="Prévia do documento anexado"
                className="mt-3 max-h-64 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
              />
            )}
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Sua assinatura">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Sua assinatura
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Escolha como assinar. Com o dedo é mais rápido; pelo gov.br a
              assinatura é mais forte, porque confirma a sua identidade com
              o login gov.br.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Como assinar">
              <button
                type="button"
                onClick={() => setModoAssinatura("dedo")}
                aria-pressed={modoAssinatura === "dedo"}
                className={`rounded-xl border px-3 py-3 text-sm font-bold ${modoAssinatura === "dedo" ? "border-[#0b2239] bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]" : "border-[var(--border)] bg-[var(--surface)]"}`}
              >
                Assinar com o dedo
              </button>
              <button
                type="button"
                onClick={() => setModoAssinatura("govbr")}
                aria-pressed={modoAssinatura === "govbr"}
                className={`rounded-xl border px-3 py-3 text-sm font-bold ${modoAssinatura === "govbr" ? "border-[#0b2239] bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]" : "border-[var(--border)] bg-[var(--surface)]"}`}
              >
                Assinar pelo gov.br
              </button>
            </div>

            {modoAssinatura === "dedo" && (
              <>
                <p className="mt-3 text-sm text-[var(--dim)]">
                  Assine com o dedo na caixa em branco abaixo, na própria tela
                  do celular. A sua assinatura vai no termo impresso — o
                  despachante só imprime, você não precisa assinar de novo no papel.
                </p>
                <div className="mt-3">
                  <SignaturePad ref={signatureRef} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--dim)]">
                    Assine como no seu documento. Errou? Toque em Limpar e assine de novo.
                  </p>
                  <button
                    type="button"
                    onClick={() => signatureRef.current?.clear()}
                    className={`${clubeBtnSecondarySmCls} shrink-0`}
                  >
                    Limpar
                  </button>
                </div>
              </>
            )}

            {modoAssinatura === "govbr" && (
              <div className="mt-3">
                <p className="text-sm leading-relaxed">
                  A assinatura pelo gov.br é feita no portal oficial do governo
                  (Assinador gov.br). Não dá para assinar direto aqui dentro:
                  a integração com a assinatura do gov.br só existe para
                  órgãos públicos, então o cliente assina no portal oficial
                  e devolve o PDF já assinado. Você precisa de uma conta
                  gov.br nível <strong>Prata ou Ouro</strong> — conta Bronze
                  não assina.
                </p>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
                  <li>
                    Toque em <strong>“Baixar o termo em PDF”</strong> abaixo e
                    salve o arquivo no celular.
                  </li>
                  <li>
                    Toque em <strong>“Abrir o Assinador gov.br”</strong> e
                    entre com o seu CPF e a sua senha do gov.br.
                  </li>
                  <li>
                    No Assinador, toque em <strong>“Escolher arquivo”</strong> e
                    selecione o PDF que você baixou.
                  </li>
                  <li>
                    Toque no documento para posicionar a sua assinatura e
                    toque em <strong>“Assinar digitalmente”</strong>.
                  </li>
                  <li>
                    Autorize no aplicativo gov.br (notificação ou código) e
                    baixe o arquivo assinado.
                  </li>
                  <li>
                    Volte aqui, anexe o PDF assinado abaixo e toque em{" "}
                    <strong>“Enviar o PDF assinado pelo gov.br”</strong>.
                  </li>
                </ol>
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  Não use “Imprimir” nem “Salvar em PDF” para gerar cópias
                  do arquivo assinado: isso tira a assinatura digital e o
                  arquivo perde a validade.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={baixarPdfParaGovBr}
                    disabled={baixandoPdfGovBr}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-bold disabled:opacity-60"
                  >
                    {baixandoPdfGovBr ? "Gerando o PDF…" : "Baixar o termo em PDF"}
                  </button>
                  <a
                    href="https://assinador.iti.br"
                    target="_blank"
                    rel="noreferrer"
                    className="w-full rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                  >
                    Abrir o Assinador gov.br
                  </a>
                </div>
                <div className="mt-3">
                  <label htmlFor="pt-gov-pdf-assinado" className="text-sm font-medium">
                    PDF já assinado no gov.br
                  </label>
                  <input
                    id="pt-gov-pdf-assinado"
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setArquivoGovBr(e.target.files?.[0] ?? null)}
                    className={`${inputCls} mt-1`}
                  />
                  {arquivoGovBr && (
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      Arquivo escolhido: {arquivoGovBr.name}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleSubmitGovBr}
                  disabled={submitGovBr.isPending}
                  className="mt-3 w-full rounded-xl bg-[#0b2239] px-4 py-3.5 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                >
                  {submitGovBr.isPending ? "Enviando o termo…" : "Enviar o PDF assinado pelo gov.br"}
                </button>
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  Para validar a assinatura depois, o despachante pode
                  conferir o PDF em validar.iti.gov.br.
                </p>
              </div>
            )}
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Termo e aceite">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Termo de Autorização
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Uso da senha gov.br pelo despachante e ciência do prazo da Polícia Federal
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              Eu, <strong>{form.nome.trim() || "—"}</strong>
              {form.cpf.trim() ? <>, CPF <strong>{form.cpf.trim()}</strong></> : null}
              , autorizo <strong>{despachante || "o(a) despachante"}</strong> a usar a senha da minha conta gov.br para os fins abaixo, e declaro que li, entendi e aceito as condições deste termo:
            </p>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
              {TERMO_AUTORIZACAO_GOV_CLAUSULAS.map((c) => (
                <li key={c.slice(0, 24)}>{c}</li>
              ))}
            </ol>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => setAceite(e.target.checked)}
                aria-label="Li e aceito o Termo de Autorização"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <span>
                Li e aceito o termo acima e confirmo que a assinatura feita
                {modoAssinatura === "govbr" ? " pelo gov.br é minha." : " na caixa acima é minha."}
              </span>
            </label>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {previewNotice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
              >
                {previewNotice}
              </p>
            )}
            <button
              type="button"
              onClick={modoAssinatura === "govbr" ? handleSubmitGovBr : handleSubmit}
              disabled={modoAssinatura === "govbr" ? submitGovBr.isPending : submit.isPending}
              className="mt-4 w-full rounded-xl bg-[#0b2239] px-4 py-3.5 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              {modoAssinatura === "govbr" ? (submitGovBr.isPending ? "Enviando o termo…" : "Enviar o PDF assinado pelo gov.br") : (submit.isPending ? "Enviando o termo…" : "Enviar o termo preenchido")}
            </button>
            {preview && (
              <p className="mt-2 text-center text-xs text-[var(--dim)]">
                Na prévia, o botão Enviar não envia nada — ele só mostra este
                aviso.
              </p>
            )}
            <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
              Este termo foi redigido como autorização e ciência, sem promessa de prazo ou de resultado. Antes de usar em massa, vale mostrar a um advogado de confiança.
            </p>
          </section>
        </>
      )}
    </main>
  );
}

// Página pública da Declaração de residência: aberta pelo cliente a
// partir do link único (?declaracao-residencia=<token>), sem login.
// Mesmo fluxo da página pública do termo gov.br: mostra o formulário
// só enquanto o link está válido e ainda não foi usado. O cliente
// preenche quem declara (nome, CPF, RG, proprietário/inquilino) e
// quem é declarado (nome, CPF, RG), o endereço completo, o vínculo
// (grau de parentesco ou relação) e desde quando mora lá, anexa o
// documento DO DECLARANTE (CNH digital ou RG digital) e assina —
// com o dedo (os dois, cada um na sua caixa) ou pelo gov.br (os dois
// assinam o mesmo PDF, um depois do outro, no Assinador oficial, e
// devolvem o PDF assinado). A data e a hora do envio são registradas
// automaticamente pelo sistema.
function PublicResidenciaView({ token, preview = false, previewDespachante, previewLogoUrl, previewIdentTipo, previewIdentNumero, previewClubeCr }: { token: string; preview?: boolean; previewDespachante?: string; previewLogoUrl?: string | null; previewIdentTipo?: string; previewIdentNumero?: string; previewClubeCr?: string }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    declaranteNome: "", declaranteCpf: "", declaranteRg: "",
    declaranteCondicao: "proprietario" as "proprietario" | "inquilino",
    declaradoNome: "", declaradoCpf: "", declaradoRg: "",
    logradouro: "", numero: "", complemento: "", bairro: "", cidade: "",
    uf: "", cep: "", vinculo: "", resideDesde: "",
  });
  const [aceite, setAceite] = useState(false);
  // Documento DO DECLARANTE (quem declara que a pessoa mora no
  // endereço dele): CNH digital ou RG digital — obrigatório, igual
  // ao termo gov.br: foto ou PDF, até 10 MB.
  const [documento, setDocumento] = useState<File | null>(null);
  // Sem assinatura no formulário (mudança de plano do Felipe,
  // 11/12/2026): o cliente só preenche, anexa o documento do
  // declarante e envia. Depois o DESPACHANTE envia a declaração já
  // completa para declarante e declarado assinarem pelo gov.br, fora
  // do formulário — o PDF tem os quadrados "[ assinatura gov aqui ]"
  // no lugar de cada assinatura.
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");

  const status = useQuery({
    queryKey: ["residencia-term-token", token],
    queryFn: () => api.getPublicResidenciaTerm(token),
    enabled: !preview,
  });

  const submit = useMutation({
    mutationFn: async () => {
      if (!documento) throw new Error("Anexe uma foto do documento de quem está declarando (CNH digital ou RG digital) para enviar.");
      return await api.submitPublicResidenciaTerm({
        token,
        ...form,
        documento: await comprimirFotoDocumento(documento),
      });
    },
    onSuccess: (res) => {
      if (res.ok) {
        setDoneMessage(res.message);
        queryClient.invalidateQueries({ queryKey: ["residencia-term-token", token] });
      } else {
        setError(res.message);
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar a declaração. Tente de novo.",
      ),
  });

  function validarDadosBasicos(): string {
    if (!form.declaranteNome.trim() || form.declaranteNome.trim().length < 3) return "Informe o nome completo de quem está declarando.";
    if (form.declaranteCpf.replace(/\D/g, "").length < 11) return "Informe o CPF completo de quem está declarando.";
    if (form.declaranteRg.trim().length < 4) return "Informe o RG de quem está declarando.";
    if (!form.declaradoNome.trim() || form.declaradoNome.trim().length < 3) return "Informe o nome completo de quem é declarado.";
    if (form.declaradoCpf.replace(/\D/g, "").length < 11) return "Informe o CPF completo de quem é declarado.";
    if (form.declaradoRg.trim().length < 4) return "Informe o RG de quem é declarado.";
    if (form.logradouro.trim().length < 3) return "Informe a rua/avenida do endereço.";
    if (!form.numero.trim()) return "Informe o número do endereço.";
    if (form.bairro.trim().length < 2) return "Informe o bairro.";
    if (form.cidade.trim().length < 2) return "Informe a cidade.";
    if (form.uf.replace(/[^A-Za-z]/g, "").length !== 2) return "Informe a UF com 2 letras, ex.: RJ.";
    if (form.cep.replace(/\D/g, "").length < 8) return "Informe o CEP completo.";
    if (form.vinculo.trim().length < 2) return "Informe o vínculo entre quem declara e quem é declarado (grau de parentesco ou a relação, ex.: inquilino, hóspede).";
    if (!form.resideDesde) return "Informe desde quando a pessoa mora no endereço.";
    if (!documento) return "Anexe uma foto do documento de quem está declarando (CNH digital ou RG digital) para enviar.";
    if (!aceite) return "Marque o aceite da declaração para enviar.";
    return "";
  }

  function setField(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit() {
    if (preview) {
      setError("");
      setPreviewNotice(
        "Isto é só uma prévia: nenhum dado foi enviado e nenhuma declaração foi consumida. Feche a prévia para voltar ao painel do despachante.",
      );
      return;
    }
    const erroDados = validarDadosBasicos();
    if (erroDados) {
      setError(erroDados);
      return;
    }
    setError("");
    submit.mutate();
  }

  const inputCls = cursoInputCls;
  const isLoading = !preview && status.isLoading;
  const st = preview ? "pendente" : status.data?.status;
  const despachante = preview ? (previewDespachante ?? "") : (status.data?.despachante ?? "");
  const logoRes = preview ? (previewLogoUrl ?? null) : (status.data?.logoUrl ?? null);
  const identRes = formatarIdentDespachante(
    preview ? previewIdentTipo : status.data?.identTipo,
    preview ? previewIdentNumero : status.data?.identNumero,
    preview ? previewClubeCr : status.data?.clubeCr,
  );
  const resideDesdeFormatado = form.resideDesde
    ? (() => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(form.resideDesde);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : form.resideDesde;
      })()
    : "—";
  const enderecoPreenchido = [form.logradouro.trim(), form.numero.trim() ? `nº ${form.numero.trim()}` : "", form.complemento.trim(), form.bairro.trim(), form.cidade.trim() && form.uf.trim() ? `${form.cidade.trim()}/${form.uf.trim().toUpperCase()}` : form.cidade.trim(), form.cep.trim() ? `CEP ${form.cep.trim()}` : ""].filter(Boolean).join(", ");

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-5">
      <div className="tf-brand-band overflow-hidden rounded-[24px] shadow-[0_20px_38px_-22px_rgba(11,34,57,0.7)] ring-1 ring-white/10">
        <div className="flex items-center gap-3 px-4 py-2.5 sm:gap-3.5 sm:px-5 sm:py-4">
          <img
            src={tiroFacilLogoUrl}
            alt="Logo da Tiro Fácil"
            className="h-9 w-9 shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[var(--brand-orange)] sm:h-12 sm:w-12"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-sm font-extrabold tracking-[0.18em] text-white sm:text-base">
              TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#b9cbdc]">
              Declaração de residência
            </p>
          </div>
        </div>
        <div aria-hidden="true" className="tf-gold-rule h-1 w-full" />
      </div>

      {isLoading && (
        <p className="mt-6 text-sm text-[var(--dim)]">Conferindo o seu link…</p>
      )}

      {!isLoading && doneMessage && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Declaração enviada">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Declaração enviada ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            Este link era só seu e já expirou — ele não pode ser usado de novo.
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st && st !== "pendente" && (
        <section className={`${cursoCardCls} mt-6`} aria-label="Link indisponível">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {st === "preenchido"
              ? "Esta declaração já foi enviada"
              : st === "expirado"
                ? "Este link expirou"
                : "Link não encontrado"}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {st === "preenchido"
              ? "A declaração deste link já foi preenchida e enviada ao despachante. O link era de uso único e não abre mais. Se precisar de uma declaração nova, peça um link novo ao despachante."
              : st === "expirado"
                ? "O prazo deste link acabou (ele vale por 72 horas) ou o despachante encerrou o link. Peça um link novo ao despachante para preencher a declaração."
                : "Este link de declaração não é válido. Confira se você abriu o link completo que o despachante enviou, ou peça um link novo ao despachante."}
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st === "pendente" && (
        <>
          {preview && (
            <div
              role="note"
              className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium leading-relaxed text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              Prévia do formulário do cliente — é exatamente assim que ele
              vê e preenche a declaração no celular. Você pode tocar nos campos e
              assinar nas caixas para conferir, mas nada aqui é enviado e
              nenhuma declaração é consumida.
            </div>
          )}
          <section className={`${cursoCardCls} mt-6`} aria-label="Quem está declarando">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              Quem está declarando
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              Quem declara é o proprietário do imóvel — é ele quem
              afirma que a outra pessoa mora no endereço dele. O nome do(a)
              despachante já vem fixado na declaração e a data e a hora do
              envio são registradas automaticamente pelo sistema.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label htmlFor="pr-nome" className="text-sm font-medium">Nome completo de quem está declarando</label>
                <input id="pr-nome" value={form.declaranteNome} onChange={(e) => setField("declaranteNome", e.target.value)} className={inputCls} autoComplete="name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pr-cpf" className="text-sm font-medium">CPF</label>
                  <input id="pr-cpf" value={form.declaranteCpf} onChange={(e) => setField("declaranteCpf", e.target.value)} placeholder="000.000.000-00" inputMode="numeric" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pr-rg" className="text-sm font-medium">RG</label>
                  <input id="pr-rg" value={form.declaranteRg} onChange={(e) => setField("declaranteRg", e.target.value)} className={inputCls} />
                </div>
              </div>
              {despachante ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3">
                  <p className="text-xs font-medium text-[var(--dim)]">Despachante / Clube de Tiro (já fixado na declaração)</p>
                  <div className="mt-1 flex items-center gap-3">
                    {logoRes ? (
                      <img
                        src={logoRes}
                        alt="Logo do(a) despachante / clube de tiro"
                        className="h-11 w-auto max-w-[88px] rounded-lg border border-[var(--border)] bg-white object-contain p-0.5"
                      />
                    ) : null}
                    <div>
                      <p className="text-sm font-bold">{despachante}</p>
                      {identRes ? <p className="mt-0.5 text-xs text-[var(--dim)]">{identRes}</p> : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Quem é o declarado">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Quem é declarado
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              A pessoa que mora no endereço de quem está declarando.
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <label htmlFor="pr-declarado-nome" className="text-sm font-medium">Nome completo de quem é declarado</label>
                <input id="pr-declarado-nome" value={form.declaradoNome} onChange={(e) => setField("declaradoNome", e.target.value)} className={inputCls} autoComplete="name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pr-declarado-cpf" className="text-sm font-medium">CPF</label>
                  <input id="pr-declarado-cpf" value={form.declaradoCpf} onChange={(e) => setField("declaradoCpf", e.target.value)} placeholder="000.000.000-00" inputMode="numeric" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pr-declarado-rg" className="text-sm font-medium">RG</label>
                  <input id="pr-declarado-rg" value={form.declaradoRg} onChange={(e) => setField("declaradoRg", e.target.value)} className={inputCls} />
                </div>
              </div>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Endereço">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Endereço
            </h3>
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <label htmlFor="pr-logradouro" className="text-sm font-medium">Rua / Avenida</label>
                <input id="pr-logradouro" value={form.logradouro} onChange={(e) => setField("logradouro", e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pr-numero" className="text-sm font-medium">Número</label>
                  <input id="pr-numero" value={form.numero} onChange={(e) => setField("numero", e.target.value)} inputMode="numeric" className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pr-complemento" className="text-sm font-medium">Complemento (opcional)</label>
                  <input id="pr-complemento" value={form.complemento} onChange={(e) => setField("complemento", e.target.value)} placeholder="Apto, casa, bloco…" className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="pr-bairro" className="text-sm font-medium">Bairro</label>
                <input id="pr-bairro" value={form.bairro} onChange={(e) => setField("bairro", e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-[1fr_84px] gap-3">
                <div>
                  <label htmlFor="pr-cidade" className="text-sm font-medium">Cidade</label>
                  <input id="pr-cidade" value={form.cidade} onChange={(e) => setField("cidade", e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="pr-uf" className="text-sm font-medium">UF</label>
                  <input id="pr-uf" value={form.uf} onChange={(e) => setField("uf", e.target.value.toUpperCase().replace(/[^A-Za-z]/g, "").slice(0, 2))} placeholder="RJ" className={inputCls} />
                </div>
              </div>
              <div>
                <label htmlFor="pr-cep" className="text-sm font-medium">CEP</label>
                <input id="pr-cep" value={form.cep} onChange={(e) => setField("cep", e.target.value)} placeholder="00000-000" inputMode="numeric" className={inputCls} />
              </div>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Vínculo">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Vínculo entre os dois
            </h3>
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <label htmlFor="pr-vinculo" className="text-sm font-medium">Grau de parentesco ou relação</label>
                <input id="pr-vinculo" value={form.vinculo} onChange={(e) => setField("vinculo", e.target.value)} placeholder="Ex.: filho, cônjuge, irmão, inquilino, hóspede…" className={inputCls} />
                <p className="mt-1 text-xs text-[var(--dim)]">
                  Se for parente, escreva o grau (filho, cônjuge, pai, mãe, irmão…); se não for parente, escreva a relação (inquilino, hóspede…).
                </p>
              </div>
              <div>
                <label htmlFor="pr-reside-desde" className="text-sm font-medium">Mora neste endereço desde</label>
                <input id="pr-reside-desde" type="date" value={form.resideDesde} onChange={(e) => setField("resideDesde", e.target.value)} className={inputCls} />
              </div>
            </div>
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Documento do declarante">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Documento de quem está declarando
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Anexe uma foto legível do documento de <strong>quem está
              declarando</strong> (CNH digital ou RG digital) ou o PDF dele.
              É o documento do declarante que vai junto da declaração, na
              mesma folha impressa — não o do declarado.
            </p>
            <label
              htmlFor="pr-documento"
              className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
            >
              {documento ? `Documento escolhido: ${documento.name}` : "Tocar para anexar o documento do declarante (CNH digital ou RG digital)"}
            </label>
            <input
              id="pr-documento"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              aria-label="Anexar documento de quem está declarando (CNH digital ou RG digital)"
              className="sr-only"
              onChange={(e) => setDocumento(e.target.files?.[0] ?? null)}
            />
            {documento && documento.type.startsWith("image/") && (
              <img
                src={URL.createObjectURL(documento)}
                alt="Prévia do documento anexado"
                className="mt-3 max-h-64 w-auto rounded-lg border border-[var(--border)] bg-white object-contain"
              />
            )}
          </section>

          <section className={`${cursoCardCls} mt-4`} aria-label="Declaração e aceite">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Declaração de residência
            </h3>
            <p className="mt-2 text-sm leading-relaxed">
              Eu, <strong>{form.declaranteNome.trim() || "—"}</strong>, brasileiro(a), portador(a) do CPF nº <strong>{form.declaranteCpf.trim() || "—"}</strong> e do RG nº <strong>{form.declaranteRg.trim() || "—"}</strong>, proprietário(a) do imóvel no endereço abaixo, declaro, para os devidos fins e sob as penas da lei, que:
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              O(a) Sr(a). <strong>{form.declaradoNome.trim() || "—"}</strong>, brasileiro(a), portador(a) do CPF nº <strong>{form.declaradoCpf.trim() || "—"}</strong> e do RG nº <strong>{form.declaradoRg.trim() || "—"}</strong>, reside no meu endereço, no seguinte local:
            </p>
            <p className="mt-1 text-sm leading-relaxed">
              <strong>{enderecoPreenchido || "—"}</strong>
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              O(a) declarado(a) é meu(minha) <strong>{form.vinculo.trim() || "—"}</strong> e reside neste endereço desde <strong>{resideDesdeFormatado}</strong>.
            </p>
            <p className="mt-2 text-sm leading-relaxed">
              Declaro ainda que as informações acima são verdadeiras, estando ciente de que a falsidade desta declaração configura crime, nos termos do art. 299 do Código Penal, e da Lei nº 7.115, de 29 de agosto de 1983.
            </p>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                checked={aceite}
                onChange={(e) => setAceite(e.target.checked)}
                aria-label="Li e aceito a Declaração de Residência"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <span>
                Li e aceito a declaração acima e confirmo que as informações
                são verdadeiras.
              </span>
            </label>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              Depois de enviada, o despachante envia a declaração para você
              e para quem é declarado assinarem pelo gov.br.
            </p>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {previewNotice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
              >
                {previewNotice}
              </p>
            )}
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submit.isPending}
              className="mt-4 w-full rounded-xl bg-[#0b2239] px-4 py-3.5 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
            >
              {submit.isPending ? "Enviando a declaração…" : "Enviar a declaração preenchida"}
            </button>
            {preview && (
              <p className="mt-2 text-center text-xs text-[var(--dim)]">
                Na prévia, o botão Enviar não envia nada — ele só mostra este
                aviso.
              </p>
            )}
            <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
              Antes de usar em massa, vale mostrar a um advogado de confiança.
            </p>
          </section>
        </>
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Ajuda flutuante (pedido do Felipe, 11/12/2026): botão "Ajuda" visível
// em todas as guias da área do assinante. Ao tocar, abre o painel com
// como usar cada ferramenta e um formulário para falar com o SAC
// (suporte@tirofacil.com.br) — bug, correção de informação ou sugestão
// de melhoria. O formulário vai por POST /api/ajuda/sac (só assinante
// logado); o servidor registra e avisa o suporte por e-mail.
// ---------------------------------------------------------------------------
// REGRA (Felipe, 13/12/2026): toda mudança na plataforma atualiza este
// botão de Ajuda no mesmo pacote, com resposta detalhada de cada item
// para o assinante tirar a dúvida sozinho, sem precisar do SAC.
const AJUDA_GUIAS: { guia: string; comoUsar: string }[] = [
  {
    guia: "Entrar na Secretaria",
    comoUsar:
      "Entre com o mesmo e-mail da compra e a senha que você criou no primeiro acesso.\n\nEm todo campo de senha, PIN ou código há um botão de olho dentro do campo, à direita: toque nele para ver o que você digitou e toque de novo para ocultar. O olho aberto mostra que está visível e o olho cortado, que está oculto. Mostrar não apaga nem envia nada.\n\nA conta do dono da plataforma também aceita o usuário felipecruz no lugar do e-mail, com a mesma senha da conta. Esse usuário só vale para a conta do dono: os demais assinantes entram sempre com o e-mail da compra.",
  },
  {
    guia: "Instalar Aplicativo",
    comoUsar:
      "Você já está na página certa. Toque no botão grande Instalar agora aqui na Ajuda.\n\nNo Android, ele abre a confirmação de instalação: toque em Instalar e pronto, o ícone Secretaria fica na tela inicial.\n\nNo iPhone, ele mostra as imagens do que tocar, passo a passo: 1) toque no ≡ à esquerda do endereço, na barra de baixo do Safari; 2) toque em Compartilhar (quadrado com seta para cima); 3) toque em Adicionar à Tela de Início; 4) toque em Adicionar, no canto superior direito. Se o seu Safari mostrar Compartilhar direto na barra, ou ⋯ ao lado do endereço, toque nele e vá ao passo 2.\n\nSe o botão não abrir nada no Android, toque nos três pontinhos do Chrome e em Instalar aplicativo ou Adicionar à tela inicial. Só se você abriu pelo WhatsApp ou pelo Instagram e não vê essas opções: abra no Safari ou no navegador pelos três pontinhos dentro desse aplicativo e repita.\n\nDepois, abra pelo ícone Secretaria e entre com o mesmo e-mail e a mesma senha. Instalar não apaga nada. Se aparecer a janela de limite de acessos na primeira entrada pelo aplicativo, desconecte um aparelho antigo em Configurações para liberar a vaga.",
  },
  {
    guia: "Como navegar (Instrutor, Clube de Tiro, Despachante e Policial)",
    comoUsar:
      "No topo, dentro do cartão azul-marinho da Tiro Fácil, ficam os quatro grupos: Instrutor, Clube de Tiro, Despachante e Policial. Toque num grupo e a barra de baixo mostra só as guias dele.\n\nNo grupo Instrutor ficam: Guia, Credenciamento, Estudos, Cursos, Página, Simulado, Marketing, News, Armeiro e Docs. No Clube de Tiro ficam Clube e News. No Despachante ficam Despachante e News. No Policial ficam Policial, Finanças, Contatos, News e Socorros. A guia News é a mesma em todos os grupos.\n\nSe um número aparecer sobre a guia Docs, é documento vencendo ou vencido pedindo atenção.\n\nLogo abaixo do cartão azul-marinho, ao lado de Configurações e Sair, fica o botão Atualizar: toque nele quando a tela parecer antiga ou travada. Aparece a pasta de documentos animada por 2,5 segundos, uma vez só, enquanto a Secretaria busca a versão mais nova e recarrega sozinha; depois de recarregar, a animação não repete e nada é apagado.",
  },
  {
    guia: "Policial",
    comoUsar:
      "Ferramentas para o policial militar, civil, penal e federal. Na calculadora de serviço extra, escolha estado e corporação, lance os turnos do mês (RAS, PROEIS ou equivalente) e veja quanto vai entrar, quantas horas já fez e quanto falta para o teto de 120 horas. No Rio, a tabela do nível D já vem preenchida, e em São Paulo a DEJEM de praças; outro nível ou outro estado, digite o valor do seu turno. No botão Escala de serviço você informa o padrão de plantão (12x36, 24x72 e outros) e um dia de plantão seu: o calendário do mês pinta plantão e folga, você lança serviço extra, troca, local e valor por dia, vê o resumo do mês por tipo de serviço, com cor, lançamentos e total, o que já foi feito em verde e o previsto em laranja, o cartão Quando cai o dinheiro com o dia de pagamento de cada serviço e a próxima data, escolhe o lembrete do plantão, informa a data de praça para estimar o tempo de serviço envia a escala do mês pelo WhatsApp e coloca os plantões dos próximos 3 meses, com lembrete, direto na agenda do celular pelo botão Colocar na agenda do celular. No botão Estudo para promoção há uma trilha curta em 5 temas, legislação de armas, trânsito, penal e processo, direitos humanos e redação de relatório, com progresso marcado pelo próprio policial, o tempo de serviço vindo da data de praça da escala e, em cada tema da trilha, o botão Fazer questões deste tema, que abre o simulado só daquele tema em blocos, uma pergunta por vez, no estilo das provas oficiais publicadas, comentado e com fonte, rumo à meta de 50 questões por tema. Hoje o banco tem 46 questões por tema, prova do estado, Rio de Janeiro ou São Paulo, legislação de armas, trânsito, penal e processo, direitos humanos e redação de relatório, e o simulado completo sorteia até 10 de cada tema, 60 questões. O controle financeiro fica na guia Finanças, na barra de baixo do grupo Policial, com o cifrão: entradas e saídas por mês, saldo e o previsto dos serviços extras vindo da escala. No cartão Relatório e Depoimentos, dentro do Meu Painel, há duas partes que você troca no topo dele. Em Relatório de serviço, escolha um dos quatro modelos, ocorrência geral, abordagem ao CAC, prisão, apreensão e condução, ou apreensão de objeto/arma, preencha data, hora, unidade/viatura, guarnição, natureza, local, como tomou conhecimento, fato constatado, envolvidos, objetos apreendidos, providências, destino e assinatura, confira a prévia do texto pronto e toque em Enviar no WhatsApp para mandar o relatório a quem você escolher, já com a assinatura da Tiro Fácil no fim, ou em Copiar texto para colar onde precisar; dá para salvar o relatório neste aparelho e limpar os campos para o próximo. Em Depoimentos prestados, prepare o termo com a qualificação completa, nome, idade, estado civil, residência, profissão, local de trabalho e relação com as partes, o relato e as razões da ciência, envie o texto pronto pelo WhatsApp, copie ou salve como apontamento, lembrando que depoimento é oral e não pode ser levado por escrito pronto, a aba é para organizar apontamentos e registrar depois o que foi prestado; no registro de depoimento já prestado, anote data, local, delegacia ou fórum, número do BO ou processo, quem ouviu, resumo do que foi dito e próximo passo, e ele fica no histórico. Rascunhos, relatórios salvos e histórico ficam guardados só neste aparelho, sem ir para a plataforma, e o modelo não substitui o sistema oficial da corporação nem da delegacia.\n\nO botão Abordagem junta tudo num lugar só, em três partes que você troca no topo dele: Guia CAC e IAT, Modelos dos documentos e Simulado. O guia mostra, para conferir na rua, os documentos do deslocamento do CAC (CR, CRAF de cada arma e guia de tráfego), como é o transporte regular desmuniciado, o que a guia não autoriza e os sinais de irregularidade de verdade; no mesmo guia, com fundo laranja, quem é o IAT credenciado pela Polícia Federal, os documentos dele e a questão do porte. O primeiro botão do Painel do Policial é o atalho do Portal BNMP, do CNJ, para conferir mandado de prisão em aberto pelo nome ou CPF. As consultas ficam em botões lado a lado no topo do Painel e abrem logo abaixo deles: Mandados BNMP, Desaparecidos, painel público do Cadastro Nacional do Ministério da Justiça, Processos, pelo Jus.br do CNJ, CPF na Receita, Delegacia Virtual, com campo para enviar os endereços ao WhatsApp do cidadão, e Telefones úteis, tocáveis para ligar. Há ainda Primeiros socorros e torniquete e Direitos na folga e no serviço. Os contatos da unidade ficam na guia Contatos, na barra de baixo. Dentro do guia fica a orientação de conferência do IAT. A parte de modelos dos documentos mostra fotos reais, com dados apagados, de CR e CRAF digitais, guia de tráfego, CRAF SINARM de posse, guia de trânsito da arma de posse, modelos antigos e porte categoria defesa pessoal, e o que conferir em cada um. Documento do Exército tinha QR Code; documento atual da PF não tem.\n\nA parte do simulado traz situações reais de abordagem com gabarito explicado e fonte, para estudar e não errar a conduta.",
  },
  {
    guia: "Finanças (controle financeiro do policial)",
    comoUsar:
      "Guia com o cifrão na barra de baixo do grupo Policial, para organizar quanto entrou e quanto saiu em cada mês.\n\nNo topo você escolhe o mês e vê três quadros: Entradas, Saídas e Saldo daquele mês. Para lançar, escolha o tipo (Entrada ou Saída), o valor, uma descrição curta (por exemplo RAS, mercado ou parcela) e a data, e toque em Lançar. Para apagar um lançamento, toque no X ao lado dele.\n\nAs entradas dos serviços lançados na Escala de serviço somam sozinhas nos quadros e no saldo. Entrada manual também pode lançar abaixo. No topo, os botões Por mês, Por ano e Período específico mudam o intervalo mostrado; no ano, há gráfico de barras mês a mês.\n\nEmbaixo fica o quadro \"Quanto entrou em cada mês\", mês a mês, com quanto entrou, quanto saiu e o saldo; tocando num mês, você abre os lançamentos dele.\n\nOs lançamentos ficam guardados só neste aparelho, sem documento nem dado bancário na plataforma. Trocou de aparelho ou de navegador, eles não acompanham: lance sempre pelo mesmo aparelho.",
  },
  {
    guia: "Contatos (contatos da unidade)",
    comoUsar:
      "Guia na barra de baixo do grupo Policial para guardar os contatos da unidade: batalhão, delegacia da área, hospital de referência e quem mais precisar.\n\nInforme nome e número e toque em Adicionar contato. Na lista, toque no contato para ligar. Para apagar, toque no X ao lado. Os contatos ficam guardados só neste aparelho.",
  },
  {
    guia: "Guia",
    comoUsar:
      "É o guia rápido do instrutor de tiro: normas, provas, balística, prazos e histórias das armas, em perguntas e respostas.\n\nUse a barra de busca no topo para procurar por palavra-chave ou tema, ou toque numa categoria para abrir as perguntas dela. Toque numa pergunta para ver a resposta.\n\nNo topo ficam os botões de Instrutores credenciados, Psicólogos credenciados e Armeiros licenciados: toque num deles, escolha o estado no mapa do Brasil e veja a lista oficial daquele estado. No rodapé da guia ficam as Circulares da Polícia Federal, onde dá para anexar o PDF de uma circular nova.",
  },
  {
    guia: "Credenciamento",
    comoUsar:
      "Mostra os editais de credenciamento de IAT (instrutor de armamento e tiro) abertos no Brasil, com datas de inscrição e de prova por estado.\n\nToque na sigla do estado para ver o detalhe dele: prazos, o que é exigido e o link \"Ver fonte\", que abre a página oficial da Polícia Federal. Confira sempre o edital oficial antes de se inscrever, porque data pode mudar por retificação.",
  },
  {
    guia: "Estudos",
    comoUsar:
      "Plano de estudos de 8 semanas para a prova de credenciamento de IAT, semana por semana, com o que estudar em cada uma.\n\nSiga a ordem das semanas: cada uma prepara para a seguinte. Use junto com a guia Guia, onde ficam as perguntas e respostas dos temas da prova.",
  },
  {
    guia: "Cursos",
    comoUsar:
      "Para criar e acompanhar cursos e turmas: cadastre o curso, monte a turma e acompanhe os alunos de cada uma.\n\nO plano de treino fica no topo da guia, para você organizar as aulas práticas da turma.",
  },
  {
    guia: "Minha página",
    comoUsar:
      "É a sua página de instrutor, o link que você manda para o aluno agendar o laudo e preencher a ficha.\n\nCadastre seus dados, cidade, clube, fotos (perfil, capa e foto de cada arma) e as armas que você usa no laudo. Depois copie o link da página e divulgue no seu Instagram e WhatsApp.\n\nA página só entra no ar depois de conferida. Se trocar foto ou arma, salve e aguarde a atualização aparecer no link.",
  },
  {
    guia: "Simulado",
    comoUsar:
      "Aqui ficam os produtos para o seu aluno estudar para a prova teórica: Simulado Essencial, Simulado Avançado e o vídeo \"No Dia da Prova\", além do combo com tudo junto.\n\nNa guia você encontra os links de afiliado de cada produto, no passo a passo. Mande o link da página de simulados para o aluno escolher o produto; quando ele compra pelo seu link, a comissão é sua. Você não precisa se envolver com a prova do aluno: ele compra, recebe o acesso e estuda sozinho.\n\nO acesso do aluno é por código: quando o pagamento confirma, o sistema registra a compra e envia o código para o e-mail dele, guardando a data e a hora do envio. Quando ele entra com o e-mail e o código na página de acesso, o sistema registra o primeiro acesso, o último acesso e quantas vezes ele entrou. Quem comprou o vídeo ou o combo assiste ao vídeo “No Dia da Prova” na mesma página de acesso, no botão “Assistir ao vídeo” — vale para compra pela Kiwify e para compra direta pelo Asaas, sem área de membros. O simulado em si também abre depois dessa entrada com e-mail e código, por link temporário do nosso servidor, e reembolso, chargeback ou cancelamento pela administração corta o acesso. Os links diretos temporários que ficaram abertos sem código em 22/12/2026 foram fechados em 23/12/2026, por ordem do Felipe: link antigo compartilhado não abre mais o conteúdo, e vale só o acesso com e-mail e código. Assim dá para saber se o código chegou e se o aluno já conseguiu acessar; se ele não recebeu, ele pode pedir o reenvio na própria página de acesso, e o novo envio também fica registrado. Os e-mails comuns enviados pelo suporte (como o de parabéns pela compra) vão com cópia oculta para a equipe acompanhar o que foi enviado; e-mails com código de acesso ou código de verificação não levam cópia, para não expor a credencial do aluno.",
  },
  {
    guia: "Marketing",
    comoUsar:
      "Artes prontas para divulgar laudos e cursos nas redes sociais, certificado e textos prontos para postar.\n\nEscolha a arte, ajuste o texto com seus dias e horários de laudo e baixe para postar no Instagram e no status do WhatsApp.",
  },
  {
    guia: "Tiro Fácil News",
    comoUsar:
      "Notícias do dia sobre CAC e reação a assalto, com foto, atualizadas todo dia automaticamente. A primeira notícia abre em destaque e as outras ficam em cartões: toque em \"Ler na fonte\" para abrir a matéria original no site de quem publicou. Quando a matéria não tem foto na fonte, o cartão sai com a foto padrão da Tiro Fácil News avisando \"Essa notícia não tem foto!\".\n\nUse a barra de pesquisa para procurar uma palavra nas notícias. No botão \"Meus interesses\" você marca os temas que quer acompanhar (CAC, Reação a Assalto, Clube de tiro, Armas Apreendidas, Legislação e Decretos sobre Armas, Porte e Posse) ou escreve o seu próprio interesse e toca em Fixar: a plataforma busca as notícias desse tema para você, na hora e todo dia, até 5 temas escritos. A lista passa a mostrar só notícias dos seus interesses, que ficam guardados na sua conta; sem nenhum interesse, mostra tudo.\n\nNo topo da guia fica a nossa repórter do Tiro Fácil News, com o botão do Instagram oficial @tirofacil.oficial e os vídeos de notícia narrados por ela: toque num vídeo para assistir no Instagram, com a fonte da notícia escrita embaixo do título.\n\nO botão de atualizar, no topo, busca as notícias novas na hora.\n\nNo computador, uma janelinha flutuante no canto da tela passa as manchetes por cima de todas as guias. Ela pausa quando o mouse está sobre ela, pode ser recolhida para uma pílula ou fechada no X (fechada, só volta no dia seguinte). No celular ela não aparece.",
  },
  {
    guia: "Armeiro",
    comoUsar:
      "Lista de peças de cada arma, por marca e modelo, com a foto da arma e o botão \"Ver vista explodida no manual oficial\", que abre o manual do fabricante.\n\nProcure a marca, depois o modelo, e veja as peças com os nomes do manual. Se faltar uma arma, use o botão \"Anexar Manual\": o manual vai para revisão e só entra na lista depois de conferido.",
  },
  {
    guia: "Docs (meus documentos)",
    comoUsar:
      "A Tiro Fácil organiza todos os seus documentos na palma da sua mão. Aqui você anexa o CRAF das suas armas, as guias de trânsito, o porte instrucional, o porte de defesa pessoal, o certificado de instrutor e a portaria da sua publicação, em PDF ou foto.\n\nPara anexar: toque em \"Anexar documento\", escolha o tipo (CRAF SIGMA, para CAC ou militar; CRAF SINARM, de posse; guia de trânsito; porte instrucional; porte de defesa pessoal; certificado de instrutor; portaria de publicação; ou outro), informe o nome da arma quando for CRAF ou guia (o cartão aparece como \"CRAF Pistola PT92\" ou \"GT Pistola PT92\"), coloque a validade e escolha o arquivo.\n\nDocumento com validade avisa o vencimento com 37 dias de antecedência: o cartão ganha destaque, aparece um aviso no topo da guia, um número sobre a guia Docs na barra de baixo e um aviso no topo da Secretaria, igual ao de verificação em duas etapas, com botão para abrir seus documentos. Fechar esse aviso no X esconde só por hoje; no dia seguinte ele volta enquanto o documento estiver vencendo ou vencido. Na guia de trânsito a validade é obrigatória, justamente para o aviso funcionar.\n\nSeus documentos ficam guardados só na sua conta e só você, logado, consegue abrir. Para excluir, toque na lixeira do cartão e confirme.",
  },
  {
    guia: "Clube de Tiro",
    comoUsar:
      "Ferramentas do clube: Termo de Curso de Fundamentos Práticos, acervo e competições, página de despachante e o Gerenciador Tiro Fácil WhatsApp (atendimento por setor). Os dados do clube ficam atrás do botão \"Editar dados do clube\".\n\nNo Termo de Curso, informe só o WhatsApp do cliente e crie o termo: ele recebe um link, preenche nome e CPF, anexa o documento com foto e o termo preenchido volta para o painel, pronto para imprimir e assinar.\n\nNa Prova Interna Chá de Fraldas, lance o nome do inscrito, escolha a categoria (Pistola, Revólver ou Carabina/Fuzil), informe o tempo (por exemplo 1:23,45 ou só os segundos, 83,45), a pontuação e a penalidade em pontos (começa em 0), e toque em Adicionar ao ranking: a penalidade tira pontos da pontuação, a maior pontuação final fica na frente e, no empate, ganha o menor tempo. No ranking Geral, Pistola, Revólver e Carabina/Fuzil aparecem em seções separadas, cada categoria com suas próprias posições; use os botões Pistola, Revólver e Carabina/Fuzil para ver uma categoria só; Felipe Cruz, Leonardo Teixeira e Marcelo Pinto são da organização: aparecem em vermelho numa seção separada no final, fora do ranking Geral e das categorias, ordenados entre eles. PDF, WhatsApp e copiar também separam as categorias, incluem a organização no final e mostram pontuação, penalidade e final quando há penalidade. Dá para editar categoria e penalidade, excluir e limpar a prova para zerar. Os inscritos lançados antes das categorias foram colocados em Pistola, com penalidade 0, e continuam editáveis. Os lançamentos ficam guardados na sua conta.\n\nEm Competições e aplicativo do atleta, o QR Code grande do link único de cadastro aparece na tela: baixe a imagem ou toque em Imprimir para a recepção e deixe na recepção para o atleta apontar a câmera do celular; também dá para copiar o link ou enviar no WhatsApp: cada atleta tem uma conta única multi-clubes: cadastra uma vez com nome, WhatsApp e e-mail, cria a senha dele e entra no aplicativo; a identidade é uma só por e-mail/WhatsApp normalizados, então a mesma pessoa abrindo o link de clubes diferentes cai sempre na mesma conta, sem cadastro duplicado. Já logado, ao abrir o link de outro clube ele confirma “Adicionar clube” e o clube entra para a conta sem novo cadastro; deslogado, entra com e-mail ou WhatsApp e a senha (o código dele) e encontra a conta única com todos os clubes dela. No Início do aplicativo, Documentos, Minhas armas, Competições e Instalar Aplicativo são quatro cartões em grade 2 por 2, centralizados, só com ícone e título, sem descrição; tocando, abre a guia correspondente; abaixo dos cartões, Próximas competições vem antes de Documentos a vencer. No topo do aplicativo, o cartão de boas-vindas é estreito e centralizado, com metade do alvo dourado translúcido cortado na borda direita como detalhe, atrás do texto, e com o seletor de clube e o nome do clube inteiro cabendo sem cortar, sem repetir o nome do clube nas linhas entre o cartão do topo e o conteúdo das guias: documentos, armas pelo CRAF, GTs e alertas são da conta e valem para todos os clubes, enquanto competições, inscrições e histórico ficam separados por clube, conforme o clube selecionado; ao abrir Início, Provas ou Histórico, o aplicativo busca de novo, então check-in e resultado lançados pelo clube aparecem sem fechar o aplicativo. O clube não vê documentos privados do atleta (nem arquivo, nem tipo/validade na lista de atletas): só nome e WhatsApp para selecionar e os dados necessários da inscrição. Lá, na guia Documentos, ele cadastra a arma pelo CRAF e guarda CR e guia de trânsito em PDF ou foto da frente e do verso (a foto é lida no aparelho com ajuste de contraste, escala, recorte e rotação quando precisa; no CR antigo escaneado, número, titular, expedição — inclusive por extenso no rodapé — e validade vêm preenchidos e editáveis, marcados “Confira”): na guia, a conferência principal mostra só a validade (vencimento — fim do período, não a expedição), o endereço completo de origem, o endereço completo de destino e a arma vinculada automaticamente pelo número de série lido na tabela de produtos; número, titular, expedição, finalidade e as partes do endereço ficam em Detalhes opcionais, fechado. Ele confere e corrige o que estiver marcado “Confira” antes de guardar. CR e CRAF avisam faltando 60 dias, depois 30 dias e depois de 5 em 5 dias até vencer e já vencido; GT avisa faltando 37, 15, 7, 2 e 1 dia, no dia do vencimento e vencido; quem ativou as notificações também recebe no celular, sem número do documento, e tocando abre o documento para marcar Já protocolei meu processo e parar os avisos daquele documento, com desfazer no cartão: o botão Já protocolei só aparece quando o documento entra no prazo de vencimento (CR e CRAF faltando 60 dias ou menos, GT faltando 37 dias ou menos, ou já vencido) e some do cartão e do detalhe fora desse prazo, mantendo o desfazer se já estiver protocolado; os arquivos são privados e só o atleta abre. A arma é cadastrada pelo CRAF na guia Documentos (em Armas fica só o mapa): o atleta envia o CRAF em PDF ou foto da frente e do verso, o aplicativo lê os campos no aparelho dele, ele confere e corrige o que estiver marcado “Confira” e, ao salvar, a arma aparece direto no mapa de armas com o CRAF guardado — não precisa cadastrar a arma separadamente depois. A guia de trânsito pode ser anexada junto ou depois, na arma correspondente. Na guia Armas, cada arma é um cartão compacto com o ícone da arma em linha dourada conforme o tipo lido do CRAF (pistola, revólver, carabina/fuzil ou espingarda), com CRAF e todas as guias de trânsito dela no mesmo cartão — uma arma pode ter várias GTs para locais diferentes: o resumo mostra quantas são e o vencimento mais próximo, cada GT aparece só com o vencimento, sem o destino na tela inicial, e tocando no cartão ele expande com origem, destino completo, validade e botão Abrir de cada GT, além de editar dados e abrir o CRAF. Cada GT gera seu próprio alerta de vencimento. Na guia Documentos, os documentos guardados aparecem em cartões compactos com miniatura ou ícone, tipo, arma, validade e status, vários por tela; tocando num cartão, o detalhe abre sobre a lista com a visualização do arquivo, os campos lidos e Abrir/Excluir, sem ocupar a tela inteira. Na guia Documentos, os cartões ficam em pirâmide, nas seções CR, CRAF e GT, nessa ordem, cada uma com ícone e contagem: o CR, que é um só, fica fixo no centro da tela num cartão um pouco mais largo, e abaixo os CRAF e as GT ficam dois por linha no celular, em cartões do mesmo desenho com ícone próprio do tipo (CR carteira, CRAF mira, GT rota), sem escrito PDF, com a foto quando o documento é foto, título cabendo em até duas linhas, validade sempre numa linha só, altura do cartão conforme o conteúdo, sem espaço branco entre o título e a validade, e botões Abrir e Excluir alinhados na mesma linha; tocando no cartão ou no olho, o documento abre dentro do próprio aplicativo, e os alertas do Início são curtos (GT com nome da arma, destino curto e vencimento; CR/CRAF com tipo/arma e vencimento) e também abrem o documento ao tocar. Na guia Instalar Aplicativo, o atleta vê o ícone próprio Atleta Tiro Fácil e o passo a passo compacto em imagens, cabendo numa tela de celular, para deixar o aplicativo na tela inicial do iPhone (Safari) e do Android (Chrome), com botão de instalar quando o aparelho oferece; abrindo pelo ícone, ele cai direto no aplicativo do atleta, já no clube dele e com a sessão dele, nunca na Secretaria. O botão Atualizar fica visível no topo de todas as telas do aplicativo do atleta: ao tocar nele, aparece a animação do alvo (círculos acendendo de fora para dentro e o sinal de certo dourado no centro) por 2,5 segundos, uma vez só, enquanto o aplicativo atualiza e recarrega — depois de recarregar a animação não repete; na abertura normal não há atraso artificial — a mesma animação aparece só enquanto carrega de verdade e some assim que fica pronto, sem travar a entrada, e fica parada e discreta se o aparelho estiver com redução de movimento ativada. Na engrenagem de Ajustes ao lado do cadeado no topo, o atleta encontra os dados do cadastro, as notificações e a trava de segurança em cartões compactados e fechados, com título, estado e seta — tocando abre, tocando de novo fecha, um aberto por vez: em Dados do cadastro ele edita nome, WhatsApp e e-mail e envia para a Secretaria do clube selecionado autorizar — nada muda até aprovar; no painel do clube, em Competições e aplicativo do atleta, o pedido aparece com antes e depois campo a campo, Aprovar e aplicar muda o cadastro e avisa o atleta, Negar e manter conserva os dados atuais, e o atleta vê o status em Ajustes; documentos privados nunca aparecem nesse pedido. Lá ele também ativa a trava por aparelho/perfil com PIN + Face ID/passkey: ao trocar de tela, ir para segundo plano ou fechar, tem 15 minutos de tolerância para voltar direto; passou desse tempo, o servidor bloqueia documentos e armas até desbloquear com Face ID ou PIN. Ao tocar em Ativar trava com PIN, o resultado aparece no próprio cartão de Segurança, com sucesso ou o motivo do erro; dá para bloquear na hora, trocar o PIN e desativar a trava com o PIN atual; se esquecer o PIN, ele sai e entra de novo com e-mail ou WhatsApp e a senha da conta única. Para criar uma prova, cadastre nome, data, hora, local, descrição, categorias (Pistola, Revólver, Carabina/Fuzil e Espingarda), vagas e escolha a inscrição gratuita ou um valor da tabela fixa (R$ 30, R$ 40, R$ 50, R$ 60, R$ 70, R$ 80, R$ 90 ou R$ 100), vendo quanto fica para o clube e quanto fica para a Tiro Fácil em cada inscrição, e publique: cadastre uma vez o Pix do clube (chave, nome do recebedor e cidade) em Competições e aplicativo do atleta: ao se inscrever em prova paga, o atleta vê o QR Code e o copia e cola com o valor exato, paga direto para o clube e envia o comprovante em foto ou PDF pelo aplicativo; a vaga fica reservada por 24 horas aguardando confirmação, sem comprovante no prazo a vaga libera, e a inscrição só confirma quando você conferir o comprovante privado no cartão do inscrito e tocar em Aprovar e confirmar — negar libera a vaga e devolve qualquer crédito usado; sem Pix cadastrado, prova paga não aceita inscrição pelo aplicativo, e check-in só depois do pagamento confirmado. Cada inscrição paga confirmada, pelo aplicativo ou inscrita na hora, gera um lançamento no Financeiro das competições com a divisão da tabela; a parte da Tiro Fácil fica como saldo devido do clube para cobrança mensal posterior, cancelar a inscrição estorna o lançamento pendente e inscrição gratuita não gera lançamento. Falta: o atleta que não vai poder ir toca em Não vou poder ir — avisar falta no aplicativo antes da prova; se você aprovar em Conceder crédito, o valor pago vira crédito dele neste clube, com histórico para os dois lados, e a próxima inscrição usa o saldo parcial ou total automaticamente — cobrindo tudo confirma na hora, cobrindo parte ele paga só a diferença no Pix, e a parte nova da Tiro Fácil cai na proporção do Pix porque o crédito já gerou a parte dela quando foi pago; faltou sem avisar, use Registrar falta e o valor fica com o clube, sem crédito. O atleta é avisado por notificação quando o pagamento é aprovado ou negado e quando o crédito é liberado. ela aparece no aplicativo dos atletas vinculados ao seu clube. O atleta se inscreve com arma própria cadastrada ou arma cedida pelo clube escolhendo a categoria; na arma cedida pelo clube, modelo e calibre são obrigatórios para fechar a inscrição (o calibre não muda a categoria da prova), e na arma própria o modelo e o calibre do cadastro ficam guardados na inscrição. Na tela do clube, cada inscrito mostra categoria, arma, situação em português, código de check-in, data e hora da inscrição e do check-in e o WhatsApp quando houver, sem repetir “arma cedida pelo clube”. No dia, selecione o atleta já cadastrado ou inscreva na hora pelo nome e WhatsApp informando modelo e calibre da arma, faça check-in e lance tempo, pontos e penalidade nos campos com rótulo; inscrição antiga com arma cedida sem modelo/calibre completa os dois no cartão do inscrito antes do check-in; inscrição duplicada na mesma categoria, prova encerrada e vagas esgotadas são recusadas, e resultado de inscrição cancelada não é aceito. O resultado entra no ranking e no histórico dele: no Histórico do aplicativo, cada prova mostra a colocação do atleta na categoria (por exemplo 2º de 3, com medalha no pódio), pontos, tempo e penalidade, a evolução contra a prova anterior da mesma categoria (pontos, tempo e posição, com seta) e, no topo, o cartão Sua evolução em azul-marinho e dourado, com abas por categoria, números grandes de recorde, melhor tempo e média, gráfico de barras verticais de pontos por prova (barra dourada é a última, tempo embaixo da data), recorde e próxima meta em cartões de destaque e chamada para a próxima competição publicada; cada prova do histórico mostra Pontos, Tempo e Posição em números grandes. No Histórico, o atleta compartilha no Instagram em artes de story separadas: Compartilhar colocação em cada prova com resultado gera a imagem da colocação com pontos e tempo, e Compartilhar evolução no cartão Sua evolução gera a imagem da evolução igual à do aplicativo, com medalha da colocação, troféu do recorde, alvo da próxima meta e chama dos pódios seguidos; as duas levam no rodapé, acima da área inferior do story, a logo oficial da Tiro Fácil e Conheça a tirofacil.com.br, e abrem a folha de compartilhamento do celular (sem suporte, a imagem baixa para postar manualmente). No Histórico, título, abas de categoria, legenda do gráfico, recorde, próxima meta e chamada da próxima competição ficam centralizados, com botões de categoria do mesmo tamanho e texto numa linha só. Recorde, próxima meta, sequência de pódios e medalha de colocação usam ícones próprios em linha dourada e azul, sem emoji; a comparação com a prova anterior e a penalidade aparecem em vinho discreto, sem vermelho vivo destoando do cartão. Os textos do Histórico e dos cartões de Provas são curtos, em linhas planejadas e com fonte que se ajusta à largura do celular, sem palavra solta pulando para a linha de baixo. Na guia Provas, cada competição fica num cartão compacto fechado com o título inteiro na própria linha, sem reticências, a data e a hora com o selo pequeno Encerrada ou Em andamento ao lado, as categorias em selinhos que quebram de linha dentro do cartão sem vazar para a direita, o clube ou local em linha curta própria sem cortar e a inscrição resumida; tocando no cartão abrem regras, detalhes e inscrição, o botão Ranking é pequeno e abre o ranking; tocando de novo em Fechar ranking, com o olho riscado, ele fecha e as competições encerradas ficam recolhidas atrás do botão estreito Competições encerradas, em destaque azul-marinho e dourado com ícone de troféu. Depois de encerrar a prova, ela sai da lista principal e fica recolhida no botão Competições executadas: toque nesse botão para abrir as provas já realizadas e, tocando numa delas, ver inscritos, resultados, ranking e gerar o PDF. O ranking mostra o selo Prova em andamento enquanto a prova está publicada (ranking parcial) e Prova encerrada depois de encerrar (ranking final), no aplicativo do atleta, na Secretaria e no PDF, com modelo e calibre da arma de cada atleta em linha pequena e organizada. No Ranking toque em Gerar PDF do ranking para baixar o PDF por categoria, com modelo e calibre, pontos, penalidade, pontuação final e tempo, no mesmo padrão do Chá de Fraldas, ou em Compartilhar PDF no WhatsApp para enviar o arquivo ao grupo de Filiados; o PDF traz no cabeçalho o nome completo e o CNPJ do clube cadastrados nas configurações, a logo do clube quando houver e a logo da Tiro Fácil, e não leva CR nem WhatsApp dos atletas. No aplicativo do atleta, em Ajustes (engrenagem ao lado do cadeado no topo) e em Provas, o botão Ativar notificações liga os avisos naquele aparelho (no iPhone, só com o aplicativo instalado na tela inicial e aberto pelo ícone Atleta): CR e CRAF vencendo avisam faltando 60 dias, depois 30 dias e de 5 em 5 dias até vencer e já vencido; GT avisa faltando 37, 15, 7, 2 e 1 dia, no dia e vencido; sem número do documento, tocando abre o documento para marcar Já protocolei e parar os avisos, com desfazer — o botão Já protocolei só aparece no prazo de vencimento (CR e CRAF faltando 60 dias ou menos, GT faltando 37 dias ou menos, ou já vencido) e some do cartão e do detalhe fora desse prazo, mantendo o desfazer se já estiver protocolado; ao publicar uma competição, os atletas vinculados ao clube que ativaram são avisados; ao encerrar a prova, o ranking publicado avisa os inscritos com resultado e quem ficou em 1º, 2º ou 3º de cada categoria recebe a própria posição e os pontos na notificação. Quem não ativar não recebe, e dá para desativar no mesmo cartão. Na tela da competição publicada, o clube vê quantos atletas vinculados ativaram as notificações e pode tocar em Avisar atletas para avisar de novo quem ativou depois da publicação, no máximo uma vez a cada 10 minutos; ao criar já publicada ou publicar, a tela informa quantos receberam o aviso ou se ninguém ativou ainda. Se um atleta ativou e não recebe, peça para abrir o aplicativo do atleta pelo ícone instalado: ao abrir, ele ressincroniza a assinatura daquele aparelho sozinho e o cartão de Notificações fica em Ajustes, fora da tela de Início, e é compacto, com o estado numa linha (Ativadas, Desativadas ou Reativar) e os botões Enviar teste, Reativar e Desativar pequenos e lado a lado; o estado real do servidor (conta, clube vinculado, aparelhos salvos e se aquele aparelho está confirmado) fica atrás de Detalhes do servidor, no próprio cartão; se não estiver confirmado, o botão Reativar refaz a assinatura e o botão Enviar teste manda a notificação só para aquele aparelho: feche ou minimize o aplicativo e confira a faixa ou a Central de Notificações, porque com o aplicativo aberto o iPhone pode guardar o aviso sem mostrar a faixa. Reativar no mesmo aparelho não cria aparelho novo na contagem. Cada clube assinante tem link, provas e rankings isolados; o atleta pode estar em vários clubes com a mesma conta, e um clube não enxerga as provas, inscrições ou histórico dele em outro clube. Para competição entre clubes, cada clube cadastra sua prova local marcando Competição entre clubes com o mesmo código de grupo, adiciona o vídeo das regras da prova por link ou arquivo enviado e informa o IAT e a Portaria. O atleta assiste ao vídeo das regras e vê o IAT e a Portaria no aplicativo. Ao lançar tempo, pontuação e penalidade de uma prova entre clubes, envie também a foto do alvo e toque em Finalizar resultado: sem a foto, o resultado não finaliza. O ranking conjunto entre clubes só conta resultados finalizados com foto do alvo; a foto pode ser aberta no ranking e no histórico.\n\nNa campanha mensal, a inscrição é por link (nome, CR, modelo da arma e calibre) e a pontuação com foto do alvo entra depois, por link pessoal; o ranking só conta após a aprovação do instrutor.",  },
  {
    guia: "Despachante",
    comoUsar:
      "Ferramentas do despachante: consulta de processos na Polícia Federal, Contrato / Termo de autorização gov.br, Declaração de residência e as ferramentas \"I Hate PDFs\" (juntar e compactar PDFs).\n\nNa consulta de processos, cadastre o cliente uma vez e use a extensão do Chrome no computador para consultar o andamento; o botão de enviar status manda a mensagem pronta para o WhatsApp do cliente.\n\nNo termo gov.br e na declaração de residência, informe só o WhatsApp do cliente para gerar o link: ele preenche e assina pelo celular, e o documento volta para o painel em PDF, pronto para imprimir.",
  },
  {
    guia: "Configurações e aparelhos conectados",
    comoUsar:
      "Em Configurações você edita seu perfil, preenche os dados dos termos uma vez só e vê os aparelhos conectados à sua conta, podendo renomear cada um (por exemplo, \"PC do escritório\") e desconectar um aparelho para liberar a vaga na hora.\n\nNo Preenchimento dos termos você deixa prontos, num lugar só, os dados que as guias usam: nome, CNPJ, CR, logo e assinatura do instrutor para o Termo de Curso da guia Clube de Tiro, e nome, CPF ou CNPJ, CR, logo e assinatura para os termos do despachante. O que já estava salvo nas guias continua salvo e aparece nas Configurações; salvar num lugar vale no outro.\n\nAtenção: cada navegador conta como um aparelho. No mesmo computador, entre sempre pelo mesmo navegador (por exemplo, só pelo Chrome) para não ocupar outra vaga. Trocou de navegador ou de computador? Desconecte o aparelho antigo da lista para liberar a vaga.\n\nSe aparecer a janela \"Limite de acessos\" ao entrar, desconecte um aparelho da lista para liberar a vaga, ou compre um acesso extra pelo botão da própria janela.\n\nAo trocar a senha ou confirmar a verificação em duas etapas, toque no olho dentro do campo para conferir o que digitou; toque de novo para ocultar.",
  },
];
type TipoSac = "bug" | "correcao" | "sugestao";
const SAC_TIPOS: { value: TipoSac; label: string }[] = [
  { value: "bug", label: "Bug — algo não funciona" },
  { value: "correcao", label: "Correção de informação" },
  { value: "sugestao", label: "Sugestão de melhoria" },
];

function AjudaButton() {
  const [aberto, setAberto] = useState(false);
  const promptInstalarRef = useRef<any>(null);
  const [, setPodeInstalar] = useState(false);
  const [jaInstalado, setJaInstalado] = useState(false);
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as any).standalone === true;
    setJaInstalado(standalone);
    const aoPrompt = (e: Event) => {
      e.preventDefault();
      promptInstalarRef.current = e;
      setPodeInstalar(true);
    };
    const aoInstalar = () => {
      setJaInstalado(true);
      setPodeInstalar(false);
      promptInstalarRef.current = null;
    };
    window.addEventListener("beforeinstallprompt", aoPrompt);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPrompt);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);
  const [dicaInstalar, setDicaInstalar] = useState("");
  const [setaIos, setSetaIos] = useState(false);
  async function instalarSecretaria() {
    if (jaInstalado) return;
    // iPhone: NAO usar a folha de compartilhamento (ela nao mostra
    // Adicionar a Tela de Inicio); mostrar a seta para o Compartilhar
    // nativo do Safari, na barra inferior.
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) { setAberto(false); setSetaIos(true); return; }
    const prompt = promptInstalarRef.current;
    if (prompt) {
      await prompt.prompt();
      const escolha = await prompt.userChoice.catch(() => null);
      if (escolha?.outcome === "accepted") setJaInstalado(true);
      promptInstalarRef.current = null;
      setPodeInstalar(false);
      return;
    }
    setGuiaAberta("Instalar Aplicativo");
    setDicaInstalar("Toque nos três pontinhos do navegador e em Instalar aplicativo ou Adicionar à tela inicial.");
  }
  const [guiaAberta, setGuiaAberta] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoSac>("bug");
  const [mensagem, setMensagem] = useState("");
  const [contato, setContato] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const enviar = useMutation({
    mutationFn: async () =>
      await api.enviarAjudaSac({ tipo, mensagem: mensagem.trim(), contato: contato.trim() }),
    onSuccess: (res) => {
      if (res.ok) {
        setErr("");
        setMsg(res.message ?? "Mensagem enviada ao SAC. Obrigado!");
        setMensagem("");
        setContato("");
      } else {
        setMsg("");
        setErr(res.message ?? "Não foi possível enviar. Tente de novo.");
      }
    },
    onError: () => {
      setMsg("");
      setErr("Falha de conexão ao enviar. Confira a internet e toque em Enviar de novo.");
    },
  });

  function handleEnviar() {
    if (mensagem.trim().length < 10) {
      setMsg("");
      setErr("Escreva um pouco mais: pelo menos 10 caracteres, para a gente entender o que aconteceu.");
      return;
    }
    // O SAC só responde por e-mail: se informar um contato, precisa ser e-mail.
    if (contato.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contato.trim())) {
      setMsg("");
      setErr("Informe um e-mail válido para o SAC responder — o SAC só responde por e-mail.");
      return;
    }
    setErr("");
    enviar.mutate();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label={aberto ? "Fechar ajuda" : "Ajuda"}
        className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-white shadow-[0_16px_32px_-12px_rgba(11,34,57,0.7)] ring-2 ring-[var(--brand-orange)] lg:bottom-24 lg:right-6"
      >
        <HelpCircle aria-hidden="true" className="h-5 w-5 text-[var(--brand-orange)]" />
        Ajuda
      </button>
      {setaIos && <CartaoInstalarIos nomeApp="Secretaria" aoFechar={() => setSetaIos(false)} />}
      {aberto && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/50 px-4 py-6"
          role="dialog"
          aria-label="Ajuda da Secretaria Pista Quente"
        >
          <div className="mx-auto w-full max-w-lg rounded-3xl bg-[var(--surface)] p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
                  Ajuda
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                  Como usar cada ferramenta da Secretaria — e, se algo estiver
                  errado, fale com o SAC.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAberto(false)}
                aria-label="Fechar ajuda"
                className="shrink-0 rounded-full border border-[var(--border)] p-2"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void instalarSecretaria()}
              disabled={jaInstalado}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0b2239] px-4 py-4 font-[family-name:var(--font-display)] text-lg font-extrabold text-white ring-2 ring-[var(--brand-orange)] disabled:opacity-70"
            >
              <Download aria-hidden="true" className="h-6 w-6" />
              {jaInstalado ? "✓ Já instalado neste aparelho" : "Instalar agora"}
            </button>
            {!jaInstalado && (
              <p className="mt-2 text-center text-sm leading-relaxed text-[var(--dim)]">
                {dicaInstalar ||
                  "Android: toque e confirme. iPhone: toque e siga as imagens."}
              </p>
            )}

            <h3 className="mt-5 font-[family-name:var(--font-display)] text-base font-bold">
              Como usar cada ferramenta
            </h3>
            <ul className="mt-2 space-y-2">
              {AJUDA_GUIAS.map(({ guia, comoUsar }) => (
                <li key={guia} className="overflow-hidden rounded-2xl border border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setGuiaAberta((v) => (v === guia ? null : guia))}
                    aria-expanded={guiaAberta === guia}
                    className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left font-[family-name:var(--font-display)] text-sm font-bold"
                  >
                    {guia}
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 transition-transform ${guiaAberta === guia ? "rotate-180" : ""}`}
                    />
                  </button>
                  {guiaAberta === guia && (
                    <p className="whitespace-pre-line border-t border-[var(--border)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
                      {comoUsar}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <h3 className="mt-6 font-[family-name:var(--font-display)] text-base font-bold">
              Falar com o SAC
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              Avise um bug, uma informação errada ou mande uma sugestão de
              melhoria. A mensagem vai para o e-mail do SAC
              (suporte@tirofacil.com.br).
            </p>
            <label className="mt-3 block text-sm font-bold" htmlFor="ajuda-sac-tipo">
              O que é?
            </label>
            <select
              id="ajuda-sac-tipo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoSac)}
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-orange)]"
            >
              {SAC_TIPOS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <label className="mt-3 block text-sm font-bold" htmlFor="ajuda-sac-mensagem">
              Mensagem
            </label>
            <textarea
              id="ajuda-sac-mensagem"
              value={mensagem}
              onChange={(e) => setMensagem(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="Ex.: o botão de psicólogos não abre no meu celular."
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-orange)]"
            />
            <label className="mt-3 block text-sm font-bold" htmlFor="ajuda-sac-contato">
              Seu e-mail (opcional)
            </label>
            <input
              id="ajuda-sac-contato"
              type="email"
              value={contato}
              onChange={(e) => setContato(e.target.value)}
              maxLength={120}
              placeholder="Para o SAC responder você por e-mail"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--brand-orange)]"
            />
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              O SAC só responde por e-mail.
            </p>
            {err && <p className="mt-3 text-sm font-bold text-red-700">{err}</p>}
            {msg && <p className="mt-3 text-sm font-bold text-green-700">{msg}</p>}
            <button
              type="button"
              onClick={handleEnviar}
              disabled={enviar.isPending}
              className="mt-4 w-full rounded-xl bg-[#0b2239] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-white disabled:opacity-60"
            >
              {enviar.isPending ? "Enviando…" : "Enviar ao SAC"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
export type Tab = "guia" | "credenciamento" | "estudos" | "marketing" | "cacnews" | "pagina" | "simulado" | "cursos" | "clube" | "processos" | "armeiro" | "documentos" | "policial" | "financas" | "contatos" | "socorros";

// Todas as guias aparecem sempre, todas com o mesmo visual na barra
// azul-marinho da marca (ícone + rótulo curto); só a guia aberta ganha
// o destaque âmbar.
export const ALL_TABS: [Tab, string, string, LucideIcon][] = [
  ["guia", "Guia", "Guia do instrutor", BookOpen],
  ["credenciamento", "Cred.", "Credenciamento", GraduationCap],
  ["estudos", "Estudos", "Plano de estudos para o credenciamento", ListChecks],
  ["cursos", "Cursos", "Cursos e turmas", CalendarDays],
  ["clube", "Clube", "Clube de Tiro", Building2],
  ["processos", "Desp.", "Despachante", FileSearch],
  ["pagina", "Página", "Minha página", FileText],
  ["simulado", "Simul.", "Simulado", Target],
  ["marketing", "Mkt.", "Marketing", Megaphone],
  ["cacnews", "News", "Tiro Fácil News", Newspaper],
  ["armeiro", "Armeiro", "Armeiro — lista de peças", Wrench],
  ["documentos", "Docs", "Documentos do instrutor", Files],
  ["policial", "Meu Painel", "Policial militar, civil, penal e federal", ShieldCheck],
  ["financas", "Finanças", "Controle financeiro do policial", DollarSign],
  ["contatos", "Contatos", "Contatos da unidade", Users],
  ["socorros", "Socorros", "Primeiros socorros e torniquete", HeartPulse],
];

// Navegação em 3 grupos (2026-12-11, prévia aprovada pelo Felipe, "se
// ficar ruim a gente volta como estava"; desde 2026-12-11 16:40 vale no
// PC também, "exatamente igual do móbile", revertendo a decisão de
// 2026-12-10 de que o PC não mudava): a barra de cima mostra só os 3
// grupos (Instrutor, Clube de Tiro e Despachante) e a barra fixa de
// baixo mostra só as sub-guias do grupo ativo, no PC e no celular.
// - A guia Armeiro entrou depois da prévia e fica no grupo Instrutor —
//   sem ela, o Armeiro sumiria da navegação do celular.
// - Circulares NÃO volta: saiu da barra e foi para o rodapé da Guia do
//   instrutor (2026-12-11); o grupo Instrutor tem News no lugar.
// - Clube de Tiro e Despachante são os próprios: cada grupo tem só a
//   sua guia como sub-guia (a prévia dividia os cartões de dentro em
//   sub-guias, mas em produção eles continuam dentro da guia).
// - News (CAC News) fica nos 3 grupos (pedido do Felipe, 2026-12-11
//   13:51): é a MESMA guia nos 3 grupos, não uma cópia. Por isso o
//   grupo ativo é lembrado à parte em "iat-group": abrir News a partir
//   do Clube mantém o grupo Clube, a partir do Despachante mantém
//   Despachante, e recarregar volta para o mesmo grupo e a mesma
//   sub-guia. Sem grupo lembrado, News cai no Instrutor (groupOfTab).
export type GroupKey = "instrutor" | "clube" | "despachante" | "policial";

export const MOBILE_GROUPS: {
  key: GroupKey;
  label: string;
  icon: LucideIcon;
  tabs: Tab[];
}[] = [
  {
    key: "instrutor",
    label: "Instrutor",
    icon: UserCheck,
    tabs: ["guia", "credenciamento", "estudos", "cursos", "pagina", "simulado", "marketing", "cacnews", "armeiro", "documentos"],
  },
  { key: "clube", label: "Clube de Tiro", icon: Building2, tabs: ["clube", "cacnews"] },
  { key: "despachante", label: "Despachante", icon: FileSearch, tabs: ["processos", "cacnews"] },
  // Grupo Policial (13/12/2026, pedido do Felipe): militar e civil, com
  // servico extra, guia de abordagem ao CAC e simulado de estudo; Docs,
  // Armeiro e News sao as mesmas guias dos outros grupos.
  { key: "policial", label: "Policial", icon: ShieldCheck, tabs: ["policial", "financas", "contatos", "cacnews", "socorros"] },
];

// Grupo de uma guia (a guia salva em "iat-tab" já traz o grupo junto:
// recarregar a página volta para o mesmo grupo e a mesma sub-guia).
// News pertence aos 3 grupos: sem grupo lembrado, cai no Instrutor
// (primeiro grupo que a contém).
export function groupOfTab(tab: Tab): GroupKey {
  return MOBILE_GROUPS.find((g) => g.tabs.includes(tab))?.key ?? "instrutor";
}

// Grupo ativo inicial: o grupo lembrado em "iat-group" vale
// mais que a guia — News pode ter vindo do Clube ou do Despachante.
// Sem grupo lembrado (primeira vez ou dado antigo), deriva da guia.
export function resolveInitialGroup(
  savedGroup: string | null,
  tab: Tab,
): GroupKey {
  if (
    savedGroup === "instrutor" ||
    savedGroup === "clube" ||
    savedGroup === "despachante" ||
    savedGroup === "policial"
  ) {
    return savedGroup;
  }
  return groupOfTab(tab);
}

// Grupo efetivo: o grupo lembrado, salvo quando a guia aberta
// não pertence a ele — aí deriva da guia para a barra não ficar vazia/errada.
export function effectiveGroup(group: GroupKey, tab: Tab): GroupKey {
  const tabs = MOBILE_GROUPS.find((g) => g.key === group)?.tabs ?? [];
  return tabs.includes(tab) ? group : groupOfTab(tab);
}

// ---------------------------------------------------------------------------
// Acesso ao simulado com codigo por compra — pagina publica, sem login e
// sem area de membros da Kiwify. O aluno digita o e-mail da compra + o
// codigo que chegou no e-mail dele e ve so os produtos que comprou.
// ---------------------------------------------------------------------------
type GrantedProduct = {
  key: string;
  nome: string;
  preco: string;
  url: string | null;
};

function SimuladoAccessView() {
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [err, setErr] = useState("");
  const [produtos, setProdutos] = useState<GrantedProduct[] | null>(null);
  const [nome, setNome] = useState("");
  const [resendMsg, setResendMsg] = useState("");

  const acesso = useMutation({
    mutationFn: async () => await api.simuladoAcesso({ email, codigo }),
    onSuccess: (res) => {
      if (res.ok) {
        setErr("");
        setProdutos(res.produtos ?? []);
        setNome(res.nome ?? "");
      } else {
        setProdutos(null);
        setErr(res.message);
      }
    },
    onError: () => {
      setProdutos(null);
      setErr("Não foi possível conferir o acesso. Tente de novo.");
    },
  });

  const reenviar = useMutation({
    mutationFn: async () => await api.simuladoReenviarCodigo({ email }),
    onSuccess: (res) => setResendMsg(res.message),
    onError: () => setResendMsg("Não foi possível reenviar o código. Tente de novo."),
  });

  return (
    <div className="mx-auto flex min-h-[80vh] w-full max-w-sm flex-col justify-center px-5 py-8 lg:max-w-2xl">
      <BrandHero>
        <h1 className="mt-3 text-center font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight text-white">
          Acesso ao simulado
        </h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-[#b9cbdc]">
          Digite o e-mail da compra e o código que chegou no seu e-mail para
          abrir o simulado que você comprou — sem precisar entrar na área de
          membros da Kiwify.
        </p>
      </BrandHero>

      {produtos === null ? (
        <form
          className="mt-5 flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            setErr("");
            setResendMsg("");
            if (!email.trim() || !codigo.trim()) {
              setErr("Informe o e-mail da compra e o código de acesso.");
              return;
            }
            acesso.mutate();
          }}
        >
          <div>
            <label htmlFor="sim-acesso-email" className="text-sm font-medium">
              E-mail da compra
            </label>
            <input
              id="sim-acesso-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="o mesmo e-mail usado na compra"
              className={loginInputCls}
            />
          </div>
          <div>
            <label htmlFor="sim-acesso-codigo" className="text-sm font-medium">
              Código de acesso
            </label>
            <CampoSenha
              rotuloOlho="código"
              id="sim-acesso-codigo"
              autoComplete="one-time-code"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              placeholder="o código que chegou no seu e-mail"
              className={loginInputCls}
            />
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              O código chegou no e-mail da compra logo após o pagamento ser
              aprovado. Ele também pode ser o ID do pedido da Kiwify.
            </p>
          </div>
          {err && (
            <p role="alert" className="text-sm text-red-600">
              {err}
            </p>
          )}
          <button
            type="submit"
            disabled={acesso.isPending}
            className="rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)] disabled:opacity-60"
          >
            {acesso.isPending ? "Conferindo…" : "Acessar o simulado"}
          </button>
          <button
            type="button"
            onClick={() => {
              setResendMsg("");
              if (!email.trim()) {
                setErr("Informe o e-mail da compra para reenviar o código.");
                return;
              }
              reenviar.mutate();
            }}
            disabled={reenviar.isPending}
            className="px-4 py-2 text-sm font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4 disabled:opacity-60"
          >
            {reenviar.isPending ? "Enviando…" : "Não recebi o código — reenviar"}
          </button>
          {resendMsg && (
            <p className="text-center text-sm font-medium text-green-700 dark:text-green-400">
              {resendMsg}
            </p>
          )}
        </form>
      ) : (
        <div className="mt-5 flex flex-col gap-3">
          <p className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm font-medium">
            Acesso liberado{ nome ? ` — olá, ${nome}!` : "!"} Estes são os
            produtos da sua compra:
          </p>
          {produtos.map((p) => (
            <div
              key={p.key}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-[family-name:var(--font-display)] text-base font-bold">
                  {p.nome}
                </h2>
                <span className="shrink-0 font-[family-name:var(--font-display)] text-base font-bold">
                  {p.preco}
                </span>
              </div>
              {p.url && p.key === "video" ? (
                <div className="mt-3">
                  <video
                    src={p.url}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full rounded-xl bg-black"
                  />
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 block rounded-xl bg-[var(--accent)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
                  >
                    Assistir ao vídeo
                  </a>
                </div>
              ) : p.url ? (
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 block rounded-xl bg-[var(--accent)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
                >
                  Abrir o simulado
                </a>
              ) : (
                <p className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                  Não foi possível liberar este item agora. Saia e entre de
                  novo com seu e-mail e código, ou fale com o suporte.
                </p>
              )}
            </div>
          ))}
          <p className="text-center text-sm text-[var(--dim)]">
            Suporte:{" "}
            <a
              href="mailto:suporte@tirofacil.com.br"
              className="font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
            >
              suporte@tirofacil.com.br
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

// Link direto antigo do Essencial (tirofacil.com.br/simulado-essencial):
// cancelado a pedido do Felipe em 09/12/2026 — o aluno Edgard ja usou
// o simulado, ja fez a prova que precisava e ja foi. Quem abre o link
// antigo ve "link expirado", com o preco e o caminho para comprar e
// acessar com o codigo. Para o link mostrar isto, a regra de
// redirecionamento do Cloudflare para /simulado-essencial precisa
// estar desativada, para o pedido chegar aqui.
function ExpiredSimuladoLinkView() {
  return (
    <div className="mx-auto flex min-h-[80vh] w-full max-w-sm flex-col justify-center px-5 py-8 lg:max-w-2xl">
      <BrandHero>
        <h1 className="mt-3 text-center font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight text-white">
          Link expirado
        </h1>
        <p className="mt-3 text-center text-sm leading-relaxed text-[#b9cbdc]">
          Este link de acesso ao Simulado Essencial expirou.
        </p>
      </BrandHero>
      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm">
        <p className="text-sm leading-relaxed">
          O Simulado Essencial custa <strong>R$ 49,97</strong> — e este link
          já foi bastante utilizado gratuitamente. Para acessar o simulado,
          compre pelo botão abaixo: o pagamento é confirmado na hora e o
          código de acesso chega no seu e-mail.
        </p>
        <a
          href="https://pay.kiwify.com.br/GXoQADC"
          target="_blank"
          rel="noreferrer"
          className="rounded-xl bg-[var(--accent)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold text-[var(--on-accent)]"
        >
          Comprar o Simulado Essencial — R$ 49,97
        </a>
        <a
          href="/acesso-simulado"
          className="rounded-xl border border-[var(--border)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm"
        >
          Já comprei — acessar com o código
        </a>
        <p className="text-center text-sm text-[var(--dim)]">
          Suporte:{" "}
          <a
            href="mailto:suporte@tirofacil.com.br"
            className="font-bold text-[var(--text)] underline decoration-[var(--brand-orange)] decoration-2 underline-offset-4"
          >
            suporte@tirofacil.com.br
          </a>
        </p>
      </div>
    </div>
  );
}

export function App() {
  const [logged, setLogged] = useState(
    () => localStorage.getItem("iat-logged") === "1",
  );
  const [email, setEmail] = useState(
    () => localStorage.getItem("iat-email") ?? "",
  );
  // Guia ativa lembrada neste aparelho (2026-12-10, pedido do Felipe):
  // ao atualizar a pagina (F5) a Secretaria volta para a mesma guia
  // onde estava (ex.: Despachantes) em vez de voltar para a Guia.
  // So o nome da guia fica guardado, nada de dados de clientes.
  const [tab, setTab] = useState<Tab>(() => {
    const salvo = localStorage.getItem("iat-tab");
    return ALL_TABS.some(([key]) => key === salvo) ? (salvo as Tab) : "guia";
  });

  useEffect(() => {
    localStorage.setItem("iat-tab", tab);
  }, [tab]);

  // Grupo ativo, lembrado à parte em "iat-group" (2026-12-11):
  // News está nos 3 grupos, então a guia sozinha não diz o grupo —
  // o grupo escolhido é guardado e volta no refresh junto com a guia.
  const [groupState, setGroupState] = useState<GroupKey>(() =>
    resolveInitialGroup(localStorage.getItem("iat-group"), tab),
  );

  useEffect(() => {
    localStorage.setItem("iat-group", groupState);
  }, [groupState]);

  const group = effectiveGroup(groupState, tab);
  const groupTabs: [Tab, string, string, LucideIcon][] = (
    MOBILE_GROUPS.find((g) => g.key === group)?.tabs ?? ["guia"]
  ).map((key) => ALL_TABS.find(([k]) => k === key)!);

  // Trocar de grupo vai para a primeira sub-guia do
  // grupo e volta ao topo, como na prévia aprovada. Trocar de sub-guia
  // também volta ao topo.
  function selectGroup(g: GroupKey) {
    setGroupState(g);
    const first = MOBILE_GROUPS.find((x) => x.key === g)?.tabs[0];
    if (first) setTab(first);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selectSub(t: Tab) {
    // Trava o grupo que está na tela: News está nos 3 grupos, então
    // trocar de sub-guia não pode deixar o grupo salvo apontar para
    // outro grupo (ex.: abrir News no Instrutor e o grupo pular para
    // o Clube, que era o grupo salvo de antes).
    setGroupState(group);
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // A cada abertura, a área confere se a assinatura continua ativa:
  // atrasada, cancelada, reembolsada ou com chargeback, o acesso fecha e
  // a tela mostra os links de renovação.
  // Aviso de vencimento da guia de trânsito (37 dias): selo na guia
  // Docs quando algum documento está vencendo ou vencido.
  const documentosQuery = useQuery({
    queryKey: ["documentos"],
    queryFn: () => api.listDocumentos(),
    enabled: logged,
    staleTime: 5 * 60 * 1000,
  });
  const documentosComAlerta = (documentosQuery.data?.documentos ?? []).filter(
    (d: { alerta: string | null }) => d.alerta,
  ).length;

  const subQuery = useQuery({
    queryKey: ["my-subscription", email],
    queryFn: () => api.getMySubscription({ email }),
    enabled: logged && !!email,
  });
  const subStatus = subQuery.data?.found ? subQuery.data.status : "";
  const accessBlocked =
    logged &&
    !!email &&
    (BLOCKED_STATUSES.includes(subStatus) ||
      subStatus === "pendente_manual" ||
      subStatus === "aguardando_primeiro_acesso");

  function logout() {
    // Saída padrão (11/12/2026): encerra a sessão também no servidor.
    // Antes o "Sair" só limpava o localStorage e a sessão sobrevivia
    // no servidor até expirar (30 dias). O /api/logout não exige
    // sessão, então não há 401 aqui — sem risco de voltar a chamar
    // logout em loop. Se a rede falhar, a saída local segue igual.
    void api.logout().catch(() => {});
    localStorage.removeItem("iat-logged");
    localStorage.removeItem("iat-email");
    setLogged(false);
    setEmail("");
  }

  // Sessão expirada — código padrão para todos os logins (11/12/2026):
  // qualquer 401 em qualquer chamada autenticada (transporte
  // compartilhado em api.ts) volta para a tela de login, para todas
  // as contas, sem depender de "Sair". A validação da abertura reusa
  // o subQuery que já existe: se o /api/me diz que não há sessão, o
  // app desloga em vez de montar a área logada e quebrar o render.
  useEffect(() => {
    const voltar = () => logout();
    window.addEventListener("spq-sessao-expirada", voltar);
    return () => window.removeEventListener("spq-sessao-expirada", voltar);
  }, []);

  useEffect(() => {
    if (logged && subQuery.isSuccess && !subQuery.data?.found) logout();
  }, [logged, subQuery.isSuccess, subQuery.data]);

  // Acesso ao simulado com codigo por compra (pagina publica, sem
  // login): /acesso-simulado. O link direto antigo do Essencial
  // (/simulado-essencial, ou ?expirado=1) mostra "link expirado".
  const pathName = window.location.pathname;
  const expiredParam =
    new URLSearchParams(window.location.search).get("expirado") ?? "";
  if (pathName === "/acesso-simulado" || pathName === "/acesso-simulado/") {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        {expiredParam === "1" ? <ExpiredSimuladoLinkView /> : <SimuladoAccessView />}
      </div>
    );
  }
  if (pathName === "/simulado-essencial" || pathName === "/simulado-essencial/") {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <ExpiredSimuladoLinkView />
      </div>
    );
  }

  // Página pública do cliente do despachante — hospedada aqui
  // (tirofacil.com.br/despachante/<slug>), com os anexos subindo para
  // o Google Drive do despachante conectado. Os atalhos antigos
  // /despachante-demo e /demonstracao-despachante abrem a demonstração
  // (ricardo-almeida) quando chegam aqui — para isso, as regras de
  // redirecionamento do Cloudflare precisam estar desativadas, para o
  // pedido chegar ao servidor em vez de ir para o muse.ai.
  const despachanteMatch = pathName.match(/^\/despachante\/([a-z0-9-]+)\/?$/);
  if (despachanteMatch?.[1]) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <DispatcherClientView slug={despachanteMatch[1]} />
      </div>
    );
  }
  if (pathName === "/despachante-demo" || pathName === "/despachante-demo/" ||
      pathName === "/demonstracao-despachante" || pathName === "/demonstracao-despachante/") {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <DispatcherClientView slug="ricardo-almeida" />
      </div>
    );
  }

  // Aplicativo do atleta: rota dedicada /atleta (abertura pelo ícone da
  // tela inicial) e link único de cadastro do clube, novo
  // (/atleta?atleta=<token>) ou antigo (/?atleta=<token>), sem login da
  // Secretaria. O contexto do clube fica guardado no aparelho para a
  // rota dedicada recuperar mesmo se o ícone abrir sem o token na URL;
  // a sessão continua no cookie do atleta. Nunca cai na raiz.
  const atletaTokenUrl = new URLSearchParams(window.location.search).get("atleta") ?? "";
  const ehRotaAtleta = window.location.pathname === "/atleta" || window.location.pathname === "/atleta/";
  let atletaToken = atletaTokenUrl;
  try {
    if (atletaTokenUrl) localStorage.setItem("atleta-clube-token", atletaTokenUrl);
    else atletaToken = localStorage.getItem("atleta-clube-token") ?? "";
  } catch { /* sem armazenamento, vale o token da URL */ }
  if (ehRotaAtleta || atletaTokenUrl) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <AtletaApp inviteToken={atletaToken} />
      </div>
    );
  }

  // Link público do termo do curso (guia Clube de Tiro): quem abre o
  // endereço com ?termo=<token> vê SÓ o formulário do termo — sem login,
  // sem as guias. O token é único, de uso único e expira em 72 horas.
  const termoToken =
    new URLSearchParams(window.location.search).get("termo") ?? "";
  if (termoToken) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <PublicTermView token={termoToken} />
      </div>
    );
  }

  // Link público do termo de autorização gov.br (guia Despachante):
  // quem abre o endereço com ?termo-gov=<token> vê SÓ o formulário do
  // termo — sem login, sem as guias. O token é único, de uso único e
  // expira em 72 horas. Mesmo fluxo do link do termo do curso.
  const termoGovToken =
    new URLSearchParams(window.location.search).get("termo-gov") ?? "";
  if (termoGovToken) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <PublicGovTermView token={termoGovToken} />
      </div>
    );
  }

  // Link público da Declaração de residência (guia Despachante):
  // quem abre o endereço com ?declaracao-residencia=<token> vê SÓ o
  // formulário da declaração — sem login, sem as guias. O token é
  // único, de uso único e expira em 72 horas. Mesmo fluxo do link do
  // termo gov.br.
  const residenciaToken =
    new URLSearchParams(window.location.search).get("declaracao-residencia") ?? "";
  if (residenciaToken) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <PublicResidenciaView token={residenciaToken} />
      </div>
    );
  }

  // Link público da campanha mensal de competição (guia Clube de Tiro):
  // quem abre o endereço com ?campanha=<token> vê SÓ o formulário de
  // inscrição — sem login, sem as guias. O link é multiuso e vale até
  // o fim do mês da campanha. Mesmo fluxo dos links dos termos.
  const campanhaToken =
    new URLSearchParams(window.location.search).get("campanha") ?? "";
  if (campanhaToken) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <PublicCampanhaView token={campanhaToken} />
      </div>
    );
  }

  // Link pessoal do resultado (passo 2 da campanha, 11/12/2026): quem
  // abre o endereço com ?resultado=<token> vê SÓ o envio da pontuação
  // com a foto do alvo — sem login, sem as guias. O link é único por
  // inscrição e vale até o encerramento da semana da prova.
  const resultadoToken =
    new URLSearchParams(window.location.search).get("resultado") ?? "";
  if (resultadoToken) {
    return (
      <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <PublicResultadoCampanhaView token={resultadoToken} />
      </div>
    );
  }

  return (
    <div className="tf-app-root bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {!logged ? (
        <LoginScreen
          onDone={(em) => {
            setEmail(em);
            setLogged(true);
          }}
        />
      ) : accessBlocked ? (
        <div className="mx-auto flex min-h-[80vh] w-full max-w-sm flex-col justify-center px-5 py-8 lg:max-w-2xl">
          <BrandHero>
            <h1 className="mt-3 text-center font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-tight text-white">
              Assinatura {SUB_STATUS_LABEL[subStatus]?.toLowerCase() ?? "inativa"}
            </h1>
            <p className="mt-3 text-center text-sm leading-relaxed text-[#b9cbdc]">
            {subStatus === "pendente_manual"
              ? "Seu pedido de ativação manual está com a equipe Tiro Fácil. Assim que a assinatura for conferida na Kiwify, o seu acesso é liberado."
              : subStatus === "aguardando_primeiro_acesso"
                ? "Sua assinatura está ativa, mas você ainda não criou a sua senha. Saia e use o Primeiro acesso na tela de login."
                : "O acesso à Secretaria Pista Quente e à sua página fica bloqueado enquanto a assinatura não estiver em dia. Renove para voltar a entrar:"}
            </p>
          </BrandHero>
          {BLOCKED_STATUSES.includes(subStatus) && (
            <div className="mt-5">
              <RenewLinks />
            </div>
          )}
          <button
            type="button"
            onClick={logout}
            className="mt-5 rounded-xl border border-[var(--border)] px-4 py-3 font-[family-name:var(--font-display)] text-base font-bold bg-[var(--surface)] shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40"
          >
            Sair
          </button>
        </div>
      ) : (
        <>
          <main className="tf-main mx-auto w-full max-w-2xl pb-28 lg:max-w-6xl">
            <BrandBar group={group} onSelectGroup={selectGroup} />
            <SubscriptionHeader
              email={email}
              onLogout={logout}
              onVerDocumentos={() => {
                setGroupState("instrutor");
                setTab("documentos");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
            {tab === "guia" && <GuideView />}
            {tab === "credenciamento" && <CredenciamentoView />}
            {tab === "estudos" && <EstudosView />}
            {tab === "cursos" && <CursosView />}
            {tab === "clube" && <ClubeView />}
            {tab === "processos" && <ProcessosView />}
            {tab === "pagina" && <MyPageView email={email} />}
            {tab === "simulado" && <SimuladoView />}
            {tab === "marketing" && <MarketingView />}
            {tab === "cacnews" && <CacNewsView />}
            {tab === "armeiro" && <ArmeiroView />}
            {tab === "documentos" && <DocumentosView />}
            {tab === "policial" && <PolicialView />}
            {tab === "socorros" && (
              <section className="mx-auto w-full max-w-3xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <PrimeirosSocorros />
              </section>
            )}
            {tab === "contatos" && (
              <section className="mx-auto w-full max-w-3xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">Contatos da unidade</h2>
                <div className="mt-3"><ContatosUnidade /></div>
              </section>
            )}
            {tab === "financas" && (
              <section className="mx-auto w-full max-w-3xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5">
                <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">Controle financeiro</h2>
                <div className="mt-3"><ControleFinanceiro /></div>
              </section>
            )}
          </main>
          <AjudaButton />
          {tab !== "cacnews" && (
            <NewsTicker onOpenNews={() => selectSub("cacnews")} />
          )}
          <nav
            aria-label="Guias do grupo selecionado"
            className="fixed inset-x-0 bottom-0 border-t border-[#1e4258] bg-[#071a2e] pb-safe shadow-[0_-10px_28px_-14px_rgba(6,22,39,0.8)]"
          >
            <div
              className="mx-auto grid max-w-2xl px-1.5 lg:max-w-6xl"
              style={{
                gridTemplateColumns: `repeat(${groupTabs.length}, minmax(0, 1fr))`,
              }}
            >
              {groupTabs.map(([key, label, fullLabel, TabIcon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectSub(key)}
                  aria-label={fullLabel}
                  aria-current={tab === key ? "page" : undefined}
                  className={`relative flex min-h-[52px] min-w-0 flex-col items-center gap-1 whitespace-nowrap px-0 pb-2.5 pt-[10px] text-center font-[family-name:var(--font-display)] text-[10.5px] font-bold leading-tight tracking-tight transition-colors ${
                    tab === key
                      ? "text-[var(--brand-orange)]"
                      : "text-[#8fa9bf]"
                  }`}
                >
                  {tab === key && (
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 top-[-10px] h-[5px] w-10 -translate-x-1/2 rounded-b-full bg-[var(--brand-orange)]"
                    />
                  )}
                  <span className="relative">
                    <TabIcon
                      aria-hidden="true"
                      className="h-[21px] w-[21px]"
                      strokeWidth={tab === key ? 2.4 : 2}
                    />
                    {key === "documentos" && documentosComAlerta > 0 && (
                      <span
                        aria-label={`${documentosComAlerta} documento(s) vencendo ou vencido(s)`}
                        className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--brand-orange)] px-1 text-[9px] font-extrabold text-white"
                      >
                        {documentosComAlerta}
                      </span>
                    )}
                  </span>
                  {key === "guia" ? (
                    <>
                      <span className="lg:hidden">{label}</span>
                      <span className="hidden lg:inline">Guia do IAT</span>
                    </>
                  ) : (
                    label
                  )}
                </button>
              ))}
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
