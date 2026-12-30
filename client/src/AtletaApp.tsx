// Aplicativo do atleta (27/12/2026; visual, instalação, ícone próprio,
// botão Atualizar, bloqueio de zoom e CRAF em 28/12/2026, observações
// do Felipe): mesmo padrão da Secretaria — azul-marinho + âmbar/dourado,
// cartões tf-card, ícones Lucide em todas as telas e na navegação. O
// CRAF cadastra a arma: leitura do PDF/fotos no aparelho, conferência
// editável e arma direto no mapa, sem cadastro posterior separado.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, BellRing, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Crosshair,
  Download, Eye, EyeOff, FileBadge2, FileText, Fingerprint, Flag, Flame, History, Home, IdCard, KeyRound, Medal, Target,
  Image as ImageIcon, Lock, LogOut, MapPin, Route,
  Pencil, Plus, RefreshCw, Settings, ScanLine, Share, ShieldCheck, Smartphone, Trash2,
  Trophy, Upload, X,
} from "lucide-react";
import iconeAtletaUrl from "./assets/icone-atleta.png";
import { CartaoInstalarIos, IconeCompartilharIos, ehChromeIos } from "./GuiaInstalarIos";
import { atualizarUmaVez, useVeioDeAtualizar } from "./AtualizarUmaVez";
import { CampoSenha } from "./CampoSenha";
import { IconeArma, tipoIconeArma } from "./IconesArmas";
import { compartilharStory, storyColocacao, storyEvolucao } from "./compartilharStory";
import { copiarTexto } from "./copiarTexto";
import { TreinosView } from "./TreinosView";
import QRCode from "qrcode";
import {
  DADOS_CRAF_VAZIOS, arquivoCrafParaGuardar, lerCraf,
  type DadosCraf, type LeituraCraf,
} from "./crafLeitura";
import {
  DADOS_DOCUMENTO_VAZIOS, lerDocumento,
  type DadosDocumento, type LeituraDocumento, type TipoDocumentoAtleta,
} from "./docLeitura";

const CATS = [["pistola", "Pistola"], ["revolver", "Revólver"], ["carabina-fuzil", "Carabina/Fuzil"], ["espingarda", "Espingarda"]] as const;
const labelCat = (c: string) => CATS.find(([v]) => v === c)?.[1] ?? c;
const fmtBRL = (centavos?: number | null) => ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const inputCls = "mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const inputIncertoCls = "mt-1.5 min-h-11 w-full rounded-xl border-2 border-amber-400 bg-amber-50 px-3.5 py-2.5 text-base text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-300 dark:bg-amber-950/40 dark:text-amber-50";
const btnCls = "flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-sm font-bold text-[var(--on-accent)] disabled:opacity-60";
const btnGhostCls = "flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm font-bold text-[var(--text)]";

// Icones proprios Instagram e WhatsApp nos botoes de compartilhar
// (Felipe, 30/12/2026): linha dourada no padrao do aplicativo,
// camera e balao com telefone reconheciveis, sem logo colorido.
function IconeInstagram({ className = "h-5 w-5" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5.2" />
    <circle cx="12" cy="12" r="4.1" />
    <circle cx="17.1" cy="6.9" r="0.4" fill="currentColor" stroke="none" />
  </svg>;
}
function IconeWhatsApp({ className = "h-5 w-5" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3.2a8.8 8.8 0 0 0-7.5 13.4L3.2 20.8l4.3-1.3A8.8 8.8 0 1 0 12 3.2Z" />
    <path d="M9.1 8.2c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.6.5l.7 1.7c.1.3 0 .5-.2.8l-.5.6a6.2 6.2 0 0 0 2.9 2.6l.6-.5c.3-.2.5-.2.8-.1l1.7.8c.4.2.4.4.3.7-.2.8-1 1.4-1.9 1.4-3.9-.2-7.2-3.5-7.4-7.4 0-.9.4-1.6 1.1-1.6Z" strokeWidth="1.45" />
  </svg>;
}
const cardCls = "tf-card rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5";

// Selo da prova (29/12/2026): publicada = em andamento (ranking
// parcial), encerrada = ranking final. No cartão fechado de Provas o
// selo é compacto ("Encerrada"/"Em andamento") e fica ao lado da data,
// para o título ter a linha inteira sem reticências (foto do Felipe,
// 29/12/2026: "DUELO F..." com o selo grande espremendo o título).
function SeloProva({ status, compacto = false }: { status?: string; compacto?: boolean }) {
  const encerrada = status === "encerrada";
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-extrabold uppercase tracking-wide ${compacto ? "gap-1 px-2 py-0.5 text-[10px] leading-4" : "gap-1.5 px-2.5 py-1 text-[clamp(9px,2.8vw,11px)]"} ${encerrada ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"}`}>
    <span className={`rounded-full ${compacto ? "h-1.5 w-1.5" : "h-2 w-2"} ${encerrada ? "bg-slate-500" : "bg-emerald-500"}`} />
    {compacto ? (encerrada ? "Encerrada" : "Em andamento") : (encerrada ? "Prova encerrada" : "Prova em andamento")}
  </span>;
}
const descricaoArma = (r: any) => r?.armaDescricao || [r?.armaModelo, r?.armaCalibre].filter(Boolean).join(" · ") || r?.armaEspecificacao || "";

function aparelhoId() {
  let id = localStorage.getItem("atleta-aparelho-id") ?? "";
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(id)) {
    id = crypto.randomUUID ? crypto.randomUUID() : `atleta-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("atleta-aparelho-id", id);
  }
  return id;
}
async function req(path: string, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", "X-Atleta-Device": aparelhoId(), ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({ ok: false, message: "Resposta inesperada do servidor." }));
  return { status: res.status, data };
}
function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}
const fmtData = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || "—";
};

const b64urlParaBytes = (v: string) => {
  const b64 = v.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(v.length / 4) * 4, "=");
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};
const bytesParaB64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const passkeyDisponivel = () => Boolean(window.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get);
async function cadastrarFaceId() {
  if (!passkeyDisponivel()) throw new Error("Este navegador não oferece Face ID/passkey aqui. Use o PIN.");
  const { data } = await req("/api/atleta/seguranca/passkey/cadastrar/opcoes", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId() }) });
  if (!data.ok) throw new Error(data.message || "Não foi possível cadastrar o Face ID.");
  const pk = data.publicKey;
  const cred = await navigator.credentials.create({ publicKey: {
    ...pk,
    challenge: b64urlParaBytes(pk.challenge),
    user: { ...pk.user, id: b64urlParaBytes(pk.user.id) },
    excludeCredentials: (pk.excludeCredentials ?? []).map((c: any) => ({ ...c, id: b64urlParaBytes(c.id) })),
  } }) as PublicKeyCredential | null;
  if (!cred) throw new Error("Cadastro do Face ID cancelado. Use o PIN se precisar.");
  const response = cred.response as AuthenticatorAttestationResponse;
  const fim = await req("/api/atleta/seguranca/passkey/cadastrar/verificar", { method: "POST", body: JSON.stringify({
    deviceId: aparelhoId(),
    credential: { id: cred.id, type: cred.type, response: {
      clientDataJSON: bytesParaB64url(response.clientDataJSON),
      attestationObject: bytesParaB64url(response.attestationObject),
      transports: typeof response.getTransports === "function" ? response.getTransports() : ["internal"],
    } },
  }) });
  if (!fim.data.ok) throw new Error(fim.data.message || "Cadastro do Face ID inválido. Use o PIN.");
  return fim.data;
}
async function desbloquearFaceId() {
  if (!passkeyDisponivel()) throw new Error("Este navegador não oferece Face ID/passkey aqui. Use o PIN.");
  const { data } = await req("/api/atleta/seguranca/desbloquear/passkey/opcoes", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId() }) });
  if (!data.ok) throw new Error(data.message || "Face ID ainda não foi cadastrado neste aparelho. Use o PIN.");
  const pk = data.publicKey;
  const cred = await navigator.credentials.get({ publicKey: {
    ...pk,
    challenge: b64urlParaBytes(pk.challenge),
    allowCredentials: (pk.allowCredentials ?? []).map((c: any) => ({ ...c, id: b64urlParaBytes(c.id) })),
  } }) as PublicKeyCredential | null;
  if (!cred) throw new Error("Face ID cancelado. Use o PIN se precisar.");
  const response = cred.response as AuthenticatorAssertionResponse;
  const fim = await req("/api/atleta/seguranca/desbloquear/passkey/verificar", { method: "POST", body: JSON.stringify({
    deviceId: aparelhoId(),
    credential: { id: cred.id, type: cred.type, response: {
      clientDataJSON: bytesParaB64url(response.clientDataJSON),
      authenticatorData: bytesParaB64url(response.authenticatorData),
      signature: bytesParaB64url(response.signature),
      userHandle: response.userHandle ? bytesParaB64url(response.userHandle) : null,
    } },
  }) });
  if (!fim.data.ok) throw new Error(fim.data.message || "Face ID não confere. Use o PIN.");
  return fim.data;
}

// Ícone próprio, manifesto do atleta, botão de instalar, Atualizar e
// bloqueio de zoom (pinça e clique duplo) sem travar rolagem nem campos.
function useAtletaPwa(inviteToken: string) {
  const promptRef = useRef<any>(null);
  const [promptInstalar, setPromptInstalar] = useState(false);
  const [instalado, setInstalado] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  useEffect(() => {
    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const antes = {
      manifest: manifest?.getAttribute("href"), appleIcon: appleIcon?.getAttribute("href"),
      favicon: favicon?.getAttribute("href"), appleTitle: appleTitle?.getAttribute("content"),
      viewport: viewport?.getAttribute("content"), title: document.title,
    };
    manifest?.setAttribute("href", `/atleta.webmanifest?atleta=${encodeURIComponent(inviteToken)}`);
    appleIcon?.setAttribute("href", "/atleta-icon-180.png");
    appleIcon?.setAttribute("sizes", "180x180");
    favicon?.setAttribute("href", "/atleta-icon-192.png");
    appleTitle?.setAttribute("content", "Atleta");
    // Sem zoom de pinça/clique duplo no aplicativo do atleta; a rolagem
    // continua normal e os campos usam fonte de 16px (sem zoom no foco).
    viewport?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
    document.title = "Atleta";

    const ehStandalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
    setInstalado(ehStandalone);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/atleta-sw.js", { scope: "/atleta" }).catch(() => {});

    const aoPrompt = (e: Event) => { e.preventDefault(); promptRef.current = e; setPromptInstalar(true); };
    const aoInstalar = () => { setInstalado(true); setPromptInstalar(false); promptRef.current = null; };
    // Safari/iPhone: gesturestart é a pinça; dois dedos no touchmove
    // também. Um dedo só (rolagem e campos) nunca é bloqueado.
    const bloquearGesto = (e: Event) => e.preventDefault();
    const bloquearPinca = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    const bloquearCtrlRoda = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); };
    window.addEventListener("beforeinstallprompt", aoPrompt);
    window.addEventListener("appinstalled", aoInstalar);
    document.addEventListener("gesturestart", bloquearGesto);
    document.addEventListener("gesturechange", bloquearGesto);
    document.addEventListener("touchmove", bloquearPinca, { passive: false });
    document.addEventListener("wheel", bloquearCtrlRoda, { passive: false });
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPrompt);
      window.removeEventListener("appinstalled", aoInstalar);
      document.removeEventListener("gesturestart", bloquearGesto);
      document.removeEventListener("gesturechange", bloquearGesto);
      document.removeEventListener("touchmove", bloquearPinca);
      document.removeEventListener("wheel", bloquearCtrlRoda);
      if (antes.manifest) manifest?.setAttribute("href", antes.manifest);
      if (antes.appleIcon) appleIcon?.setAttribute("href", antes.appleIcon);
      if (antes.favicon) favicon?.setAttribute("href", antes.favicon);
      if (antes.appleTitle) appleTitle?.setAttribute("content", antes.appleTitle);
      if (antes.viewport) viewport?.setAttribute("content", antes.viewport);
      document.title = antes.title;
    };
  }, [inviteToken]);

  // Android: confirma direto no prompt. iPhone: NAO usar a folha de
  // compartilhamento (ela nao mostra Adicionar a Tela de Inicio); o
  // guia mostra a seta para o Compartilhar nativo do Safari, na barra
  // inferior, e a pessoa toca em Adicionar a Tela de Inicio > Adicionar.
  async function instalar(): Promise<string> {
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
    const prompt = promptRef.current;
    if (prompt) {
      await prompt.prompt();
      const escolha = await prompt.userChoice.catch(() => null);
      if (escolha?.outcome === "accepted") setInstalado(true);
      promptRef.current = null; setPromptInstalar(false);
    }
    return "";
  }
  async function atualizar() {
    if (atualizando) return;
    setAtualizando(true);
    // Alvo UMA vez, 2,5s, atualizando de verdade; a bandeira faz o
    // carregamento depois do reload nao repetir a animacao (Felipe
    // viu duas vezes em 28/12/2026). Abertura normal sem atraso.
    await atualizarUmaVez("atleta-veio-de-atualizar", ["atleta"]);
  }
  return { promptInstalar, instalado, instalar, atualizar, atualizando };
}

// Carregamento do atleta (28/12/2026, aprovado pelo Felipe: "Boooa"):
// alvo original desenhado em SVG/CSS — os circulos acendem suaves de
// fora para dentro e o sinal de certo dourado se desenha no centro.
// Sem coldre, sem imagem de terceiro e sem referencia ao Tiro Digital.
// Com prefers-reduced-motion, fica parado e discreto (theme.css).
function AlvoCarregando({ texto, escuro = false }: { texto: string; escuro?: boolean }) {
  return (
    <div role="status" aria-live="polite" aria-label={texto} data-atleta-alvo="carregando" className="text-center">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"
        className={`atleta-alvo mx-auto ${escuro ? "h-40 w-40" : "h-32 w-32"}`}>
        <circle className="atleta-alvo-anel atleta-alvo-anel-1" cx="60" cy="60" r="52" />
        <circle className="atleta-alvo-anel atleta-alvo-anel-2" cx="60" cy="60" r="41" />
        <circle className="atleta-alvo-anel atleta-alvo-anel-3" cx="60" cy="60" r="30" />
        <circle className="atleta-alvo-anel atleta-alvo-anel-4" cx="60" cy="60" r="19" />
        <path className="atleta-alvo-certo" d="M47 61.5 L56.5 71 L74 50" />
      </svg>
      <p className={`mt-3 font-[family-name:var(--font-display)] font-extrabold ${escuro ? "text-white" : ""}`}>{texto}</p>
    </div>
  );
}

function Topo({ atualizar, atualizando, sair, seguranca, ajustes }: { atualizar: () => void; atualizando: boolean; sair?: () => void; seguranca?: () => void; ajustes?: () => void }) {
  return (
    <header className="sticky top-0 z-40 -mx-4 border-b border-amber-400/30 bg-[#0a1628] px-2 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.625rem)] text-white min-[420px]:px-3">
      <div className="mx-auto flex max-w-3xl items-center gap-1.5 min-[420px]:gap-2">
        <img src={iconeAtletaUrl} alt="Ícone Atleta Tiro Fácil" className="h-10 w-10 shrink-0 rounded-[12px] min-[420px]:h-12 min-[420px]:w-12 min-[420px]:rounded-[14px]" />
        <div className="min-w-0 flex-1">
          <p className="whitespace-nowrap font-[family-name:var(--font-display)] text-[13px] font-extrabold leading-tight min-[400px]:text-[15px]">Atleta Tiro Fácil</p>
          <p className="hidden truncate text-xs font-semibold text-amber-300 min-[420px]:block">Documentos · Armas · Provas</p>
        </div>
        <button type="button" onClick={atualizar} disabled={atualizando}
          className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-amber-400 px-1.5 py-1.5 text-xs font-extrabold text-[#0a1628] disabled:opacity-60 min-[420px]:px-2">
          <RefreshCw className={`h-3.5 w-3.5 ${atualizando ? "animate-spin" : ""}`} />Atualizar
        </button>
        {seguranca && (
          <button type="button" onClick={seguranca} aria-label="Segurança e Face ID"
            className="flex min-h-10 min-w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 px-1.5 min-[420px]:min-w-9 min-[420px]:px-2 text-sm font-bold">
            <Lock className="h-[18px] w-[18px]" />
          </button>
        )}
        {ajustes && (
          <button type="button" onClick={ajustes} aria-label="Ajustes"
            className="flex min-h-10 min-w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 px-1.5 min-[420px]:min-w-9 min-[420px]:px-2 text-sm font-bold">
            <Settings className="h-[18px] w-[18px]" />
          </button>
        )}
        {sair && (
          <button type="button" onClick={sair} aria-label="Sair"
            className="flex min-h-10 min-w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 px-1.5 min-[420px]:min-w-9 min-[420px]:px-2 text-sm font-bold">
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
    </header>
  );
}

function Icone({ children, tom = "navy" }: { children: React.ReactNode; tom?: "navy" | "ambar" | "verde" | "vermelho" }) {
  const cores = {
    navy: "bg-[#0b2239] text-amber-300",
    ambar: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    verde: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    vermelho: "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300",
  }[tom];
  return <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${cores}`}>{children}</span>;
}
function TituloSecao({ icone, titulo, texto }: { icone: React.ReactNode; titulo: string; texto?: string }) {
  return (
    <div className="flex items-start gap-3">
      <Icone>{icone}</Icone>
      <div className="min-w-0">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">{titulo}</h2>
        {texto && <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{texto}</p>}
      </div>
    </div>
  );
}
function Campo({ rotulo, incerto, children }: { rotulo: string; incerto?: boolean; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-bold">
      <span className="flex items-center gap-2">{rotulo}
        {incerto && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200"><AlertTriangle className="h-3 w-3" />Confira</span>}
      </span>
      {children}
    </label>
  );
}

// Cabeçalho compacto dos Ajustes: título, estado e seta; toque abre/fecha.
function CabecalhoAjuste({ icone, titulo, estado, aberto, onToggle }: { icone: React.ReactNode; titulo: string; estado?: React.ReactNode; aberto: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={aberto} className="flex w-full items-center gap-3 text-left">
      <Icone>{icone}</Icone>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-[family-name:var(--font-display)] text-base font-extrabold leading-tight">{titulo}</span>
        {estado && <span className="block truncate text-xs font-bold text-[var(--dim)]">{estado}</span>}
      </span>
      <ChevronDown className={`h-5 w-5 shrink-0 transition-transform ${aberto ? "rotate-180" : ""}`} />
    </button>
  );
}

// --- Notificações do atleta (29/12/2026) ------------------------------
// Botão de opt-in: competição nova do clube e ranking publicado,
// com posição para 1º, 2º e 3º. No iPhone, só funciona com o
// aplicativo instalado na tela inicial e aberto pelo ícone.
// A tela mostra o estado REAL do servidor (conta, clubes e se este
// aparelho está confirmado lá): permissão local sozinha não é
// "ativado" — foi assim que o Felipe ativou e não recebeu.
type EstadoServidorPush = { conta: string; aparelhos: number; clubes: string[]; confirmado: boolean };
function CartaoNotificacoes({ aberto = true, onToggle }: { aberto?: boolean; onToggle?: () => void } = {}) {
  const [estado, setEstado] = useState<"carregando" | "ativar" | "ativado" | "reativar" | "negado" | "sem-suporte">("carregando");
  const [servidor, setServidor] = useState<EstadoServidorPush | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalado = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
  const suporte = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  // Escopo /atleta, igual ao manifesto do aplicativo instalado.
  // Antes o registro era na raiz (/), fora do escopo do aplicativo
  // Atleta no iPhone: a assinatura existia no aparelho, mas o aviso
  // não chegava ao aplicativo. Assinatura antiga da raiz é migrada.
  async function registroAtleta() {
    const reg = await navigator.serviceWorker.register("/atleta-sw.js", { scope: "/atleta" });
    await navigator.serviceWorker.ready;
    return reg;
  }
  async function assinaturaAntigaRaiz() {
    const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
    for (const r of regs) {
      const escopo = new URL(r.scope).pathname;
      const script = r.active?.scriptURL ?? r.installing?.scriptURL ?? r.waiting?.scriptURL ?? "";
      if (escopo === "/" && script.endsWith("/atleta-sw.js")) {
        const sub = await r.pushManager.getSubscription().catch(() => null);
        if (sub) return sub;
      }
    }
    return null;
  }
  async function conferirServidor(endpoint: string | null): Promise<EstadoServidorPush | null> {
    const { data } = await req("/api/atleta/notificacoes");
    if (!data?.ok) return null;
    const info: EstadoServidorPush = {
      conta: String(data.conta ?? ""), aparelhos: Number(data.aparelhos ?? 0),
      clubes: Array.isArray(data.clubes) ? data.clubes : [],
      confirmado: Boolean(endpoint && (data.endpoints ?? []).includes(endpoint)),
    };
    setServidor(info);
    return info;
  }
  function chaveConfere(sub: PushSubscription, publicKey: string) {
    const atual = sub.options?.applicationServerKey;
    if (!atual) return true;
    const a = new Uint8Array(atual as ArrayBuffer);
    const b = b64urlParaBytes(publicKey);
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  // Assina (ou reassina) neste aparelho, salva no servidor e só
  // considera ativado depois de o servidor confirmar o endpoint.
  async function assinarESalvar(forcar: boolean) {
    const { data } = await req("/api/atleta/notificacoes");
    if (!data?.ok) throw new Error(data?.message || "Não foi possível ativar agora.");
    const reg = await registroAtleta();
    let sub = await reg.pushManager.getSubscription();
    const endpointAnterior = sub?.endpoint ?? "";
    if (sub && (forcar || !chaveConfere(sub, data.publicKey))) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64urlParaBytes(data.publicKey),
      });
    }
    const salvo = await req("/api/atleta/notificacoes/ativar", {
      method: "POST", body: JSON.stringify({ subscription: sub.toJSON(), deviceId: aparelhoId(), previousEndpoint: endpointAnterior }),
    });
    if (!salvo.data?.ok) throw new Error(salvo.data?.message || "Não foi possível salvar neste aparelho.");
    const info = await conferirServidor(sub.endpoint);
    if (!info?.confirmado) throw new Error("O servidor não confirmou este aparelho. Toque em Reativar neste aparelho.");
    // Migração: cancela a assinatura antiga do escopo raiz.
    const antiga = await assinaturaAntigaRaiz();
    if (antiga && antiga.endpoint !== sub.endpoint) {
      await req("/api/atleta/notificacoes/desativar", {
        method: "POST", body: JSON.stringify({ endpoint: antiga.endpoint }),
      }).catch(() => null);
      await antiga.unsubscribe().catch(() => false);
      await conferirServidor(sub.endpoint);
    }
    return sub;
  }
  async function enviarTeste(): Promise<boolean> {
    const reg = await registroAtleta();
    const sub = await reg.pushManager.getSubscription().catch(() => null);
    const { data } = await req("/api/atleta/notificacoes/teste", {
      method: "POST", body: JSON.stringify({ endpoint: sub?.endpoint ?? "" }),
    });
    return Boolean(data?.ok && Number(data.enviados ?? 0) > 0);
  }

  useEffect(() => {
    void (async () => {
      try {
        if (!suporte) { setEstado("sem-suporte"); return; }
        if (Notification.permission === "denied") { setEstado("negado"); return; }
        const reg = await registroAtleta();
        const sub = await reg.pushManager.getSubscription();
        const antiga = sub ? null : await assinaturaAntigaRaiz();
        if (Notification.permission === "granted" && (sub || antiga)) {
          const info = await conferirServidor(sub?.endpoint ?? null);
          if (info?.confirmado) { setEstado("ativado"); return; }
          // Autorreparo conferido: ressincroniza e confirma no
          // servidor; se não confirmar, mostra Reativar em vez de
          // fingir "ativado".
          try {
            await assinarESalvar(false);
            setEstado("ativado");
            setAviso("Assinatura deste aparelho ressincronizada e confirmada no servidor.");
          } catch {
            setEstado("reativar");
            setAviso("Este aparelho tinha permissão, mas o servidor não confirmou a assinatura. Toque em Reativar neste aparelho.");
          }
          return;
        }
        await conferirServidor(sub?.endpoint ?? null).catch(() => null);
        setEstado("ativar");
      } catch { setEstado("ativar"); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ativar(forcar = false) {
    setOcupado(true); setAviso("");
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") { setEstado(permissao === "denied" ? "negado" : "ativar"); return; }
      await assinarESalvar(forcar);
      if (await enviarTeste()) {
        setEstado("ativado");
        setAviso("Pronto! Este aparelho está confirmado e o teste foi aceito. Feche ou minimize o aplicativo e confira a notificação; com o aplicativo aberto, o iPhone pode guardar na Central sem mostrar a faixa.");
      } else {
        setEstado("reativar");
        setAviso("A assinatura foi salva, mas o teste não foi entregue para este aparelho. Toque em Reativar neste aparelho.");
      }
    } catch (e) {
      setEstado("reativar");
      setAviso(e instanceof SyntaxError
        ? "Este aparelho ainda está com a versão antiga das notificações. Toque em Atualizar no topo e depois em Reativar neste aparelho."
        : e instanceof Error ? e.message : "Não foi possível ativar agora. Toque em Reativar neste aparelho.");
    } finally { setOcupado(false); }
  }
  async function testar() {
    setOcupado(true); setAviso("");
    try {
      const reg = await registroAtleta();
      const sub = await reg.pushManager.getSubscription();
      const info = await conferirServidor(sub?.endpoint ?? null);
      if (!info?.confirmado) {
        setEstado("reativar");
        setAviso("O servidor não tem este aparelho confirmado. Toque em Reativar neste aparelho.");
        return;
      }
      if (await enviarTeste()) setAviso("Teste aceito para este aparelho. Feche ou minimize o aplicativo e confira a faixa ou a Central de Notificações.");
      else {
        setEstado("reativar");
        setAviso("O servidor não conseguiu entregar o teste. Toque em Reativar neste aparelho.");
      }
    } finally { setOcupado(false); }
  }
  async function desativar() {
    setOcupado(true); setAviso("");
    try {
      const reg = await registroAtleta();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await req("/api/atleta/notificacoes/desativar", {
          method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => null);
        await sub.unsubscribe().catch(() => false);
      }
      await conferirServidor(null).catch(() => null);
      setEstado("ativar");
      setAviso("Notificações desativadas neste aparelho.");
    } finally { setOcupado(false); }
  }

  // Cartão compacto (29/12/2026, pedido do Felipe com foto): título e
  // estado numa linha, texto curto, detalhes do servidor escondidos
  // atrás de "Detalhes" e botões pequenos lado a lado. O aviso de
  // sem clube vinculado continua visível, porque sem ele o aviso de
  // competição não sai.
  const btnPequenoCls = "flex min-h-9 flex-1 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-[13px] font-bold text-[var(--text)] disabled:opacity-60";
  const seloEstado = {
    carregando: <span className="shrink-0 rounded-full bg-[var(--bg)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--dim)]">Conferindo…</span>,
    ativar: <span className="shrink-0 rounded-full bg-[var(--bg)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--dim)]">Desativadas</span>,
    ativado: <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white"><CheckCircle2 className="h-3.5 w-3.5" />Ativadas</span>,
    reativar: <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">Reativar</span>,
    negado: <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">Bloqueadas</span>,
    "sem-suporte": <span className="shrink-0 rounded-full bg-[var(--bg)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--dim)]">Instale o aplicativo</span>,
  }[estado];
  const detalhesServidor = servidor && (
    <>
      {servidor.clubes.length === 0 && (
        <p className="mt-1.5 text-xs font-semibold leading-snug text-amber-700 dark:text-amber-300">
          Sem clube vinculado, o aviso de competição não sai: abra o link do clube para vincular.
        </p>
      )}
      <details className="mt-1.5">
        <summary className="cursor-pointer text-xs font-bold text-[var(--dim)]">Detalhes do servidor</summary>
        <p className="mt-1 rounded-lg bg-[var(--bg)] p-2 text-xs font-semibold leading-snug">
          Conta <strong>{servidor.conta || "do atleta"}</strong>
          {servidor.clubes.length ? <> · clube(s): <strong>{servidor.clubes.join(", ")}</strong></> : <> · <strong>sem clube vinculado</strong></>}
          {" "}· {servidor.aparelhos} aparelho(s) salvo(s)
          {estado === "ativado" && servidor.confirmado ? " · este aparelho confirmado ✓" : ""}
        </p>
      </details>
    </>
  );

  return (
    <section className="tf-card rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4">
      {onToggle
        ? <CabecalhoAjuste icone={<BellRing className="h-5 w-5" />} titulo="Notificações" estado={seloEstado} aberto={aberto} onToggle={onToggle} />
        : <div className="flex items-center gap-2"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0b2239] text-amber-300"><BellRing className="h-4 w-4" /></span><h2 className="min-w-0 flex-1 truncate font-[family-name:var(--font-display)] text-base font-extrabold leading-tight">Notificações</h2>{seloEstado}</div>}
      {aberto && <>
      <p className="mt-1 text-[13px] leading-snug text-[var(--dim)]">
        Documentos vencendo, competição nova e ranking; em 1º, 2º ou 3º, mostra a sua posição.
      </p>
      {estado === "ativado" ? (
        <div className="mt-2.5 flex gap-1.5">
          <button type="button" disabled={ocupado} onClick={() => void testar()} className={btnPequenoCls}>
            {ocupado ? "Enviando…" : "Enviar teste"}
          </button>
          <button type="button" disabled={ocupado} onClick={() => void ativar(true)} className={btnPequenoCls}>
            Reativar
          </button>
          <button type="button" disabled={ocupado} onClick={() => void desativar()} className={btnPequenoCls}>
            Desativar
          </button>
        </div>
      ) : estado === "reativar" ? (
        <button type="button" disabled={ocupado} onClick={() => void ativar(true)}
          className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-extrabold text-[var(--on-accent)] disabled:opacity-60">
          <BellRing className="h-4 w-4 shrink-0" />{ocupado ? "Reativando…" : "Reativar neste aparelho"}
        </button>
      ) : estado === "negado" ? (
        <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs font-semibold leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          Bloqueadas para este aplicativo. Libere nos Ajustes do celular, em Notificações, e volte aqui.
        </p>
      ) : estado === "sem-suporte" ? (
        <p className="mt-2 rounded-lg bg-[var(--bg)] p-2.5 text-xs font-semibold leading-snug text-[var(--dim)]">
          {ios && !instalado
            ? "No iPhone, instale o aplicativo na tela inicial e abra pelo ícone Atleta para ativar aqui."
            : "Este navegador não oferece notificações. Abra pelo aplicativo instalado na tela inicial."}
        </p>
      ) : (
        <button type="button" disabled={ocupado || estado === "carregando"} onClick={() => void ativar()}
          className="mt-2.5 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-extrabold text-[var(--on-accent)] disabled:opacity-60">
          <BellRing className="h-4 w-4 shrink-0" />{ocupado ? "Ativando…" : "Ativar notificações"}
        </button>
      )}
      {detalhesServidor}
      {ios && !instalado && estado !== "sem-suporte" && (
        <p className="mt-1.5 text-xs leading-snug text-[var(--dim)]">
          No iPhone, abra pelo ícone <strong>Atleta</strong> para receber os avisos.
        </p>
      )}
      {aviso && <p className="mt-2 text-xs font-semibold leading-snug">{aviso}</p>}
      </>}
    </section>
  );
}


// Dados do cadastro em Ajustes (30/12/2026): atleta edita, mas nada
// muda até a Secretaria do clube aprovar comparando antes/depois.
function CadastroAjustes({ athlete, clube, pedidos, mutate, aberto, onToggle }: { athlete: any; clube: any; pedidos: any[]; mutate: any; aberto: boolean; onToggle: () => void }) {
  const [nome, setNome] = useState(athlete?.nome ?? "");
  const [whatsapp, setWhatsapp] = useState(athlete?.whatsapp ?? "");
  const [email, setEmail] = useState(athlete?.email ?? "");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { setNome(athlete?.nome ?? ""); setWhatsapp(athlete?.whatsapp ?? ""); setEmail(athlete?.email ?? ""); }, [athlete?.nome, athlete?.whatsapp, athlete?.email]);
  const pendente = pedidos.find((x) => x.status === "pendente");
  const ultimo = pedidos[0];
  const rotulo = (st: string) => st === "pendente" ? "Aguardando a Secretaria" : st === "aprovado" ? "Aprovado e aplicado" : "Negado — dados mantidos";
  const linha = (titulo: string, antes: string, depois: string) => antes === depois ? null : (
    <p key={titulo} className="text-sm leading-snug"><strong>{titulo}:</strong> <span className="line-through opacity-60">{antes || "—"}</span> → <strong>{depois || "—"}</strong></p>
  );
  return (
    <section className={`${cardCls} !p-4`}>
      <CabecalhoAjuste icone={<IdCard className="h-5 w-5" />} titulo="Dados do cadastro"
        estado={pendente ? "Aguardando a Secretaria" : ultimo ? rotulo(ultimo.status) : `${athlete?.nome ?? ""} · toque para editar`}
        aberto={aberto} onToggle={onToggle} />
      {aberto && <>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">Edite e envie para a Secretaria{clube?.nome ? ` do ${clube.nome}` : " do clube"} autorizar. Seus dados só mudam depois da aprovação.</p>
      {ultimo && (
        <div className={`mt-4 rounded-2xl p-4 ${ultimo.status === "pendente" ? "bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-100" : ultimo.status === "aprovado" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-200"}`}>
          <p className="font-[family-name:var(--font-display)] font-extrabold">{rotulo(ultimo.status)}</p>
          <div className="mt-1.5 space-y-1">
            {linha("Nome", ultimo.antes?.nome ?? "", ultimo.depois?.nome ?? "")}
            {linha("WhatsApp", ultimo.antes?.whatsapp ?? "", ultimo.depois?.whatsapp ?? "")}
            {linha("E-mail", ultimo.antes?.email ?? "", ultimo.depois?.email ?? "")}
          </div>
        </div>
      )}
      <div className="mt-4 space-y-3">
        <Campo rotulo="Nome completo"><input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></Campo>
        <Campo rotulo="WhatsApp com DDD"><input className={inputCls} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} inputMode="tel" autoComplete="tel" /></Campo>
        <Campo rotulo="E-mail"><input className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} inputMode="email" autoComplete="email" /></Campo>
        <button type="button" className={btnCls} disabled={enviando || !!pendente || !clube}
          onClick={async () => { setEnviando(true); await mutate("/api/atleta/cadastro/pedido", { subscriberEmail: clube?.subscriberEmail, nome, whatsapp, email }, "Pedido enviado para a Secretaria do clube. Seus dados só mudam depois da aprovação."); setEnviando(false); }}>
          <Pencil className="h-5 w-5" />{pendente ? "Aguardando a Secretaria" : enviando ? "Enviando…" : "Enviar para a Secretaria aprovar"}
        </button>
        {!clube && <p className="text-sm text-[var(--dim)]">Vincule um clube pelo link dele para pedir alteração.</p>}
      </div>
      </>}
    </section>
  );
}

// --- Guia de instalação na tela inicial -------------------------------
function GuiaInstalar({ instalado, aoInstalar }: {
  instalado: boolean; aoInstalar: () => Promise<string>;
}) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const chromeIos = ehChromeIos();
  const [setaIos, setSetaIos] = useState(false);
  const passo = (n: number, texto: React.ReactNode) => (
    <li key={n} className="flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-sm font-extrabold text-amber-300">{n}</span>
      <span className="text-sm leading-relaxed">{texto}</span>
    </li>
  );
  return (
    <section className={cardCls}>
      {setaIos && <CartaoInstalarIos nomeApp="Atleta" aoFechar={() => setSetaIos(false)} />}

      <div className="flex items-start gap-4">
        <figure className="shrink-0 text-center">
          <img src={iconeAtletaUrl} alt="Ícone do aplicativo Atleta Tiro Fácil" className="h-16 w-16 rounded-[18px] shadow-lg" />
          <figcaption className="mt-1.5 text-xs font-extrabold">Atleta</figcaption>
        </figure>
        <div className="min-w-0">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">Instalar Aplicativo</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Aplicativo no celular, com ícone e nome <strong>Atleta</strong>. Mesmo e-mail e senha.
          </p>
        </div>
      </div>
      {instalado ? (
        <>
          <button type="button" disabled className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-white">
            <CheckCircle2 className="h-6 w-6 shrink-0" />✅ Já instalado neste aparelho
          </button>
          <p className="mt-2 text-center text-sm leading-relaxed text-[var(--dim)]">Abra pelo ícone <strong>Atleta</strong> na tela inicial do celular.</p>
        </>
      ) : (
        <>
          <button type="button" className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 font-[family-name:var(--font-display)] text-lg font-extrabold text-[var(--on-accent)]" onClick={() => void aoInstalar().then((r) => { if (r === "ios") setSetaIos(true); })}>
            <Download className="h-6 w-6" />Instalar agora
          </button>
          <p className="mt-2 text-center text-sm leading-relaxed text-[var(--dim)]">
            Android: toque e confirme. iPhone: toque e siga as imagens.
          </p>
          {chromeIos ? (
            <>
              <ol className="mt-4 space-y-2">
                {passo(1, <><strong>iPhone pelo Chrome:</strong> toque em <strong>Compartilhar</strong> <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={19} /></span>, à direita do endereço.</>)}
                {passo(2, <>Toque em <strong>Adicionar à Tela de Início</strong>.</>)}
                {passo(3, <>Toque em <strong>Adicionar</strong>. Pronto: abra pelo ícone <strong>Atleta</strong>.</>)}
              </ol>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                Não apareceu Adicionar à Tela de Início? Atualize o Chrome na App Store e repita — ou abra esta página no Safari e instale por lá.
              </p>
            </>
          ) : (
            <>
              <ol className="mt-4 space-y-2">
                {passo(1, <><strong>iPhone:</strong> toque no <strong>≡</strong> à esquerda do endereço, na barra de baixo do Safari.</>)}
                {passo(2, <>Toque em <strong>Compartilhar</strong> <span style={{ color: "#007aff" }}><IconeCompartilharIos tamanho={19} /></span>.</>)}
                {passo(3, <>Toque em <strong>Adicionar à Tela de Início</strong>.</>)}
                {passo(4, <>Toque em <strong>Adicionar</strong>. Pronto: abra pelo ícone <strong>Atleta</strong>.</>)}
              </ol>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                Compartilhar direto na barra ou ⋯? Toque nele e vá ao passo 2.
                Android sem confirmação: três pontinhos do navegador, depois <strong>Instalar aplicativo</strong>.
                Abriu pelo WhatsApp ou Instagram? Abra no Safari ou no navegador e repita.
              </p>
            </>
          )}
          <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-[var(--dim)]">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            Instalar não apaga nada da sua conta.
          </p>
        </>
      )}
    </section>
  );
}

// --- Campos da arma lidos do CRAF (conferência editável) --------------
const CAMPOS_CRAF: { chave: keyof DadosCraf; rotulo: string; tipo?: string; largura?: boolean }[] = [
  { chave: "tipoArma", rotulo: "Tipo da arma" },
  { chave: "marca", rotulo: "Marca" },
  { chave: "modelo", rotulo: "Modelo" },
  { chave: "calibre", rotulo: "Calibre" },
  { chave: "numeroSerie", rotulo: "Número de série" },
  { chave: "numeroSigmaSinarm", rotulo: "Nº SIGMA / SINARM" },
  { chave: "numeroRegistro", rotulo: "Registro do CRAF", largura: true },
  { chave: "sistemaRegistro", rotulo: "Sistema (SIGMA ou SINARM)" },
  { chave: "dataExpedicaoCraf", rotulo: "Data de expedição", tipo: "date" },
  { chave: "validadeCraf", rotulo: "Validade do CRAF", tipo: "date" },
  { chave: "amparoLegal", rotulo: "Amparo legal", largura: true },
];
function CamposCraf({ dados, incertos, aoMudar }: {
  dados: DadosCraf; incertos: Set<keyof DadosCraf>;
  aoMudar: (dados: DadosCraf) => void;
}) {
  const set = (chave: keyof DadosCraf, valor: string) => {
    const novo = { ...dados, [chave]: valor };
    if (chave === "marca" || chave === "modelo" || chave === "tipoArma")
      novo.especificacao = [novo.marca, novo.modelo].filter(Boolean).join(" ").trim() || novo.tipoArma;
    aoMudar(novo);
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo rotulo="Categoria nas competições" incerto={incertos.has("categoria")}>
        <select className={incertos.has("categoria") ? inputIncertoCls : inputCls} value={dados.categoria}
          onChange={(e) => set("categoria", e.target.value)}>
          {CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Campo>
      <Campo rotulo="Nome da arma no mapa" incerto={incertos.has("especificacao")}>
        <input className={incertos.has("especificacao") ? inputIncertoCls : inputCls} value={dados.especificacao}
          onChange={(e) => aoMudar({ ...dados, especificacao: e.target.value })} placeholder="Marca e modelo" />
      </Campo>
      {CAMPOS_CRAF.map(({ chave, rotulo, tipo, largura }) => (
        <div key={chave} className={largura ? "sm:col-span-2" : ""}>
          <Campo rotulo={rotulo} incerto={incertos.has(chave)}>
            <input type={tipo ?? "text"} className={incertos.has(chave) ? inputIncertoCls : inputCls}
              value={dados[chave]} onChange={(e) => set(chave, e.target.value)} />
          </Campo>
        </div>
      ))}
    </div>
  );
}

// --- Adicionar arma pelo CRAF ------------------------------------------
function FormularioCraf({ mutate, setErro, aoPendente }: {
  mutate: (path: string, body: any, okMsg: string, method?: string) => Promise<any>;
  setErro: (msg: string) => void;
  aoPendente: (pendente: boolean) => void;
}) {
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [leitura, setLeitura] = useState<LeituraCraf | null>(null);
  const [dados, setDados] = useState<DadosCraf>(DADOS_CRAF_VAZIOS);
  const [lendo, setLendo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [guiaFile, setGuiaFile] = useState<File | null>(null);
  const [guiaValidade, setGuiaValidade] = useState("");
  const [guiaDados, setGuiaDados] = useState<DadosDocumento>(DADOS_DOCUMENTO_VAZIOS);

  useEffect(() => { aoPendente(!!leitura); }, [leitura, aoPendente]);

  async function escolher(files: FileList | null) {
    const lista = [...(files ?? [])].slice(0, 2);
    if (!lista.length) return;
    if (lista.some((f) => f.size > 12 * 1024 * 1024)) return setErro("Cada arquivo do CRAF precisa ter até 12 MB.");
    setErro(""); setArquivos(lista); setLeitura(null);
    setLendo("Preparando a leitura do CRAF…");
    try {
      const resultado = await lerCraf(lista, setLendo);
      setLeitura(resultado); setDados(resultado.dados);
    } catch (e) {
      console.error("Leitura do CRAF falhou:", e);
      setLeitura({ dados: DADOS_CRAF_VAZIOS, incertos: Object.keys(DADOS_CRAF_VAZIOS) as (keyof DadosCraf)[], fonte: "ocr", texto: "" });
      setDados(DADOS_CRAF_VAZIOS);
      setErro("Não foi possível ler automaticamente. Confira e preencha os campos abaixo — a arma é cadastrada do mesmo jeito.");
    } finally { setLendo(""); }
  }
  function limpar() {
    setArquivos([]); setLeitura(null); setDados(DADOS_CRAF_VAZIOS);
    setGuiaFile(null); setGuiaValidade(""); setGuiaDados(DADOS_DOCUMENTO_VAZIOS);
  }
  async function escolherGuia(files: FileList | null) {
    const lista = [...(files ?? [])].slice(0, 2);
    if (!lista.length) return;
    setGuiaFile(lista[0]);
    try {
      const resultado = await lerDocumento(lista, "guia_transito", setLendo);
      setGuiaDados(resultado.dados);
      if (resultado.dados.validade) setGuiaValidade(resultado.dados.validade);
    } catch { /* validade continua editável na mão */ } finally { setLendo(""); }
  }
  async function salvar() {
    if (!arquivos.length) return setErro("Envie o CRAF em PDF ou foto da frente e do verso.");
    setSalvando(true);
    try {
      const arquivo = await arquivoCrafParaGuardar(arquivos);
      const data = await mutate("/api/atleta/craf", {
        dados, arquivoNome: arquivo.name, dataBase64: await fileBase64(arquivo),
      }, "Arma cadastrada pelo CRAF e já aparece no seu mapa de armas.");
      if (!data) return;
      if (guiaFile && guiaValidade && data.weaponId) {
        await mutate("/api/atleta/documentos", {
          tipo: "guia_transito", weaponId: data.weaponId, titulo: `Guia de trânsito ${dados.especificacao}`,
          validade: guiaValidade, dados: { ...guiaDados, validade: guiaValidade },
          arquivoNome: guiaFile.name, dataBase64: await fileBase64(guiaFile),
        }, "Arma cadastrada pelo CRAF e guia de trânsito guardada.");
      }
      limpar();
    } catch {
      setErro("Não foi possível guardar o CRAF. Tente de novo.");
    } finally { setSalvando(false); }
  }

  return (
    <section className={cardCls}>
      <TituloSecao icone={<ScanLine className="h-5 w-5" />} titulo="Adicionar arma pelo CRAF"
        texto="O CRAF já é o documento da arma: envie o PDF ou a foto da frente e do verso, confira os campos lidos e a arma entra direto no mapa. Não precisa cadastrar a arma depois." />
      <label className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 px-4 py-3 text-center text-sm font-extrabold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        <Upload className="h-5 w-5 shrink-0" />
        {arquivos.length ? arquivos.map((f) => f.name).join(" + ") : "Enviar CRAF em PDF ou foto da frente e do verso"}
        <input type="file" className="sr-only" multiple accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => void escolher(e.target.files)} />
      </label>
      <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-[var(--dim)]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        A leitura é feita no seu aparelho. O CRAF guardado é privado: só você abre, e os alertas de vencimento do CRAF começam faltando 60 dias.
      </p>
      {lendo && <p className="mt-4 rounded-2xl bg-[#0b2239] p-4 text-sm font-bold text-amber-200">{lendo}</p>}
      {leitura && (
        <div className="mt-5 space-y-4">
          <p className="flex items-start gap-2 rounded-2xl bg-amber-50 p-4 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <Eye className="mt-0.5 h-5 w-5 shrink-0" />
            {leitura.fonte === "pdf"
              ? "Campos lidos do texto do PDF. Confira tudo antes de salvar — todos os campos podem ser corrigidos."
              : "Campos lidos da foto. Confira com atenção os campos marcados “Confira”, principalmente número de série, calibre e validade — todos podem ser corrigidos."}
          </p>
          <CamposCraf dados={dados} incertos={new Set(leitura.incertos)} aoMudar={setDados} />
          <div className="rounded-2xl border border-[var(--border)] p-4">
            <p className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold">
              <FileText className="h-5 w-5 text-amber-600" />Guia de trânsito desta arma (opcional)
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <span className="text-sm font-bold">Foto ou PDF da guia</span>
                <label className="mt-1.5 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 px-3 py-2.5 text-center text-sm font-extrabold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                  <Upload className="h-5 w-5 shrink-0" />
                  {guiaFile ? guiaFile.name : "Enviar guia em PDF ou foto"}
                  <input type="file" className="sr-only" multiple accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => void escolherGuia(e.target.files)} />
                </label>
              </div>
              <Campo rotulo="Validade da guia (vencimento)">
                <input type="date" className={inputCls} value={guiaValidade} onChange={(e) => setGuiaValidade(e.target.value)} />
              </Campo>
              <Campo rotulo="Endereço de origem da guia">
                <textarea rows={2} className={inputCls} value={guiaDados.origem}
                  onChange={(e) => setGuiaDados({ ...guiaDados, origem: e.target.value })} />
              </Campo>
              <Campo rotulo="Endereço de destino da guia">
                <textarea rows={2} className={inputCls} value={guiaDados.destino}
                  onChange={(e) => setGuiaDados({ ...guiaDados, destino: e.target.value })} />
              </Campo>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <button type="button" className={btnCls} disabled={salvando} onClick={() => void salvar()}>
              <CheckCircle2 className="h-5 w-5" />{salvando ? "Guardando…" : "Salvar arma e CRAF"}
            </button>
            <button type="button" className={btnGhostCls} onClick={limpar}><X className="h-5 w-5" />Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}

// --- CR e guia de trânsito: leitura + conferência editável -------------
// Conferência principal da GT: só validade, endereço de origem,
// endereço de destino e arma vinculada. O resto (número, titular,
// expedição, série, finalidade e partes do endereço) fica em
// "Detalhes opcionais", fechado.
type CampoDoc = { chave: keyof DadosDocumento; rotulo: string; tipo?: string; largura?: boolean };
const CAMPOS_DOC_CR: CampoDoc[] = [
  { chave: "numero", rotulo: "Número do documento" },
  { chave: "titular", rotulo: "Titular" },
  { chave: "dataExpedicao", rotulo: "Data de expedição/emissão", tipo: "date" },
  { chave: "validade", rotulo: "Validade (vencimento)", tipo: "date" },
];
const CAMPOS_GT_PRINCIPAIS: CampoDoc[] = [
  { chave: "validade", rotulo: "Validade da guia (vencimento)", tipo: "date", largura: true },
  { chave: "origem", rotulo: "Endereço de origem", largura: true },
  { chave: "destino", rotulo: "Endereço de destino", largura: true },
];
const CAMPOS_GT_DETALHES: CampoDoc[] = [
  { chave: "numero", rotulo: "Número da guia" },
  { chave: "titular", rotulo: "Titular" },
  { chave: "dataExpedicao", rotulo: "Data de expedição/emissão", tipo: "date" },
  { chave: "armaDescricao", rotulo: "Arma lida na guia" },
  { chave: "numeroSerie", rotulo: "Número de série da arma" },
  { chave: "finalidade", rotulo: "Finalidade", largura: true },
  { chave: "origemLogradouro", rotulo: "Origem — logradouro" },
  { chave: "origemNumero", rotulo: "Origem — número" },
  { chave: "origemComplemento", rotulo: "Origem — complemento" },
  { chave: "origemBairro", rotulo: "Origem — bairro" },
  { chave: "origemCidade", rotulo: "Origem — cidade" },
  { chave: "origemUf", rotulo: "Origem — UF" },
  { chave: "origemCep", rotulo: "Origem — CEP" },
  { chave: "destinoLogradouro", rotulo: "Destino — logradouro" },
  { chave: "destinoNumero", rotulo: "Destino — número" },
  { chave: "destinoComplemento", rotulo: "Destino — complemento" },
  { chave: "destinoBairro", rotulo: "Destino — bairro" },
  { chave: "destinoCidade", rotulo: "Destino — cidade" },
  { chave: "destinoUf", rotulo: "Destino — UF" },
  { chave: "destinoCep", rotulo: "Destino — CEP" },
];

function FormularioDocumento({ armas, mutate, setErro }: {
  armas: any[];
  mutate: (path: string, body: any, okMsg: string, method?: string) => Promise<any>;
  setErro: (msg: string) => void;
}) {
  const [tipo, setTipo] = useState<TipoDocumentoAtleta>("cr");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [leitura, setLeitura] = useState<LeituraDocumento | null>(null);
  const [dados, setDados] = useState<DadosDocumento>(DADOS_DOCUMENTO_VAZIOS);
  const [weaponId, setWeaponId] = useState("");
  const [lendo, setLendo] = useState("");
  const [salvando, setSalvando] = useState(false);

  function limpar(novoTipo?: TipoDocumentoAtleta) {
    if (novoTipo) setTipo(novoTipo);
    setArquivos([]); setLeitura(null); setDados(DADOS_DOCUMENTO_VAZIOS); setWeaponId("");
  }
  async function escolher(files: FileList | null) {
    const lista = [...(files ?? [])].slice(0, 2);
    if (!lista.length) return;
    if (lista.some((f) => f.size > 12 * 1024 * 1024)) return setErro("Cada arquivo precisa ter até 12 MB.");
    setErro(""); setArquivos(lista); setLeitura(null);
    setLendo("Preparando a leitura…");
    try {
      const resultado = await lerDocumento(lista, tipo, setLendo);
      setLeitura(resultado); setDados(resultado.dados);
      if (tipo === "guia_transito") {
        // Vincula à arma correspondente pelo número de série (ou pela
        // descrição, se só houver uma parecida).
        const serie = resultado.dados.numeroSerie.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
        const porSerie = serie && armas.find((w) => String(w.numeroSerie ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase() === serie);
        const desc = resultado.dados.armaDescricao.toUpperCase();
        const porDesc = !porSerie && desc && armas.filter((w) =>
          desc.includes(String(w.marca ?? "").toUpperCase()) && w.marca &&
          desc.includes(String(w.modelo ?? "").toUpperCase()) && w.modelo);
        const arma = porSerie || (porDesc && porDesc.length === 1 ? porDesc[0] : null);
        if (arma) setWeaponId(String(arma.id));
      }
    } catch (e) {
      console.error("Leitura do documento falhou:", e);
      setLeitura({ dados: DADOS_DOCUMENTO_VAZIOS, incertos: ["numero", "validade"], fonte: "ocr", texto: "" });
      setDados(DADOS_DOCUMENTO_VAZIOS);
      setErro("Não foi possível ler automaticamente. Confira e preencha os campos abaixo.");
    } finally { setLendo(""); }
  }
  async function salvar() {
    if (!arquivos.length) return setErro("Envie o PDF ou a foto da frente e do verso.");
    if (tipo === "guia_transito" && !weaponId) return setErro("Selecione a arma desta guia de trânsito.");
    if (!dados.validade) return setErro("Confira a validade do documento.");
    setSalvando(true);
    try {
      const arquivo = await arquivoCrafParaGuardar(arquivos);
      const titulo = tipo === "cr"
        ? `CR${dados.numero ? ` ${dados.numero}` : ""}`
        : `Guia de trânsito${dados.numero ? ` ${dados.numero}` : ""}`;
      const ok = await mutate("/api/atleta/documentos", {
        tipo, weaponId: tipo === "guia_transito" ? Number(weaponId) : null,
        titulo, validade: dados.validade, dados,
        arquivoNome: arquivo.name, dataBase64: await fileBase64(arquivo),
      }, tipo === "cr" ? "CR guardado com segurança." : "Guia de trânsito guardada e vinculada à arma.");
      if (ok) limpar();
    } catch {
      setErro("Não foi possível guardar o documento. Tente de novo.");
    } finally { setSalvando(false); }
  }
  const incertos = new Set(leitura?.incertos ?? []);
  return (
    <section className={cardCls}>
      <TituloSecao icone={<IdCard className="h-5 w-5" />} titulo="Adicionar CR ou guia de trânsito"
        texto="Envie o PDF ou a foto da frente e do verso. Na guia de trânsito, o aplicativo lê a validade (vencimento), o endereço de origem, o endereço de destino e vincula a arma automaticamente pelo número de série. Você confere e corrige antes de guardar. O arquivo é privado: só você abre." />
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Tipo">
          <select className={inputCls} value={tipo} onChange={(e) => limpar(e.target.value as TipoDocumentoAtleta)}>
            <option value="cr">CR</option>
            <option value="guia_transito">Guia de trânsito da arma</option>
          </select>
        </Campo>
      </div>
      <label className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-400 bg-amber-50 px-4 py-3 text-center text-sm font-extrabold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        <Upload className="h-5 w-5 shrink-0" />
        {arquivos.length ? arquivos.map((f) => f.name).join(" + ")
          : tipo === "cr" ? "Enviar CR em PDF ou foto da frente e do verso" : "Enviar guia em PDF ou foto da frente e do verso"}
        <input type="file" className="sr-only" multiple accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => void escolher(e.target.files)} />
      </label>
      {lendo && <p className="mt-4 rounded-2xl bg-[#0b2239] p-4 text-sm font-bold text-amber-200">{lendo}</p>}
      {leitura && (
        <div className="mt-5 space-y-4">
          <p className="flex items-start gap-2 rounded-2xl bg-amber-50 p-4 text-sm font-semibold leading-relaxed text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <Eye className="mt-0.5 h-5 w-5 shrink-0" />
            {leitura.fonte === "pdf"
              ? "Campos lidos do PDF. Confira tudo antes de guardar — todos podem ser corrigidos."
              : "Campos lidos da foto. Confira com atenção os marcados “Confira” — todos podem ser corrigidos."}
          </p>
          {(() => {
            const renderCampo = ({ chave, rotulo, tipo: tipoCampo, largura }: CampoDoc) => (
              <label key={chave} className={largura ? "block min-w-0 sm:col-span-2" : "block min-w-0"}>
                <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  {rotulo}
                  {incertos.has(chave) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-800 dark:bg-amber-900/50 dark:text-amber-100">
                      <AlertTriangle className="h-3.5 w-3.5" />Confira
                    </span>
                  )}
                </span>
                {chave === "origem" || chave === "destino" ? (
                  <textarea rows={2} className={incertos.has(chave) ? inputIncertoCls : inputCls}
                    value={dados[chave]} onChange={(e) => setDados({ ...dados, [chave]: e.target.value })} />
                ) : (
                  <input type={tipoCampo ?? "text"} className={incertos.has(chave) ? inputIncertoCls : inputCls}
                    value={dados[chave]} onChange={(e) => setDados({ ...dados, [chave]: e.target.value })} />
                )}
              </label>
            );
            if (tipo === "cr")
              return <div className="grid gap-3 sm:grid-cols-2">{CAMPOS_DOC_CR.map(renderCampo)}</div>;
            const armaVinculada = armas.find((w: any) => String(w.id) === weaponId);
            return (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {CAMPOS_GT_PRINCIPAIS.map(renderCampo)}
                  <label className="block min-w-0 sm:col-span-2">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      Arma vinculada
                      {armaVinculada && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                          <CheckCircle2 className="h-3.5 w-3.5" />automática
                        </span>
                      )}
                    </span>
                    <select className={inputCls} value={weaponId} onChange={(e) => setWeaponId(e.target.value)}>
                      <option value="">Selecione a arma desta guia</option>
                      {armas.map((w: any) => (
                        <option key={w.id} value={w.id}>
                          {w.categoriaLabel} — {w.especificacao}{w.numeroSerie ? ` · série ${w.numeroSerie}` : ""}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs font-semibold text-[var(--dim)]">
                      {armaVinculada
                        ? "Vinculada pelo número de série lido na guia. Troque aqui se for outra arma."
                        : "Não achei a arma pelo número de série. Selecione a arma desta guia."}
                    </span>
                  </label>
                </div>
                <details className="rounded-2xl border border-[var(--border)] p-3">
                  <summary className="cursor-pointer text-sm font-extrabold">Detalhes opcionais</summary>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {CAMPOS_GT_DETALHES.map(renderCampo)}
                  </div>
                </details>
              </>
            );
          })()}
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <button type="button" className={btnCls} disabled={salvando} onClick={() => void salvar()}>
              <CheckCircle2 className="h-5 w-5" />{salvando ? "Guardando…" : tipo === "cr" ? "Guardar CR" : "Guardar guia de trânsito"}
            </button>
            <button type="button" className={btnGhostCls} onClick={() => limpar()}><X className="h-5 w-5" />Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}



// --- Cartões compactos de armas e documentos (28/12/2026) -------------
// Lista mostra vários por tela; detalhe só ao tocar (arma expande no
// cartão, documento abre folha sobre a lista sem ocupar a tela toda).
function rotuloTipoDoc(d: any) {
  return d.tipo === "cr" ? "CR" : d.tipo === "craf" ? "CRAF" : "GT";
}
function visualTipoDoc(d: any): { icone: React.ReactNode; caixa: string; rotulo: string } {
  if (d.tipo === "craf") return { icone: <Crosshair className="h-6 w-6" />, caixa: "bg-[#0b2239] text-amber-300", rotulo: "text-amber-700 dark:text-amber-300" };
  if (d.tipo === "cr") return { icone: <IdCard className="h-6 w-6" />, caixa: "bg-amber-500 text-[#0b2239]", rotulo: "text-amber-800 dark:text-amber-300" };
  return { icone: <Route className="h-6 w-6" />, caixa: "bg-emerald-800 text-emerald-100", rotulo: "text-emerald-700 dark:text-emerald-300" };
}
// Alerta curto: GT so destino/clube curto, CR/CRAF tipo + arma curta;
// numero longo e endereco completo ficam no documento, ao tocar.
function destinoCurto(destino?: string) {
  const partes = String(destino ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  if (!partes.length) return "";
  const rua = /^(rua|r\.|avenida|av\.|rodovia|rod\.|estrada|travessa|alameda|praça|praca)\b/i;
  let nome = partes.find((x) => !rua.test(x) && !/^\d/.test(x) && x.length <= 42) ?? partes[0];
  nome = nome.replace(/\s*-\s*[A-Z]{2}$/, "").trim();
  return nome.length > 36 ? `${nome.slice(0, 35).trim()}…` : nome;
}
function rotuloAlerta(d: any, armas: any[]) {
  if (d.tipo === "cr") return "CR";
  const arma = armas.find((w: any) => w.id === d.weaponId);
  if (d.tipo === "craf") {
    const nome = arma ? `${arma.categoriaLabel} ${arma.especificacao}`.trim() : "";
    return nome ? `CRAF · ${nome.length > 34 ? `${nome.slice(0, 33).trim()}…` : nome}` : "CRAF";
  }
  const destino = destinoCurto(d.dados?.destino);
  const nomeArma = arma ? String(arma.especificacao ?? "").trim().split(/\s+/).slice(0, 2).join(" ") : "";
  return ["GT", nomeArma, destino].filter(Boolean).join(" · ");
}
function statusDoc(d: any): { texto: string; classe: string } {
  if (!d) return { texto: "falta guardar", classe: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100" };
  if (d.alerta?.nivel === "vencido")
    return { texto: `vencido ${fmtData(d.validade)}`, classe: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200" };
  if (d.alerta?.nivel)
    return { texto: `vence em ${d.alerta.dias}d · ${fmtData(d.validade)}`, classe: "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100" };
  return { texto: `válido até ${fmtData(d.validade)}`, classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200" };
}
function MiniaturaDoc({ d, altura = "h-20" }: { d: any; altura?: string }) {
  const v = visualTipoDoc(d);
  const chip = (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${v.caixa}`}>
      {rotuloTipoDoc(d)}
    </span>
  );
  if (String(d.contentType ?? "").startsWith("image/"))
    return (
      <span className="relative block">
        <img src={d.arquivoUrl} alt="" loading="lazy" className={`${altura} w-full rounded-xl border border-[var(--border)] bg-slate-100 object-cover dark:bg-slate-800`} />
        <span className="absolute bottom-1.5 left-1.5">{chip}</span>
      </span>
    );
  return (
    <div className={`${altura} flex w-full flex-col items-center justify-center gap-1.5 rounded-xl ${v.caixa}`} aria-label={rotuloTipoDoc(d)}>
      {v.icone}
      <span className="text-[11px] font-extrabold uppercase tracking-wide">{rotuloTipoDoc(d)}</span>
    </div>
  );
}
// Cartão de documento em pirâmide (28/12/2026, ordem do Felipe): o CR,
// que é um só, fica fixo no centro, um pouco mais largo e nada grande;
// CRAF e GT vêm abaixo em cartões do mesmo desenho, dois por linha no
// celular, com título em até duas linhas, validade sempre numa linha só
// e Abrir/Excluir alinhados no pé de todos os cartões da linha. Altura
// conforme o conteúdo (28/12/2026): nada de altura mínima reservada no
// título nem espaço branco entre título e validade; a linha só iguala
// a altura pelo cartão mais alto dela, sem esticar além do conteúdo.
function statusDocCurto(d: any): { texto: string; classe: string } {
  if (d?.protocolado) return { texto: `✓ Protocolado · ${fmtData(d.validade)}`, classe: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200" };
  const st = statusDoc(d);
  if (d?.alerta?.nivel === "vencido") return { texto: `Vencido em ${fmtData(d.validade)}`, classe: st.classe };
  if (d?.alerta?.nivel) return { texto: `Vence ${fmtData(d.validade)} · ${d.alerta.dias}d`, classe: st.classe };
  return { texto: `Válido até ${fmtData(d.validade)}`, classe: st.classe };
}
// Botão "Já protocolei" só no prazo de vencimento (Felipe, 30/12/2026):
// CR/CRAF faltando 60 dias ou menos, GT faltando 37 dias ou menos, ou já
// vencido. Fora do prazo some do cartão e do detalhe; já protocolado
// mantém o desfazer. O servidor manda podeProtocolar; o cálculo pelos
// dias do alerta é reserva para resposta antiga em cache.
function mostrarBotaoProtocolar(d: any): boolean {
  if (d?.protocolado) return true;
  if (typeof d?.podeProtocolar === "boolean") return d.podeProtocolar;
  const dias = d?.alerta?.dias;
  return typeof dias === "number" && dias <= (d?.tipo === "guia_transito" ? 37 : 60);
}
function CartaoDocumento({ d, arma, destaque = false, aoAbrir, aoExcluir, aoProtocolar }: {
  d: any; arma: any; destaque?: boolean; aoAbrir: () => void; aoExcluir: () => void; aoProtocolar: () => void;
}) {
  const st = statusDocCurto(d);
  // O tipo ja esta no selo do cartao: tirar o prefixo repetido do titulo
  // ("CRAF ...", "Guia de transito ...") da espaco para a arma caber.
  const tituloBruto = d.titulo || rotuloTipoDoc(d);
  const titulo = (d.tipo === "craf" ? tituloBruto.replace(/^CRAF\s+/i, "")
    : d.tipo === "guia_transito" ? tituloBruto.replace(/^Guia de tr[aâ]nsito\s+/i, "")
    : tituloBruto) || tituloBruto;
  const especificacao = String(arma?.especificacao ?? "").trim();
  // A arma já vem no título do CRAF/GT: repetir embaixo só quando falta.
  const mostrarArma = Boolean(especificacao) && !titulo.toLowerCase().includes(especificacao.toLowerCase());
  return (
    <article className={`tf-card flex h-full flex-col overflow-hidden rounded-2xl border bg-[var(--surface)] p-2 ${destaque ? "w-[216px] max-w-[78%] border-amber-400/70 shadow-sm" : "border-[var(--border)]"}`}>
      <button type="button" className="block w-full text-left" onClick={aoAbrir}>
        <MiniaturaDoc d={d} altura={destaque ? "h-14" : "h-12"} />
        <span className={`mt-1.5 block truncate text-[11px] font-extrabold uppercase tracking-wide ${visualTipoDoc(d).rotulo}`}>
          {d.tipo === "cr" ? "Certificado de Registro" : `${rotuloTipoDoc(d)}${arma ? ` · ${arma.categoriaLabel}` : ""}`}
        </span>
        <strong className="mt-0.5 line-clamp-2 break-words text-[13px] font-[family-name:var(--font-display)] leading-snug">
          {titulo}
        </strong>
        {mostrarArma && (
          <span className="mt-0.5 line-clamp-1 break-words text-xs leading-snug text-[var(--dim)]">{especificacao}</span>
        )}
      </button>
      <div className="mt-auto pt-1.5">
        <span className={`block whitespace-nowrap rounded-full px-2 py-1 text-center text-[11px] font-bold leading-tight tracking-tight ${st.classe}`}>
          {st.texto}
        </span>
        {mostrarBotaoProtocolar(d) && (
          <button type="button" onClick={aoProtocolar}
            className={`mt-1.5 flex min-h-9 w-full items-center justify-center whitespace-nowrap rounded-lg px-1 text-xs font-extrabold ${d.protocolado ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-emerald-700 text-white"}`}>
            {d.protocolado ? "✓ Protocolado · desfazer" : "Já protocolei"}
          </button>
        )}
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <button type="button" onClick={aoAbrir}
            className="flex min-h-9 items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-1 text-xs font-bold text-[var(--on-accent)]">
            <Eye className="h-4 w-4 shrink-0" />Abrir
          </button>
          <button type="button" onClick={aoExcluir}
            className="flex min-h-9 items-center justify-center rounded-lg border border-[var(--border)] px-1 text-xs font-bold">
            Excluir
          </button>
        </div>
      </div>
    </article>
  );
}
function DetalheDocumento({ d, arma, aoFechar, aoExcluir, aoProtocolar }: {
  d: any; arma: any; aoFechar: () => void; aoExcluir: () => void; aoProtocolar: () => void;
}) {
  const st = statusDoc(d);
  const ehImagem = String(d.contentType ?? "").startsWith("image/");
  const ehPdf = String(d.contentType ?? "").includes("pdf") || /\.pdf$/i.test(d.arquivoNome ?? "");
  // Abre aqui dentro: busca o arquivo com a sessao e mostra foto/PDF na
  // folha; se falhar (sessao, trava, arquivo), mensagem em portugues,
  // nunca a pagina de erro JSON fora do aplicativo.
  const [urlLocal, setUrlLocal] = useState("");
  const [erroArquivo, setErroArquivo] = useState("");
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let viva = true; let objeto = "";
    setErroArquivo(""); setUrlLocal("");
    fetch(d.arquivoUrl, { credentials: "same-origin", headers: { "X-Atleta-Device": aparelhoId() } })
      .then(async (r) => {
        const tipo = r.headers.get("content-type") ?? "";
        if (!r.ok || tipo.includes("application/json")) throw new Error(String(r.status));
        const blob = await r.blob();
        if (!viva) return;
        objeto = URL.createObjectURL(blob); setUrlLocal(objeto);
      })
      .catch(() => { if (viva) setErroArquivo("Não consegui abrir este documento agora. Confira a internet e toque em Abrir de novo. Se continuar, saia e entre de novo no aplicativo."); });
    return () => { viva = false; if (objeto) URL.revokeObjectURL(objeto); };
  }, [d.arquivoUrl, tentativa]);
  const linhas: [string, string][] = [
    ["Tipo", d.tipo === "cr" ? "CR" : d.tipo === "craf" ? "CRAF" : "Guia de trânsito (GT)"],
    ["Arma", arma ? `${arma.categoriaLabel} — ${arma.especificacao}` : ""],
    ["Número", d.dados?.numero ?? ""],
    ["Titular", d.dados?.titular ?? ""],
    ["Expedição/emissão", d.dados?.dataExpedicao ? fmtData(d.dados.dataExpedicao) : ""],
    ["Validade (vencimento)", fmtData(d.validade)],
    ["Arma da guia", d.dados?.armaDescricao ?? ""],
    ["Número de série", d.dados?.numeroSerie ?? ""],
    ["Endereço de origem", d.dados?.origem ?? ""],
    ["Endereço de destino", d.dados?.destino ?? ""],
    ["Finalidade", d.dados?.finalidade ?? ""],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" role="dialog" aria-modal="true"
      onClick={aoFechar}>
      <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-[24px] bg-[var(--surface)] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">
              {d.titulo || rotuloTipoDoc(d)}
            </p>
            <span className={`mt-1.5 inline-block rounded-full px-2.5 py-1 text-xs font-extrabold ${st.classe}`}>{st.texto}</span>
          </div>
          <button type="button" aria-label="Fechar" onClick={aoFechar}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--border)]">
          {erroArquivo
            ? <p className="flex items-start gap-2 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />{erroArquivo}</p>
            : !urlLocal
              ? <p className="p-4 text-center text-sm font-semibold text-[var(--dim)]">Abrindo documento…</p>
              : ehImagem
                ? <img src={urlLocal} alt={d.titulo || rotuloTipoDoc(d)} className="max-h-80 w-full object-contain bg-black/5" />
                : ehPdf
                  ? <iframe title={d.titulo || rotuloTipoDoc(d)} src={urlLocal} className="h-80 w-full bg-white" />
                  : <MiniaturaDoc d={d} altura="h-32" />}
        </div>
        <dl className="mt-4 grid gap-2 text-sm">
          {linhas.map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-xl bg-[var(--bg)] p-3">
              <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--dim)]">{rotulo}</dt>
              <dd className="mt-0.5 font-semibold leading-relaxed">{valor}</dd>
            </div>
          ))}
        </dl>
        {mostrarBotaoProtocolar(d) && (
          <>
            <button type="button" onClick={aoProtocolar}
              className={`mt-4 flex min-h-12 w-full items-center justify-center rounded-xl px-4 text-base font-extrabold ${d.protocolado ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "bg-emerald-700 text-white"}`}>
              {d.protocolado ? "✓ Já protocolei · desfazer" : "Já protocolei meu processo"}
            </button>
            <p className="mt-1.5 text-center text-xs font-semibold text-[var(--dim)]">
              {d.protocolado ? "Os avisos deste documento estão parados." : "Para parar os avisos deste documento."}
            </p>
          </>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" className={btnCls} onClick={() => setTentativa((v) => v + 1)}><Eye className="h-5 w-5" />Abrir de novo</button>
          <button type="button" className={btnGhostCls} onClick={aoExcluir}><Trash2 className="h-5 w-5" />Excluir</button>
        </div>
      </div>
    </div>
  );
}

type Guia = "inicio" | "documentos" | "armas" | "competicoes" | "treinos" | "historico" | "instalar" | "ajustes";

function PagamentoInscricao({ r, onEnviarComprovante, onAvisarFalta }: { r: any; onEnviarComprovante: (r: any, file: File) => void; onAvisarFalta: (r: any) => void }) {
  const [qr, setQr] = useState("");
  const [copiaPix, setCopiaPix] = useState<"pronto" | "copiado" | "manual">("pronto");
  const payloadManualRef = useRef<HTMLTextAreaElement | null>(null);
  const payload = r.pix?.payload ?? "";
  useEffect(() => {
    setCopiaPix("pronto");
    if (!payload) { setQr(""); return; }
    let vivo = true;
    QRCode.toDataURL(payload, { width: 640, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b2239", light: "#ffffff" } })
      .then((u) => { if (vivo) setQr(u); }).catch(() => { if (vivo) setQr(""); });
    return () => { vivo = false; };
  }, [payload]);
  useEffect(() => {
    if (copiaPix !== "copiado") return;
    const t = window.setTimeout(() => setCopiaPix("pronto"), 5000);
    return () => window.clearTimeout(t);
  }, [copiaPix]);
  useEffect(() => {
    if (copiaPix !== "manual") return;
    const area = payloadManualRef.current;
    if (area) { area.focus({ preventScroll: true }); area.select(); area.setSelectionRange(0, payload.length); }
  }, [copiaPix, payload]);
  const copiarPix = async () => {
    if (await copiarTexto(payload)) setCopiaPix("copiado");
    else setCopiaPix("manual");
  };
  if (!r.valorCentavos) return null;
  const rotulo = ({ aguardando_pagamento: "⏳ Falta pagar o Pix e enviar o comprovante", aguardando_confirmacao: "✅ Comprovante enviado — inscrição liberada, aguardando o clube confirmar", confirmado: "✅ Pagamento confirmado", negado: "❌ Pagamento não confirmado — vaga liberada", expirado: "⌛ Reserva expirada — vaga liberada", credito: "💳 Valor virou crédito neste clube", falta: "Falta registrada sem crédito" } as Record<string, string>)[r.pagamentoStatus] ?? r.pagamentoStatus;
  return <div className="mt-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
    <p className="font-extrabold">{rotulo}</p>
    <p className="mt-1">Inscrição {fmtBRL(r.valorCentavos)}{r.creditoUsadoCentavos > 0 ? ` · crédito usado ${fmtBRL(r.creditoUsadoCentavos)}` : ""}{r.valorPixCentavos > 0 ? ` · Pix ${fmtBRL(r.valorPixCentavos)}` : ""}</p>
    {r.pagamentoStatus === "aguardando_pagamento" && r.pagamentoPrazoAt && <p className="mt-1 font-semibold">Reserve até {new Date(r.pagamentoPrazoAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}. Sem comprovante no prazo, a vaga libera.</p>}
    {r.pagamentoStatus === "aguardando_pagamento" && r.pix && <div className="mt-3 text-center">
      {qr ? <img src={qr} alt="QR Code Pix do clube" className="mx-auto h-52 w-52 max-w-[75vw] rounded-2xl bg-white p-2" /> : <p className="font-semibold">Gerando QR Code Pix…</p>}
      <p className="mt-2 font-semibold">Pague {fmtBRL(r.valorPixCentavos)} para {r.pix.nome}<span className="block break-all text-xs">Chave Pix: {r.pix.chave}</span></p>
      <button type="button" disabled={!payload} className={`${btnGhostCls} mt-2 min-h-12 w-full text-base disabled:opacity-60 ${copiaPix === "copiado" ? "!border-emerald-600 !bg-emerald-600 !text-white" : ""}`} onClick={copiarPix}>
        {copiaPix === "copiado" ? "✓ Pix copiado!" : "Copiar Pix copia e cola"}
      </button>
      <p aria-live="polite" className="mt-1.5 min-h-5 text-center text-sm font-bold">
        {copiaPix === "copiado" ? "✓ Copiado. Agora cole no aplicativo do seu banco." : copiaPix === "manual" ? "O iPhone bloqueou a cópia automática. O código já está selecionado abaixo: segure nele e toque em Copiar." : ""}
      </p>
      {copiaPix === "manual" && <textarea ref={payloadManualRef} readOnly value={payload} rows={4} aria-label="Código Pix copia e cola selecionado"
        onFocus={(e) => { e.currentTarget.select(); e.currentTarget.setSelectionRange(0, payload.length); }}
        className="mt-1 w-full break-all rounded-xl border-2 border-amber-500 bg-white p-3 text-left text-base text-slate-900 outline-none" />}
      <label className="mt-3 block text-left font-bold">Enviar comprovante (foto ou PDF)
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className={inputCls} onChange={(e) => { const f = e.target.files?.[0]; if (f) onEnviarComprovante(r, f); }} />
      </label>
      <p className="mt-1 text-left text-xs">O comprovante é privado: só você e a Secretaria deste clube veem.</p>
    </div>}
    {r.comprovanteUrl && <a className="mt-2 block font-extrabold underline" href={r.comprovanteUrl} target="_blank" rel="noreferrer">Ver comprovante enviado</a>}
    {r.pagamentoStatus === "confirmado" && !r.checkinAt && (r.avisoFaltaAt
      ? <p className="mt-2 font-bold">⚠️ Falta avisada. Aguardando o clube aprovar o crédito.</p>
      : <button type="button" className={`${btnGhostCls} mt-3 w-full`} onClick={() => { if (window.confirm("Avisar que não vai poder ir? Se o clube aprovar, o valor pago vira crédito para a próxima competição neste clube.")) onAvisarFalta(r); }}>Não vou poder ir — avisar falta</button>)}
  </div>;
}

export function AtletaApp({ inviteToken }: { inviteToken: string }) {
  const veioDeAtualizar = useVeioDeAtualizar("atleta-veio-de-atualizar");
  const pwa = useAtletaPwa(inviteToken);
  const [clube, setClube] = useState("Clube de Tiro");
  const [dash, setDash] = useState<any>(null);
  const [ajusteAberto, setAjusteAberto] = useState<string | null>(null);
  const [tab, setTab] = useState<Guia>(() => {
    const guia = new URLSearchParams(window.location.search).get("guia");
    return guia === "documentos" || guia === "competicoes" || guia === "historico" ? guia : "inicio";
  });
  const [mode, setMode] = useState<"cadastro" | "login">(inviteToken ? "cadastro" : "login");
  const [form, setForm] = useState({ nome: "", whatsapp: "", email: "", password: "" });
  const [erro, setErro] = useState(""); const [msg, setMsg] = useState(""); const [loading, setLoading] = useState(true);
  const [choices, setChoices] = useState<Record<number, { origemArma: string; categoria: string; weaponId: string; armaModelo?: string; armaCalibre?: string }>>({});
  const [ranking, setRanking] = useState<any>(null);
  const [editandoArma, setEditandoArma] = useState<number | null>(null);
  const [armaAberta, setArmaAberta] = useState<number | null>(null);
  const [docAberto, setDocAberto] = useState<any | null>(null);
  const documentoDaNotificacao = Number(new URLSearchParams(window.location.search).get("documento") ?? 0);
  const competicaoDaNotificacao = Number(new URLSearchParams(window.location.search).get("competicao") ?? 0);
  const [abriuDocumentoDaNotificacao, setAbriuDocumentoDaNotificacao] = useState(false);
  const [abriuCompeticaoDaNotificacao, setAbriuCompeticaoDaNotificacao] = useState(false);
  useEffect(() => {
    if (abriuDocumentoDaNotificacao || !documentoDaNotificacao || !dash?.documents) return;
    const doc = dash.documents.find((d: any) => d.id === documentoDaNotificacao);
    if (doc) { setTab("documentos"); setDocAberto(doc); setAbriuDocumentoDaNotificacao(true); }
  }, [dash, documentoDaNotificacao, abriuDocumentoDaNotificacao]);
  const [catEvolucao, setCatEvolucao] = useState<string | null>(null);
  const [compartilhando, setCompartilhando] = useState<string | null>(null);
  const compartilhar = async (chave: string, gerar: () => Promise<HTMLCanvasElement>, arquivo: string, titulo: string) => {
    setCompartilhando(chave);
    try { await compartilharStory(await gerar(), arquivo, titulo); }
    catch { /* geração/compartilhamento falhou: nada a travar na tela */ }
    finally { setCompartilhando(null); }
  };
  const [provaAberta, setProvaAberta] = useState<number | null>(null);
  // Página exclusiva do Pix: abre ao inscrever em prova paga e só
  // fecha quando o comprovante é enviado (ou a reserva é cancelada).
  const [pixInscricaoId, setPixInscricaoId] = useState<number | null>(null);
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);
  const [encerradasAbertas, setEncerradasAbertas] = useState(false);
  const [mostrarFormDoc, setMostrarFormDoc] = useState(false);
  const [mostrarFormCraf, setMostrarFormCraf] = useState(false);
  const [dadosEdicao, setDadosEdicao] = useState<DadosCraf>(DADOS_CRAF_VAZIOS);
  const [crafPendente, setCrafPendente] = useState(false);
  const [security, setSecurity] = useState<any>(null);
  const [bloqueado, setBloqueado] = useState(false);
  const [pinDesbloqueio, setPinDesbloqueio] = useState("");
  const [pinNovo, setPinNovo] = useState(""); const [pinNovo2, setPinNovo2] = useState("");
  const [pinAtual, setPinAtual] = useState("");
  const [segurancaMsg, setSegurancaMsg] = useState("");
  const [segurancaErro, setSegurancaErro] = useState("");
  const [segurancaOcupado, setSegurancaOcupado] = useState(false);
  // Conta única multi-clubes: clube selecionado no topo separa
  // competições/inscrições/histórico; documentos e armas são da conta.
  const [clubeSelecionado, setClubeSelecionado] = useState(() => localStorage.getItem("atleta-clube-selecionado") ?? "");
  const [clubePendente, setClubePendente] = useState<{ nome: string } | null>(null);
  // Toque na notificação de competição nova/ranking: abre Provas já
  // no clube daquela competição, mesmo se o seletor do topo estava
  // em outro clube (30/12/2026: prova publicada não aparecia porque
  // a lista filtra pelo clube selecionado).
  useEffect(() => {
    if (abriuCompeticaoDaNotificacao || !competicaoDaNotificacao || !dash?.competitions) return;
    const comp = dash.competitions.find((c: any) => c.id === competicaoDaNotificacao);
    if (!comp) return;
    if (comp.subscriberEmail) {
      setClubeSelecionado(comp.subscriberEmail);
      localStorage.setItem("atleta-clube-selecionado", comp.subscriberEmail);
    }
    setTab("competicoes");
    setProvaAberta(comp.id);
    setAbriuCompeticaoDaNotificacao(true);
  }, [dash, competicaoDaNotificacao, abriuCompeticaoDaNotificacao]);

  async function load() {
    let pendente: { nome: string } | null = null;
    if (inviteToken) {
      const club = await req(`/api/public/atleta-clube/${encodeURIComponent(inviteToken)}`);
      if (club.data?.ok) {
        setClube(club.data.clube.nome);
        // Logado abrindo link de outro clube: confirma antes de adicionar.
        if (club.data.logado && !club.data.jaVinculado &&
            sessionStorage.getItem(`atleta-clube-recusado-${inviteToken}`) !== "1")
          pendente = { nome: club.data.clube.nome };
      } else setErro(club.data?.message || "Link inválido.");
    }
    setClubePendente(pendente);
    const st = await req(`/api/atleta/seguranca/status?deviceId=${encodeURIComponent(aparelhoId())}`).catch(() => ({ status: 0, data: { ok: false, message: "Não foi possível conferir a trava neste aparelho. Confira a conexão e toque em Atualizar." } }));
    if (!st.data?.ok && st.data?.message) setSegurancaErro(st.data.message);
    if (st.data?.ok) {
      setSecurity(st.data);
      if (st.data.locked) { setBloqueado(true); setDash(null); setLoading(false); return; }
    }
    const me = await req("/api/atleta/me");
    if (me.status === 423 || me.data?.locked) {
      setSecurity(me.data.security ?? st.data); setBloqueado(true); setDash(null);
    } else if (me.data?.ok) {
      setDash(me.data); setBloqueado(false);
      const clubes = me.data.clubs ?? [];
      setClubeSelecionado((atual) => {
        const valido = clubes.some((c: any) => c.subscriberEmail === atual);
        const escolhido = valido ? atual : (clubes[0]?.subscriberEmail ?? "");
        if (escolhido) localStorage.setItem("atleta-clube-selecionado", escolhido);
        return escolhido;
      });
    }
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  // Ao entrar em Início, Provas ou Histórico, busca de novo: resultado
  // e check-in lançados pelo clube aparecem sem fechar o aplicativo
  // (auditoria 28/12/2026). Sem tela de carregamento: o painel atual
  // continua visível enquanto atualiza.
  const primeiraGuia = useRef(true);
  useEffect(() => {
    if (primeiraGuia.current) { primeiraGuia.current = false; return; }
    if (dash && (tab === "inicio" || tab === "competicoes" || tab === "historico")) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  async function auth(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setLoading(true);
    const { data } = await req(mode === "cadastro" ? "/api/atleta/cadastro" : "/api/atleta/login", { method: "POST", body: JSON.stringify({ ...form, identificador: form.email, inviteToken, deviceId: aparelhoId() }) });
    setLoading(false);
    if (!data.ok) {
      if (String(data.message ?? "").includes("conta única")) setMode("login");
      return setErro(data.message || "Não foi possível entrar.");
    }
    if (data.security) setSecurity(data.security);
    setBloqueado(false);
    await load(); setMsg(mode === "cadastro" ? "Conta única criada. Agora guarde seu CR e adicione suas armas pelo CRAF: eles valem para todos os seus clubes." : "Bem-vindo de volta à sua conta única.");
  }
  async function mutate(path: string, body: any, okMsg: string, method = "POST") {
    setErro(""); const { status, data } = await req(path, { method, body: method === "DELETE" ? undefined : JSON.stringify(body) });
    if (status === 423 || data.locked) { setSecurity(data.security ?? security); setBloqueado(true); setDash(null); return null; }
    if (!data.ok) { setErro(data.message || "Não foi possível concluir."); return null; }
    if (data.athlete) setDash(data); else await load();
    setMsg(okMsg); return data;
  }
  async function enviarComprovante(r: any, file: File) {
    setEnviandoComprovante(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const data = await mutate(`/api/atleta/competicoes/inscricoes/${r.id}/comprovante`, { dataBase64: btoa(bin), nome: file.name }, "Comprovante enviado. Inscrição liberada aguardando o clube confirmar — você já pode fazer outra inscrição.");
      if (data) { setPixInscricaoId(null); setTab("competicoes"); setProvaAberta(r.competitionId); }
    } finally { setEnviandoComprovante(false); }
  }
  async function inscreverProva(c: any, choice: any) {
    const data = await mutate(`/api/atleta/competicoes/${c.id}/inscrever`, { origemArma: choice.origemArma, categoria: choice.categoria, weaponId: choice.weaponId ? Number(choice.weaponId) : null, armaModelo: choice.armaModelo ?? "", armaCalibre: choice.armaCalibre ?? "" }, c.valorCentavos > 0 ? "Pague o Pix e envie o comprovante para concluir." : "Inscrição feita. Você pode fazer outra inscrição se quiser.");
    if (data?.pagamentoStatus === "aguardando_pagamento" && data.inscricaoId) setPixInscricaoId(data.inscricaoId);
  }
  async function protocolarDocumento(d: any) {
    const novo = !d.protocolado;
    const r = await mutate(`/api/atleta/documentos/${d.id}/protocolar`, { protocolado: novo },
      novo ? "Pronto: avisos deste documento parados." : "Avisos deste documento voltaram.");
    if (r && docAberto?.id === d.id) {
      const atualizado = (r.documents ?? []).find((x: any) => x.id === d.id);
      if (atualizado) setDocAberto(atualizado);
    }
  }
  function selecionarClube(subscriberEmail: string) {
    setClubeSelecionado(subscriberEmail);
    localStorage.setItem("atleta-clube-selecionado", subscriberEmail);
    setRanking(null);
  }
  async function adicionarClubePendente() {
    const { data } = await req("/api/atleta/clubes/adicionar", { method: "POST", body: JSON.stringify({ inviteToken }) });
    if (!data.ok) return setErro(data.message || "Não foi possível adicionar este clube.");
    setDash(data); setClubePendente(null);
    if (data.clubeAdicionado?.subscriberEmail) selecionarClube(data.clubeAdicionado.subscriberEmail);
    setMsg(`${data.clubeAdicionado?.nome ?? "Clube"} adicionado à sua conta única. Documentos e armas já valem aqui; competições e histórico deste clube ficam separados.`);
  }
  function recusarClubePendente() {
    sessionStorage.setItem(`atleta-clube-recusado-${inviteToken}`, "1");
    setClubePendente(null);
  }
  function atualizar() {
    if (crafPendente && !window.confirm("Você está conferindo um CRAF ainda não salvo. Atualizar agora apaga essa conferência. Continuar?")) return;
    void pwa.atualizar();
  }
  async function depoisDesbloquear(st: any, texto: string) {
    setSecurity(st); setBloqueado(false); setPinDesbloqueio(""); setErro(""); setMsg(texto);
    await load();
  }
  async function desbloquearComPin() {
    setErro("");
    try {
      const { data } = await req("/api/atleta/seguranca/desbloquear/pin", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId(), pin: pinDesbloqueio }) });
      if (!data.ok) return setErro(data.message || "PIN não confere.");
      await depoisDesbloquear(data, "Aplicativo desbloqueado.");
    } catch { setErro("Não foi possível falar com o servidor. Confira a conexão e tente de novo."); }
  }
  async function desbloquearComFaceId() {
    try { await depoisDesbloquear(await desbloquearFaceId(), "Aplicativo desbloqueado com Face ID."); }
    catch (e: any) { setErro(e?.name === "NotAllowedError" ? "Face ID cancelado ou não confirmado. Use o PIN se precisar." : e?.message || "Face ID não confere. Use o PIN."); }
  }
  async function ativarTrava() {
    setSegurancaMsg(""); setSegurancaErro(""); setErro(""); setMsg("");
    if (!/^\d{4,6}$/.test(pinNovo)) return setSegurancaErro("Crie um PIN de 4 a 6 números.");
    if (pinNovo !== pinNovo2) return setSegurancaErro("Os dois PINs não são iguais.");
    setSegurancaOcupado(true);
    try {
      const { data } = await req("/api/atleta/seguranca/ativar", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId(), pin: pinNovo }) });
      if (!data.ok) return setSegurancaErro(data.message || "Não foi possível ativar a trava. Toque em Atualizar e tente de novo.");
      setSecurity(data); setPinNovo(""); setPinNovo2("");
      setSegurancaMsg("Trava ativada neste aparelho. Agora cadastre o Face ID; o PIN continua como alternativa.");
    } catch {
      setSegurancaErro("Não foi possível falar com o servidor para ativar a trava. Confira a conexão e tente de novo.");
    } finally { setSegurancaOcupado(false); }
  }
  async function trocarPin() {
    if (!/^\d{4,6}$/.test(pinNovo)) return setSegurancaErro("Crie um PIN de 4 a 6 números.");
    if (pinNovo !== pinNovo2) return setSegurancaErro("Os dois PINs não são iguais.");
    const { data } = await req("/api/atleta/seguranca/trocar-pin", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId(), pin: pinNovo, currentPin: pinAtual }) });
    if (!data.ok) return setSegurancaErro(data.message || "Não foi possível trocar o PIN.");
    setSecurity(data); setPinNovo(""); setPinNovo2(""); setPinAtual(""); setSegurancaErro(""); setSegurancaMsg("PIN trocado.");
  }
  async function desativarTrava() {
    if (!window.confirm("Desativar a trava neste aparelho? O Face ID cadastrado também sai.")) return;
    const { data } = await req("/api/atleta/seguranca/desativar", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId(), pin: pinAtual }) });
    if (!data.ok) return setSegurancaErro(data.message || "Digite o PIN atual para desativar a trava.");
    setSecurity(data); setPinAtual(""); setSegurancaErro(""); setSegurancaMsg("Trava desativada neste aparelho.");
  }
  async function cadastrarFaceIdNesteAparelho() {
    try { setSecurity(await cadastrarFaceId()); setSegurancaErro(""); setSegurancaMsg("Face ID cadastrado neste aparelho."); }
    catch (e: any) { setSegurancaErro(e?.name === "NotAllowedError" ? "Cadastro do Face ID cancelado. O PIN continua valendo." : e?.message || "Não foi possível cadastrar o Face ID."); }
  }
  async function bloquearAgora() {
    const { data } = await req("/api/atleta/seguranca/bloquear", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId() }) });
    if (data.ok) { setSecurity(data); setBloqueado(Boolean(data.locked)); if (data.locked) setDash(null); }
  }
  // Segundo plano/fechamento: avisa o servidor e começa a tolerância
  // de 15 minutos. Visível: sinal de vida a cada 30 segundos e
  // conferência ao voltar (dentro de 15 min reabre direto).
  useEffect(() => {
    if (!security?.enabled || bloqueado) return;
    const segundoPlano = () => {
      try {
        fetch("/api/atleta/seguranca/segundo-plano", {
          method: "POST", keepalive: true,
          headers: { "Content-Type": "application/json", "X-Atleta-Device": aparelhoId() },
          body: JSON.stringify({ deviceId: aparelhoId() }),
        }).catch(() => {});
      } catch { /* o último sinal de vida cobre o fechamento */ }
    };
    const visibilidade = () => {
      if (document.visibilityState === "hidden") segundoPlano();
      else void load();
    };
    const presenca = window.setInterval(() => {
      if (document.visibilityState === "visible")
        void req("/api/atleta/seguranca/presenca", { method: "POST", body: JSON.stringify({ deviceId: aparelhoId() }) });
    }, 30_000);
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("pagehide", segundoPlano);
    return () => {
      window.clearInterval(presenca);
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("pagehide", segundoPlano);
    };
  }, [security?.enabled, bloqueado]);
  // Voltou ao aplicativo com Pix pendente: reabre direto na página
  // do Pix. Só sai dela enviando o comprovante ou cancelando.
  useEffect(() => {
    if (!dash || pixInscricaoId) return;
    const pendente = (dash.registrations ?? []).find((r: any) => r.pagamentoStatus === "aguardando_pagamento" && r.status !== "cancelado");
    if (pendente) setPixInscricaoId(pendente.id);
  }, [dash, pixInscricaoId]);
  const clubesConta: any[] = dash?.clubs ?? [];
  const clubeAtual = clubesConta.find((c: any) => c.subscriberEmail === clubeSelecionado) ?? clubesConta[0];
  const competitions = (dash?.competitions ?? []).filter((c: any) => !clubeAtual || c.subscriberEmail === clubeAtual.subscriberEmail);
  const registrations = (dash?.registrations ?? []).filter((r: any) => !clubeAtual || r.subscriberEmail === clubeAtual.subscriberEmail);
  const todasCompetitions = dash?.competitions ?? [];
  const compById = useMemo(() => new Map(todasCompetitions.map((c: any) => [c.id, c])), [dash]);
  const molde = (conteudo: React.ReactNode, sair?: () => void) => (
    <div style={{ touchAction: "pan-x pan-y" }} className="min-h-dvh">
      {pwa.atualizando && (
        <div data-atleta-alvo="atualizando" className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0a1628]/95 px-6">
          <div>
            <AlvoCarregando texto="Atualizando aplicativo do atleta…" escuro />
            <p className="mt-2 text-center text-sm font-semibold text-white/70">Aguarde um instante.</p>
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-3xl px-4 pb-32">
        <Topo atualizar={atualizar} atualizando={pwa.atualizando} sair={sair}
          seguranca={dash ? () => { setTab("ajustes"); window.scrollTo({ top: 0 }); } : undefined}
          ajustes={dash ? () => { setTab("ajustes"); window.scrollTo({ top: 0 }); } : undefined} />
        {conteudo}
      </main>
    </div>
  );

  // Abertura normal: sem atraso artificial. O alvo fica so enquanto
  // carrega de verdade e some assim que a tela de entrada/painel
  // fica pronta (nao trava a entrada).
  if (loading && !dash) return molde(
    veioDeAtualizar ? (
      // Veio do Atualizar: a animacao ja apareceu uma vez; aqui so o
      // topo, sem repetir o alvo nem texto de carregamento.
      <section aria-hidden="true" className="mt-6 min-h-40" />
    ) : (
      <section className={`${cardCls} mt-6 py-8 text-center`}>
        <AlvoCarregando texto="Carregando aplicativo do atleta…" />
      </section>
    ),
  );
  if (bloqueado) return molde(
    <section className={`${cardCls} mt-6 text-center`}>
      <img src={iconeAtletaUrl} alt="Ícone Atleta Tiro Fácil" className="mx-auto h-20 w-20 rounded-[22px]" />
      <p className="mt-4 flex items-center justify-center gap-2 font-[family-name:var(--font-display)] text-xl font-extrabold"><Lock className="h-6 w-6 text-amber-600" />Aplicativo bloqueado</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--dim)]">
        Passou a tolerância de 15 minutos fora do aplicativo. Desbloqueie com Face ID ou com o PIN deste aparelho para ver documentos, armas e provas.
      </p>
      {erro && <p className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-left text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{erro}</p>}
      <div className="mx-auto mt-5 max-w-sm space-y-3 text-left">
        {security?.hasPasskey && (
          <button type="button" className={btnCls} onClick={() => void desbloquearComFaceId()}>
            <Fingerprint className="h-5 w-5" />Desbloquear com Face ID
          </button>
        )}
        <Campo rotulo="PIN deste aparelho">
          <CampoSenha rotuloOlho="PIN" centralizado className={`${inputCls} text-center text-2xl font-extrabold tracking-[0.35em]`}
            inputMode="numeric" autoComplete="off" maxLength={6} value={pinDesbloqueio}
            onChange={(e) => setPinDesbloqueio(e.target.value.replace(/\D/g, "").slice(0, 6))}
            onKeyDown={(e) => { if (e.key === "Enter") void desbloquearComPin(); }} placeholder="••••" />
        </Campo>
        <button type="button" className={security?.hasPasskey ? `${btnGhostCls} w-full` : btnCls} onClick={() => void desbloquearComPin()}>
          <KeyRound className="h-5 w-5" />Desbloquear com PIN
        </button>
        <button type="button" className="w-full py-2 text-sm font-bold text-[var(--dim)] underline"
          onClick={async () => { await req("/api/atleta/logout", { method: "POST", body: "{}" }); setBloqueado(false); setSecurity(null); setDash(null); setMode("login"); }}>
          Esqueci o PIN — sair e entrar com e-mail e senha
        </button>
      </div>
    </section>,
  );
  if (!dash) return molde(
    <>
      <section className="mt-5 overflow-hidden rounded-[24px] bg-[#0b2239] text-white shadow-xl">
        <div className="h-1 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500" />
        <div className="p-6">
          <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-300"><Crosshair className="h-4 w-4" />Aplicativo do atleta</p>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-extrabold leading-tight">{clube}</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/80">Uma conta única para todos os seus clubes: documentos e armas acompanham você em todos eles; competições, inscrições e histórico ficam separados por clube.</p>
        </div>
      </section>
      <section className={`${cardCls} mt-4`}>
        <div className="grid grid-cols-2 gap-2">
          <button className={mode === "cadastro" ? btnCls : btnGhostCls} onClick={() => setMode("cadastro")}>Criar cadastro</button>
          <button className={mode === "login" ? btnCls : btnGhostCls} onClick={() => setMode("login")}>Já tenho cadastro</button>
        </div>
        {erro && <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{erro}</p>}
        <form className="mt-4 space-y-3" onSubmit={auth}>
          {mode === "cadastro" && <>
            <Campo rotulo="Nome completo"><input className={inputCls} autoComplete="name" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></Campo>
            <Campo rotulo="WhatsApp com DDD"><input className={inputCls} inputMode="tel" autoComplete="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} /></Campo>
          </>}
          {mode === "cadastro"
            ? <Campo rotulo="E-mail"><input className={inputCls} type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Campo>
            : <Campo rotulo="E-mail ou WhatsApp da sua conta única"><input className={inputCls} type="text" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="seu@email.com ou (22) 99999-0000" /></Campo>}
          <Campo rotulo="Senha"><CampoSenha className={inputCls} autoComplete={mode === "cadastro" ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Campo>
          <button className={btnCls} disabled={loading}>{mode === "cadastro" ? "Criar meu acesso" : "Entrar"}</button>
        </form>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">{mode === "login" ? `Entrando por este link, o ${clube} entra para a sua conta única, sem novo cadastro e sem perder documentos, armas ou clubes que você já tem.` : "Este cadastro é para entrar no aplicativo. A inscrição em cada competição é feita depois, na guia Competições."}</p>
      </section>
      <div className="mt-4">
        <GuiaInstalar instalado={pwa.instalado} aoInstalar={() => pwa.instalar()} />
      </div>
    </>,
  );

  const atalhos: { guia: Guia; rotulo: React.ReactNode; icone: React.ReactNode }[] = [
    { guia: "documentos", rotulo: "Documentos", icone: <FileText className="h-5 w-5" /> },
    { guia: "armas", rotulo: "Minhas armas", icone: <Crosshair className="h-5 w-5" /> },
    { guia: "competicoes", rotulo: "Competições", icone: <Trophy className="h-5 w-5" /> },
    { guia: "instalar", rotulo: <>Instalar<br />Aplicativo</>, icone: <Smartphone className="h-5 w-5" /> },
  ];
  const nav: { guia: Guia; rotulo: string; icone: React.ReactNode }[] = [
    { guia: "inicio", rotulo: "Início", icone: <Home className="h-5 w-5" /> },
    { guia: "documentos", rotulo: "Documentos", icone: <FileText className="h-5 w-5" /> },
    { guia: "armas", rotulo: "Armas", icone: <Crosshair className="h-5 w-5" /> },
    { guia: "competicoes", rotulo: "Provas", icone: <Trophy className="h-5 w-5" /> },
    { guia: "treinos", rotulo: "Treinos", icone: <Target className="h-5 w-5" /> },
    { guia: "historico", rotulo: "Histórico", icone: <History className="h-5 w-5" /> },
  ];

  const inscricaoPix = pixInscricaoId ? (dash.registrations ?? []).find((r: any) => r.id === pixInscricaoId && r.pagamentoStatus === "aguardando_pagamento") : null;
  if (inscricaoPix) {
    const compPix = compById.get(inscricaoPix.competitionId);
    return (
      <div className="fixed inset-0 z-[80] overflow-y-auto bg-[var(--bg)] px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
        <main className="mx-auto w-full max-w-xl">
          <section className="overflow-hidden rounded-[24px] bg-[#0b2239] text-center text-white shadow-xl">
            <div className="h-1 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500" />
            <div className="p-5">
              <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">Pagamento da inscrição</p>
              <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-extrabold leading-tight">{compPix?.nome ?? "Competição"}</h1>
              <p className="mt-1 text-sm font-semibold text-white/80">{inscricaoPix.categoriaLabel}{descricaoArma(inscricaoPix) ? ` · ${descricaoArma(inscricaoPix)}` : ""} · Check-in nº {inscricaoPix.id}</p>
            </div>
          </section>
          <div className={`${cardCls} mt-4`}>
            <p className="text-center font-extrabold">1. Pague o Pix abaixo</p>
            <p className="mt-1 text-center text-sm font-semibold text-[var(--dim)]">2. Envie o comprovante para concluir esta inscrição e liberar a próxima.</p>
            {erro && <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{erro}</p>}
            <PagamentoInscricao r={inscricaoPix} onEnviarComprovante={(reg, file) => void enviarComprovante(reg, file)} onAvisarFalta={() => {}} />
            {enviandoComprovante && <p className="mt-3 text-center text-sm font-extrabold">Enviando comprovante…</p>}
            <button type="button" className="mt-4 w-full py-2 text-sm font-bold text-[var(--dim)] underline" onClick={async () => {
              if (!window.confirm("Desistir desta inscrição? A vaga reservada será liberada e nenhum valor será cobrado.")) return;
              const data = await mutate(`/api/atleta/competicoes/inscricoes/${inscricaoPix.id}/cancelar-reserva`, {}, "Reserva cancelada e vaga liberada.");
              if (data) { setPixInscricaoId(null); setTab("competicoes"); setProvaAberta(inscricaoPix.competitionId); }
            }}>Desistir e cancelar esta reserva</button>
          </div>
        </main>
      </div>
    );
  }

  return molde(
    <>
      <section className="relative mt-4 overflow-hidden rounded-[20px] bg-[#0b2239] text-center text-white shadow-lg">
        <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -right-[100px] top-1/2 h-[200px] w-[200px] -translate-y-1/2 text-amber-300 opacity-[0.14]">
          <circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="100" cy="100" r="68" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="44" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="20" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="100" cy="100" r="5" fill="currentColor" />
          <path d="M100 0v42M100 158v42M0 100h42M158 100h42" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <div className="relative h-0.5 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500" />
        <div className="relative px-4 py-3.5">
          <p className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><Crosshair className="h-3.5 w-3.5" />Aplicativo do atleta</p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-xl font-extrabold leading-tight">Olá, {dash.athlete.nome}</h1>
          <label className="mt-2.5 block">
            <span className="flex items-center justify-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><MapPin className="h-3.5 w-3.5" />Clube{clubesConta.length > 1 ? ` · ${clubesConta.length} na sua conta` : ""}</span>
            <select aria-label="Selecionar clube" value={clubeAtual?.subscriberEmail ?? ""}
              onChange={(e) => selecionarClube(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-lg border border-white/25 bg-white/10 px-2 py-2 pr-7 text-center text-[11px] font-bold leading-tight tracking-tight text-white outline-none focus:border-amber-300 sm:text-sm">
              {clubesConta.map((c: any) => <option key={c.subscriberEmail} value={c.subscriberEmail} className="text-slate-900">{c.nome}</option>)}
            </select>
            <span className="mt-1.5 block text-[11px] font-semibold leading-snug text-white/70">Competições e histórico deste clube.<br />Documentos e armas valem para todos.</span>
          </label>
        </div>
      </section>
      {msg && <p className="mt-4 flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />{msg}</p>}
      {erro && <p className="mt-4 flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />{erro}</p>}
      {clubePendente && (
        <section className="mt-4 rounded-[20px] border-2 border-amber-400 bg-amber-50 p-5 dark:bg-amber-950/30">
          <p className="flex items-start gap-2 font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />Adicionar {clubePendente.nome} à sua conta?</p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">Você já está logado na sua conta única, então não precisa de novo cadastro. Seus documentos e armas passam a valer também neste clube; as competições, inscrições e o histórico dele ficam separados dos outros clubes. O clube não vê seus documentos privados.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button type="button" className={btnCls} onClick={() => void adicionarClubePendente()}><CheckCircle2 className="h-5 w-5" />Adicionar clube</button>
            <button type="button" className={btnGhostCls} onClick={recusarClubePendente}>Agora não</button>
          </div>
        </section>
      )}

      {tab === "inicio" && <section className="mt-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {atalhos.map((a) => (
            <button key={a.guia} type="button" onClick={() => setTab(a.guia)}
              className="tf-card flex h-full min-h-32 flex-col items-center justify-center gap-3 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
              <Icone>{a.icone}</Icone>
              <span className="font-[family-name:var(--font-display)] font-extrabold leading-tight">{a.rotulo}</span>
            </button>
          ))}
        </div>
        <div className={cardCls}>
          <TituloSecao icone={<Trophy className="h-5 w-5" />} titulo="Próximas competições" />
          {[...competitions].filter((c: any) => c.status === "publicada").sort((a: any, b: any) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`) || b.id - a.id).slice(0, 3).map((c: any) => (
            <button key={c.id} type="button" onClick={() => setTab("competicoes")} className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] p-3.5 text-left">
              <Icone tom="ambar"><CalendarDays className="h-5 w-5" /></Icone>
              <span className="min-w-0 flex-1"><strong className="block truncate">{c.nome}</strong>
                <span className="text-sm text-[var(--dim)]">{fmtData(c.data)} {c.hora} · {c.local || c.clubeNome}</span></span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--dim)]" />
            </button>
          ))}
          {competitions.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">Nenhuma competição publicada neste clube ainda. Troque de clube no seletor do topo para ver as dos outros.</p>}
        </div>
        <div className={cardCls}>
          <TituloSecao icone={<BellRing className="h-5 w-5" />} titulo="Documentos a vencer"
            texto="Toque num alerta para abrir o documento." />
          {dash.alerts.length === 0
            ? <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-5 w-5" />Nenhum documento vencendo nos próximos 30 dias.</p>
            : dash.alerts.map((d: any) => (
              <button key={d.id} type="button" onClick={() => setDocAberto(d)}
                className="mt-2.5 flex w-full items-center gap-2.5 rounded-2xl bg-amber-50 p-3 text-left text-sm font-semibold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${visualTipoDoc(d).caixa}`}>
                  {d.tipo === "craf" ? <Crosshair className="h-5 w-5" /> : d.tipo === "cr" ? <IdCard className="h-5 w-5" /> : <Route className="h-5 w-5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{rotuloAlerta(d, dash.weapons)}</strong>
                  <span className="text-[13px] font-bold opacity-80">
                    {d.alerta.nivel === "vencido" ? `vencido (${fmtData(d.validade)})` : `vence em ${d.alerta.dias} dia${d.alerta.dias === 1 ? "" : "s"} (${fmtData(d.validade)})`}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 opacity-60" />
              </button>))}
        </div>
      </section>}

      {tab === "documentos" && <section className="mt-4 space-y-3">
        <div className="grid gap-2 min-[520px]:grid-cols-2">
          <button type="button" onClick={() => setMostrarFormCraf(!mostrarFormCraf)}
            className="tf-card flex items-center gap-2 rounded-[18px] border-2 border-amber-400 bg-amber-50 p-3 text-left dark:bg-amber-950/30">
            <Icone tom="ambar"><FileBadge2 className="h-5 w-5" /></Icone>
            <span className="min-w-0">
              <strong className="block text-sm font-[family-name:var(--font-display)] leading-tight">Adicionar arma pelo CRAF</strong>
              <span className="text-xs text-[var(--dim)]">{mostrarFormCraf ? "Toque para fechar" : "PDF ou foto frente e verso"}</span>
            </span>
            <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${mostrarFormCraf ? "rotate-180" : ""}`} />
          </button>
          <button type="button" onClick={() => setMostrarFormDoc(!mostrarFormDoc)}
            className="tf-card flex items-center gap-2 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-3 text-left">
            <Icone><Plus className="h-5 w-5" /></Icone>
            <span className="min-w-0">
              <strong className="block text-sm font-[family-name:var(--font-display)] leading-tight">Adicionar CR ou guia</strong>
              <span className="text-xs text-[var(--dim)]">{mostrarFormDoc ? "Toque para fechar" : "PDF ou foto frente e verso"}</span>
            </span>
            <ChevronDown className={`ml-auto h-5 w-5 shrink-0 transition-transform ${mostrarFormDoc ? "rotate-180" : ""}`} />
          </button>
        </div>
        {mostrarFormCraf && <FormularioCraf mutate={mutate} setErro={setErro} aoPendente={setCrafPendente} />}
        {mostrarFormDoc && <FormularioDocumento armas={dash.weapons} mutate={mutate} setErro={setErro} />}
        {([
          { tipo: "cr", titulo: "CR" },
          { tipo: "craf", titulo: "CRAF" },
          { tipo: "guia_transito", titulo: "GT" },
        ] as const).map((secao) => {
          const docsSecao = dash.documents.filter((d: any) => d.tipo === secao.tipo);
          if (!docsSecao.length) return null;
          const v = visualTipoDoc({ tipo: secao.tipo });
          const ehCr = secao.tipo === "cr";
          return (
          <div key={secao.tipo}>
            <div className="mb-2 mt-1 flex items-center gap-2">
              {ehCr && <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />}
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${v.caixa}`}>{v.icone}</span>
              <h3 className="font-[family-name:var(--font-display)] text-[15px] font-extrabold">{secao.titulo}</h3>
              <span className="rounded-full bg-[var(--bg)] px-2 py-0.5 text-xs font-extrabold text-[var(--dim)]">{docsSecao.length}</span>
              <span className="h-px flex-1 bg-[var(--border)]" aria-hidden="true" />
            </div>
            {/* Pirâmide: CR único fixo no centro; CRAF/GT dois por linha
                no celular (três a partir de 560px, quatro no computador). */}
            <div className={ehCr
              ? "flex flex-wrap items-stretch justify-center gap-2.5"
              : "grid grid-cols-2 items-stretch gap-2.5 min-[560px]:grid-cols-3 min-[760px]:grid-cols-4"}>
              {docsSecao.map((d: any) => (
                <CartaoDocumento key={d.id} d={d} destaque={ehCr}
                  arma={dash.weapons.find((w: any) => w.id === d.weaponId)}
                  aoAbrir={() => setDocAberto(d)}
                  aoProtocolar={() => void protocolarDocumento(d)}
                  aoExcluir={() => { if (window.confirm("Excluir este documento guardado?")) void mutate(`/api/atleta/documentos/${d.id}`, {}, "Documento excluído.", "DELETE"); }} />
              ))}
            </div>
          </div>
          );
        })}
        {dash.documents.length === 0 && (
          <div className={cardCls}><TituloSecao icone={<FileText className="h-5 w-5" />} titulo="Nenhum documento ainda"
            texto="Adicione a arma pelo CRAF, o CR ou a guia de trânsito pelos botões acima." /></div>
        )}
      </section>}

      {tab === "armas" && <section className="mt-4 max-w-full space-y-3 overflow-x-clip">
        <p className="px-1 text-sm font-bold text-[var(--dim)]">
          Mapa de armas · {dash.weapons.length} cadastrada(s)
        </p>
        <div className="grid min-w-0 gap-2.5 sm:grid-cols-2">
        {dash.weapons.map((w: any) => {
          const docs = dash.documents.filter((d: any) => d.weaponId === w.id);
          const craf = docs.filter((d: any) => d.tipo === "craf").at(-1);
          const guias = docs.filter((d: any) => d.tipo === "guia_transito")
            .sort((a: any, b: any) => String(a.validade).localeCompare(String(b.validade)));
          const guia = guias[0];
          const aberta = armaAberta === w.id || editandoArma === w.id;
          const stCraf = statusDoc(craf);
          const stGuia = statusDoc(guia);
          return (
            <article key={w.id} className={`tf-card min-w-0 max-w-full overflow-hidden rounded-[18px] border bg-[var(--surface)] p-3.5 ${aberta ? "border-amber-400 sm:col-span-2" : "border-[var(--border)]"}`}>
              <button type="button" className="flex w-full min-w-0 items-start gap-3 text-left"
                onClick={() => setArmaAberta(aberta && editandoArma !== w.id ? null : w.id)}>
                {/* Ícone da arma pelo tipo do CRAF (30/12/2026, Felipe):
                    pistola, revólver, carabina/fuzil ou espingarda em
                    linha dourada; alvo só como reserva sem tipo lido. */}
                <Icone>{(() => { const t = tipoIconeArma(w.categoria, w.tipoArma); return t ? <IconeArma tipo={t} /> : <Crosshair className="h-5 w-5" />; })()}</Icone>
                <span className="min-w-0 flex-1">
                  <strong className="block break-words font-[family-name:var(--font-display)] leading-tight [overflow-wrap:anywhere]">
                    {w.categoriaLabel} — {w.especificacao}
                  </strong>
                  <span className="block break-words text-xs font-semibold text-[var(--dim)] [overflow-wrap:anywhere]">
                    {[w.tipoArma, w.calibre, w.numeroSerie && `série ${w.numeroSerie}`].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <ChevronDown className={`mt-1 h-5 w-5 shrink-0 transition-transform ${aberta ? "rotate-180" : ""}`} />
              </button>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-bold">
                <span className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 ${stCraf.classe}`}>
                  <Crosshair className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">CRAF {stCraf.texto}</span>
                </span>
                <span className={`flex min-w-0 max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 ${stGuia.classe}`}>
                  <Route className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{guias.length > 1 ? `${guias.length} GTs · próxima ${stGuia.texto}` : `GT ${stGuia.texto}`}</span>
                </span>
              </div>
              {guias.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {guias.map((g: any, i: number) => {
                    const st = statusDoc(g);
                    return (
                      <p key={g.id} className="flex items-start gap-1.5 text-xs leading-relaxed text-[var(--dim)]">
                        <Route className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                          <strong className="text-[var(--text)]">GT {i + 1} · {st.texto}</strong>
                        </span>
                      </p>
                    );
                  })}
                </div>
              )}
              {aberta && (
                <div className="mt-3 border-t border-[var(--border)] pt-3">
                  <dl className="grid gap-1.5 text-sm sm:grid-cols-2">
                    {[["Marca", w.marca], ["Modelo", w.modelo], ["Calibre", w.calibre],
                      ["Número de série", w.numeroSerie], ["Nº SIGMA / SINARM", w.numeroSigmaSinarm],
                      ["Registro", w.numeroRegistro], ["Sistema", w.sistemaRegistro],
                      ["Expedição do CRAF", w.dataExpedicaoCraf ? fmtData(w.dataExpedicaoCraf) : ""],
                      ["Validade do CRAF", w.validadeCraf ? fmtData(w.validadeCraf) : craf ? fmtData(craf.validade) : ""],
                      ["Amparo legal", w.amparoLegal],
                    ].filter(([, v]) => v).map(([rotulo, valor]) => (
                      <div key={rotulo} className="min-w-0 rounded-xl bg-[var(--bg)] p-2.5">
                        <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">{rotulo}</dt>
                        <dd className="mt-0.5 break-words font-semibold leading-relaxed [overflow-wrap:anywhere]">{valor}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-3 space-y-2">
                    <strong className="block text-sm font-[family-name:var(--font-display)]">
                      Guias de trânsito desta arma ({guias.length})
                    </strong>
                    {guias.length === 0 && <p className="text-sm text-[var(--dim)]">Nenhuma GT guardada para esta arma.</p>}
                    {guias.map((g: any, i: number) => {
                      const st = statusDoc(g);
                      return (
                        <div key={g.id} className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="font-[family-name:var(--font-display)]">GT {i + 1}</strong>
                            <span className={`rounded-lg px-2 py-1 text-xs font-bold ${st.classe}`}>{st.texto}</span>
                          </div>
                          <dl className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                            {[["Validade (vencimento)", fmtData(g.validade)],
                              ["Endereço de origem", g.dados?.origem ?? ""],
                              ["Endereço de destino", g.dados?.destino ?? ""],
                              ["Finalidade", g.dados?.finalidade ?? ""],
                            ].filter(([, v]) => v).map(([rotulo, valor]) => (
                              <div key={rotulo} className="min-w-0">
                                <dt className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">{rotulo}</dt>
                                <dd className="break-words font-semibold leading-relaxed [overflow-wrap:anywhere]">{valor}</dd>
                              </div>
                            ))}
                          </dl>
                          <button type="button" className={`${btnGhostCls} mt-2.5 w-full`} onClick={() => setDocAberto(g)}>
                            <Route className="h-5 w-5" />Abrir GT {i + 1}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {editandoArma === w.id ? (
                    <div className="mt-3 space-y-3">
                      <CamposCraf dados={dadosEdicao} incertos={new Set()} aoMudar={setDadosEdicao} />
                      <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                        <button className={btnCls} onClick={async () => { const ok = await mutate(`/api/atleta/armas/${w.id}`, { dados: dadosEdicao }, "Dados da arma atualizados.", "PATCH"); if (ok) setEditandoArma(null); }}>
                          <CheckCircle2 className="h-5 w-5" />Salvar correção
                        </button>
                        <button className={btnGhostCls} onClick={() => setEditandoArma(null)}><X className="h-5 w-5" />Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 grid min-w-0 grid-cols-2 gap-1.5 [&>button]:min-w-0 [&>button]:break-words">
                      {craf && (
                        <button type="button" className={btnGhostCls} onClick={() => setDocAberto(craf)}>
                          <Crosshair className="h-5 w-5" />Abrir CRAF
                        </button>
                      )}
                      <button type="button" className={btnCls} onClick={() => { setMostrarFormDoc(true); setTab("documentos"); }}>
                        <Plus className="h-5 w-5" />{guias.length ? "Anexar outra GT" : "Anexar GT"}
                      </button>
                      <button type="button" className={btnGhostCls} onClick={() => { setDadosEdicao({ categoria: w.categoria, especificacao: w.especificacao, tipoArma: w.tipoArma ?? "", marca: w.marca ?? "", modelo: w.modelo ?? "", calibre: w.calibre ?? "", numeroSerie: w.numeroSerie ?? "", numeroSigmaSinarm: w.numeroSigmaSinarm ?? "", numeroRegistro: w.numeroRegistro ?? "", sistemaRegistro: w.sistemaRegistro ?? "", amparoLegal: w.amparoLegal ?? "", dataExpedicaoCraf: w.dataExpedicaoCraf ?? "", validadeCraf: w.validadeCraf ?? craf?.validade ?? "" }); setEditandoArma(w.id); }}>
                        <Pencil className="h-5 w-5" />Editar dados
                      </button>
                      <button type="button" className={btnGhostCls} onClick={() => { if (window.confirm("Excluir esta arma e os documentos dela?")) void mutate(`/api/atleta/armas/${w.id}`, {}, "Arma excluída.", "DELETE"); }}>
                        <Trash2 className="h-5 w-5" />Excluir
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        </div>
        {dash.weapons.length === 0 && (
          <div className={cardCls}><TituloSecao icone={<Crosshair className="h-5 w-5" />} titulo="Nenhuma arma ainda"
            texto="Cadastre a arma pelo CRAF na guia Documentos: envie o PDF ou a foto da frente e do verso e ela aparece aqui no mapa, com todas as guias de trânsito dela no mesmo cartão." /></div>
        )}
      </section>}

      {tab === "competicoes" && <section className="mt-4 space-y-2.5">
        <CartaoNotificacoes />
        {(clubeAtual?.creditoCentavos ?? 0) > 0 && <div className="rounded-2xl border border-emerald-400 bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
          <p className="font-extrabold">💳 Seu crédito neste clube: {fmtBRL(clubeAtual.creditoCentavos)}</p>
          <p className="mt-1 text-sm">Ele abate automaticamente a próxima inscrição paga aqui: se cobrir tudo, confirma na hora; se cobrir parte, você paga só a diferença no Pix.</p>
        </div>}
        {(dash?.creditos ?? []).filter((cr: any) => cr.subscriberEmail === clubeAtual?.subscriberEmail).length > 0 && <details className={`${cardCls} !p-3`}>
          <summary className="cursor-pointer font-extrabold">Histórico do meu crédito</summary>
          <div className="mt-2 space-y-1.5">{(dash.creditos as any[]).filter((cr) => cr.subscriberEmail === clubeAtual?.subscriberEmail).slice(0, 20).map((cr) => (
            <div key={cr.id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1"><span className="block break-words font-semibold">{cr.descricao}</span><span className="block text-xs text-[var(--dim)]">{cr.createdAt ? new Date(cr.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</span></span><strong className={cr.valorCentavos >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}>{cr.valorCentavos >= 0 ? "+" : "−"}{fmtBRL(Math.abs(cr.valorCentavos))}</strong></div>))}
          </div>
        </details>}
        {(() => { const renderProva = (c: any) => {
          const choice = choices[c.id] ?? { origemArma: "clube", categoria: c.categorias[0] ?? "pistola", weaponId: "" };
          const mine = registrations.filter((r: any) => r.competitionId === c.id && r.status !== "cancelado");
          return (
            <article key={c.id} className={`${cardCls} !p-3 overflow-hidden`}>
              {/* Cartão fechado em linhas planejadas (foto do Felipe,
                  29/12/2026): título inteiro na própria linha, sem
                  reticências; selo pequeno ao lado da data; categorias
                  em selinhos que quebram dentro do cartão, sem vazar
                  para a direita; clube/local em linha curta própria,
                  sem cortar. Nada de truncate/nowrap nestas linhas. */}
              <button type="button" className="block w-full min-w-0 text-left" onClick={() => setProvaAberta(provaAberta === c.id ? null : c.id)} aria-expanded={provaAberta === c.id}>
                <span className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b2239] text-amber-300"><Trophy className="h-5 w-5" /></span>
                  <h2 className="min-w-0 flex-1 break-words font-[family-name:var(--font-display)] text-[clamp(15px,4.8vw,18px)] font-extrabold leading-[1.15]">{c.nome}</h2>
                  <span className="shrink-0 text-lg font-extrabold leading-none text-[var(--dim)]">{provaAberta === c.id ? "▾" : "▸"}</span>
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[clamp(12px,3.6vw,13px)] font-semibold leading-snug text-[var(--dim)]">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><CalendarDays className="h-4 w-4 shrink-0" />{fmtData(c.data)}{c.hora ? ` às ${c.hora}` : ""}</span>
                  <SeloProva status={c.status} compacto />
                </span>
                {c.categorias.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1">
                  {c.categorias.map((cat: string) => <span key={cat} className="whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-extrabold leading-4 text-[var(--dim)]">{labelCat(cat)}</span>)}
                </span>}
                {(c.local || c.clubeNome || c.escopo === "interclubes") && <span className="mt-1.5 flex items-start gap-1.5 text-[clamp(12px,3.6vw,13px)] font-semibold leading-snug text-[var(--dim)]">
                  <MapPin className="mt-px h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 break-words">{c.local || c.clubeNome}{c.escopo === "interclubes" ? <>{(c.local || c.clubeNome) ? " · " : ""}<span className="font-extrabold text-amber-700 dark:text-amber-300">entre clubes</span></> : ""}</span>
                </span>}
                <span className="mt-1.5 block text-xs font-extrabold leading-snug text-amber-700 dark:text-amber-300">{c.valorCentavos ? `Inscrição ${fmtBRL(c.valorCentavos)}` : "Inscrição gratuita"}</span>
                {mine.length > 0 && <span className="mt-1.5 block break-words text-xs font-extrabold leading-snug text-emerald-700 dark:text-emerald-300">✓ {mine.length} inscrição(ões): {mine.map((r: any) => r.categoriaLabel).join(", ")}</span>}
              </button>
              {provaAberta === c.id && <>
              {c.descricao && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{c.descricao}</p>}
              {c.escopo === "interclubes" && <div className="mt-3 rounded-2xl bg-[var(--bg)] p-4 text-sm">
                {c.regrasVideoUrl && <a className="font-bold underline" href={c.regrasVideoUrl} target="_blank" rel="noreferrer">Assistir ao vídeo das regras da prova</a>}
                {c.iatResponsavelNome && <p className="mt-1">IAT: <strong>{c.iatResponsavelNome}</strong>{c.iatResponsavelPortaria ? ` · Portaria: ${c.iatResponsavelPortaria}` : ""}</p>}
                <p className="mt-1 text-[var(--dim)]">No ranking entre clubes, só entra resultado finalizado com foto do alvo.</p>
              </div>}
              {mine.map((r: any, indiceInscricao: number) => <div key={r.id}><div className="mt-3 flex items-start gap-2 rounded-2xl bg-emerald-50 p-3 text-[clamp(12px,3.6vw,14px)] font-semibold leading-snug text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /><span className="min-w-0"><span className="block break-words">Inscrição {indiceInscricao + 1} · {r.pagamentoStatus === "confirmado" || !r.valorCentavos ? "inscrito" : r.pagamentoStatus === "aguardando_confirmacao" ? "comprovante enviado" : "aguardando Pix"} em {r.categoriaLabel}</span>{descricaoArma(r) && <span className="block break-words">{descricaoArma(r)}</span>}<span className="block whitespace-nowrap">Check-in nº {r.id}</span></span></div>
                <PagamentoInscricao r={r} onEnviarComprovante={(reg, file) => void enviarComprovante(reg, file)} onAvisarFalta={(reg) => void mutate(`/api/atleta/competicoes/inscricoes/${reg.id}/avisar-falta`, {}, "Falta avisada ao clube.")} />
              </div>)}
              {c.valorCentavos > 0 && <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">Inscrição de {fmtBRL(c.valorCentavos)} no Pix do clube.{(clubeAtual?.creditoCentavos ?? 0) > 0 ? ` Seu crédito de ${fmtBRL(clubeAtual.creditoCentavos)} abate automaticamente.` : ""} Ao tocar em Inscrever-se, abre a página do Pix: pague e envie o comprovante para concluir. Depois do comprovante, você pode fazer outra inscrição, com a mesma arma ou outra, pagando cada uma. O clube confirma cada comprovante na Secretaria.</p>}
              {c.status === "publicada" && <div className="mt-4 space-y-3">
                <Campo rotulo="Arma">
                  <select className={inputCls} value={choice.origemArma} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, origemArma: e.target.value } })}>
                    <option value="clube">Arma cedida pelo clube</option><option value="propria">Minha arma cadastrada</option>
                  </select>
                </Campo>
                {choice.origemArma === "clube"
                  ? <><Campo rotulo="Categoria"><select className={inputCls} value={choice.categoria} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, categoria: e.target.value } })}>{c.categorias.map((cat: string) => <option key={cat} value={cat}>{labelCat(cat)}</option>)}</select></Campo>
                    <div className="grid grid-cols-[1fr_110px] gap-2">
                      <Campo rotulo="Modelo da arma cedida *"><input required className={inputCls} value={choice.armaModelo ?? ""} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, armaModelo: e.target.value } })} placeholder="Ex.: Taurus PT92" /></Campo>
                      <Campo rotulo="Calibre *"><input required className={inputCls} value={choice.armaCalibre ?? ""} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, armaCalibre: e.target.value } })} placeholder="9mm" /></Campo>
                    </div>
                    <p className="text-xs text-[var(--dim)]">Modelo e calibre da arma cedida são obrigatórios e aparecem no ranking. O calibre não muda a categoria da prova.</p></>
                  : <Campo rotulo="Minha arma"><select className={inputCls} value={choice.weaponId} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, weaponId: e.target.value } })}><option value="">Selecione</option>{dash.weapons.filter((w: any) => c.categorias.includes(w.categoria)).map((w: any) => <option key={w.id} value={w.id}>{w.categoriaLabel} — {w.especificacao} {w.calibre}</option>)}</select></Campo>}
                <button className={btnCls} onClick={() => {
                  if (choice.origemArma === "clube" && (choice.armaModelo ?? "").trim().length < 2) return setErro("Informe o modelo da arma cedida pelo clube.");
                  if (choice.origemArma === "clube" && !(choice.armaCalibre ?? "").trim()) return setErro("Informe o calibre da arma cedida pelo clube.");
                  void inscreverProva(c, choice);
                }}>
                  <Trophy className="h-5 w-5" />{mine.length > 0 ? "Fazer outra inscrição" : "Inscrever-se"}
                </button>
              </div>}
              </>}<button type="button" aria-expanded={ranking?.competition?.id === c.id} className="mt-2 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-extrabold" onClick={async () => { if (ranking?.competition?.id === c.id) { setRanking(null); return; } const { data } = await req(`/api/atleta/competicoes/${c.id}/ranking`); if (data.ok) setRanking(data); else setErro(data.message); }}>
                {ranking?.competition?.id === c.id ? <><EyeOff className="mr-1 inline h-4 w-4" />Fechar ranking</> : <><Eye className="mr-1 inline h-4 w-4" />Ranking</>}
              </button>
              {ranking?.competition?.id === c.id && <div className="mt-3">
                <div className="flex flex-wrap items-center gap-2"><p className="font-[family-name:var(--font-display)] font-extrabold">Ranking</p><SeloProva status={ranking.competition.status ?? c.status} /></div>
                {CATS.map(([cat, label]) => { const rows = ranking.ranking.filter((r: any) => r.categoria === cat); return rows.length ? <div key={cat} className="mt-3"><p className="font-[family-name:var(--font-display)] font-extrabold">{label}</p>{rows.map((r: any, i: number) => (
                  <div key={r.id} className="mt-1.5 flex items-start gap-2 text-sm">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-xs font-extrabold text-amber-300">{i + 1}º</span>
                    <span className="min-w-0 flex-1"><span className="font-semibold">{r.nome}</span>
                      {descricaoArma(r) && <span className="block text-xs leading-tight text-[var(--dim)]">{descricaoArma(r)}</span>}
                    </span>
                    <span className="shrink-0 text-right font-semibold">{r.pontuacaoFinal} pts<span className="block text-xs font-normal text-[var(--dim)]">{r.tempo}</span></span>
                    {r.fotoAlvoUrl ? <a className="shrink-0 text-xs font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">alvo</a> : null}
                  </div>))}</div> : null; })}
                {ranking.ranking.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">Nenhum resultado lançado ainda.</p>}
              </div>}
            </article>
          );
        };
        // Ordem (30/12/2026): próximas da mais perto para a mais longe;
        // encerradas da mais recente para a mais antiga (a última prova no topo).
        const chaveProva = (c: any) => `${c.data}T${c.hora || "00:00"}`;
        const ativas = competitions.filter((c: any) => c.status !== "encerrada")
          .sort((a: any, b: any) => chaveProva(a).localeCompare(chaveProva(b)) || b.id - a.id);
        const encerradas = competitions.filter((c: any) => c.status === "encerrada")
          .sort((a: any, b: any) => chaveProva(b).localeCompare(chaveProva(a)) || b.id - a.id);
        return <>{ativas.map(renderProva)}
          {encerradas.length > 0 && <button type="button" aria-expanded={encerradasAbertas} onClick={() => setEncerradasAbertas(!encerradasAbertas)} className="flex w-full items-center gap-2 rounded-2xl border border-amber-400/70 bg-gradient-to-r from-[#0b2239] to-[#12365c] px-4 py-2.5 text-left text-sm font-extrabold text-white shadow-[0_6px_18px_rgba(11,34,57,0.28)]"><Trophy aria-hidden className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2.2} /><span className="min-w-0 flex-1">Competições encerradas ({encerradas.length})</span><span aria-hidden className="shrink-0 text-amber-300">{encerradasAbertas ? "▾" : "▸"}</span></button>}
          {encerradasAbertas && encerradas.map(renderProva)}</>;
        })()}
        {competitions.length === 0 && <div className={cardCls}><TituloSecao icone={<Trophy className="h-5 w-5" />} titulo="Nenhuma competição publicada" texto={`Quando ${clubeAtual?.nome ?? "o clube"} publicar uma prova, ela aparece aqui para inscrição.`} /></div>}
      </section>}

      {tab === "treinos" && <TreinosView />}

      {tab === "historico" && (() => {
        const chaveData = (r: any) => `${r.competicaoData || compById.get(r.competitionId)?.data || ""}T${r.competicaoHora || compById.get(r.competitionId)?.hora || "00:00"}|${r.createdAt ?? ""}`;
        const ordenadas = [...registrations].sort((a: any, b: any) => chaveData(b).localeCompare(chaveData(a)));
        const comResultado = ordenadas.filter((r: any) => r.pontuacaoFinal !== null && r.status !== "cancelado");
        const anteriorPorId = new Map<number, any>();
        const cronologicas = [...comResultado].reverse();
        cronologicas.forEach((r: any, i: number) => {
          const anterior = [...cronologicas.slice(0, i)].reverse().find((x: any) => x.categoria === r.categoria);
          if (anterior) anteriorPorId.set(r.id, anterior);
        });
        const fmtSeg = (ms: number) => `${Math.abs(ms / 1000).toFixed(2).replace(".", ",")}s`;
        const medalha = (pos: number | null, cls = "h-4 w-4") => pos && pos <= 3 ? <Medal aria-hidden className={`${cls} shrink-0 ${pos === 1 ? "text-amber-300" : pos === 2 ? "text-slate-300" : "text-amber-600"}`} strokeWidth={2.2} /> : null;
        const resumos = CATS.map(([cat, label]) => {
          const rows = comResultado.filter((r: any) => r.categoria === cat);
          if (!rows.length) return null;
          const ultimas = rows.slice(0, 3);
          const tempos = rows.map((r: any) => r.tempoMs).filter((t: any) => t !== null);
          const temposUltimas = ultimas.map((r: any) => r.tempoMs).filter((t: any) => t !== null);
          return { cat, label, total: rows.length, melhorPontos: Math.max(...rows.map((r: any) => r.pontuacaoFinal)), melhorTempoMs: tempos.length ? Math.min(...tempos) : null,
            mediaPontos: ultimas.reduce((a: number, r: any) => a + r.pontuacaoFinal, 0) / ultimas.length,
            mediaTempoMs: temposUltimas.length ? temposUltimas.reduce((a: number, t: number) => a + t, 0) / temposUltimas.length : null,
            cronologicas: [...rows].reverse().slice(-8),
            sequenciaPodios: (() => { let n = 0; for (const r of rows) { if (r.colocacao && r.colocacao <= 3) n++; else break; } return n; })(),
            ultima: rows[0] };
        }).filter(Boolean);
        return <section className="mt-4 space-y-3">
        {resumos.length > 0 && (() => {
          const x = resumos.find((r: any) => r.cat === catEvolucao) ?? resumos[0];
          const rows = x.cronologicas; const maxP = Math.max(...rows.map((r: any) => r.pontuacaoFinal), 1);
          return <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2239] to-[#123a5f] p-4 text-white shadow-lg">
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0"><p className="whitespace-nowrap text-[11px] font-extrabold uppercase tracking-widest text-amber-300">Sua evolução</p>
              <p className="truncate whitespace-nowrap font-[family-name:var(--font-display)] text-[clamp(17px,5.2vw,20px)] font-extrabold leading-tight">{x.label}</p></div>
              {x.ultima.colocacao && <div className="shrink-0 text-right"><p className="flex items-center justify-end gap-1.5 whitespace-nowrap text-[clamp(24px,7.5vw,30px)] font-extrabold leading-none text-amber-300">{medalha(x.ultima.colocacao, "h-6 w-6")}{x.ultima.colocacao}º</p><p className="whitespace-nowrap text-[11px] font-bold text-white/70">de {x.ultima.totalCategoria} na última</p></div>}
            </div>
            {resumos.length > 1 && <div className="mt-3 flex justify-center gap-1.5">{resumos.map((r: any) => <button key={r.cat} type="button" onClick={() => setCatEvolucao(r.cat)} className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-center text-[clamp(11px,3.4vw,12px)] font-extrabold ${r.cat === x.cat ? "bg-amber-400 text-[#0b2239]" : "bg-white/10 text-white/80"}`}>{r.label}</button>)}</div>}
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white/10 px-1 py-2"><p className="whitespace-nowrap text-[clamp(20px,6.2vw,24px)] font-extrabold leading-none">{x.melhorPontos}</p><p className="mt-1 whitespace-nowrap text-[clamp(8px,2.6vw,10px)] font-extrabold uppercase tracking-wide text-white/65">Recorde pts</p></div>
              <div className="rounded-2xl bg-white/10 px-1 py-2"><p className="whitespace-nowrap text-[clamp(18px,5.6vw,24px)] font-extrabold leading-none">{x.melhorTempoMs !== null ? fmtSeg(x.melhorTempoMs) : "—"}</p><p className="mt-1 whitespace-nowrap text-[clamp(8px,2.6vw,10px)] font-extrabold uppercase tracking-wide text-white/65">Melhor tempo</p></div>
              <div className="rounded-2xl bg-white/10 px-1 py-2"><p className="whitespace-nowrap text-[clamp(20px,6.2vw,24px)] font-extrabold leading-none">{x.mediaPontos.toFixed(0)}</p><p className="mt-1 whitespace-nowrap text-[clamp(8px,2.6vw,10px)] font-extrabold uppercase tracking-wide text-white/65">Média pts</p></div>
            </div>
            <div className="mt-4 flex items-end gap-2 border-b border-white/25 pb-0" role="img" aria-label={`Pontos por prova em ${x.label}`}>
              {rows.map((r: any) => <div key={r.id} className="flex flex-1 flex-col items-center justify-end gap-1">
                <span className={`text-xs font-extrabold ${r.id === x.ultima.id ? "text-amber-300" : "text-white/85"}`}>{r.pontuacaoFinal}</span>
                <div className={`w-full max-w-12 rounded-t-lg ${r.id === x.ultima.id ? "bg-amber-400" : "bg-white/35"}`} style={{ height: `${Math.max(14, (r.pontuacaoFinal / maxP) * 96)}px` }} />
              </div>)}
            </div>
            <div className="mt-1.5 flex gap-2">{rows.map((r: any) => <div key={r.id} className="flex-1 text-center"><p className="text-[10px] font-bold text-white/70">{fmtData(r.competicaoData || "").slice(0, 5)}</p><p className="text-[10px] text-white/50">{r.tempo ?? ""}</p></div>)}</div>
            <p className="mt-1 truncate whitespace-nowrap text-center text-[clamp(10px,3.2vw,11px)] font-semibold text-white/60">Pontos por prova · dourada = última</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl bg-amber-400/15 px-2 py-3 text-center"><p className="w-full whitespace-nowrap text-center text-[10px] font-extrabold uppercase tracking-wide text-amber-300"><span className="inline-flex items-center justify-center gap-1.5"><Trophy aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />Recorde</span></p><p className="w-full whitespace-nowrap text-center text-[clamp(15px,4.6vw,17px)] font-extrabold leading-tight">{x.melhorPontos} pts</p>{x.sequenciaPodios > 1 ? <p className="w-full whitespace-nowrap text-center text-[clamp(10px,3vw,12px)] font-extrabold leading-tight"><span className="inline-flex items-center justify-center gap-1.5"><Flame aria-hidden className="h-3.5 w-3.5 shrink-0 text-amber-300" strokeWidth={2.2} />{x.sequenciaPodios} pódios seguidos</span></p> : <p className="w-full whitespace-nowrap text-center text-[clamp(10px,3vw,12px)] font-bold leading-tight text-white/60">seu melhor resultado</p>}</div>
              <div className="flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl bg-sky-400/15 px-2 py-3 text-center"><p className="w-full whitespace-nowrap text-center text-[10px] font-extrabold uppercase tracking-wide text-sky-300"><span className="inline-flex items-center justify-center gap-1.5"><Target aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />Próxima meta</span></p><p className="w-full whitespace-nowrap text-center text-[clamp(13px,4vw,16px)] font-extrabold leading-tight">{x.melhorPontos + 1} pts{x.melhorTempoMs !== null ? ` ou ${fmtSeg(Math.max(0, x.melhorTempoMs - 500))}` : ""}</p><p className="w-full whitespace-nowrap text-center text-[clamp(10px,3vw,12px)] font-bold leading-tight text-white/60">na próxima prova</p></div>
            </div>
            <button type="button" disabled={compartilhando !== null}
              onClick={() => void compartilhar("evolucao", () => storyEvolucao({
                categoria: x.label, categorias: resumos.map((r: any) => r.label), atleta: dash.athlete.nome,
                colocacaoUltima: x.ultima.colocacao ?? null, totalUltima: x.ultima.totalCategoria ?? null,
                recorde: x.melhorPontos, melhorTempo: x.melhorTempoMs !== null ? fmtSeg(x.melhorTempoMs) : "—",
                media: Number(x.mediaPontos.toFixed(0)),
                barras: rows.map((r: any) => ({ pontos: r.pontuacaoFinal, data: fmtData(r.competicaoData || "").slice(0, 5), tempo: r.tempo ?? "", ultima: r.id === x.ultima.id })),
                sequenciaPodios: x.sequenciaPodios,
                meta: `${x.melhorPontos + 1} pts${x.melhorTempoMs !== null ? ` ou ${fmtSeg(Math.max(0, x.melhorTempoMs - 500))}` : ""}`,
              }), "minha-evolucao-tiro-facil.png", "Minha evolução")}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full border border-amber-300/60 px-3 py-2 text-[clamp(12.5px,3.9vw,14px)] font-extrabold text-amber-300 disabled:opacity-60">
              <IconeInstagram /><IconeWhatsApp />{compartilhando === "evolucao" ? "Gerando imagem..." : "Compartilhar evolução"}
            </button>
          </div>;
        })()}
        {(() => { const proxima = competitions.filter((c: any) => c.status === "publicada").sort((a: any, b: any) => `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`))[0];
          return proxima ? <button type="button" onClick={() => setTab("competicoes")} className="w-full rounded-2xl bg-[#0b2239] px-4 py-3 text-center font-bold text-white shadow">
            <span className="flex items-center justify-center gap-1.5 truncate whitespace-nowrap"><Flag aria-hidden className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2.2} />{proxima.nome} · {fmtData(proxima.data)}{proxima.hora ? ` às ${proxima.hora}` : ""}</span>
            <span className="block truncate whitespace-nowrap text-sm font-semibold text-amber-300">Dispute sua meta · toque para ver</span>
          </button> : null; })()}
        {ordenadas.map((r: any) => {
          const c = compById.get(r.competitionId);
          const anterior = anteriorPorId.get(r.id);
          const dPontos = anterior ? r.pontuacaoFinal - anterior.pontuacaoFinal : null;
          const dTempo = anterior && r.tempoMs !== null && anterior.tempoMs !== null ? r.tempoMs - anterior.tempoMs : null;
          const dPos = anterior && r.colocacao && anterior.colocacao ? anterior.colocacao - r.colocacao : null;
          return (
            <article key={r.id} className={`${cardCls} !p-3`}>
              <div className="flex items-start gap-3">
                <Icone tom="verde"><History className="h-5 w-5" /></Icone>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 truncate whitespace-nowrap font-[family-name:var(--font-display)] text-[clamp(14px,4.4vw,16px)] font-extrabold leading-tight">{r.competicaoNome ?? c?.nome ?? "Competição"}</p>
                    {r.colocacao && <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#0b2239] px-2.5 py-1 text-[clamp(11px,3.4vw,12px)] font-extrabold text-amber-300">{medalha(r.colocacao, "h-3.5 w-3.5")}{r.colocacao}º de {r.totalCategoria}</span>}
                  </div>
                  <p className="text-[clamp(12px,3.6vw,14px)] leading-snug text-[var(--dim)]"><span className="block whitespace-nowrap">{fmtData(r.competicaoData || c?.data || "")} · {r.categoriaLabel}</span>{descricaoArma(r) && <span className="block truncate whitespace-nowrap">{descricaoArma(r)}</span>}</p>
                  {r.pontuacaoFinal !== null ? <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[var(--bg)] py-1.5"><p className="whitespace-nowrap text-[clamp(17px,5.4vw,20px)] font-extrabold leading-none">{r.pontuacaoFinal}</p><p className="whitespace-nowrap text-[clamp(8px,2.6vw,9px)] font-extrabold uppercase tracking-wide text-[var(--dim)]">Pontos</p></div>
                    <div className="rounded-xl bg-[var(--bg)] py-1.5"><p className="whitespace-nowrap text-[clamp(17px,5.4vw,20px)] font-extrabold leading-none">{r.tempo}</p><p className="whitespace-nowrap text-[clamp(8px,2.6vw,9px)] font-extrabold uppercase tracking-wide text-[var(--dim)]">Tempo</p></div>
                    <div className="rounded-xl bg-[var(--bg)] py-1.5"><p className="whitespace-nowrap text-[clamp(17px,5.4vw,20px)] font-extrabold leading-none">{r.colocacao ? `${r.colocacao}º` : "—"}</p><p className="whitespace-nowrap text-[clamp(8px,2.6vw,9px)] font-extrabold uppercase tracking-wide text-[var(--dim)]">Posição</p></div>
                  </div> : <p className="mt-1 text-sm font-semibold">{r.status === "cancelado" ? "Inscrição cancelada" : r.status === "checkin" ? "Check-in feito, aguardando resultado" : "Inscrito, aguardando check-in"}</p>}
                  {r.penalidade > 0 && <p className="mt-1 whitespace-nowrap text-xs font-bold text-[#7f2d3e]">Penalidade: −{r.penalidade} pts</p>}
                  {anterior && <div className="mt-1.5"><p className="whitespace-nowrap text-[11px] font-bold text-[var(--dim)]">Vs. prova anterior</p><p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs font-extrabold">
                    <span className={`whitespace-nowrap ${dPontos! > 0 ? "text-emerald-700" : dPontos! < 0 ? "text-[#7f2d3e]" : "text-[var(--dim)]"}`}>{dPontos! > 0 ? "▲ +" : dPontos! < 0 ? "▼ " : "= "}{dPontos} pts</span>
                    {dTempo !== null && <span className={`whitespace-nowrap ${dTempo < 0 ? "text-emerald-700" : dTempo > 0 ? "text-[#7f2d3e]" : "text-[var(--dim)]"}`}>{dTempo < 0 ? "▲ −" : dTempo > 0 ? "▼ +" : "= "}{fmtSeg(dTempo)}</span>}
                    {dPos !== null && dPos !== 0 && <span className={`whitespace-nowrap ${dPos > 0 ? "text-emerald-700" : "text-[#7f2d3e]"}`}>{dPos > 0 ? "▲" : "▼"} {Math.abs(dPos)} posiç{Math.abs(dPos) === 1 ? "ão" : "ões"}</span>}
                  </p></div>}
                  {r.fotoAlvoUrl && <a className="mt-1 block text-sm font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">Ver foto do alvo</a>}
                  {r.pontuacaoFinal !== null && r.colocacao && <button type="button" disabled={compartilhando !== null}
                    onClick={() => void compartilhar(`prova-${r.id}`, () => storyColocacao({
                      competicao: r.competicaoNome ?? c?.nome ?? "Competição",
                      data: fmtData(r.competicaoData || c?.data || ""), categoria: r.categoriaLabel,
                      atleta: dash.athlete.nome, colocacao: r.colocacao, total: r.totalCategoria,
                      pontos: r.pontuacaoFinal, tempo: r.tempo ?? "—",
                    }), "minha-colocacao-tiro-facil.png", "Minha colocação")}
                    className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#0b2239] px-3 py-2 text-[clamp(12px,3.7vw,13px)] font-extrabold text-amber-300 disabled:opacity-60">
                    <IconeInstagram className="h-[18px] w-[18px]" /><IconeWhatsApp className="h-[18px] w-[18px]" />{compartilhando === `prova-${r.id}` ? "Gerando imagem..." : "Compartilhar colocação"}
                  </button>}
                </div>
              </div>
            </article>
          );
        })}
        {registrations.length === 0 && <div className={cardCls}><TituloSecao icone={<History className="h-5 w-5" />} titulo="Sem participações ainda" texto={`Você ainda não participou de competições em ${clubeAtual?.nome ?? "este clube"} pelo aplicativo.`} /></div>}
      </section>;
      })()}

      {tab === "instalar" && <section className="mt-4">
        <GuiaInstalar instalado={pwa.instalado} aoInstalar={() => pwa.instalar()} />
      </section>}

      {tab === "ajustes" && <section className="mt-4 space-y-4">
        <h2 className="flex items-center gap-2 px-1 font-[family-name:var(--font-display)] text-xl font-extrabold"><Settings className="h-6 w-6 text-amber-600" />Ajustes</h2>
        <CadastroAjustes athlete={dash.athlete} clube={clubeAtual} pedidos={dash.cadastroPedidos ?? []} mutate={mutate} aberto={ajusteAberto === "cadastro"} onToggle={() => setAjusteAberto(ajusteAberto === "cadastro" ? null : "cadastro")} />
        <CartaoNotificacoes aberto={ajusteAberto === "notificacoes"} onToggle={() => setAjusteAberto(ajusteAberto === "notificacoes" ? null : "notificacoes")} />
        <div className={`${cardCls} !p-4`}>
          <CabecalhoAjuste icone={<Lock className="h-5 w-5" />} titulo="Segurança neste aparelho"
            estado={security?.enabled ? `Trava ativada${security.hasPasskey ? " com Face ID" : ""}` : "Trava desativada · toque para ativar"}
            aberto={ajusteAberto === "seguranca"} onToggle={() => setAjusteAberto(ajusteAberto === "seguranca" ? null : "seguranca")} />
          {ajusteAberto === "seguranca" && <>
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">Trava com PIN + Face ID/passkey, só neste aparelho e só no seu perfil. Ao trocar de tela, ir para segundo plano ou fechar, você tem 15 minutos de tolerância: voltou dentro desse tempo, abre direto; passou, pede Face ID ou PIN e o servidor não entrega documentos nem armas antes de desbloquear.</p>
          <div className="mt-4 space-y-2 rounded-2xl bg-[var(--bg)] p-4 text-sm font-semibold">
            <p>Trava: <strong>{security?.enabled ? "ativada ✅" : "desativada"}</strong></p>
            <p>Face ID/passkey: <strong>{security?.hasPasskey ? "cadastrado neste aparelho ✅" : "ainda não cadastrado"}</strong></p>
            <p>PIN alternativo: <strong>{security?.hasPin ? "criado ✅" : "ainda não criado"}</strong></p>
            <p className="text-[var(--dim)]">O iPhone não oferece “Exigir Face ID” para aplicativo instalado pela tela inicial, por isso a trava fica dentro do Atleta Tiro Fácil.</p>
          </div>
          {segurancaMsg && <p role="status" className="mt-3 flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />{segurancaMsg}</p>}
          {segurancaErro && <p role="alert" className="mt-3 flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-200"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />{segurancaErro}</p>}
          {!security?.enabled ? (
            <div className="mt-4 space-y-3">
              <Campo rotulo="Crie um PIN de 4 a 6 números">
                <CampoSenha rotuloOlho="PIN" className={inputCls} inputMode="numeric" autoComplete="off" maxLength={6}
                  value={pinNovo} onChange={(e) => setPinNovo(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="PIN" />
              </Campo>
              <Campo rotulo="Repita o PIN">
                <CampoSenha rotuloOlho="PIN" className={inputCls} inputMode="numeric" autoComplete="off" maxLength={6}
                  value={pinNovo2} onChange={(e) => setPinNovo2(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Repita o PIN" />
              </Campo>
              <button type="button" disabled={segurancaOcupado} className={btnCls} onClick={() => void ativarTrava()}><Lock className="h-5 w-5" />{segurancaOcupado ? "Ativando trava..." : "Ativar trava com PIN"}</button>
              <p className="text-sm text-[var(--dim)]">Depois de ativar, cadastre o Face ID. O PIN continua como alternativa se o Face ID falhar.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <button type="button" className={btnCls} onClick={() => void cadastrarFaceIdNesteAparelho()}>
                <Fingerprint className="h-5 w-5" />{security.hasPasskey ? "Cadastrar Face ID de novo" : "Cadastrar Face ID neste aparelho"}
              </button>
              <button type="button" className={`${btnGhostCls} w-full`} onClick={() => void bloquearAgora()}>
                <Lock className="h-5 w-5" />Bloquear agora
              </button>
              <div className="rounded-2xl border border-[var(--border)] p-4">
                <p className="flex items-center gap-2 font-[family-name:var(--font-display)] font-extrabold"><KeyRound className="h-5 w-5 text-amber-600" />Trocar PIN ou desativar</p>
                <div className="mt-3 space-y-3">
                  <Campo rotulo="PIN atual">
                    <CampoSenha rotuloOlho="PIN" className={inputCls} inputMode="numeric" autoComplete="off" maxLength={6}
                      value={pinAtual} onChange={(e) => setPinAtual(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="PIN atual" />
                  </Campo>
                  <Campo rotulo="Novo PIN de 4 a 6 números">
                    <CampoSenha rotuloOlho="PIN" className={inputCls} inputMode="numeric" autoComplete="off" maxLength={6}
                      value={pinNovo} onChange={(e) => setPinNovo(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Novo PIN" />
                  </Campo>
                  <Campo rotulo="Repita o novo PIN">
                    <CampoSenha rotuloOlho="PIN" className={inputCls} inputMode="numeric" autoComplete="off" maxLength={6}
                      value={pinNovo2} onChange={(e) => setPinNovo2(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Repita o novo PIN" />
                  </Campo>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" className={btnCls} onClick={() => void trocarPin()}>Trocar PIN</button>
                    <button type="button" className={btnGhostCls} onClick={() => void desativarTrava()}>Desativar trava</button>
                  </div>
                </div>
              </div>
            </div>
          )}
          </>}
        </div>
      </section>}

        {docAberto && (
          <DetalheDocumento d={docAberto}
            arma={dash.weapons.find((w: any) => w.id === docAberto.weaponId)}
            aoFechar={() => setDocAberto(null)}
            aoProtocolar={() => void protocolarDocumento(docAberto)}
            aoExcluir={() => {
              if (window.confirm("Excluir este documento guardado?")) {
                void mutate(`/api/atleta/documentos/${docAberto.id}`, {}, "Documento excluído.", "DELETE");
                setDocAberto(null);
              }
            }} />
        )}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-amber-400/30 bg-[#0a1628] px-1 pb-[env(safe-area-inset-bottom)] text-white">
        <div className="mx-auto grid max-w-3xl grid-cols-6">
          {nav.map(({ guia, rotulo, icone }) => (
            <button key={guia} type="button" onClick={() => { setTab(guia); window.scrollTo({ top: 0 }); }}
              aria-current={tab === guia ? "page" : undefined}
              className={`flex min-h-[62px] flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-extrabold ${tab === guia ? "text-amber-300" : "text-white/65"}`}>
              {icone}{rotulo}
            </button>
          ))}
        </div>
      </nav>
    </>,
    async () => { await req("/api/atleta/logout", { method: "POST", body: "{}" }); setDash(null); setTab("inicio"); },
  );
}
