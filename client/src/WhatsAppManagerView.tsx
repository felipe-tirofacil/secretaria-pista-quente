// Gerenciador Tiro Fácil WhatsApp — guia "Clube de Tiro" (11/12/2026).
// Atendimento por setor no WhatsApp do clube, pela Cloud API oficial
// da Meta. Escopo fechado (ver especificacao-whatsapp-setores-clube.md):
// conexão do número, setores editáveis, caixa por setor, transferência
// e janela de 24h. Sem número conectado, tudo fica em modo configuração
// ("conecte o número para começar") e nada quebra. O token da Cloud
// API nunca volta do servidor e nunca é exibido em texto.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  ChevronDown,
  Clock,
  MessageCircle,
  PlugZap,
  RefreshCw,
  Send,
} from "lucide-react";
import { api } from "./api";
import { CampoSenha } from "./CampoSenha";

const waCardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";
const waInputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const waBtnPrimaryCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const waBtnSecondaryCls =
  "flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[var(--text)] disabled:opacity-60";
const waBtnSmCls =
  "flex items-center justify-center gap-2 rounded-lg bg-[#0b2239] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";

type Sector = { id: number; nome: string; ordem: number; atendente: string };

function loadFiltro(): string {
  try {
    return localStorage.getItem("whatsapp-filtro-setor") ?? "todos";
  } catch {
    return "todos";
  }
}

function fmtHora(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function WhatsAppManagerView({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const queryClient = useQueryClient();
  const [editConexao, setEditConexao] = useState(false);
  const [filtro, setFiltro] = useState<string>(loadFiltro);
  const [openConvId, setOpenConvId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [msg, setMsg] = useState("");
  const [msgErro, setMsgErro] = useState("");

  // --- Conexão -------------------------------------------------------------
  const [numero, setNumero] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [token, setToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [appSecret, setAppSecret] = useState("");
  // "Avançado" = colar os dados manualmente (só para quem já tem os
  // dados da Meta). O caminho normal é o botão "Conectar com a Meta".
  const [showManual, setShowManual] = useState(false);
  const [showAjuda, setShowAjuda] = useState(false);
  const [signupBusy, setSignupBusy] = useState(false);
  // Quando o webhook não foi cadastrado sozinho, a tela mostra o
  // passo a passo com estes dois valores (só o dono da conta vê).
  const [webhookManual, setWebhookManual] = useState<{ url: string; verifyToken: string } | null>(null);

  // --- Embedded Signup da Meta (conexão em 1 clique) ----------------------
  // O popup da Meta devolve o código (válido por ~30 segundos) e, pelo
  // evento WA_EMBEDDED_SIGNUP, o waba_id e o phone_number_id. Os ids
  // ficam num ref porque o evento pode chegar antes do callback.
  const signupIdsRef = useRef<{ wabaId: string; phoneNumberId: string }>({ wabaId: "", phoneNumberId: "" });
  const signupConfigQuery = useQuery({
    queryKey: ["whatsapp-signup-config"],
    queryFn: () => api.getWhatsAppSignupConfig(),
    enabled: open,
  });
  const signupConfig = signupConfigQuery.data ?? {};
  const signupConfigured = Boolean(signupConfig.configured);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const d: any = e?.data;
      if (!d || typeof d !== "object" || d.type !== "WA_EMBEDDED_SIGNUP") return;
      const wabaId = String(d.waba_id ?? (Array.isArray(d.messaging_account_ids) ? d.messaging_account_ids[0] : "") ?? "");
      const phoneNumberId = String(d.phone_number_id ?? "");
      if (wabaId || phoneNumberId) signupIdsRef.current = { wabaId, phoneNumberId };
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const loadFacebookSdk = () =>
    new Promise<any>((resolve, reject) => {
      const w = window as any;
      if (w.FB) return resolve(w.FB);
      const existing = document.getElementById("facebook-jssdk");
      if (existing) {
        const check = setInterval(() => {
          if (w.FB) {
            clearInterval(check);
            resolve(w.FB);
          }
        }, 100);
        setTimeout(() => {
          clearInterval(check);
          reject(new Error("SDK da Meta não carregou."));
        }, 10000);
        return;
      }
      const script = document.createElement("script");
      script.id = "facebook-jssdk";
      script.async = true;
      script.defer = true;
      script.src = "https://connect.facebook.net/pt_BR/sdk.js";
      script.onload = () => {
        const check = setInterval(() => {
          if (w.FB) {
            clearInterval(check);
            resolve(w.FB);
          }
        }, 100);
        setTimeout(() => {
          clearInterval(check);
          reject(new Error("SDK da Meta não carregou."));
        }, 10000);
      };
      script.onerror = () => reject(new Error("Não foi possível carregar o SDK da Meta. Confira a internet."));
      document.head.appendChild(script);
    });

  const exchangeSignup = useMutation({
    mutationFn: (args: { code: string; wabaId: string; phoneNumberId: string }) =>
      api.exchangeWhatsAppSignup(args),
    onSuccess: (res: any) => {
      setSignupBusy(false);
      if (res?.ok) {
        setMsg(res.message ?? "Número conectado com a Meta.");
        setMsgErro("");
        setShowManual(false);
        if (!res.webhookOk && res.verifyToken && res.webhookUrl) {
          setWebhookManual({ url: res.webhookUrl, verifyToken: res.verifyToken });
        } else {
          setWebhookManual(null);
        }
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "A Meta não concluiu a conexão. Toque em “Conectar com a Meta” de novo.");
      }
    },
    onError: () => {
      setSignupBusy(false);
      setMsgErro("Falha de conexão ao falar com a Meta. Confira a internet e toque de novo.");
    },
  });

  const connectWithMeta = async () => {
    setMsg("");
    setMsgErro("");
    setWebhookManual(null);
    if (!signupConfigured) {
      setMsgErro("A conexão com a Meta ainda não foi configurada no servidor. Fale com o suporte: suporte@tirofacil.com.br.");
      return;
    }
    setSignupBusy(true);
    signupIdsRef.current = { wabaId: "", phoneNumberId: "" };
    try {
      const FB = await loadFacebookSdk();
      FB.init({
        appId: String(signupConfig.appId ?? ""),
        autoLogAppEvents: true,
        xfbml: false,
        version: String(signupConfig.graphVersion ?? "v21.0"),
      });
      FB.login(
        (response: any) => {
          const code = String(response?.authResponse?.code ?? "");
          if (!code) {
            setSignupBusy(false);
            setMsgErro("Você saiu sem concluir a conexão na Meta. Toque em “Conectar com a Meta” de novo quando quiser.");
            return;
          }
          // O código expira em ~30 segundos: manda para o servidor na
          // hora. Espera até 2 segundos pelos ids do evento, mas não
          // trava se eles não vierem — o servidor descobre sozinho.
          const started = Date.now();
          const send = () => {
            const ids = signupIdsRef.current;
            if ((ids.wabaId && ids.phoneNumberId) || Date.now() - started > 2000) {
              exchangeSignup.mutate({ code, wabaId: ids.wabaId, phoneNumberId: ids.phoneNumberId });
            } else {
              setTimeout(send, 100);
            }
          };
          send();
        },
        {
          config_id: String(signupConfig.configId ?? ""),
          response_type: "code",
          override_default_response_type: true,
          extras: { sessionInfoVersion: "3", setup: {} },
        },
      );
    } catch (e) {
      setSignupBusy(false);
      setMsgErro(e instanceof Error ? e.message : "Não foi possível abrir a janela da Meta.");
    }
  };

  const configQuery = useQuery({
    queryKey: ["whatsapp-config"],
    queryFn: () => api.getWhatsAppConfig(),
    enabled: open,
  });
  const config = configQuery.data ?? {};
  const connected = Boolean(config.connected);

  useEffect(() => {
    if (config.numero) setNumero(config.numero);
    if (config.phoneNumberId) setPhoneNumberId(config.phoneNumberId);
    if (config.wabaId) setWabaId(config.wabaId);
  }, [config.numero, config.phoneNumberId, config.wabaId]);

  // --- Setores -------------------------------------------------------------
  const sectorsQuery = useQuery({
    queryKey: ["whatsapp-sectors"],
    queryFn: () => api.listWhatsAppSectors(),
    enabled: open,
  });
  const sectors: Sector[] = sectorsQuery.data?.sectors ?? [];
  const [editSectors, setEditSectors] = useState<{ id?: number; nome: string; atendente: string }[] | null>(null);
  useEffect(() => {
    if (sectorsQuery.data?.sectors && editSectors === null) {
      setEditSectors(sectorsQuery.data.sectors.map((s: Sector) => ({ id: s.id, nome: s.nome, atendente: s.atendente })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectorsQuery.data]);

  // --- Conversas -----------------------------------------------------------
  useEffect(() => {
    try {
      localStorage.setItem("whatsapp-filtro-setor", filtro);
    } catch {
      // armazenamento indisponível: o filtro segue só na tela
    }
  }, [filtro]);

  const convsQuery = useQuery({
    queryKey: ["whatsapp-conversations", filtro],
    queryFn: () => api.listWhatsAppConversations(filtro === "todos" ? undefined : filtro),
    enabled: open,
    refetchInterval: open ? 15000 : false,
  });
  const conversations = convsQuery.data?.conversations ?? [];

  const detailQuery = useQuery({
    queryKey: ["whatsapp-conversation", openConvId],
    queryFn: () => api.getWhatsAppConversation({ id: openConvId as number }),
    enabled: open && openConvId !== null,
    refetchInterval: open && openConvId !== null ? 10000 : false,
  });
  const detail = detailQuery.data ?? null;

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["whatsapp-config"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-sectors"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-conversations"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-conversation"] });
  };

  const saveConfig = useMutation({
    mutationFn: () =>
      api.saveWhatsAppConfig({
        numero,
        phoneNumberId,
        wabaId,
        token: token.trim() || undefined,
        verifyToken: verifyToken.trim() || undefined,
        appSecret: appSecret.trim() || undefined,
      }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setMsg(res.message ?? "Número conectado.");
        setMsgErro("");
        setToken("");
        setVerifyToken("");
        setAppSecret("");
        setEditConexao(false);
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível conectar o número.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao salvar. Confira a internet e toque de novo."),
  });

  const disconnect = useMutation({
    mutationFn: () => api.disconnectWhatsApp(),
    onSuccess: (res: any) => {
      setMsg(res?.message ?? "Número desconectado.");
      setMsgErro("");
      invalidateAll();
    },
    onError: () => setMsgErro("Falha de conexão ao desconectar."),
  });

  const saveSectorsMut = useMutation({
    mutationFn: () => api.saveWhatsAppSectors({ sectors: editSectors ?? [] }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setMsg("Setores salvos.");
        setMsgErro("");
        setEditSectors(null);
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível salvar os setores.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao salvar os setores."),
  });

  const replyMut = useMutation({
    mutationFn: () => api.replyWhatsApp({ id: openConvId as number, text: replyText }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setReplyText("");
        setMsgErro("");
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível enviar a resposta.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao enviar. Confira a internet e toque de novo."),
  });

  const templateMut = useMutation({
    mutationFn: () => api.sendWhatsAppTemplate({ id: openConvId as number, template: templateName }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setTemplateName("");
        setMsgErro("");
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível enviar o modelo.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao enviar o modelo."),
  });

  const transferMut = useMutation({
    mutationFn: () =>
      api.transferWhatsApp({
        id: openConvId as number,
        sectorId: transferTo === "sem-setor" ? null : Number(transferTo),
      }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setMsg("Conversa transferida.");
        setMsgErro("");
        setTransferTo("");
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível transferir.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao transferir."),
  });

  const menuMut = useMutation({
    mutationFn: () => api.resendWhatsAppMenu({ id: openConvId as number }),
    onSuccess: (res: any) => {
      if (res?.ok) {
        setMsg("Menu reenviado.");
        setMsgErro("");
        invalidateAll();
      } else {
        setMsgErro(res?.message ?? "Não foi possível reenviar o menu.");
      }
    },
    onError: () => setMsgErro("Falha de conexão ao reenviar o menu."),
  });

  const sectorNome = (id: number | null) =>
    id === null ? "Sem setor" : (sectors.find((s) => s.id === id)?.nome ?? "Setor");

  return (
    <section className={`${waCardCls} mt-6`} aria-label="Gerenciador Tiro Fácil WhatsApp">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Gerenciador Tiro Fácil WhatsApp"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]">
            <MessageCircle aria-hidden="true" className="h-5 w-5" strokeWidth={2.25} />
          </span>
          <span className="font-[family-name:var(--font-display)] text-base font-bold">
            Gerenciador Tiro Fácil WhatsApp
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-4 flex flex-col gap-5">
          {msg && <p role="status" className="text-sm font-medium text-green-700 dark:text-green-400">{msg}</p>}
          {msgErro && <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">{msgErro}</p>}

          {/* --- Conexão do número ------------------------------------------ */}
          {!connected ? (
            <div className="rounded-xl border border-[var(--border)] p-4">
              <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-sm font-bold">
                <PlugZap aria-hidden="true" className="h-5 w-5 shrink-0" />
                Conecte o número para começar
              </p>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Sem o número do clube conectado, o gerenciador fica só na configuração — nada quebra.
              </p>
              <div className="mt-3 flex flex-col gap-3">
                <button type="button" onClick={connectWithMeta} disabled={signupBusy || exchangeSignup.isPending} className={waBtnPrimaryCls}>
                  {signupBusy || exchangeSignup.isPending ? "Conectando com a Meta…" : "Conectar com a Meta"}
                </button>
                <p className="text-xs text-[var(--muted)]">
                  Você entra com a sua conta da Meta, escolhe o número do clube e autoriza — a Secretaria recebe sozinha os dados e o token, sem você digitar nada.
                </p>
                {!signupConfigured && !signupConfigQuery.isPending && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                    A conexão em 1 clique ainda está sendo configurada no servidor. Enquanto isso, dá para conectar pelo modo avançado abaixo — ou falar com o suporte: suporte@tirofacil.com.br.
                  </p>
                )}
                {webhookManual && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-700 dark:bg-amber-950">
                    <p className="font-bold">Falta só cadastrar o webhook na Meta:</p>
                    <p className="mt-1">1. Abra o painel do aplicativo da Meta → WhatsApp → Configuração → Webhooks → Editar.</p>
                    <p className="mt-1">2. URL de callback: <span className="break-all font-mono">{webhookManual.url}</span></p>
                    <p className="mt-1">3. Token de verificação: <span className="break-all font-mono">{webhookManual.verifyToken}</span></p>
                    <p className="mt-1">4. Marque o campo <b>messages</b> e salve.</p>
                  </div>
                )}
                <button type="button" onClick={() => setShowManual((v) => !v)} className="text-left text-sm font-bold text-[#0b2239] underline dark:text-[var(--brand-orange)]">
                  {showManual ? "Esconder o modo avançado" : "Avançado — colar os dados manualmente"}
                </button>
                <button type="button" onClick={() => setShowAjuda((v) => !v)} className="text-left text-sm font-bold text-[#0b2239] underline dark:text-[var(--brand-orange)]">
                  {showAjuda ? "Esconder a ajuda" : "Onde acho isso na Meta?"}
                </button>
                {showAjuda && (
                  <div className="rounded-lg border border-[var(--border)] p-3 text-xs leading-relaxed">
                    <p className="font-bold">Onde acho cada dado na Meta (modo avançado):</p>
                    <p className="mt-2"><b>Número do clube:</b> o número do WhatsApp do clube, com DDI (55) + DDD, só dígitos.</p>
                    <p className="mt-1"><b>Phone Number ID:</b> painel do aplicativo da Meta (developers.facebook.com) → seu aplicativo → WhatsApp → API Setup → em “Informações do número de telefone”, o campo <b>Phone number ID</b>.</p>
                    <p className="mt-1"><b>WABA ID:</b> no mesmo lugar, em “Informações da conta do WhatsApp Business”, o campo <b>WhatsApp Business Account ID</b>.</p>
                    <p className="mt-1"><b>Token da Cloud API:</b> no mesmo lugar, em “Token de acesso temporário” (vale 24 horas) ou, para um token que não expira, em Configurações do negócio → Usuários do sistema → criar um usuário do sistema com acesso à conta do WhatsApp. O token começa com EAA…</p>
                    <p className="mt-1"><b>Token de verificação do webhook:</b> é um texto que VOCÊ inventa e cadastra na Meta em WhatsApp → Configuração → Webhooks → Editar → “Verify token”. Use o mesmo texto aqui.</p>
                    <p className="mt-1"><b>App Secret:</b> painel do aplicativo → Configurações → Básico → <b>Segredo do aplicativo</b> (clique em Mostrar). Serve para a Meta assinar o webhook.</p>
                    <p className="mt-1"><b>Webhook:</b> depois de conectar, cadastre na Meta em WhatsApp → Configuração → Webhooks a URL <span className="break-all font-mono">{typeof window !== "undefined" ? `${window.location.origin}/webhooks/whatsapp` : "/webhooks/whatsapp"}</span> com o token de verificação acima e o campo <b>messages</b> marcado.</p>
                  </div>
                )}
              </div>
              {showManual && (
              <div className="mt-3 flex flex-col gap-3">
                <div>
                  <label htmlFor="wa-numero" className="text-sm font-medium">Número do clube (com DDI)</label>
                  <input id="wa-numero" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ex.: 5522999998888" inputMode="numeric" maxLength={15} className={waInputCls} />
                </div>
                <div>
                  <label htmlFor="wa-phone-id" className="text-sm font-medium">Phone Number ID (Meta)</label>
                  <input id="wa-phone-id" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} placeholder="Ex.: 123456789012345" maxLength={60} className={waInputCls} />
                </div>
                <div>
                  <label htmlFor="wa-waba" className="text-sm font-medium">WABA ID (Meta)</label>
                  <input id="wa-waba" value={wabaId} onChange={(e) => setWabaId(e.target.value)} placeholder="Ex.: 987654321098765" maxLength={60} className={waInputCls} />
                </div>
                <div>
                  <label htmlFor="wa-token" className="text-sm font-medium">Token da Cloud API</label>
                  <CampoSenha rotuloOlho="token" id="wa-token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Começa com EAA..." autoComplete="off" className={waInputCls} />
                  <p className="mt-1 text-xs text-[var(--muted)]">O token fica cifrado no servidor e nunca é exibido aqui.</p>
                </div>
                <div>
                  <label htmlFor="wa-verify" className="text-sm font-medium">Token de verificação do webhook (opcional)</label>
                  <CampoSenha rotuloOlho="token" id="wa-verify" value={verifyToken} onChange={(e) => setVerifyToken(e.target.value)} placeholder="O mesmo que você cadastrou na Meta" autoComplete="off" className={waInputCls} />
                </div>
                <div>
                  <label htmlFor="wa-secret" className="text-sm font-medium">App Secret da Meta (opcional)</label>
                  <CampoSenha rotuloOlho="segredo" id="wa-secret" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} placeholder="Para validar a assinatura do webhook" autoComplete="off" className={waInputCls} />
                </div>
                <button type="button" onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className={waBtnPrimaryCls}>
                  {saveConfig.isPending ? "Conectando…" : "Conectar número"}
                </button>
              </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border)] p-4">
              <p className="text-sm font-medium">
                <span className="font-bold text-green-700 dark:text-green-400">Número conectado:</span> {config.numero}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Webhook: {typeof window !== "undefined" ? `${window.location.origin}/webhooks/whatsapp` : "/webhooks/whatsapp"}
              </p>
              {config.tokenExpiresAt && (
                <p className="mt-1 text-xs text-[var(--muted)]">
                  Token válido até {new Date(config.tokenExpiresAt).toLocaleDateString("pt-BR")} — quando expirar, toque em “Reconectar com a Meta”.
                </p>
              )}
              <div className="mt-3 flex flex-col gap-2 min-[480px]:flex-row">
                <button type="button" onClick={connectWithMeta} disabled={signupBusy || exchangeSignup.isPending} className={`${waBtnPrimaryCls} flex-1`}>
                  {signupBusy || exchangeSignup.isPending ? "Conectando…" : "Reconectar com a Meta"}
                </button>
                <button type="button" onClick={() => setEditConexao((v) => !v)} className={`${waBtnSecondaryCls} flex-1`}>
                  Editar dados da conexão
                </button>
                <button type="button" onClick={() => disconnect.mutate()} disabled={disconnect.isPending} className={`${waBtnSecondaryCls} flex-1`}>
                  Desconectar
                </button>
              </div>
              {editConexao && (
                <div className="mt-3 flex flex-col gap-3">
                  <div>
                    <label htmlFor="wa-numero-e" className="text-sm font-medium">Número do clube (com DDI)</label>
                    <input id="wa-numero-e" value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="numeric" maxLength={15} className={waInputCls} />
                  </div>
                  <div>
                    <label htmlFor="wa-phone-id-e" className="text-sm font-medium">Phone Number ID (Meta)</label>
                    <input id="wa-phone-id-e" value={phoneNumberId} onChange={(e) => setPhoneNumberId(e.target.value)} maxLength={60} className={waInputCls} />
                  </div>
                  <div>
                    <label htmlFor="wa-waba-e" className="text-sm font-medium">WABA ID (Meta)</label>
                    <input id="wa-waba-e" value={wabaId} onChange={(e) => setWabaId(e.target.value)} maxLength={60} className={waInputCls} />
                  </div>
                  <div>
                    <label htmlFor="wa-token-e" className="text-sm font-medium">Token da Cloud API (vazio = manter o atual)</label>
                    <CampoSenha rotuloOlho="token" id="wa-token-e" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Só preencha para trocar o token" autoComplete="off" className={waInputCls} />
                  </div>
                  <button type="button" onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className={waBtnPrimaryCls}>
                    {saveConfig.isPending ? "Salvando…" : "Salvar conexão"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* --- Setores editáveis ------------------------------------------- */}
          <div className="rounded-xl border border-[var(--border)] p-4">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold">Setores</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">
              O cliente escolhe um deles no menu do WhatsApp. Dá para renomear, criar, excluir e mudar a ordem.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              {(editSectors ?? []).map((s, i) => (
                <div key={s.id ?? `novo-${i}`} className="flex flex-col gap-2 rounded-lg border border-[var(--border)] p-3">
                  <div className="flex items-center gap-2">
                    <input
                      aria-label={`Nome do setor ${i + 1}`}
                      value={s.nome}
                      onChange={(e) =>
                        setEditSectors((prev) => (prev ?? []).map((p, j) => (j === i ? { ...p, nome: e.target.value } : p)))
                      }
                      maxLength={40}
                      className={`${waInputCls} mt-0 flex-1`}
                    />
                    <button
                      type="button"
                      aria-label="Mover setor para cima"
                      disabled={i === 0}
                      onClick={() =>
                        setEditSectors((prev) => {
                          const arr = [...(prev ?? [])];
                          [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                          return arr;
                        })
                      }
                      className="rounded-lg border border-[var(--border)] px-2 py-2 text-sm font-bold disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label="Mover setor para baixo"
                      disabled={i === (editSectors ?? []).length - 1}
                      onClick={() =>
                        setEditSectors((prev) => {
                          const arr = [...(prev ?? [])];
                          [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
                          return arr;
                        })
                      }
                      className="rounded-lg border border-[var(--border)] px-2 py-2 text-sm font-bold disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label="Excluir setor"
                      onClick={() => setEditSectors((prev) => (prev ?? []).filter((_, j) => j !== i))}
                      className="rounded-lg border border-[var(--border)] px-2 py-2 text-sm font-bold text-red-600 disabled:opacity-40"
                    >
                      ✕
                    </button>
                  </div>
                  <input
                    aria-label={`Quem atende o setor ${s.nome || i + 1}`}
                    value={s.atendente}
                    onChange={(e) =>
                      setEditSectors((prev) => (prev ?? []).map((p, j) => (j === i ? { ...p, atendente: e.target.value } : p)))
                    }
                    placeholder="Quem atende (nome da pessoa)"
                    maxLength={80}
                    className={`${waInputCls} mt-0`}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-col gap-2 min-[480px]:flex-row">
              <button
                type="button"
                onClick={() => setEditSectors((prev) => [...(prev ?? []), { nome: "", atendente: "" }])}
                disabled={(editSectors ?? []).length >= 10}
                className={`${waBtnSecondaryCls} flex-1`}
              >
                + Novo setor
              </button>
              <button
                type="button"
                onClick={() => saveSectorsMut.mutate()}
                disabled={saveSectorsMut.isPending}
                className={`${waBtnPrimaryCls} flex-1`}
              >
                {saveSectorsMut.isPending ? "Salvando…" : "Salvar setores"}
              </button>
            </div>
          </div>

          {/* --- Caixa por setor --------------------------------------------- */}
          <div className="rounded-xl border border-[var(--border)] p-4">
            <h3 className="font-[family-name:var(--font-display)] text-sm font-bold">Caixa de atendimento</h3>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por setor">
              <button
                type="button"
                onClick={() => { setFiltro("todos"); setOpenConvId(null); }}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${filtro === "todos" ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]" : "border border-[var(--border)]"}`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => { setFiltro("sem-setor"); setOpenConvId(null); }}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${filtro === "sem-setor" ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]" : "border border-[var(--border)]"}`}
              >
                Sem setor
              </button>
              {sectors.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => { setFiltro(String(s.id)); setOpenConvId(null); }}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${filtro === String(s.id) ? "bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]" : "border border-[var(--border)]"}`}
                >
                  {s.nome}
                </button>
              ))}
            </div>

            {conversations.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--muted)]">
                {connected
                  ? "Nenhuma conversa neste setor ainda. Quando um cliente mandar mensagem no WhatsApp do clube, ela aparece aqui."
                  : "Conecte o número do clube acima para as conversas aparecerem aqui."}
              </p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {conversations.map((c: any) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setOpenConvId(openConvId === c.id ? null : c.id)}
                      className={`w-full rounded-xl border p-3 text-left ${openConvId === c.id ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold">{c.clienteNome || c.clienteNumero}</span>
                        <span className="shrink-0 text-xs text-[var(--muted)]">{fmtHora(c.lastAt)}</span>
                      </span>
                      <span className="mt-1 block truncate text-sm text-[var(--muted)]">{c.lastBody}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-[#0b2239] px-2 py-0.5 font-bold text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]">
                          {c.sectorNome ?? "Sem setor"}
                        </span>
                        {c.transferredFrom && (
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            Transferida de {c.transferredFrom}
                          </span>
                        )}
                        {c.unread && <span className="font-bold text-red-600">Sem resposta</span>}
                        {!c.windowOpen && c.lastClientMessageAt && (
                          <span className="flex items-center gap-1 text-[var(--muted)]">
                            <Clock aria-hidden="true" className="h-3 w-3" /> Janela fechada
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {openConvId !== null && detail && (
              <div className="mt-4 rounded-xl border border-[var(--border)] p-4">
                <p className="font-bold">{detail.clienteNome || detail.clienteNumero}</p>
                <p className="text-xs text-[var(--muted)]">
                  Setor: {detail.sectorNome ?? "Sem setor"}
                  {" · "}
                  {detail.windowOpen
                    ? `Janela aberta — ${detail.windowRemainingText ?? ""} restantes`
                    : "Janela de 24h fechada — só modelo aprovado"}
                </p>
                {detail.transfers?.length > 0 && (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                    {detail.transfers.map((t: any) => `Transferida de ${t.from} para ${t.to} (${fmtHora(t.at)})`).join(" · ")}
                  </p>
                )}
                <div className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto">
                  {detail.messages?.map((m: any) => (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                        m.direction === "entrada"
                          ? "self-start bg-[var(--surface-muted)]"
                          : "self-end bg-[#0b2239] text-white dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                      }`}
                    >
                      {m.body}
                      <span className="mt-1 block text-[10px] opacity-70">{fmtHora(m.at)}</span>
                    </div>
                  ))}
                </div>

                {detail.windowOpen ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <textarea
                      aria-label="Resposta"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Escreva a resposta…"
                      rows={2}
                      maxLength={4000}
                      className={waInputCls}
                    />
                    <button
                      type="button"
                      onClick={() => replyMut.mutate()}
                      disabled={replyMut.isPending || !replyText.trim()}
                      className={waBtnPrimaryCls}
                    >
                      <Send aria-hidden="true" className="h-4 w-4" /> {replyMut.isPending ? "Enviando…" : "Enviar resposta"}
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col gap-2">
                    <p className="text-xs text-[var(--muted)]">
                      A janela de 24h fechou. Fora da janela, só dá para falar com o cliente por um modelo aprovado na Meta.
                    </p>
                    <div className="flex gap-2">
                      <input
                        aria-label="Nome do modelo aprovado"
                        value={templateName}
                        onChange={(e) => setTemplateName(e.target.value)}
                        placeholder="Nome do modelo (ex.: lembrete_laudo)"
                        maxLength={60}
                        className={`${waInputCls} mt-0 flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => templateMut.mutate()}
                        disabled={templateMut.isPending || !templateName.trim()}
                        className={waBtnSmCls}
                      >
                        Enviar modelo
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border)] pt-3 min-[480px]:flex-row">
                  <select
                    aria-label="Transferir para o setor"
                    value={transferTo}
                    onChange={(e) => setTransferTo(e.target.value)}
                    className={`${waInputCls} mt-0 flex-1`}
                  >
                    <option value="">Transferir para…</option>
                    {sectors
                      .filter((s) => s.id !== detail.sectorId)
                      .map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.nome}
                        </option>
                      ))}
                    {detail.sectorId !== null && <option value="sem-setor">Sem setor</option>}
                  </select>
                  <button
                    type="button"
                    onClick={() => transferMut.mutate()}
                    disabled={transferMut.isPending || !transferTo}
                    className={waBtnSecondaryCls}
                  >
                    <ArrowRightLeft aria-hidden="true" className="h-4 w-4" /> Transferir
                  </button>
                  <button
                    type="button"
                    onClick={() => menuMut.mutate()}
                    disabled={menuMut.isPending}
                    className={waBtnSecondaryCls}
                  >
                    <RefreshCw aria-hidden="true" className="h-4 w-4" /> Reenviar menu
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
