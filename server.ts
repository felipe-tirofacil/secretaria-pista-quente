// MAGO — Treinador Desportivo (mago.tirofacil.com.br)
// Raiz = login da aluna. Depois de entrar, ela cai na página dela
// (ex.: /vitoriagomes/), que é servida exatamente como foi aprovada,
// sem redesenho. A proteção fica aqui no servidor, na frente da página.
//
// Acesso da Vitória: usuário "vitoriagomes". Nenhuma senha é criada por
// nós: no primeiro acesso ela (ou o Felipe) usa o código de primeiro
// acesso definido na variável MAGO_SETUP_CODE_HASH e escolhe a senha.
// A senha fica guardada só como hash scrypt no volume de dados.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import * as webpush from "web-push";
import {
  acessoStudioNegado,
  buscarAlunoStudio,
  buscarCortesiaStudio,
  garantirSeedStudio,
  handleStudio,
  mutarAlunoStudio,
  registrarEntradaStudio,
  type AlunoStudio,
  type StudioContext,
} from "./studio-backend.ts";

const PORT = Number(process.env.PORT ?? 3000);
const ROOT = import.meta.dir;
const DATA_DIR = process.env.DATA_DIR ?? "/data";
const USERS_FILE = join(DATA_DIR, "mago-users.json");
const SECRET_FILE = join(DATA_DIR, "mago-session-secret.txt");
const OBS_FILE = join(DATA_DIR, "mago-observacoes.json");
const TREINOS_FILE = join(DATA_DIR, "mago-treinos.json");
const PESOS_FILE = join(DATA_DIR, "mago-pesos.json");
const ALIM_FILE = join(DATA_DIR, "mago-alimentacao-suplementos.json");
const PERFIS_FILE = join(DATA_DIR, "mago-perfis-alunos.json");
const AJUSTES_FILE = join(DATA_DIR, "mago-ajustes-pagina.json");
const CAPAS_DIR = join(DATA_DIR, "capas-alunos");
const GESTAO_FILE = join(DATA_DIR, "mago-gestao-personal.json");
const PUSH_FILE = join(DATA_DIR, "mago-push.json");
const ACESSOS_GUIAS_FILE = join(DATA_DIR, "mago-acessos-guias.json");
const ACESSO_OVERRIDES_FILE = join(DATA_DIR, "mago-acesso-overrides.json");
const ADMIN_USUARIO = "felipecruz";

const MAGO_SW = `// Service worker MAGO (29/12/2026): só notificações do painel do
// treinador. Sem cache e sem interceptar página: aluno e vitrine
// não são afetados.
self.addEventListener("install", function(event){ event.waitUntil(self.skipWaiting()); });
self.addEventListener("activate", function(event){ event.waitUntil(self.clients.claim()); });
self.addEventListener("push", function(event){
  var dados = {};
  try { dados = event.data ? event.data.json() : {}; } catch(e) { dados = {}; }
  event.waitUntil(self.registration.showNotification(dados.title || "MAGO", {
    body: dados.body || "Toque para abrir o painel MAGO.",
    icon: "/assets/icon-192.png",
    badge: "/assets/icon-192.png",
    tag: dados.tag || "mago",
    data: { url: dados.url || "/painel/" }
  }));
});
self.addEventListener("notificationclick", function(event){
  event.notification.close();
  var destino = (event.notification.data && event.notification.data.url) || "/painel/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(janelas){
    for (var i = 0; i < janelas.length; i++) {
      if (new URL(janelas[i].url).pathname.indexOf(destino) === 0 && "focus" in janelas[i]) return janelas[i].focus();
    }
    return self.clients.openWindow(destino);
  }));
});
self.addEventListener("pushsubscriptionchange", function(event){
  event.waitUntil((async function(){
    try {
      var antiga = event.oldSubscription;
      var nova = event.newSubscription || await self.registration.pushManager.subscribe(
        antiga ? { userVisibleOnly: true, applicationServerKey: antiga.options.applicationServerKey } : { userVisibleOnly: true }
      );
      var corpo = JSON.stringify({ acao: "assinar", subscription: nova.toJSON() });
      var r = await fetch("/api/aluno/notificacoes", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: corpo
      });
      if (!r.ok) await fetch("/api/painel/notificacoes", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: corpo
      });
    } catch(e) {}
  })());
});
`;

// Treinos montados para o Felipe conferir no painel: mês atual de cada
// aluno e meses futuros ainda bloqueados na página do aluno. Este arquivo
// só sai na rota do painel, restrita ao administrador.
type PlanoPainel = Record<string, unknown>;
function loadPlanosPainel(): PlanoPainel {
  try {
    return JSON.parse(readFileSync(join(ROOT, "treinos-painel.json"), "utf8")) as PlanoPainel;
  } catch {}
  return {};
}
const ALUNAS: Record<
  string,
  { nome: string; treinos: string[]; frequenciaSemana: number; objetivo: string; mesAtual: string; idade?: string; altura?: string; peso?: string }
> = {
  vitoriagomes: {
    nome: "Vitória Gomes Mota",
    treinos: ["A", "B", "C"],
    frequenciaSemana: 3,
    objetivo: "Treino na gravidez",
    mesAtual: "5º mês",
    idade: "26 anos",
    altura: "1,58 m",
    peso: "66 kg",
  },
  thamyresbaumgratz: {
    nome: "Thamyres Baumgratz",
    treinos: ["A", "B", "C", "D", "E"],
    frequenciaSemana: 5,
    objetivo: "Hipertrofia e redução de gordura",
    mesAtual: "Mês atual",
    idade: "37 anos",
  },
  claudiobergami: {
    nome: "Claudio Bergami",
    treinos: ["A", "B", "C", "D"],
    frequenciaSemana: 4,
    objetivo: "Redução de gordura",
    mesAtual: "Mês 1 de 6",
  },
  talitaramos: {
    nome: "Talita Ramos",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Hipertrofia e redução de gordura",
    mesAtual: "Mês 3 de 6",
    idade: "30 anos",
  },
  douglasfreitas: {
    nome: "Douglas Freitas",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Redução de gordura e hipertrofia",
    mesAtual: "Mês 3 de 6",
    idade: "31 anos",
  },
  anacecilia: {
    nome: "Ana Cecília Santana Beltrão Lima",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Redução de gordura e hipertrofia",
    mesAtual: "Treino atual",
    idade: "29 anos",
  },
  thamyresmotta: {
    nome: "Thamyres S Motta",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Emagrecimento",
    mesAtual: "Mês 1 de 6",
    idade: "35 anos",
  },
  eduardoalves: {
    nome: "Eduardo dos Santos Alves",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Redução de gordura e hipertrofia",
    mesAtual: "Treino atual",
    idade: "46 anos",
  },
  anarangel: {
    nome: "Ana Carolina Rangel",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 6,
    objetivo: "Emagrecimento",
    mesAtual: "Mês 1 de 6",
    idade: "25 anos",
  },
  leonardoteixeira: {
    nome: "Leonardo Teixeira",
    treinos: ["A", "B", "C", "D", "E"],
    frequenciaSemana: 5,
    objetivo: "Redução de gordura e construção de massa magra",
    mesAtual: "Treino atual",
  },
  leandrobarriga: {
    nome: "Leandro Barriga",
    treinos: ["A", "B", "C", "D", "E", "F"],
    frequenciaSemana: 5,
    objetivo: "Emagrecer de forma saudável",
    mesAtual: "Treino atual",
    idade: "45 anos",
    altura: "1,72 m",
    peso: "120 kg",
  },
};


// Notificações Web Push do painel do treinador (29/12/2026, pedido de
// Felipe): ele ativa no aparelho dele (botão no painel, aplicativo
// instalado na tela inicial no iPhone) e recebe aviso quando aluno
// inicia/finaliza treino, registra carga (no máximo 1 aviso a cada
// 10 minutos por aluno, para não virar spam) e manda observação.
// Mesmo padrão do aplicativo do atleta: VAPID gerado uma vez e
// guardado no volume de dados, assinatura única por aparelho
// (endpoint), evento com chave única para não duplicar e assinatura
// morta (404/410) removida na hora.
type PushSub = { endpoint: string; p256dh: string; auth: string; ua: string; criadoEm: string; atualizadoEm: string };
type PushStore = { vapid?: { publicKey: string; privateKey: string }; subs: PushSub[]; alunoSubs: Record<string, PushSub[]>; eventos: string[]; boasVindas?: string[]; campanhas?: Record<string, { iniciadaEm: string; concluidaEm?: string; alunos: number; aparelhos: number; enviados: number; removidos: number }> };
function loadPush(): PushStore {
  try {
    if (existsSync(PUSH_FILE)) {
      const raw = JSON.parse(readFileSync(PUSH_FILE, "utf8"));
      return { vapid: raw.vapid, subs: Array.isArray(raw.subs) ? raw.subs : [], alunoSubs: raw.alunoSubs && typeof raw.alunoSubs === "object" ? raw.alunoSubs : {}, eventos: Array.isArray(raw.eventos) ? raw.eventos : [], boasVindas: Array.isArray(raw.boasVindas) ? raw.boasVindas : [], campanhas: raw.campanhas && typeof raw.campanhas === "object" ? raw.campanhas : {} };
    }
  } catch {}
  return { subs: [], alunoSubs: {}, eventos: [] };
}
function savePush(store: PushStore) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(PUSH_FILE, JSON.stringify(store, null, 2));
}

// Boas-vindas "Notificações ativadas" só na PRIMEIRA ativação do
// aparelho (30/12/2026, Felipe reclamou do aviso repetindo toda
// hora): as páginas re-assinam sozinhas ao abrir para manter a
// assinatura em dia, e o mesmo aparelho aparece em várias páginas
// de aluno e no painel. Aparelho já conhecido em qualquer lista,
// ou que já recebeu as boas-vindas um dia, nunca recebe de novo.
// Retorna true só quando é aparelho novo de verdade; quem chama
// salva o store em seguida.
function primeiraAtivacaoAparelho(store: PushStore, endpoint: string): boolean {
  const chave = createHash("sha256").update(endpoint).digest("hex");
  const jaRecebeu = (store.boasVindas ?? []).includes(chave);
  const jaConhecido =
    store.subs.some((x) => x.endpoint === endpoint) ||
    Object.values(store.alunoSubs).some((lista) => lista.some((x) => x.endpoint === endpoint));
  if (!jaRecebeu) store.boasVindas = [...(store.boasVindas ?? []).slice(-999), chave];
  return !jaRecebeu && !jaConhecido;
}
function vapidMago() {
  const store = loadPush();
  if (!store.vapid?.publicKey || !store.vapid?.privateKey) {
    store.vapid = webpush.generateVAPIDKeys();
    savePush(store);
  }
  return store.vapid;
}
function subscriptionValida(raw: any): { endpoint: string; p256dh: string; auth: string } | null {
  const endpoint = String(raw?.endpoint ?? "");
  const p256dh = String(raw?.keys?.p256dh ?? "");
  const auth = String(raw?.keys?.auth ?? "");
  if (!endpoint.startsWith("https://") || endpoint.length > 2000) return null;
  if (p256dh.length < 20 || p256dh.length > 300 || auth.length < 8 || auth.length > 100) return null;
  return { endpoint, p256dh, auth };
}
async function enviarPushMago(payload: { title: string; body: string; url: string; tag: string }, soEndpoint?: string, subsAlvo?: PushSub[]) {
  const store = loadPush();
  const subs = subsAlvo ?? (soEndpoint ? store.subs.filter((x) => x.endpoint === soEndpoint) : store.subs);
  if (!subs.length) return { enviados: 0, removidos: 0, aparelhos: 0 };
  const keys = vapidMago();
  webpush.setVapidDetails("mailto:suporte@tirofacil.com.br", keys.publicKey, keys.privateKey);
  let enviados = 0, removidos = 0;
  const mortos: string[] = [];
  await Promise.all(subs.map(async (sub) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 24, urgency: "high" },
      );
      enviados++;
    } catch (e: any) {
      const status = Number(e?.statusCode ?? 0);
      console.log("[mago-push] falha", status, payload.tag);
      if (status === 404 || status === 410) { removidos++; mortos.push(sub.endpoint); }
    }
  }));
  if (mortos.length) {
    const atual = loadPush();
    atual.subs = atual.subs.filter((x) => !mortos.includes(x.endpoint));
    for (const u of Object.keys(atual.alunoSubs))
      atual.alunoSubs[u] = atual.alunoSubs[u].filter((x) => !mortos.includes(x.endpoint));
    savePush(atual);
  }
  console.log("[mago-push]", payload.tag, "enviados", enviados, "de", subs.length);
  return { enviados, removidos, aparelhos: subs.length };
}
// Aviso de ação do aluno: chave única gravada antes do envio, então
// repetir a ação não duplica. Nunca derruba a ação do aluno.

// Treino esquecido aberto (30/12/2026, pedido de Felipe: "Me
// notifique quando treino da pessoa passar de 4h"): quem recebe o
// aviso é o FELIPE (treinador), com nome do aluno e treino, UMA vez
// por treino. O aluno também recebe o lembrete dele, se tiver
// ativado as notificações na página dele (opcional). Chaves únicas
// separadas por destinatário, gravadas antes do envio: verificação
// repetida, reinício do servidor ou outro aparelho nunca duplicam,
// e um destinatário sem assinatura não bloqueia o outro.
const TREINO_ESQUECIDO_MS = 4 * 60 * 60 * 1000;
async function avisaTreinosEsquecidos(): Promise<void> {
  try {
    const agora = Date.now();
    const todos = loadTreinos();
    for (const usuario of Object.keys(todos)) {
      if (!usuarioEhAluno(usuario)) continue;
      for (const registro of todos[usuario]) {
        if (registro.status !== "em_andamento") continue;
        const inicio = Date.parse(registro.inicio);
        if (!Number.isFinite(inicio) || agora - inicio < TREINO_ESQUECIDO_MS) continue;
        // Aviso principal: Felipe, no painel do treinador.
        notificarFelipe(`treino-esquecido-felipe:${registro.id}`, {
          title: "⏰ Treino aberto há mais de 4 horas",
          body: `${nomeDoAluno(usuario)} · Treino ${registro.treino} aberto há mais de 4 horas. Provavelmente esqueceu de encerrar.`,
          url: "/painel/",
          tag: `mago-treino-esquecido-felipe-${registro.id}`,
        });
        // Lembrete opcional ao aluno, só se ele ativou no aparelho dele.
        const store = loadPush();
        const subs = store.alunoSubs[usuario] ?? [];
        if (!subs.length) continue;
        const chave = `treino-esquecido:${registro.id}`;
        if (store.eventos.includes(chave)) continue;
        store.eventos = [...store.eventos.slice(-499), chave];
        savePush(store);
        await enviarPushMago({
          title: "⏰ Treino ainda aberto",
          body: `Seu Treino ${registro.treino} está aberto há mais de 4 horas. Esqueceu de encerrar? Toque para finalizar.`,
          url: `/${usuario}/`,
          tag: `mago-treino-esquecido-${registro.id}`,
        }, undefined, subs);
      }
    }
  } catch (e) {
    console.log("[mago-push] treino esquecido falhou", e);
  }
}
setInterval(() => { void avisaTreinosEsquecidos(); }, 5 * 60 * 1000);
setTimeout(() => { void avisaTreinosEsquecidos(); }, 20 * 1000);

// Aviso único do recurso de compartilhar frequência (30/12/2026,
// pedido de Felipe): só alunos que ativaram notificações, um envio
// por aparelho, chave gravada antes de disparar para reinício ou
// novo deploy nunca duplicarem. Resultado fica registrado para
// conferência de quantos receberam.
const CAMPANHA_FREQUENCIA = "frequencia-compartilhar-20261230";
async function avisaRecursoFrequencia(): Promise<void> {
  try {
    const store = loadPush();
    store.campanhas ??= {};
    if (store.campanhas[CAMPANHA_FREQUENCIA]) return;
    const destinos = Object.entries(store.alunoSubs)
      .filter(([usuario, subs]) => usuario in ALUNAS && subs.length)
      .map(([usuario, subs]) => {
        const unicos = new Map<string, PushSub>();
        for (const sub of subs) unicos.set(sub.endpoint, sub);
        return { usuario, subs: [...unicos.values()] };
      });
    const aparelhos = destinos.reduce((total, d) => total + d.subs.length, 0);
    store.campanhas[CAMPANHA_FREQUENCIA] = {
      iniciadaEm: new Date().toISOString(),
      alunos: destinos.length,
      aparelhos,
      enviados: 0,
      removidos: 0,
    };
    savePush(store);
    let enviados = 0, removidos = 0;
    for (const destino of destinos) {
      const resultado = await enviarPushMago({
        title: "📅 Novo: compartilhe sua frequência",
        body: "Agora você pode compartilhar sua frequência do mês ou do ano no status. Toque para ver.",
        url: `/${destino.usuario}/#freq-ano-titulo`,
        tag: "mago-frequencia-compartilhar-20261230",
      }, undefined, destino.subs);
      enviados += resultado.enviados;
      removidos += resultado.removidos;
    }
    const atual = loadPush();
    atual.campanhas ??= {};
    atual.campanhas[CAMPANHA_FREQUENCIA] = {
      ...atual.campanhas[CAMPANHA_FREQUENCIA],
      concluidaEm: new Date().toISOString(),
      alunos: destinos.length,
      aparelhos,
      enviados,
      removidos,
    };
    savePush(atual);
    console.log("[mago-push] campanha frequencia", { alunos: destinos.length, aparelhos, enviados, removidos });
  } catch (e) {
    console.log("[mago-push] campanha frequencia falhou", e);
  }
}
setTimeout(() => { void avisaRecursoFrequencia(); }, 15 * 1000);

function notificarFelipe(dedupeKey: string, payload: { title: string; body: string; url: string; tag: string }): boolean {
  try {
    const store = loadPush();
    if (!store.subs.length) return false;
    if (store.eventos.includes(dedupeKey)) return true;
    store.eventos = [...store.eventos.slice(-499), dedupeKey];
    savePush(store);
    void enviarPushMago(payload).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
function fmtDuracaoPush(segundos: number) {
  if (!segundos) return "";
  const h = Math.floor(segundos / 3600), m = Math.round((segundos % 3600) / 60);
  return h ? `${h}h${String(m).padStart(2, "0")}` : `${Math.max(1, m)} min`;
}

type User = { senhaHash?: string; setupUsado?: boolean; atualizadoEm?: string; sessaoVersao?: number };
type Users = Record<string, User>;

function loadUsers(): Users {
  try {
    if (existsSync(USERS_FILE)) return JSON.parse(readFileSync(USERS_FILE, "utf8")) as Users;
  } catch {}
  return {};
}
function saveUsers(users: Users) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
}
type PerfilAluno = {
  whatsapp?: string;
  nascimento?: string;
  email?: string;
  idade?: string;
  altura?: string;
  peso?: string;
  observacoes?: string;
  atualizadoEm?: string;
};
type PerfisAlunos = Record<string, PerfilAluno>;
function loadPerfis(): PerfisAlunos {
  try {
    if (existsSync(PERFIS_FILE)) return JSON.parse(readFileSync(PERFIS_FILE, "utf8")) as PerfisAlunos;
  } catch {}
  return {};
}
function savePerfis(perfis: PerfisAlunos) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(PERFIS_FILE, JSON.stringify(perfis, null, 2));
}
// Ajustes da página de cada aluno (guia Ajustes no botão +): foto de
// capa (enviada, capa padrão MAGO ou capa original da página) e cor
// principal da página. Quem não mudar nada continua no padrão atual.
const TEMAS_PAGINA = [
  "padrao", "preto-dourado", "azul", "verde", "rosa", "roxo",
  "vermelho", "laranja", "azul-marinho", "turquesa", "vinho",
] as const;
type TemaPagina = (typeof TEMAS_PAGINA)[number];
type AjustesPagina = {
  tema: TemaPagina;
  capa: "propria" | "padrao" | "foto";
  atualizadoEm?: string;
};
type AjustesTodos = Record<string, AjustesPagina>;
function loadAjustes(): AjustesTodos {
  try {
    if (existsSync(AJUSTES_FILE)) return JSON.parse(readFileSync(AJUSTES_FILE, "utf8")) as AjustesTodos;
  } catch {}
  return {};
}
function saveAjustes(ajustes: AjustesTodos) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(AJUSTES_FILE, JSON.stringify(ajustes, null, 2));
}
function ajustesDoAluno(usuario: string): AjustesPagina {
  const salvo = loadAjustes()[usuario];
  return {
    tema: salvo?.tema === "azul" ? "padrao" : TEMAS_PAGINA.includes(salvo?.tema as TemaPagina) ? (salvo.tema as TemaPagina) : (null as unknown as TemaPagina),
    capa: salvo?.capa === "padrao" || salvo?.capa === "foto" ? salvo.capa : "propria",
    atualizadoEm: salvo?.atualizadoEm,
  };
}
function arquivoCapaFoto(usuario: string): string | null {
  for (const ext of [".jpg", ".png", ".webp"]) {
    const file = join(CAPAS_DIR, usuario + ext);
    if (existsSync(file)) return file;
  }
  return null;
}
// Gestão do personal (adaptado do painel da Joice): agenda, avaliação,
// evolução, financeiro/cobrança, bloqueios, lançamentos, mensagens,
// ajustes e aparelhos conectados. Só o Felipe acessa, pelo painel.
type ItemGestao = Record<string, string | number | boolean | null> & { id: string };
type GestaoAluno = {
  agenda: ItemGestao[];
  avaliacoes: ItemGestao[];
  evolucoes: ItemGestao[];
  financeiro: ItemGestao[];
  plano: Record<string, string>;
};
type Gestao = {
  alunos: Record<string, GestaoAluno>;
  bloqueios: ItemGestao[];
  lancamentos: ItemGestao[];
  ajustes: Record<string, string>;
  aparelhos: ItemGestao[];
};
const AJUSTES_PADRAO: Record<string, string> = {
  nomeProfissional: "Felipe Cruz",
  whatsapp: "22 98838-8160",
  pix: "",
  mensalidadePadrao: "",
  msgCobranca:
    "Olá, {nome}! Passando para lembrar da sua mensalidade do TEAM MAGO no valor de {valor}, com vencimento em {vencimento}. {pix} Qualquer dúvida, me chama aqui.",
  msgAniversario:
    "Parabéns, {nome}! Feliz aniversário! Que seu novo ano venha com muita saúde, força e evolução. Conta comigo no TEAM MAGO!",
  msgLembrete: "Olá, {nome}! Lembrete do seu treino: {data} às {hora}. Te espero!",
};
function gestaoVazia(): Gestao {
  return { alunos: {}, bloqueios: [], lancamentos: [], ajustes: { ...AJUSTES_PADRAO }, aparelhos: [] };
}
function loadGestao(): Gestao {
  try {
    if (existsSync(GESTAO_FILE)) {
      const bruto = JSON.parse(readFileSync(GESTAO_FILE, "utf8")) as Partial<Gestao>;
      const g = gestaoVazia();
      if (bruto.alunos && typeof bruto.alunos === "object") g.alunos = bruto.alunos;
      if (Array.isArray(bruto.bloqueios)) g.bloqueios = bruto.bloqueios;
      if (Array.isArray(bruto.lancamentos)) g.lancamentos = bruto.lancamentos;
      if (Array.isArray(bruto.aparelhos)) g.aparelhos = bruto.aparelhos;
      if (bruto.ajustes && typeof bruto.ajustes === "object")
        g.ajustes = { ...AJUSTES_PADRAO, ...bruto.ajustes };
      return g;
    }
  } catch {}
  return gestaoVazia();
}
function saveGestao(g: Gestao) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(GESTAO_FILE, JSON.stringify(g, null, 2));
}
function gestaoDoAluno(g: Gestao, usuario: string): GestaoAluno {
  if (!g.alunos[usuario])
    g.alunos[usuario] = { agenda: [], avaliacoes: [], evolucoes: [], financeiro: [], plano: {} };
  const a = g.alunos[usuario];
  for (const chave of ["agenda", "avaliacoes", "evolucoes", "financeiro"] as const)
    if (!Array.isArray(a[chave])) a[chave] = [];
  if (!a.plano || typeof a.plano !== "object") a.plano = {};
  return a;
}
function limparItemGestao(bruto: unknown): ItemGestao | null {
  if (!bruto || typeof bruto !== "object") return null;
  const item: ItemGestao = { id: "" };
  for (const [chave, valor] of Object.entries(bruto as Record<string, unknown>)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(chave)) continue;
    if (typeof valor === "string") item[chave] = valor.trim().slice(0, 2000);
    else if (typeof valor === "number" && Number.isFinite(valor)) item[chave] = valor;
    else if (typeof valor === "boolean" || valor === null) item[chave] = valor;
  }
  item.id = String(item.id || randomBytes(8).toString("hex")).slice(0, 80);
  return item;
}
function nomeAparelho(req: Request): string {
  const ua = req.headers.get("user-agent") ?? "";
  const aparelho = /iPhone/i.test(ua)
    ? "iPhone"
    : /iPad/i.test(ua)
      ? "iPad"
      : /Android/i.test(ua)
        ? "Android"
        : /Macintosh/i.test(ua)
          ? "Mac"
          : /Windows/i.test(ua)
            ? "Computador Windows"
            : "Computador";
  const navegador = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua)
          ? "Safari"
          : "Navegador";
  return `${aparelho} · ${navegador}`;
}
function registrarAparelho(req: Request, usuario: string) {
  try {
    const g = loadGestao();
    const nome = nomeAparelho(req);
    const agora = new Date().toISOString();
    const existente = g.aparelhos.find((a) => a.usuario === usuario && a.aparelho === nome);
    if (existente) existente.ultimoAcesso = agora;
    else
      g.aparelhos.push({
        id: randomBytes(8).toString("hex"),
        usuario,
        aparelho: nome,
        primeiroAcesso: agora,
        ultimoAcesso: agora,
      });
    saveGestao(g);
  } catch {}
}

type Observacao = { texto: string; criadoEm: string; treino?: string; enviada?: boolean };
type Observacoes = Record<string, Observacao[]>;
function loadObservacoes(): Observacoes {
  try {
    if (existsSync(OBS_FILE)) return JSON.parse(readFileSync(OBS_FILE, "utf8")) as Observacoes;
  } catch {}
  return {};
}
function saveObservacoes(obs: Observacoes) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(OBS_FILE, JSON.stringify(obs, null, 2));
}
type SerieMarcada = { exercicio: string; serie: string };
type RegistroTreino = {
  id: string;
  treino: string;
  inicio: string;
  fim?: string;
  duracaoSegundos?: number;
  seriesMarcadas: SerieMarcada[];
  observacao?: string;
  status: "em_andamento" | "finalizado";
};
type RegistrosTreino = Record<string, RegistroTreino[]>;
function loadTreinos(): RegistrosTreino {
  try {
    if (existsSync(TREINOS_FILE)) return JSON.parse(readFileSync(TREINOS_FILE, "utf8")) as RegistrosTreino;
  } catch {}
  return {};
}
function saveTreinos(registros: RegistrosTreino) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(TREINOS_FILE, JSON.stringify(registros, null, 2));
}
// Peso anotado por exercício: cada atualização vira um registro novo no
// histórico (nunca apaga nem sobrescreve o anterior). O peso atual de um
// exercício é o registro mais recente dele naquele treino.
type RegistroPeso = {
  id: string;
  treino: string;
  exercicio: string;
  peso: string;
  criadoEm: string;
};
type RegistrosPeso = Record<string, RegistroPeso[]>;
function loadPesos(): RegistrosPeso {
  try {
    if (existsSync(PESOS_FILE)) return JSON.parse(readFileSync(PESOS_FILE, "utf8")) as RegistrosPeso;
  } catch {}
  return {};
}
function savePesos(registros: RegistrosPeso) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(PESOS_FILE, JSON.stringify(registros, null, 2));
}
// Minha Alimentação e Meus Suplementos: cartões por item, editáveis
// pelo aluno e pelo Felipe no painel. Cada salvamento vira uma versão
// nova no histórico (nunca apaga a anterior); vale a mais recente.
// Versões antigas, salvas como texto livre, são convertidas em cartões
// linha a linha na leitura, sem apagar o texto original do histórico.
type TipoAlim = "alimentacao" | "suplementos";
type ItemAlim = {
  id: string;
  horario?: string;
  descricao?: string;
  nome?: string;
  dose?: string;
  quando?: string;
};
type RegistroAlim = {
  id: string;
  tipo: TipoAlim;
  texto: string;
  itens?: ItemAlim[];
  autor: "aluno" | "felipe";
  criadoEm: string;
};
type RegistrosAlim = Record<string, RegistroAlim[]>;
function loadAlim(): RegistrosAlim {
  try {
    if (existsSync(ALIM_FILE)) return JSON.parse(readFileSync(ALIM_FILE, "utf8")) as RegistrosAlim;
  } catch {}
  return {};
}
function saveAlim(registros: RegistrosAlim) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(ALIM_FILE, JSON.stringify(registros, null, 2));
}
function limparCampoAlim(valor: unknown, limite: number): string {
  return String(valor ?? "").trim().replace(/\s+/g, " ").slice(0, limite);
}
function converterTextoAlim(tipo: TipoAlim, texto: string): ItemAlim[] {
  return String(texto ?? "")
    .split(/\r?\n/)
    .map((linha) => linha.trim().replace(/^[-•*]\s*/, "").replace(/^\d+[.)]\s*/, ""))
    .filter(Boolean)
    .slice(0, 100)
    .map((linha, indice) => {
      const id = `convertido-${indice + 1}`;
      if (tipo === "alimentacao") {
        const hora = linha.match(/^(\d{1,2}(?::\d{2}|h\d{0,2})?)\s*(?:[-–—]\s*)?(.+)$/i);
        if (hora && /\d/.test(hora[1]) && hora[2].trim())
          return { id, horario: hora[1].trim(), descricao: hora[2].trim().slice(0, 1000) };
        const rotulo = linha.match(/^([^:]{2,60}):\s*(.+)$/);
        if (rotulo) return { id, horario: rotulo[1].trim(), descricao: rotulo[2].trim().slice(0, 1000) };
        return { id, horario: "", descricao: linha.slice(0, 1000) };
      }
      const rotulo = linha.match(/^([^:]{2,80}):\s*(.+)$/);
      if (rotulo) {
        const partes = rotulo[2].split(/\s*[,;]\s*/).filter(Boolean);
        const primeira = partes[0] ?? "";
        const pareceDose = /\d/.test(primeira) || /dose|c[áa]psula|comprimido/i.test(primeira);
        return {
          id,
          nome: rotulo[1].trim(),
          dose: pareceDose ? primeira.slice(0, 120) : "",
          quando: (pareceDose ? partes.slice(1) : partes).join(", ").slice(0, 240),
        };
      }
      const doseMatch = linha.match(/(\d+(?:[.,]\d+)?\s*(?:ml|mg|mcg|g|ui|doses?|c[áa]psulas?|comprimidos?))\b/i);
      const dose = doseMatch ? doseMatch[1].trim() : "";
      const semDose = doseMatch ? (linha.slice(0, doseMatch.index) + " " + linha.slice((doseMatch.index ?? 0) + doseMatch[0].length)).replace(/\s+/g, " ").trim() : linha;
      const dias = semDose.match(/^(.+?)\s+((?:seg|ter|qua|qui|sex|s[áa]b|dom|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|todo dia|diariamente|de manh[ãa]|[àa] noite|antes|depois)\b.*)$/i);
      return {
        id,
        nome: (dias ? dias[1] : semDose).trim().slice(0, 160),
        dose: dose.slice(0, 120),
        quando: dias ? dias[2].trim().slice(0, 240) : "",
      };
    })
    .filter((item) => tipo === "alimentacao" ? Boolean(item.descricao) : Boolean(item.nome));
}
function normalizarItensAlim(tipo: TipoAlim, entrada: unknown): ItemAlim[] | null {
  if (!Array.isArray(entrada) || entrada.length > 100) return null;
  const itens: ItemAlim[] = [];
  for (const bruto of entrada) {
    if (!bruto || typeof bruto !== "object") return null;
    const item = bruto as Record<string, unknown>;
    const id = limparCampoAlim(item.id, 80) || randomBytes(8).toString("hex");
    if (tipo === "alimentacao") {
      const descricao = String(item.descricao ?? "").trim().slice(0, 1000);
      if (!descricao) return null;
      itens.push({ id, horario: limparCampoAlim(item.horario, 80), descricao });
    } else {
      const nome = limparCampoAlim(item.nome, 160);
      if (!nome) return null;
      itens.push({ id, nome, dose: limparCampoAlim(item.dose, 120), quando: limparCampoAlim(item.quando, 240) });
    }
  }
  return itens;
}
function textoDosItensAlim(tipo: TipoAlim, itens: ItemAlim[]): string {
  return itens.map((item) => tipo === "alimentacao"
    ? `${item.horario ? item.horario + ": " : ""}${item.descricao ?? ""}`
    : `${item.nome ?? ""}${item.dose ? ": " + item.dose : ""}${item.quando ? (item.dose ? ", " : ": ") + item.quando : ""}`
  ).join("\n").slice(0, 8000);
}
function registrosAlimPublicos(usuario: string): RegistroAlim[] {
  return (loadAlim()[usuario] ?? []).slice().reverse().map((registro) => ({
    ...registro,
    itens: Array.isArray(registro.itens)
      ? (normalizarItensAlim(registro.tipo, registro.itens) ?? [])
      : converterTextoAlim(registro.tipo, registro.texto),
  }));
}
function salvarAlim(usuario: string, tipo: TipoAlim, texto: string, autor: "aluno" | "felipe", itensEntrada?: ItemAlim[]): RegistroAlim {
  const todos = loadAlim();
  const itens = itensEntrada ?? converterTextoAlim(tipo, texto);
  const novo: RegistroAlim = {
    id: randomBytes(12).toString("hex"),
    tipo,
    texto: itensEntrada ? textoDosItensAlim(tipo, itens) : texto,
    itens,
    autor,
    criadoEm: new Date().toISOString(),
  };
  todos[usuario] = [...(todos[usuario] ?? []), novo];
  saveAlim(todos);
  return novo;
}
// Limpeza única pedida por Felipe em 17/12/2026: apagar o histórico de
// teste do Claudio (treinos, observações, pesos e alimentação/
// suplementos), sem tocar na página, no treino montado, no login, no
// perfil nem nos registros dos outros alunos. O marcador no volume
// garante que a limpeza roda uma única vez: reinícios e publicações
// futuras não apagam registros reais que ele fizer depois.
const LIMPEZA_CLAUDIO_FILE = join(DATA_DIR, "mago-limpeza-claudio-teste-20261217.json");
type LimpezaClaudio = {
  concluidaEm: string;
  treinos: number;
  observacoes: number;
  pesos: number;
  alimentacaoSuplementos: number;
};
function limparHistoricoTesteClaudio(): LimpezaClaudio {
  try {
    if (existsSync(LIMPEZA_CLAUDIO_FILE))
      return JSON.parse(readFileSync(LIMPEZA_CLAUDIO_FILE, "utf8")) as LimpezaClaudio;
  } catch {}
  const usuario = "claudiobergami";
  const treinos = loadTreinos();
  const observacoes = loadObservacoes();
  const pesos = loadPesos();
  const alim = loadAlim();
  const resultado: LimpezaClaudio = {
    concluidaEm: new Date().toISOString(),
    treinos: treinos[usuario]?.length ?? 0,
    observacoes: observacoes[usuario]?.length ?? 0,
    pesos: pesos[usuario]?.length ?? 0,
    alimentacaoSuplementos: alim[usuario]?.length ?? 0,
  };
  delete treinos[usuario];
  delete observacoes[usuario];
  delete pesos[usuario];
  delete alim[usuario];
  saveTreinos(treinos);
  saveObservacoes(observacoes);
  savePesos(pesos);
  saveAlim(alim);
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(LIMPEZA_CLAUDIO_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const LIMPEZA_CLAUDIO = limparHistoricoTesteClaudio();
// Dieta de 1.600 kcal enviada por Felipe para o Claudio em 17/12/2026.
// Entra uma única vez, em cartões por refeição, na guia Minha
// Alimentação dele e, pela mesma fonte de dados, no painel do Felipe.
// O marcador impede que reinícios ou publicações futuras dupliquem a
// dieta ou reponham cartões que ele ou o Felipe apagarem depois.
const DIETA_CLAUDIO_FILE = join(DATA_DIR, "mago-dieta-claudio-1600-20261217.json");
type DietaClaudio = { concluidaEm: string; cartoes: number };
function cadastrarDietaClaudio(): DietaClaudio {
  try {
    if (existsSync(DIETA_CLAUDIO_FILE))
      return JSON.parse(readFileSync(DIETA_CLAUDIO_FILE, "utf8")) as DietaClaudio;
  } catch {}
  const usuario = "claudiobergami";
  const dieta: ItemAlim[] = [
    {
      id: "dieta-claudio-1600-objetivo",
      horario: "🍽️ DIETA – 1.600 KCAL",
      descricao: "Objetivo: redução de gordura, mantendo massa muscular e controlando retenção.",
    },
    {
      id: "dieta-claudio-1600-cafe-da-manha",
      horario: "🍳 CAFÉ DA MANHÃ",
      descricao: "• 3 ovos inteiros\n• 1 pão francês\n• Café sem açúcar à vontade",
    },
    {
      id: "dieta-claudio-1600-lanche-da-manha",
      horario: "🍌 LANCHE DA MANHÃ",
      descricao: "• 1 iogurte proteico/zero (160–170 g)\n• 1 banana",
    },
    {
      id: "dieta-claudio-1600-almoco",
      horario: "🍗 ALMOÇO",
      descricao: "• 150 g de peito de frango grelhado\n• 100 g de arroz branco cozido\n• 80 g de feijão\n• Salada e legumes à vontade",
    },
    {
      id: "dieta-claudio-1600-lanche-da-tarde",
      horario: "🥤 LANCHE DA TARDE",
      descricao: "• 30 g de whey protein\n• 1 banana ou 1 maçã",
    },
    {
      id: "dieta-claudio-1600-jantar",
      horario: "🥩 JANTAR",
      descricao: "• 150 g de patinho moído OU peito de frango\n• 80 g de arroz branco cozido\n• Salada e legumes à vontade",
    },
    {
      id: "dieta-claudio-1600-ceia",
      horario: "🥛 CEIA",
      descricao: "• 1 iogurte grego zero ou iogurte proteico",
    },
    {
      id: "dieta-claudio-1600-hidratacao",
      horario: "💧 HIDRATAÇÃO",
      descricao: "• Manter boa ingestão de água durante o dia.\n• Evitar refrigerantes, bebidas alcoólicas e excesso de alimentos ultraprocessados.",
    },
    {
      id: "dieta-claudio-1600-observacoes",
      horario: "📌 OBSERVAÇÕES",
      descricao: "• As carnes devem ser preparadas grelhadas, assadas ou na air fryer.\n• Evitar frituras e excesso de óleo no preparo.\n• Pode preparar as marmitas antecipadamente e levar para o trabalho.\n• Temperos naturais estão liberados.\n• Manter o consumo de sal relativamente constante, sem exageros.\n• Caso tenha muita fome, aumentar o volume de salada e legumes nas refeições.",
    },
  ];
  const registros = registrosAlimPublicos(usuario);
  const atual = registros.find((registro) => registro.tipo === "alimentacao");
  const idsDieta = new Set(dieta.map((item) => item.id));
  const outros = (atual?.itens ?? []).filter((item) => !idsDieta.has(item.id));
  salvarAlim(usuario, "alimentacao", "", "felipe", [...dieta, ...outros]);
  const resultado: DietaClaudio = { concluidaEm: new Date().toISOString(), cartoes: dieta.length };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(DIETA_CLAUDIO_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const DIETA_CLAUDIO = cadastrarDietaClaudio();
// Cardápio atualizado enviado por Felipe para o Douglas Freitas em
// 22/12/2026, com os macros calculados por ele. Entra uma única vez, em
// cartões por refeição, na guia Minha Alimentação dele e, pela mesma
// fonte de dados, no painel do Felipe. O marcador impede que reinícios
// ou publicações futuras dupliquem o cardápio ou reponham cartões que
// ele ou o Felipe apagarem depois. Cartões diferentes que já existirem
// são preservados depois dos novos.
const DIETA_DOUGLAS_FILE = join(DATA_DIR, "mago-dieta-douglas-20261222.json");
type DietaDouglas = { concluidaEm: string; cartoes: number };
function cadastrarDietaDouglas(): DietaDouglas {
  try {
    if (existsSync(DIETA_DOUGLAS_FILE))
      return JSON.parse(readFileSync(DIETA_DOUGLAS_FILE, "utf8")) as DietaDouglas;
  } catch {}
  const usuario = "douglasfreitas";
  const dieta: ItemAlim[] = [
    {
      id: "dieta-douglas-20261222-macros",
      horario: "🍽️ CARDÁPIO ATUALIZADO – 22/12",
      descricao: "Calorias: 4.137 kcal\nProteína: 243 g\nCarboidrato: 537 g\nGordura: 111 g",
    },
    {
      id: "dieta-douglas-20261222-cafe-da-manha",
      horario: "🍳 CAFÉ DA MANHÃ",
      descricao: "• 2 fatias de pão de forma\n• 3 ovos\n• 2 claras\n• 150 g de mamão\n• 30 g de aveia\n• 30 g de pasta de amendoim",
    },
    {
      id: "dieta-douglas-20261222-colacao",
      horario: "🍌 COLAÇÃO",
      descricao: "• 2 claras de ovo\n• 120 g de banana\n• 30 g de aveia\n• 10 g de pasta de amendoim",
    },
    {
      id: "dieta-douglas-20261222-almoco",
      horario: "🍗 ALMOÇO",
      descricao: "• 350 g de arroz\n• 70 g de feijão\n• 200 g de frango ou carne\n• 10 g de azeite\n• Verdura",
    },
    {
      id: "dieta-douglas-20261222-cafe",
      horario: "☕ CAFÉ – BOLINHO",
      descricao: "• 2 ovos\n• 15 g de aveia\n• 5 g de Nescau\n• 25 g de pasta de amendoim\n• 120 g de banana",
    },
    {
      id: "dieta-douglas-20261222-pre-treino",
      horario: "⚡ PRÉ-TREINO",
      descricao: "• 2 bisnagas\n• 20 g de doce de leite",
    },
    {
      id: "dieta-douglas-20261222-jantar",
      horario: "🥩 JANTA",
      descricao: "• 350 g de arroz\n• 200 g de frango ou carne\n• 10 g de azeite\n• Verduras",
    },
    {
      id: "dieta-douglas-20261222-ceia",
      horario: "🍯 CEIA",
      descricao: "• 2 bananas (200 g)\n• 50 g de aveia\n• 30 g de mel",
    },
  ];
  const registros = registrosAlimPublicos(usuario);
  const atual = registros.find((registro) => registro.tipo === "alimentacao");
  const idsDieta = new Set(dieta.map((item) => item.id));
  const outros = (atual?.itens ?? []).filter((item) => !idsDieta.has(item.id));
  salvarAlim(usuario, "alimentacao", "", "felipe", [...dieta, ...outros]);
  const resultado: DietaDouglas = { concluidaEm: new Date().toISOString(), cartoes: dieta.length };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(DIETA_DOUGLAS_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const DIETA_DOUGLAS = cadastrarDietaDouglas();
// Cadastro da Talita Ramos no painel (dados da tela do MFIT enviada por
// Felipe em 18/12/2026): perfil, plano semestral e financeiro pago até
// 13/04/2027. Entra uma única vez; o marcador impede duplicar ou
// sobrescrever ajustes que Felipe fizer depois no painel.
const CADASTRO_TALITA_FILE = join(DATA_DIR, "mago-cadastro-talita-20261218.json");
function cadastrarTalita(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_TALITA_FILE))
      return JSON.parse(readFileSync(CADASTRO_TALITA_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "talitaramos";
  const perfis = loadPerfis();
  if (!perfis[usuario]) {
    perfis[usuario] = {
      whatsapp: "5522997919591",
      nascimento: "1996-11-14",
      email: "talittarh@outlook.com",
      idade: "30 anos",
      altura: "",
      peso: "",
      observacoes:
        "Objetivo: hipertrofia e redução de gordura. Contrato semestral de 13/10/2026, acesso até 13/04/2027. Mês 3 liberado em 18/12/2026; meses 4 a 6 bloqueados, liberar um por mês.",
      atualizadoEm: new Date().toISOString(),
    };
    savePerfis(perfis);
  }
  const g = loadGestao();
  const aluno = gestaoDoAluno(g, usuario);
  if (!aluno.plano.inicio) {
    aluno.plano = {
      valor: aluno.plano.valor ?? "",
      vencimentoDia: "13",
      forma: aluno.plano.forma ?? "",
      inicio: "2026-10-13",
      observacoes: "Contrato semestral: 13/10/2026 a 13/04/2027. Acesso válido até 13/04/2027.",
    };
  }
  if (!aluno.financeiro.some((i) => i.id === "contrato-semestral-talita")) {
    aluno.financeiro.push({
      id: "contrato-semestral-talita",
      competencia: "Contrato semestral (13/10/2026 a 13/04/2027)",
      valor: "",
      vencimento: "2027-04-13",
      status: "pago",
      forma: "",
      pagoEm: "2026-10-13",
      atualizadoEm: new Date().toISOString(),
    });
  }
  saveGestao(g);
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_TALITA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_TALITA = cadastrarTalita();
// Cadastro do Douglas Freitas no painel (dados da tela do MFIT enviada
// por Felipe em 18/12/2026): marido da Talita, plano semestral igual ao
// dela, pago tudo junto, acesso até 13/04/2027. Entra uma única vez; o
// marcador impede duplicar ou sobrescrever ajustes feitos no painel.
const CADASTRO_DOUGLAS_FILE = join(DATA_DIR, "mago-cadastro-douglas-20261218.json");
function cadastrarDouglas(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_DOUGLAS_FILE))
      return JSON.parse(readFileSync(CADASTRO_DOUGLAS_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "douglasfreitas";
  const perfis = loadPerfis();
  if (!perfis[usuario]) {
    perfis[usuario] = {
      whatsapp: "5522999469474",
      nascimento: "1995-06-07",
      email: "douglas.r1_@hotmail.com",
      idade: "31 anos",
      altura: "",
      peso: "",
      observacoes:
        "Objetivo: redução de gordura e hipertrofia. Marido da Talita Ramos. Contrato semestral de 13/10/2026, pago tudo junto com o dela, acesso até 13/04/2027. Mês 3 liberado em 18/12/2026; meses 4 a 6 bloqueados, liberar um por mês. Treino adaptado para ombro e joelho; cardio em jejum + HYROX só para marcar.",
      atualizadoEm: new Date().toISOString(),
    };
    savePerfis(perfis);
  }
  const g = loadGestao();
  const aluno = gestaoDoAluno(g, usuario);
  if (!aluno.plano.inicio) {
    aluno.plano = {
      valor: aluno.plano.valor ?? "",
      vencimentoDia: "13",
      forma: aluno.plano.forma ?? "",
      inicio: "2026-10-13",
      observacoes: "Contrato semestral: 13/10/2026 a 13/04/2027, pago tudo junto com o da Talita. Acesso válido até 13/04/2027.",
    };
  }
  if (!aluno.financeiro.some((i) => i.id === "contrato-semestral-douglas")) {
    aluno.financeiro.push({
      id: "contrato-semestral-douglas",
      competencia: "Contrato semestral (13/10/2026 a 13/04/2027)",
      valor: "",
      vencimento: "2027-04-13",
      status: "pago",
      forma: "",
      pagoEm: "2026-10-13",
      atualizadoEm: new Date().toISOString(),
    });
  }
  saveGestao(g);
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_DOUGLAS_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_DOUGLAS = cadastrarDouglas();
// Cadastro da Ana Cecília Santana Beltrão Lima no painel (dados da tela
// do MFIT enviada por Felipe em 18/12/2026) e importação da frequência
// dela no MFIT de fevereiro a dezembro de 2026, para ela não perder os
// dados do ano. Plano e vencimento não informados: Financeiro a definir,
// sem bloqueio. Entra uma única vez; o marcador impede duplicar. Os dias
// importados entram como treinos finalizados identificados como MFIT e
// nunca duplicam um dia que já tenha registro.
const FREQUENCIA_ANA_2026: Record<string, number[]> = {
  "2026-02": [11, 12, 19, 20, 21, 22, 23, 24, 25, 26, 27],
  "2026-03": [2, 3, 5, 6, 7, 9, 10, 11, 12, 13, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 28, 30, 31],
  "2026-04": [1, 2, 3, 4, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 20, 22, 23, 24, 26, 27, 28],
  "2026-05": [2, 4, 5, 6, 8, 9, 11, 12, 13, 15, 16, 18, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 30],
  "2026-06": [1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19, 22, 23, 24, 25, 26, 29],
  "2026-07": [1, 2, 6, 7, 8, 9, 10, 13, 14, 15, 16, 18, 20, 22, 23, 24, 27, 28, 29, 30, 31],
  "2026-08": [3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 17, 18, 20, 21, 22, 24, 25, 26, 28, 31],
  "2026-09": [1, 2, 4, 8, 9, 11, 14, 18, 21, 22, 24, 25, 28, 30],
  "2026-10": [1, 2, 5, 6, 7, 8, 9, 11, 13, 14, 15, 16, 19, 26, 27, 28, 29, 30, 31],
  "2026-11": [3, 4, 5, 6, 9, 10, 11, 16, 17, 20, 23, 24, 25, 26, 27, 28, 30],
  "2026-12": [1, 2, 3, 4, 5, 7, 8, 9, 11, 14, 15, 16, 17, 18],
};
const CADASTRO_ANA_CECILIA_FILE = join(DATA_DIR, "mago-cadastro-ana-cecilia-20261218.json");
function cadastrarAnaCecilia(): { concluidaEm: string; diasImportados: number } {
  try {
    if (existsSync(CADASTRO_ANA_CECILIA_FILE))
      return JSON.parse(readFileSync(CADASTRO_ANA_CECILIA_FILE, "utf8")) as {
        concluidaEm: string;
        diasImportados: number;
      };
  } catch {}
  const usuario = "anacecilia";
  // WhatsApp de todo aluno que veio no print do MFIT fica registrado no
  // painel para Felipe só clicar (regra dele em 18/12/2026): confere e
  // completa o da Ana Cecília, da Talita e do Douglas.
  const whatsappDosPrints: Record<string, string> = {
    anacecilia: "5522999898545",
    talitaramos: "5522997919591",
    douglasfreitas: "5522999469474",
  };
  const perfis = loadPerfis();
  for (const [aluno, whatsapp] of Object.entries(whatsappDosPrints)) {
    if (!perfis[aluno]) perfis[aluno] = {};
    if (perfis[aluno].whatsapp !== whatsapp) {
      perfis[aluno].whatsapp = whatsapp;
      perfis[aluno].atualizadoEm = new Date().toISOString();
    }
  }
  if (!perfis[usuario].nascimento) {
    perfis[usuario] = {
      ...perfis[usuario],
      whatsapp: whatsappDosPrints[usuario],
      nascimento: "1997-08-20",
      email: "annacecilia09@hotmail.com",
      idade: "29 anos",
      altura: perfis[usuario].altura ?? "",
      peso: perfis[usuario].peso ?? "",
      observacoes:
        "Objetivo: redução de gordura e hipertrofia. Nível avançado. Rotina PROJETO MAGO 2 liberada em 18/12/2026. Plano e vencimento a definir com Felipe. Frequência do MFIT de fevereiro a dezembro de 2026 importada (204 dias).",
      atualizadoEm: new Date().toISOString(),
    };
  }
  savePerfis(perfis);
  // Frequência importada: um registro finalizado por dia treinado, ao
  // meio-dia de Brasília, sem duplicar dia que já tenha registro.
  const todos = loadTreinos();
  const existentes = todos[usuario] ?? [];
  const diaKey = (iso: string) =>
    new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const diasExistentes = new Set(existentes.map((r) => diaKey(r.inicio)));
  const importados: RegistroTreino[] = [];
  for (const [mes, dias] of Object.entries(FREQUENCIA_ANA_2026)) {
    for (const dia of dias) {
      const data = `${mes}-${String(dia).padStart(2, "0")}`;
      if (diasExistentes.has(data)) continue;
      const inicio = `${data}T15:00:00.000Z`;
      importados.push({
        id: `mfit-ana-${data}`,
        treino: "MFIT",
        inicio,
        fim: inicio,
        duracaoSegundos: 0,
        seriesMarcadas: [],
        observacao: "Dia treinado importado da frequência do MFIT.",
        status: "finalizado",
      });
      diasExistentes.add(data);
    }
  }
  todos[usuario] = [...importados, ...existentes].sort((a, b) =>
    a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0,
  );
  saveTreinos(todos);
  const resultado = { concluidaEm: new Date().toISOString(), diasImportados: importados.length };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_ANA_CECILIA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_ANA_CECILIA = cadastrarAnaCecilia();

// Frequência da Thamyres S Motta no MFIT em 2026, transcrita dos prints
// enviados por Felipe em 18/12/2026 e conferida pelos totais de cada
// mês: janeiro 15, fevereiro 18, março 18, abril 18, maio 20, junho 15,
// julho 17, agosto 17, setembro 7, outubro 17, novembro 12 e dezembro
// 11 até o dia 18. Total: 185 dias.
const FREQUENCIA_THAMYRES_MOTTA_2026: Record<string, number[]> = {
  "2026-01": [2, 3, 5, 6, 7, 8, 12, 14, 15, 17, 20, 22, 23, 27, 28],
  "2026-02": [3, 4, 5, 6, 7, 9, 10, 11, 12, 16, 17, 19, 20, 23, 24, 25, 26, 27],
  "2026-03": [2, 3, 4, 5, 6, 9, 10, 11, 12, 13, 16, 17, 19, 24, 27, 28, 30, 31],
  "2026-04": [1, 2, 4, 6, 8, 9, 13, 14, 15, 16, 17, 20, 21, 22, 25, 27, 28, 30],
  "2026-05": [2, 4, 5, 6, 7, 8, 11, 12, 14, 15, 18, 19, 21, 22, 23, 26, 27, 28, 29, 31],
  "2026-06": [4, 5, 8, 9, 10, 11, 16, 17, 18, 19, 22, 23, 24, 26, 29],
  "2026-07": [1, 2, 3, 6, 8, 9, 10, 13, 15, 16, 20, 21, 23, 24, 27, 28, 29],
  "2026-08": [1, 2, 5, 6, 7, 8, 10, 11, 12, 13, 14, 17, 18, 19, 21, 25, 26],
  "2026-09": [19, 21, 22, 23, 24, 28, 29],
  "2026-10": [1, 2, 7, 8, 9, 12, 14, 15, 16, 22, 23, 24, 26, 27, 28, 29, 31],
  "2026-11": [3, 4, 5, 6, 9, 18, 23, 24, 25, 26, 27, 30],
  "2026-12": [1, 2, 3, 4, 9, 10, 11, 12, 14, 15, 17],
};
const CADASTRO_THAMYRES_MOTTA_FILE = join(DATA_DIR, "mago-cadastro-thamyres-motta-20261218.json");
function cadastrarThamyresMotta(): { concluidaEm: string; diasImportados: number } {
  try {
    if (existsSync(CADASTRO_THAMYRES_MOTTA_FILE))
      return JSON.parse(readFileSync(CADASTRO_THAMYRES_MOTTA_FILE, "utf8")) as {
        concluidaEm: string;
        diasImportados: number;
      };
  } catch {}
  const usuario = "thamyresmotta";
  const perfis = loadPerfis();
  if (!perfis[usuario]) perfis[usuario] = {};
  if (!perfis[usuario].nascimento) {
    perfis[usuario] = {
      ...perfis[usuario],
      whatsapp: perfis[usuario].whatsapp ?? "5522988290256",
      nascimento: "1991-01-09",
      email: "thamyresmottaa@gmail.com",
      idade: "35 anos",
      altura: perfis[usuario].altura ?? "",
      peso: perfis[usuario].peso ?? "",
      observacoes:
        "Objetivo: emagrecimento. Nível intermediário. Cadastro no MFIT em 23/11/2024. Plano de 6 meses montado em 18/12/2026, mês 1 liberado e meses 2 a 6 bloqueados. Nenhum dia passa de 1 hora. Plano e vencimento a definir com Felipe. Frequência do MFIT de janeiro a dezembro de 2026 importada (185 dias). Capa de 3 fotos instalada em 18/12/2026.",
      atualizadoEm: new Date().toISOString(),
    };
  }
  savePerfis(perfis);
  // Senha padrão do aluno MAGO já definida na conta, guardada só como
  // hash, para Felipe enviar a mensagem pronta. Se ela trocar a senha,
  // este cadastro não sobrescreve, porque ele roda uma única vez.
  const users = loadUsers();
  if (!users[usuario]?.senhaHash) {
    users[usuario] = {
      ...users[usuario],
      senhaHash: "38db6eac225b8901f1e11c41b3a93c4e:aebb5696f8be23d64ecea2c199665174727b18a6b420fd606746d71028ae775f8fa8c1d696e11f2f3d3da57860dff391a70566b86af8869b6acdca44baa85593",
      atualizadoEm: new Date().toISOString(),
    };
    saveUsers(users);
  }
  // Frequência importada: um registro finalizado por dia treinado, ao
  // meio-dia de Brasília, sem duração nem séries inventadas e sem
  // duplicar dia que já tenha registro.
  const todos = loadTreinos();
  const existentes = todos[usuario] ?? [];
  const diaKey = (iso: string) =>
    new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const diasExistentes = new Set(existentes.map((r) => diaKey(r.inicio)));
  const importados: RegistroTreino[] = [];
  for (const [mes, dias] of Object.entries(FREQUENCIA_THAMYRES_MOTTA_2026)) {
    for (const dia of dias) {
      const data = `${mes}-${String(dia).padStart(2, "0")}`;
      if (diasExistentes.has(data)) continue;
      const inicio = `${data}T15:00:00.000Z`;
      importados.push({
        id: `mfit-thamyresmotta-${data}`,
        treino: "MFIT",
        inicio,
        fim: inicio,
        duracaoSegundos: 0,
        seriesMarcadas: [],
        observacao: "Dia treinado importado da frequência do MFIT.",
        status: "finalizado",
      });
      diasExistentes.add(data);
    }
  }
  todos[usuario] = [...importados, ...existentes].sort((a, b) =>
    a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0,
  );
  saveTreinos(todos);
  const resultado = { concluidaEm: new Date().toISOString(), diasImportados: importados.length };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_THAMYRES_MOTTA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_THAMYRES_MOTTA = cadastrarThamyresMotta();
// Correção pedida por Felipe em 18/12/2026: Thamyres S Motta nasceu em
// 09/01/1991, então a idade gravada no cadastro e no painel passa de
// 34 para 35 anos. Roda uma única vez, só se ainda estiver 34 anos, sem
// mexer em nascimento, treino, frequência, financeiro, login ou senha.
const CORRECAO_IDADE_THAMYRES_MOTTA_FILE = join(DATA_DIR, "mago-correcao-idade-thamyres-motta-20261218.json");
function corrigirIdadeThamyresMotta(): { concluidaEm: string; idade: string } {
  try {
    if (existsSync(CORRECAO_IDADE_THAMYRES_MOTTA_FILE))
      return JSON.parse(readFileSync(CORRECAO_IDADE_THAMYRES_MOTTA_FILE, "utf8")) as {
        concluidaEm: string;
        idade: string;
      };
  } catch {}
  const perfis = loadPerfis();
  if (perfis["thamyresmotta"]?.idade === "34 anos") {
    perfis["thamyresmotta"] = {
      ...perfis["thamyresmotta"],
      idade: "35 anos",
      atualizadoEm: new Date().toISOString(),
    };
    savePerfis(perfis);
  }
  const resultado = { concluidaEm: new Date().toISOString(), idade: "35 anos" };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CORRECAO_IDADE_THAMYRES_MOTTA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CORRECAO_IDADE_THAMYRES_MOTTA = corrigirIdadeThamyresMotta();
// Cadastro do Eduardo dos Santos Alves, montado em 18/12/2026 a partir
// do PDF do treino atual e do print do MFIT: mesmo volume e repetições,
// alguns exercícios trocados para mudar o estímulo. Roda uma única vez.
const CADASTRO_EDUARDO_ALVES_FILE = join(DATA_DIR, "mago-cadastro-eduardo-alves-20261218.json");
function cadastrarEduardoAlves(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_EDUARDO_ALVES_FILE))
      return JSON.parse(readFileSync(CADASTRO_EDUARDO_ALVES_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "eduardoalves";
  const perfis = loadPerfis();
  if (!perfis[usuario]) perfis[usuario] = {};
  if (!perfis[usuario].nascimento) {
    perfis[usuario] = {
      ...perfis[usuario],
      whatsapp: perfis[usuario].whatsapp ?? "5521964241295",
      nascimento: "1980-07-20",
      email: "edusevla@hotmail.com",
      idade: "46 anos",
      altura: perfis[usuario].altura ?? "",
      peso: perfis[usuario].peso ?? "",
      observacoes:
        "Objetivo: redução de gordura e hipertrofia. Nível intermediário. Rotina Push Pull Legs Upper, 6 dias. Cadastro no MFIT em 29/03/2026. Treino montado em 18/12/2026 mantendo volume e repetições do PDF, com alguns exercícios trocados para mudar o estímulo. Plano e vencimento a definir com Felipe. Capa de 3 fotos instalada em 18/12/2026.",
      atualizadoEm: new Date().toISOString(),
    };
  }
  savePerfis(perfis);
  const users = loadUsers();
  if (!users[usuario]?.senhaHash) {
    users[usuario] = {
      ...users[usuario],
      senhaHash: "e93d8135d96994b24bcb822938765811:dda397ccd557ff73f190898ad1e341808943f9221352b04b1b99eeaa4191d9318e34fe923c1df1e1e28c4c4495aab6cb39dbf64b6013e7718167791858f3f1af",
      atualizadoEm: new Date().toISOString(),
    };
    saveUsers(users);
  }
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_EDUARDO_ALVES_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_EDUARDO_ALVES = cadastrarEduardoAlves();
// Cadastro da Ana Carolina Rangel, montado em 18/12/2026 a partir do
// PDF do último treino e do print do MFIT: objetivo emagrecimento,
// plano de 6 meses com dificuldade subindo mês a mês, mês 1 liberado
// e meses 2 a 6 bloqueados. Roda uma única vez.
const CADASTRO_ANA_RANGEL_FILE = join(DATA_DIR, "mago-cadastro-ana-rangel-20261218.json");
function cadastrarAnaRangel(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_ANA_RANGEL_FILE))
      return JSON.parse(readFileSync(CADASTRO_ANA_RANGEL_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "anarangel";
  const perfis = loadPerfis();
  if (!perfis[usuario]) perfis[usuario] = {};
  if (!perfis[usuario].nascimento) {
    perfis[usuario] = {
      ...perfis[usuario],
      whatsapp: perfis[usuario].whatsapp ?? "5522998687829",
      nascimento: "2001-11-22",
      email: "anacarolinarangelnetto@gmail.com",
      idade: "25 anos",
      altura: perfis[usuario].altura ?? "",
      peso: perfis[usuario].peso ?? "",
      observacoes:
        "Objetivo: emagrecimento. Nível intermediário. Cadastro no MFIT em 15/11/2025. Plano de 6 meses montado em 18/12/2026 a partir do último treino, mês 1 liberado e meses 2 a 6 bloqueados com dificuldade subindo mês a mês. Plano e vencimento a definir com Felipe.",
      atualizadoEm: new Date().toISOString(),
    };
  }
  savePerfis(perfis);
  const users = loadUsers();
  if (!users[usuario]?.senhaHash) {
    users[usuario] = {
      ...users[usuario],
      senhaHash: "2d771a0cbf9ce4d6599fe4336d757906:ec2750cab2467cd9678ce7b1bc5f6cd836599baaecc8debea72a8ac25e00119b378ca7b5477e04fe0e3bed8cf3307c26e03bd74468c17a2046575541ad1528c5",
      atualizadoEm: new Date().toISOString(),
    };
    saveUsers(users);
  }
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_ANA_RANGEL_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_ANA_RANGEL = cadastrarAnaRangel();
// Cadastro do Leonardo Teixeira, montado em 19/12/2026 a pedido de
// Felipe: objetivo redução de gordura e construção de massa magra,
// voltou a treinar há 1 mês, corpo inteiro nos 5 dias, carga alta com
// progressão. WhatsApp informado por Felipe em 19/12/2026. E-mail,
// nascimento e idade ainda não foram enviados: ficam em branco para
// completar depois, sem inventar dado. Roda uma única vez.
const CADASTRO_LEONARDO_TEIXEIRA_FILE = join(DATA_DIR, "mago-cadastro-leonardo-teixeira-20261219.json");
function cadastrarLeonardoTeixeira(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_LEONARDO_TEIXEIRA_FILE))
      return JSON.parse(readFileSync(CADASTRO_LEONARDO_TEIXEIRA_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "leonardoteixeira";
  const perfis = loadPerfis();
  if (!perfis[usuario]) {
    perfis[usuario] = {
      whatsapp: "5522999672267",
      nascimento: "",
      email: "",
      idade: "",
      altura: "",
      peso: "",
      observacoes:
        "Objetivo: redução de gordura e construção de massa magra. Voltou a treinar há 1 mês. Treino montado em 19/12/2026: corpo inteiro nos 5 dias, com ênfase diferente em cada dia, carga alta sempre com progressão. WhatsApp registrado em 19/12/2026. Faltam e-mail, data de nascimento e idade, que Felipe vai enviar depois. Plano e vencimento a definir com Felipe. Capa de 3 fotos instalada em 19/12/2026.",
      atualizadoEm: new Date().toISOString(),
    };
    savePerfis(perfis);
  }
  const users = loadUsers();
  if (!users[usuario]?.senhaHash) {
    users[usuario] = {
      ...users[usuario],
      senhaHash: "2c6a0cc4ab73861aa1ad2b432055fa14:af43d1d6eb63dd2b1fe3da29a17d870c04a592094e3100d05c1a62c8fcdc9854f5281a71e5df3651cd0388034da7de4d6797161a34df11696e01d74ada832f60",
      atualizadoEm: new Date().toISOString(),
    };
    saveUsers(users);
  }
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_LEONARDO_TEIXEIRA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_LEONARDO_TEIXEIRA = cadastrarLeonardoTeixeira();
// WhatsApp do Leonardo Teixeira informado por Felipe em 19/12/2026:
// registra o número no cadastro do painel, clicável como o dos outros
// alunos, e tira o WhatsApp da lista do que falta completar. Continuam
// faltando e-mail, data de nascimento, idade, plano e vencimento, sem
// inventar nenhum dado. Roda uma única vez, sem mexer em treino, capa,
// ênfases, GIFs, login ou senha.
const WHATSAPP_LEONARDO_TEIXEIRA_FILE = join(DATA_DIR, "mago-whatsapp-leonardo-teixeira-20261219.json");
function registrarWhatsappLeonardoTeixeira(): {
  concluidaEm: string;
  whatsappRegistrado: boolean;
  faltam: string[];
} {
  try {
    if (existsSync(WHATSAPP_LEONARDO_TEIXEIRA_FILE))
      return JSON.parse(readFileSync(WHATSAPP_LEONARDO_TEIXEIRA_FILE, "utf8")) as {
        concluidaEm: string;
        whatsappRegistrado: boolean;
        faltam: string[];
      };
  } catch {}
  const usuario = "leonardoteixeira";
  const perfis = loadPerfis();
  const perfilAtual = perfis[usuario] ?? {};
  const observacoesAtuais = perfilAtual.observacoes ?? "";
  const observacoes = observacoesAtuais
    ? observacoesAtuais.replace(
        "Faltam e-mail, WhatsApp, data de nascimento e idade",
        "WhatsApp registrado em 19/12/2026. Faltam e-mail, data de nascimento e idade",
      )
    : "Objetivo: redução de gordura e construção de massa magra. Voltou a treinar há 1 mês. Treino montado em 19/12/2026: corpo inteiro nos 5 dias, com ênfase diferente em cada dia, carga alta sempre com progressão. WhatsApp registrado em 19/12/2026. Faltam e-mail, data de nascimento e idade, que Felipe vai enviar depois. Plano e vencimento a definir com Felipe. Capa de 3 fotos instalada em 19/12/2026.";
  perfis[usuario] = {
    ...perfilAtual,
    whatsapp: "5522999672267",
    observacoes,
    atualizadoEm: new Date().toISOString(),
  };
  savePerfis(perfis);
  const resultado = {
    concluidaEm: new Date().toISOString(),
    whatsappRegistrado: true,
    faltam: ["e-mail", "data de nascimento", "idade", "plano", "vencimento"],
  };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(WHATSAPP_LEONARDO_TEIXEIRA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const WHATSAPP_LEONARDO_TEIXEIRA = registrarWhatsappLeonardoTeixeira();
// Cadastro do Leandro Barriga, montado em 19/12/2026 a pedido de
// Felipe: 45 anos, 120 kg, 1,72 m, já perdeu cerca de 60 kg, objetivo
// emagrecer de forma saudável. Corpo inteiro mesclado nos 5 dias, 6º
// dia opcional leve, alguns drop-sets, carga e progressão e cardio
// sempre pós-treino. E-mail, WhatsApp e nascimento não foram
// informados: ficam em branco, sem inventar dado. Roda uma única vez.
const CADASTRO_LEANDRO_BARRIGA_FILE = join(DATA_DIR, "mago-cadastro-leandro-barriga-20261219.json");
function cadastrarLeandroBarriga(): { concluidaEm: string } {
  try {
    if (existsSync(CADASTRO_LEANDRO_BARRIGA_FILE))
      return JSON.parse(readFileSync(CADASTRO_LEANDRO_BARRIGA_FILE, "utf8")) as { concluidaEm: string };
  } catch {}
  const usuario = "leandrobarriga";
  const perfis = loadPerfis();
  if (!perfis[usuario]) {
    perfis[usuario] = {
      whatsapp: "",
      nascimento: "",
      email: "",
      idade: "45 anos",
      altura: "1,72 m",
      peso: "120 kg",
      observacoes:
        "Objetivo: emagrecer de forma saudável. Já perdeu cerca de 60 kg aproximadamente. Treino montado em 19/12/2026: corpo inteiro mesclado nos 5 dias, com ênfase diferente em cada dia, 6º dia opcional leve, alguns drop-sets em máquina e polia, carga e progressão e cardio sempre pós-treino. Faltam e-mail, WhatsApp e data de nascimento. Plano e vencimento a definir com Felipe. Capa padrão MAGO enquanto Felipe não mandar fotos.",
      atualizadoEm: new Date().toISOString(),
    };
    savePerfis(perfis);
  }
  const users = loadUsers();
  if (!users[usuario]?.senhaHash) {
    users[usuario] = {
      ...users[usuario],
      senhaHash: "482a70eb98a5ef973c5975dab12b1455:640ad3a73cdd73c8e64e4941b6d02fb007ad52303de7b06858105076bfc66b8ea807f2f7ea8890f5bf6f8b0514e851bf8ae258166c6e39f0b666d55ab047bea0",
      atualizadoEm: new Date().toISOString(),
    };
    saveUsers(users);
  }
  const resultado = { concluidaEm: new Date().toISOString() };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(CADASTRO_LEANDRO_BARRIGA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const CADASTRO_LEANDRO_BARRIGA = cadastrarLeandroBarriga();
// WhatsApp do Leandro Barriga informado por Felipe em 19/12/2026:
// registra o número no cadastro do painel, clicável como o dos outros
// alunos, e tira o WhatsApp da lista do que falta completar. Continuam
// faltando e-mail, data de nascimento, plano e vencimento, sem
// inventar nenhum dado. Roda uma única vez, sem mexer em treino, GIFs,
// financeiro, login ou senha.
const WHATSAPP_LEANDRO_BARRIGA_FILE = join(DATA_DIR, "mago-whatsapp-leandro-barriga-20261219.json");
function registrarWhatsappLeandroBarriga(): {
  concluidaEm: string;
  whatsappRegistrado: boolean;
  faltam: string[];
} {
  try {
    if (existsSync(WHATSAPP_LEANDRO_BARRIGA_FILE))
      return JSON.parse(readFileSync(WHATSAPP_LEANDRO_BARRIGA_FILE, "utf8")) as {
        concluidaEm: string;
        whatsappRegistrado: boolean;
        faltam: string[];
      };
  } catch {}
  const usuario = "leandrobarriga";
  const perfis = loadPerfis();
  const perfilAtual = perfis[usuario] ?? {};
  const observacoesAtuais = perfilAtual.observacoes ?? "";
  const observacoes = observacoesAtuais
    ? observacoesAtuais.replace(
        "Faltam e-mail, WhatsApp e data de nascimento.",
        "WhatsApp registrado em 19/12/2026. Faltam e-mail e data de nascimento.",
      )
    : "Objetivo: emagrecer de forma saudável. Já perdeu cerca de 60 kg aproximadamente. Treino montado em 19/12/2026: corpo inteiro mesclado nos 5 dias, com ênfase diferente em cada dia, 6º dia opcional leve, alguns drop-sets em máquina e polia, carga e progressão e cardio sempre pós-treino. WhatsApp registrado em 19/12/2026. Faltam e-mail e data de nascimento. Plano e vencimento a definir com Felipe. Capa padrão MAGO enquanto Felipe não mandar fotos.";
  perfis[usuario] = {
    ...perfilAtual,
    whatsapp: "5522981823207",
    observacoes,
    atualizadoEm: new Date().toISOString(),
  };
  savePerfis(perfis);
  const resultado = {
    concluidaEm: new Date().toISOString(),
    whatsappRegistrado: true,
    faltam: ["e-mail", "data de nascimento", "plano", "vencimento"],
  };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(WHATSAPP_LEANDRO_BARRIGA_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const WHATSAPP_LEANDRO_BARRIGA = registrarWhatsappLeandroBarriga();

// Remoção do acesso do Leonardo Teixeira pedida por Felipe em
// 22/12/2026. Antes de remover, lê e registra o histórico dele no
// servidor (aparelhos de login, treinos, observações, pesos,
// alimentação/suplementos e ajustes), sem apagar página, treino,
// cadastro nem histórico. Depois sobe a versão da sessão para
// invalidar qualquer login já aberto no aparelho dele. O bloqueio
// do login e da página fica na data vencida em ACESSO_VALIDO_ATE.
// Roda uma única vez; o resumo fica no marcador e no /healthz.
const REMOCAO_LEONARDO_FILE = join(DATA_DIR, "mago-remocao-leonardo-teixeira-20261222.json");
type RemocaoLeonardo = {
  concluidaEm: string;
  acessouAlgumaVez: boolean;
  aparelhos: { aparelho: string; primeiroAcesso: string; ultimoAcesso: string }[];
  loginAtualizadoEm: string | null;
  senhaDefinida: boolean;
  treinos: { total: number; finalizados: number; emAndamento: number; primeiroInicio: string | null; ultimoInicio: string | null };
  observacoes: number;
  pesos: number;
  alimentacaoSuplementosDoAluno: number;
  ajustesAtualizadoEm: string | null;
  sessoesRevogadas: boolean;
};
function removerAcessoLeonardoTeixeira(): RemocaoLeonardo {
  try {
    if (existsSync(REMOCAO_LEONARDO_FILE))
      return JSON.parse(readFileSync(REMOCAO_LEONARDO_FILE, "utf8")) as RemocaoLeonardo;
  } catch {}
  const usuario = "leonardoteixeira";
  const aparelhos = loadGestao()
    .aparelhos.filter((a) => a.usuario === usuario)
    .map((a) => ({
      aparelho: String(a.aparelho ?? ""),
      primeiroAcesso: String(a.primeiroAcesso ?? ""),
      ultimoAcesso: String(a.ultimoAcesso ?? ""),
    }));
  const treinos = loadTreinos()[usuario] ?? [];
  const inicios = treinos.map((r) => r.inicio).filter(Boolean).sort();
  const users = loadUsers();
  const resultado: RemocaoLeonardo = {
    concluidaEm: new Date().toISOString(),
    acessouAlgumaVez: aparelhos.length > 0,
    aparelhos,
    loginAtualizadoEm: users[usuario]?.atualizadoEm ?? null,
    senhaDefinida: Boolean(users[usuario]?.senhaHash),
    treinos: {
      total: treinos.length,
      finalizados: treinos.filter((r) => r.status === "finalizado").length,
      emAndamento: treinos.filter((r) => r.status === "em_andamento").length,
      primeiroInicio: inicios[0] ?? null,
      ultimoInicio: inicios[inicios.length - 1] ?? null,
    },
    observacoes: (loadObservacoes()[usuario] ?? []).length,
    pesos: (loadPesos()[usuario] ?? []).length,
    alimentacaoSuplementosDoAluno: (loadAlim()[usuario] ?? []).filter((r) => r.autor === "aluno").length,
    ajustesAtualizadoEm: loadAjustes()[usuario]?.atualizadoEm ?? null,
    sessoesRevogadas: true,
  };
  users[usuario] = { ...users[usuario], sessaoVersao: (users[usuario]?.sessaoVersao ?? 0) + 1 };
  saveUsers(users);
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(REMOCAO_LEONARDO_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const REMOCAO_LEONARDO = removerAcessoLeonardoTeixeira();

// Limpeza única pedida por Felipe em 18/12/2026, às 23:32: zerar os
// dados de teste gerados na conta da Vitória naquela noite, quando ele
// entrou para conferir o layout, iniciou um treino e finalizou. Apaga
// só registros da janela do teste (18/12/2026, das 22h à meia-noite de
// Brasília): treino iniciado/finalizado, observação e pesos desse
// teste. A frequência dela é derivada do histórico de treinos, então
// apagar o registro tira o dia da frequência. Treinos reais de outros
// horários, cadastro, plano, acesso, alimentação, suplementos e
// ajustes ficam intactos. O marcador no volume garante uma única vez.
const LIMPEZA_VITORIA_TESTE_FILE = join(DATA_DIR, "mago-limpeza-vitoria-teste-20261218.json");
type LimpezaVitoriaTeste = {
  concluidaEm: string;
  janela: string;
  treinosApagados: {
    treino: string;
    status: string;
    inicio: string;
    fim?: string;
    duracaoSegundos?: number;
    seriesMarcadas: number;
    tinhaObservacao: boolean;
  }[];
  observacoesApagadas: number;
  pesosApagados: { treino: string; exercicio: string; criadoEm: string }[];
  treinosDeHojeForaDaJanela: number;
  treinosRestantes: number;
};
function limparTesteVitoria(): LimpezaVitoriaTeste {
  try {
    if (existsSync(LIMPEZA_VITORIA_TESTE_FILE))
      return JSON.parse(readFileSync(LIMPEZA_VITORIA_TESTE_FILE, "utf8")) as LimpezaVitoriaTeste;
  } catch {}
  const usuario = "vitoriagomes";
  const janelaInicio = Date.parse("2026-12-19T01:00:00.000Z"); // 18/12 22:00 BRT
  const janelaFim = Date.parse("2026-12-19T03:00:00.000Z"); // 19/12 00:00 BRT
  const diaInicio = Date.parse("2026-12-18T03:00:00.000Z"); // 18/12 00:00 BRT
  const naJanela = (iso?: string) => {
    const t = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(t) && t >= janelaInicio && t < janelaFim;
  };
  const todosTreinos = loadTreinos();
  const registros = todosTreinos[usuario] ?? [];
  const apagados = registros.filter((r) => naJanela(r.inicio) || naJanela(r.fim));
  const restantes = registros.filter((r) => !apagados.includes(r));
  todosTreinos[usuario] = restantes;
  saveTreinos(todosTreinos);
  const todasObs = loadObservacoes();
  const obsRestantes = (todasObs[usuario] ?? []).filter((o) => !naJanela(o.criadoEm));
  const observacoesApagadas = (todasObs[usuario] ?? []).length - obsRestantes.length;
  todasObs[usuario] = obsRestantes;
  saveObservacoes(todasObs);
  const todosPesos = loadPesos();
  const pesosApagados = (todosPesos[usuario] ?? []).filter((p) => naJanela(p.criadoEm));
  todosPesos[usuario] = (todosPesos[usuario] ?? []).filter((p) => !naJanela(p.criadoEm));
  savePesos(todosPesos);
  const resultado: LimpezaVitoriaTeste = {
    concluidaEm: new Date().toISOString(),
    janela: "2026-12-18 22:00-24:00 America/Sao_Paulo",
    treinosApagados: apagados.map((r) => ({
      treino: r.treino,
      status: r.status,
      inicio: r.inicio,
      ...(r.fim ? { fim: r.fim } : {}),
      ...(r.duracaoSegundos !== undefined ? { duracaoSegundos: r.duracaoSegundos } : {}),
      seriesMarcadas: r.seriesMarcadas?.length ?? 0,
      tinhaObservacao: Boolean(r.observacao),
    })),
    observacoesApagadas,
    pesosApagados: pesosApagados.map((p) => ({
      treino: p.treino,
      exercicio: p.exercicio,
      criadoEm: p.criadoEm,
    })),
    treinosDeHojeForaDaJanela: restantes.filter((r) => {
      const t = Date.parse(r.inicio);
      return t >= diaInicio && t < janelaFim;
    }).length,
    treinosRestantes: restantes.length,
  };
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(LIMPEZA_VITORIA_TESTE_FILE, JSON.stringify(resultado, null, 2));
  return resultado;
}
const LIMPEZA_VITORIA_TESTE = limparTesteVitoria();

function sessionSecret(): string {
  if (process.env.MAGO_SESSION_SECRET) return process.env.MAGO_SESSION_SECRET;
  try {
    if (existsSync(SECRET_FILE)) return readFileSync(SECRET_FILE, "utf8").trim();
  } catch {}
  const secret = randomBytes(32).toString("hex");
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
  } catch {}
  return secret;
}
const SECRET = sessionSecret();
// Pagamento da Vitória válido até o fim de 17/01/2027 em Brasília
// (18/01/2027, 02:59:59 UTC). Para renovar sem apagar nada, Felipe pode
// atualizar MAGO_VITORIAGOMES_VALID_UNTIL no serviço com a nova data final.
const ACESSO_VALIDO_ATE: Record<string, number> = {
  vitoriagomes: Date.parse(process.env.MAGO_VITORIAGOMES_VALID_UNTIL ?? "2027-01-18T02:59:59.999Z"),
  // Thamyres: vencimento ainda não definido por Felipe; sem data, não bloqueia.
  ...(process.env.MAGO_THAMYRESBAUMGRATZ_VALID_UNTIL
    ? { thamyresbaumgratz: Date.parse(process.env.MAGO_THAMYRESBAUMGRATZ_VALID_UNTIL) }
    : {}),
  // Claudio: vencimento ainda não definido por Felipe; sem data, não bloqueia.
  ...(process.env.MAGO_CLAUDIOBERGAMI_VALID_UNTIL
    ? { claudiobergami: Date.parse(process.env.MAGO_CLAUDIOBERGAMI_VALID_UNTIL) }
    : {}),
  // Talita: contrato semestral de 13/10/2026, acesso até o fim de
  // 13/04/2027 em Brasília (14/04/2027, 02:59:59 UTC).
  talitaramos: Date.parse(process.env.MAGO_TALITARAMOS_VALID_UNTIL ?? "2027-04-14T02:59:59.999Z"),
  // Douglas: contrato semestral igual ao da Talita, acesso até o fim de
  // 13/04/2027 em Brasília (14/04/2027, 02:59:59 UTC).
  douglasfreitas: Date.parse(process.env.MAGO_DOUGLASFREITAS_VALID_UNTIL ?? "2027-04-14T02:59:59.999Z"),
  // Ana Cecília: plano e vencimento ainda não informados por Felipe;
  // sem data, não bloqueia. Financeiro a definir no painel.
  ...(process.env.MAGO_ANACECILIA_VALID_UNTIL
    ? { anacecilia: Date.parse(process.env.MAGO_ANACECILIA_VALID_UNTIL) }
    : {}),
  // Thamyres S Motta: plano e vencimento ainda não informados por
  // Felipe; sem data, não bloqueia. Financeiro a definir no painel.
  ...(process.env.MAGO_THAMYRESMOTTA_VALID_UNTIL
    ? { thamyresmotta: Date.parse(process.env.MAGO_THAMYRESMOTTA_VALID_UNTIL) }
    : {}),
  // Eduardo dos Santos Alves: plano e vencimento ainda não informados
  // por Felipe; sem data, não bloqueia. Financeiro a definir no painel.
  ...(process.env.MAGO_EDUARDOALVES_VALID_UNTIL
    ? { eduardoalves: Date.parse(process.env.MAGO_EDUARDOALVES_VALID_UNTIL) }
    : {}),
  // Ana Carolina Rangel: plano e vencimento ainda não informados por
  // Felipe; sem data, não bloqueia. Financeiro a definir no painel.
  ...(process.env.MAGO_ANARANGEL_VALID_UNTIL
    ? { anarangel: Date.parse(process.env.MAGO_ANARANGEL_VALID_UNTIL) }
    : {}),
  // Leonardo Teixeira: acesso removido por Felipe em 22/12/2026.
  // Data vencida fixa (fim de 21/12/2026 em Brasília) bloqueia login,
  // página e APIs, sem apagar página, treino, cadastro nem histórico.
  // Para reativar, trocar por uma data futura a pedido de Felipe.
  leonardoteixeira: Date.parse("2026-12-22T02:59:59.999Z"),
  // Leandro Barriga: plano e vencimento ainda não informados por
  // Felipe; sem data, não bloqueia. Financeiro a definir no painel.
  ...(process.env.MAGO_LEANDROBARRIGA_VALID_UNTIL
    ? { leandrobarriga: Date.parse(process.env.MAGO_LEANDROBARRIGA_VALID_UNTIL) }
    : {}),
};
// Códigos de primeiro acesso por aluna, guardados só como hash scrypt.
// A Vitória usa a variável MAGO_SETUP_CODE_HASH; a Thamyres tem o hash
// dela aqui (o código em si só Felipe entrega). Variável de ambiente,
// quando existir, tem prioridade.
const SETUP_CODE_HASH: Record<string, string | undefined> = {
  vitoriagomes: process.env.MAGO_SETUP_CODE_HASH,
  thamyresbaumgratz:
    process.env.MAGO_THAMYRES_SETUP_CODE_HASH ??
    "1d5a368907f45cb2d1689431bc26e717:773e4817cadf240d5cbc4b555feb0281cde342b859bd9436c92cb98f223431d10cb4fa326cc1a11d458173d46f3275053145781764136bcb8e952be239cd88e4",
  claudiobergami:
    process.env.MAGO_CLAUDIO_SETUP_CODE_HASH ??
    "e86ff8a33f38623e188e102c0831f2e8:4282070dfac35f4a7650e58d3c99516199a19004e273b41351958e2ddf0ffebc5369ecc22d94d915b107ed9b34d1a502a7bcc027283f7588aaddc372b7b72d37",
  talitaramos:
    process.env.MAGO_TALITA_SETUP_CODE_HASH ??
    "674f191a94bd882e4b59a8fc3563cdb2:cf060905f427ae7b716089f5cd4b464a5afb4e61944c22e55ea6440ff5bc59905ad5a83f688e4e593e86ccd748d04feef879a573488dc93c2888172db5349af3",
  douglasfreitas:
    process.env.MAGO_DOUGLAS_SETUP_CODE_HASH ??
    "21dc29fe7f7c52d1cb6ee729507a5ff2:26239a897f64980dcd2c1e82e5de9736ad6bd8be5b96c355825e75f5a901d94f68544f00fa9d9f2ffcb8eb96799f13124cf584fd851633681c8d14a43abcf444",
  anacecilia:
    process.env.MAGO_ANACECILIA_SETUP_CODE_HASH ??
    "cf772b90381a15bd599bc54686af79b0:c019bc45cbe42e9f6646cce98b50d52afb6473e9340961fcc48386e12940350bea2c8a7b3d209de90de8a9c630660f89860e3c3f196a55ced37befee308c3211",
  thamyresmotta:
    process.env.MAGO_THAMYRESMOTTA_SETUP_CODE_HASH ??
    "38db6eac225b8901f1e11c41b3a93c4e:aebb5696f8be23d64ecea2c199665174727b18a6b420fd606746d71028ae775f8fa8c1d696e11f2f3d3da57860dff391a70566b86af8869b6acdca44baa85593",
  eduardoalves:
    process.env.MAGO_EDUARDOALVES_SETUP_CODE_HASH ??
    "e93d8135d96994b24bcb822938765811:dda397ccd557ff73f190898ad1e341808943f9221352b04b1b99eeaa4191d9318e34fe923c1df1e1e28c4c4495aab6cb39dbf64b6013e7718167791858f3f1af",
  anarangel:
    process.env.MAGO_ANARANGEL_SETUP_CODE_HASH ??
    "2d771a0cbf9ce4d6599fe4336d757906:ec2750cab2467cd9678ce7b1bc5f6cd836599baaecc8debea72a8ac25e00119b378ca7b5477e04fe0e3bed8cf3307c26e03bd74468c17a2046575541ad1528c5",
  leonardoteixeira:
    process.env.MAGO_LEONARDOTEIXEIRA_SETUP_CODE_HASH ??
    "2c6a0cc4ab73861aa1ad2b432055fa14:af43d1d6eb63dd2b1fe3da29a17d870c04a592094e3100d05c1a62c8fcdc9854f5281a71e5df3651cd0388034da7de4d6797161a34df11696e01d74ada832f60",
  leandrobarriga:
    process.env.MAGO_LEANDROBARRIGA_SETUP_CODE_HASH ??
    "482a70eb98a5ef973c5975dab12b1455:640ad3a73cdd73c8e64e4941b6d02fb007ad52303de7b06858105076bfc66b8ea807f2f7ea8890f5bf6f8b0514e851bf8ae258166c6e39f0b666d55ab047bea0",
  // Painel do Felipe: código de primeiro acesso entregue só a ele;
  // aqui fica apenas o hash. Ele cria a própria senha no primeiro acesso.
  felipecruz:
    process.env.MAGO_FELIPE_SETUP_CODE_HASH ??
    "87cfe0c15836c14936980b4e5f3e0253:d712ddf59c9cf29443c91cae072535506b2ff7fa7047046e08d237afb03421bf01419c48c02d0a82ff6347df79b61108d2f2fd9502d520e032ade79427f9ef08",
};
function destinoDoUsuario(usuario: string): string {
  return usuario === ADMIN_USUARIO ? "/painel/" : `/${usuario}/`;
}
function acessoVencido(usuario: string): boolean {
  // A conta do Felipe/painel nunca vence nem bloqueia por vencimento.
  if (usuario === ADMIN_USUARIO) return false;
  if (usuario in ALUNAS) {
    // Bloqueio/vencimento definidos na dashboard nova (MAGO Studio)
    // valem de verdade para os alunos atuais; sem override, vale
    // exatamente a regra de sempre.
    const override = loadAcessoOverrides()[usuario];
    if (override?.bloqueado) return true;
    if (override && "vencimento" in override) {
      if (!override.vencimento) return false;
      const ate = Date.parse(`${override.vencimento}T23:59:59-03:00`);
      return Number.isFinite(ate) && Date.now() > ate;
    }
    const validoAte = ACESSO_VALIDO_ATE[usuario];
    // Aluno sem vencimento definido (ou data inválida) não bloqueia.
    return Number.isFinite(validoAte) && Date.now() > validoAte;
  }
  const alunoStudio = alunoStudioNovo(usuario);
  if (alunoStudio) return acessoStudioNegado(alunoStudio) !== null;
  return false;
}
function paginaAcessoVencido(): Response {
  return new Response(
    `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>MAGO</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070707;color:#f5ead2;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:24px;box-sizing:border-box}.cartao{max-width:420px;text-align:center;background:#141414;border:1px solid #6b551f;border-radius:24px;padding:32px 24px}h1{color:#d4af37;margin:0 0 12px}p{line-height:1.55;margin:0 0 22px}a{display:inline-block;background:#d4af37;color:#111;text-decoration:none;font-weight:800;border-radius:999px;padding:12px 22px}</style></head><body><main class="cartao"><h1>Seu acesso venceu</h1><p>Fale com o treinador para renovar seu acesso ao treino.</p><a href="/sair">Sair</a></main></body></html>`,
    { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SEGURANCA } },
  );
}

function hashSenha(senha: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(senha, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function confereHash(valor: string, guardado: string | undefined): boolean {
  if (!guardado || !guardado.includes(":")) return false;
  const [salt, hash] = guardado.split(":");
  const calculado = scryptSync(valor, salt, 64);
  const esperado = Buffer.from(hash, "hex");
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}
function versaoSessaoUsuario(usuario: string): number {
  if (usuario in ALUNAS || usuario === ADMIN_USUARIO)
    return loadUsers()[usuario]?.sessaoVersao ?? 0;
  return alunoStudioNovo(usuario)?.acesso.sessaoVersao ?? 0;
}
function assina(usuario: string): string {
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const versao = versaoSessaoUsuario(usuario);
  const payload = `${usuario}.${exp}.${versao}`;
  const sig = createHmac("sha256", SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}
function usuarioDaSessao(req: Request): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  const m = /(?:^|;\s*)mago_sessao=([^;]+)/.exec(cookie);
  if (!m) return null;
  const partes = decodeURIComponent(m[1]).split(".");
  const [usuario, exp] = partes;
  const temVersao = partes.length === 4;
  const versao = temVersao ? partes[2] : "0";
  const sig = temVersao ? partes[3] : partes[2];
  if (!usuario || !exp || !sig || Number(exp) < Date.now()) return null;
  // Quando Felipe redefine a senha de um aluno, a versão sobe e as
  // sessões antigas daquele aluno deixam de valer.
  if (Number(versao) !== versaoSessaoUsuario(usuario)) return null;
  // Sessão só vale para admin, aluno atual ou aluno novo do Studio.
  if (!(usuario in ALUNAS) && usuario !== ADMIN_USUARIO && !alunoStudioNovo(usuario)) return null;
  const payload = temVersao ? `${usuario}.${exp}.${versao}` : `${usuario}.${exp}`;
  const esperado = createHmac("sha256", SECRET).update(payload).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return usuario;
}
function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}


// ---------------------------------------------------------------------------
// MAGO Studio (30/12/2026): dashboard nova em /painel/ (painel antigo em
// /painel/antigo/), rotas /api/studio/* e aluno novo criado na dashboard
// com login/página pelo studio.json. Os 11 alunos atuais seguem no fluxo
// de sempre (pasta, login, notificações): o Studio só espelha
// bloqueio/vencimento/senha quando Felipe altera na dashboard nova.
// Service worker, VAPID e rotas push existentes não mudam.
// ---------------------------------------------------------------------------
type AcessoOverride = { bloqueado?: boolean; vencimento?: string | null; atualizadoEm?: string };
function loadAcessoOverrides(): Record<string, AcessoOverride> {
  try {
    if (existsSync(ACESSO_OVERRIDES_FILE)) {
      const bruto = JSON.parse(readFileSync(ACESSO_OVERRIDES_FILE, "utf8"));
      if (bruto && typeof bruto === "object") return bruto as Record<string, AcessoOverride>;
    }
  } catch {}
  return {};
}
function aplicarAcessoAlunoAtual(
  login: string,
  mudanca: { bloqueado?: boolean; vencimento?: string | null; senhaHash?: string },
): void {
  // Aluno novo do Studio: o studio.json já é a fonte; nada a espelhar
  // (e nunca criar usuário dele no arquivo de login dos atuais).
  if (!(login in ALUNAS)) return;
  if (mudanca.bloqueado !== undefined || mudanca.vencimento !== undefined) {
    const overrides = loadAcessoOverrides();
    overrides[login] = {
      ...overrides[login],
      ...(mudanca.bloqueado !== undefined ? { bloqueado: mudanca.bloqueado } : {}),
      ...(mudanca.vencimento !== undefined ? { vencimento: mudanca.vencimento } : {}),
      atualizadoEm: new Date().toISOString(),
    };
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(ACESSO_OVERRIDES_FILE, JSON.stringify(overrides, null, 2), { mode: 0o600 });
  }
  if (mudanca.senhaHash) {
    const users = loadUsers();
    const atual = users[login] ?? {};
    users[login] = {
      senhaHash: mudanca.senhaHash,
      setupUsado: true,
      atualizadoEm: new Date().toISOString(),
      sessaoVersao: (atual.sessaoVersao ?? 0) + 1,
    };
    saveUsers(users);
  }
}
function studioCtx(): StudioContext {
  return {
    dataDir: DATA_DIR,
    root: ROOT,
    usuarioSessao: usuarioDaSessao,
    adminUsuario: ADMIN_USUARIO,
    hashSenha,
    enviarPushTreinador: (payload) =>
      enviarPushMago({ title: payload.title, body: payload.body, url: payload.url ?? "/painel/", tag: payload.tag ?? "mago-studio" }),
    enviarPushAluno: (usuario, payload) =>
      enviarPushMago(
        { title: payload.title, body: payload.body, url: payload.url ?? `/${usuario}/`, tag: payload.tag ?? "mago-studio" },
        undefined,
        loadPush().alunoSubs[usuario] ?? [],
      ),
    aoAlterarAcesso: aplicarAcessoAlunoAtual,
    lerAlim: (login) => registrosAlimPublicos(login) as any,
    salvarAlim: (login, tipo, itens) => { salvarAlim(login, tipo, "", "felipe", itens as any); },
  };
}
// Leitura do studio.json com cache por mtime/tamanho: login, sessão e
// página do aluno novo consultam sem reler o arquivo inteiro toda vez.
let studioCacheStamp = "";
const studioCacheAlunos = new Map<string, AlunoStudio | null>();
const studioCacheCortesias = new Map<string, ReturnType<typeof buscarCortesiaStudio>>();
function studioStamp(): string {
  try {
    const st = statSync(join(DATA_DIR, "studio.json"));
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return "";
  }
}
function conferirStudioCache(): void {
  const stamp = studioStamp();
  if (stamp !== studioCacheStamp) {
    studioCacheStamp = stamp;
    studioCacheAlunos.clear();
    studioCacheCortesias.clear();
  }
}
function alunoStudioNovo(login: string): AlunoStudio | null {
  if (!login || login in ALUNAS || login === ADMIN_USUARIO) return null;
  conferirStudioCache();
  if (!studioCacheAlunos.has(login)) {
    let aluno: AlunoStudio | null = null;
    try {
      aluno = buscarAlunoStudio(studioCtx(), login);
    } catch {
      aluno = null; // studio.json ilegível nunca derruba login/página atual
    }
    studioCacheAlunos.set(login, aluno);
  }
  return studioCacheAlunos.get(login) ?? null;
}
function cortesiaStudio(slug: string, email: string): ReturnType<typeof buscarCortesiaStudio> {
  conferirStudioCache();
  const chave = `${slug}|${email}`;
  if (!studioCacheCortesias.has(chave)) {
    let cortesia: ReturnType<typeof buscarCortesiaStudio> = null;
    try {
      cortesia = buscarCortesiaStudio(studioCtx(), slug, email);
    } catch {
      cortesia = null;
    }
    studioCacheCortesias.set(chave, cortesia);
  }
  return studioCacheCortesias.get(chave) ?? null;
}
function usuarioEhAluno(usuario: string | null): usuario is string {
  return !!usuario && (usuario in ALUNAS || !!alunoStudioNovo(usuario));
}
function nomeDoAluno(usuario: string): string {
  return ALUNAS[usuario]?.nome ?? alunoStudioNovo(usuario)?.nome ?? usuario;
}
function letrasDoAluno(usuario: string): string[] {
  if (usuario in ALUNAS) return ALUNAS[usuario].treinos;
  const aluno = alunoStudioNovo(usuario);
  if (!aluno) return [];
  const atual = [...aluno.meses].reverse().find((m) => m.liberado) ?? aluno.meses[0];
  return (atual?.divisoes ?? []).map((d) => d.letra.toUpperCase());
}
async function registrarEntradaStudioSeguro(req: Request, usuario: string, avisar: boolean): Promise<void> {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "sem-ip";
    await registrarEntradaStudio(studioCtx(), usuario, {
      aparelho: nomeAparelho(req),
      navegador: String(req.headers.get("user-agent") ?? "").slice(0, 120),
      ip,
      avisar,
    });
    studioCacheStamp = ""; // força reler na próxima consulta
  } catch {}
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};
const SEGURANCA = {
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

function serveArquivo(file: string, cache: string): Response | null {
  if (!existsSync(file)) return null;
  const ext = file.slice(file.lastIndexOf("."));
  return new Response(readFileSync(file), {
    headers: { "Content-Type": MIME[ext] ?? "application/octet-stream", "Cache-Control": cache, ...SEGURANCA },
  });
}

// ---------------------------------------------------------------------------
// Guias MAGO pagos (2026-12-25, pedido de Felipe: "colocar a página no
// ar" com pagamento direto; depois: "só Pix e cartão de crédito", sem
// boleto). Link de pagamento do Asaas só aceita uma forma ou todas,
// então o botão abre /comprar/<guia>, que cria um Checkout do Asaas
// com billingTypes Pix + cartão de crédito (sem boleto) e redireciona.
// Pagamento aprovado chega no webhook (CHECKOUT_PAID; os eventos de
// pagamento seguem valendo para reembolso/chargeback e links antigos).
// /webhooks/asaas, a compra fica registrada no volume de dados e o
// código de acesso vai para o e-mail da compradora. O guia só abre com
// e-mail da compra + código (cookie assinado depois de entrar), e a
// compra é conferida de novo a cada abertura: reembolso/chargeback
// revoga e corta o acesso mesmo com cookie antigo. Felipe logado no
// painel entra direto para conferir. Código guardado só como hash.
// Variáveis no serviço: ASAAS_API_KEY, RESEND_API_KEY e
// MAGO_ASAAS_WEBHOOK_TOKEN (mesmo token cadastrado no webhook).
// ---------------------------------------------------------------------------
const COMPRAS_GUIAS_FILE = join(DATA_DIR, "mago-compras-guias.json");
const GUIAS_PAGOS: Record<string, { nome: string; preco: number; pasta: string; assets: string; pagamento: string }> = {
  "cardapio-pratico": { nome: "Cardápio Prático", preco: 47.77, pasta: "cardapio-pratico", assets: "/assets/", pagamento: "/comprar/cardapio-pratico" },
  "biblioteca-mago": { nome: "Biblioteca MAGO", preco: 37.7, pasta: "biblioteca-mago", assets: "/assets-otimizados/", pagamento: "/comprar/biblioteca-mago" },
  "desafio-21-dias": { nome: "Desafio 21 Dias de Emagrecimento", preco: 37.7, pasta: "desafio-21-dias", assets: "/assets/", pagamento: "/comprar/desafio-21-dias" },
  "guia-de-suplementos": { nome: "Guia de Suplementos", preco: 37.7, pasta: "guia-de-suplementos", assets: "/assets/", pagamento: "/comprar/guia-de-suplementos" },
  "guia-canetinha": { nome: "Guia Prático para Quem Usa Canetinha", preco: 57.7, pasta: "guia-canetinha", assets: "/assets/", pagamento: "/comprar/guia-canetinha" },
  "rotina-lipedema": { nome: "Rotina para Lipedema", preco: 67.7, pasta: "rotina-lipedema", assets: "/assets/", pagamento: "/comprar/rotina-lipedema" },
  "receitas-proteicas": { nome: "Receitas Proteicas", preco: 47.7, pasta: "receitas-proteicas", assets: "/assets/", pagamento: "/comprar/receitas-proteicas" },
  "hormonios-femininos": { nome: "Hormônios Femininos", preco: 97.7, pasta: "hormonios-femininos", assets: "/assets/", pagamento: "/comprar/hormonios-femininos" },
  "diureticos": { nome: "Diuréticos", preco: 77.27, pasta: "diureticos", assets: "/assets/", pagamento: "/comprar/diureticos" },
  // Shakes Proteicos e Hipercalóricos (2026-12-25): criado para Felipe
  // aprovar, ainda sem preço definido e fora da vitrine. Preço 0 =
  // não está à venda: página de entrada sem botão de compra e
  // /comprar recusado. Quando Felipe definir o preço, trocar aqui e
  // colocar na vitrine.
  "shakes-proteicos": { nome: "Shakes Proteicos e Hipercalóricos", preco: 27.77, pasta: "shakes-proteicos", assets: "/assets/", pagamento: "/comprar/shakes-proteicos" },
  "peptideos-underground": { nome: "Guia Peptídeos UNDERGROUND", preco: 97.7, pasta: "peptideos-underground", assets: "/assets/", pagamento: "/comprar/peptideos-underground" },
};
// Links abertos temporários de revisão (2026-12-25, pedido de Felipe:
// "quero que me mande link aberto pra corrigir o que falta de cada
// produto", porque o guia passou a pedir login). Abrir
// /<guia>/?revisao=<token> entra direto sem e-mail e código e grava
// cookie de revisão para as imagens carregarem. Só para ele corrigir:
// não divulgar para venda, não entra na vitrine. Vence em 02/01/2027;
// depois disso a trava normal volta a valer também nesses links.
// Para encerrar antes, trocar o token ou apagar este bloco e publicar.
const REVISAO_GUIAS_TOKEN = "e7275579770b10d6d7264366";
const REVISAO_GUIAS_ATE = Date.parse("2027-01-02T23:59:59-03:00");
function revisaoGuiasValida(req: Request): boolean {
  if (Date.now() > REVISAO_GUIAS_ATE) return false;
  try {
    if (new URL(req.url).searchParams.get("revisao") === REVISAO_GUIAS_TOKEN) return true;
  } catch {}
  const cookie = req.headers.get("cookie") ?? "";
  return new RegExp("(?:^|;\\s*)mago_revisao=" + REVISAO_GUIAS_TOKEN + "(?:;|$)").test(cookie);
}
type CompraGuia = {
  pagamentoId: string;
  slug: string;
  email: string;
  nome: string;
  codigoHash: string;
  status: "aprovada" | "revogada";
  criadoEm: string;
  atualizadoEm: string;
  // Acesso liberado só por 6 meses a partir da compra (pedido de
  // Felipe em 2026-12-25, sem informar na vitrine nem no guia
  // enquanto estiver ativo). Compras antigas sem expiraEm vencem
  // 6 meses depois de criadoEm. E-mail de encerramento: uma vez
  // por compra vencida, marcado em emailVencimentoEnviadoEm.
  expiraEm?: string;
  emailVencimentoEnviadoEm?: string;
};
// Acesso cortesia individual do Shake Proteico para Thamyres Motta
// (pedido de Felipe em 2026-12-30): só este guia, validade de 6 meses,
// código guardado apenas como hash SHA-256. O e-mail é o login
// individual entregue junto do código; não recebe reenvio nem e-mail
// de vencimento. O acesso genérico anterior foi substituído para o
// registro de aparelhos ficar ligado ao nome dela.
const CORTESIA_SHAKE: CompraGuia = {
  pagamentoId: "cortesia-shakes-proteicos-thamyres-motta-20261230",
  slug: "shakes-proteicos",
  email: "thamyres.motta@mago.tirofacil.com.br",
  nome: "Thamyres Motta",
  codigoHash: "sha256:4d1e46e8f6cee2d5f1b455f2564e299492682648801966351dac234694cd4de7",
  status: "aprovada",
  criadoEm: "2026-12-30T13:09:27.000Z",
  atualizadoEm: "2026-12-30T13:09:27.000Z",
  expiraEm: "2027-06-30T13:09:27.000Z",
  emailVencimentoEnviadoEm: "2026-12-30T13:09:27.000Z",
};
const CORTESIA_SHAKE_ANTIGA_ID = "cortesia-shakes-proteicos-20261230";
// Acesso cortesia individual de Receitas Proteicas para Sara Pedroso
// (pedido de Felipe em 2026-12-31): só este guia, validade de 6 meses,
// código guardado apenas como hash SHA-256 e registro de aparelhos
// ligado ao nome dela. O e-mail é o login individual entregue junto
// do código; não recebe reenvio nem e-mail de vencimento.
const CORTESIA_SARA_RECEITAS: CompraGuia = {
  pagamentoId: "cortesia-receitas-proteicas-sara-pedroso-20261231",
  slug: "receitas-proteicas",
  email: "sara.pedroso@mago.tirofacil.com.br",
  nome: "Sara Pedroso",
  codigoHash: "sha256:e9aa0dc2074b8d7db0385e50eee83c8fa07f6a22b15b67745152e32d2fe68266",
  status: "aprovada",
  criadoEm: "2026-12-31T22:45:43.000Z",
  atualizadoEm: "2026-12-31T22:45:43.000Z",
  expiraEm: "2027-06-30T22:45:43.000Z",
  emailVencimentoEnviadoEm: "2026-12-31T22:45:43.000Z",
};
// Acesso cortesia individual de Receitas Proteicas e Shakes para
// Joice Ferreira Silva (pedido de Felipe em 2026-12-31): mesmo login
// e código nos dois guias, validade de 6 meses, código guardado
// apenas como hash SHA-256 e registro de aparelhos ligado ao nome
// dela. O e-mail é o login individual entregue junto do código; não
// recebe reenvio nem e-mail de vencimento.
const CORTESIA_JOICE_RECEITAS: CompraGuia = {
  pagamentoId: "cortesia-receitas-proteicas-joice-ferreira-silva-20261231",
  slug: "receitas-proteicas",
  email: "joice.ferreira@mago.tirofacil.com.br",
  nome: "Joice Ferreira Silva",
  codigoHash: "sha256:bed8e6e645160c894c26357f11b8f4720ad9df5baab76827c84e615fa1d99c6c",
  status: "aprovada",
  criadoEm: "2026-12-31T23:20:21.000Z",
  atualizadoEm: "2026-12-31T23:20:21.000Z",
  expiraEm: "2027-06-30T23:20:21.000Z",
  emailVencimentoEnviadoEm: "2026-12-31T23:20:21.000Z",
};
const CORTESIA_JOICE_SHAKES: CompraGuia = {
  pagamentoId: "cortesia-shakes-proteicos-joice-ferreira-silva-20261231",
  slug: "shakes-proteicos",
  email: "joice.ferreira@mago.tirofacil.com.br",
  nome: "Joice Ferreira Silva",
  codigoHash: "sha256:bed8e6e645160c894c26357f11b8f4720ad9df5baab76827c84e615fa1d99c6c",
  status: "aprovada",
  criadoEm: "2026-12-31T23:20:21.000Z",
  atualizadoEm: "2026-12-31T23:20:21.000Z",
  expiraEm: "2027-06-30T23:20:21.000Z",
  emailVencimentoEnviadoEm: "2026-12-31T23:20:21.000Z",
};
const CORTESIAS_GUIAS: CompraGuia[] = [CORTESIA_SHAKE, CORTESIA_SARA_RECEITAS, CORTESIA_JOICE_RECEITAS, CORTESIA_JOICE_SHAKES];
function loadComprasGuias(): CompraGuia[] {
  let compras: CompraGuia[] = [];
  try {
    if (existsSync(COMPRAS_GUIAS_FILE)) compras = JSON.parse(readFileSync(COMPRAS_GUIAS_FILE, "utf8")) as CompraGuia[];
  } catch {}
  compras = compras.filter((c) => c.pagamentoId !== CORTESIA_SHAKE_ANTIGA_ID);
  for (const cortesia of CORTESIAS_GUIAS) {
    if (!compras.some((c) => c.pagamentoId === cortesia.pagamentoId)) compras.push({ ...cortesia });
  }
  return compras;
}
// Registro de entrada nos guias (30/12/2026): guarda aparelho,
// navegador, IP, primeiro e último acesso e quantidade de entradas
// por compra. Serve para Felipe perceber possível compartilhamento:
// aparelho/IP novo depois do primeiro gera push para ele. IP móvel
// pode mudar sem compartilhamento, por isso o aviso diz "possível".
type AcessoGuiaRegistro = {
  pagamentoId: string; slug: string; email: string; nome: string;
  aparelho: string; ip: string; primeiroAcesso: string; ultimoAcesso: string; entradas: number;
  alertaCompartilhamentoEm?: string;
};
function loadAcessosGuias(): AcessoGuiaRegistro[] {
  try {
    if (existsSync(ACESSOS_GUIAS_FILE)) {
      const bruto = JSON.parse(readFileSync(ACESSOS_GUIAS_FILE, "utf8"));
      if (Array.isArray(bruto)) return bruto;
    }
  } catch {}
  return [];
}
function registrarAcessoGuia(req: Request, compra: CompraGuia) {
  try {
    const ipBruto = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "sem-ip";
    const ip = ipBruto.toLowerCase().replace(/^\[|\]$/g, "").replace(/^::ffff:/, "").split("%")[0];
    const aparelho = nomeAparelho(req);
    const agora = new Date().toISOString();
    const registros = loadAcessosGuias();
    const daCompra = registros.filter((r) => r.pagamentoId === compra.pagamentoId);
    const existente = daCompra.find((r) => r.aparelho === aparelho && r.ip === ip);
    let novoAparelho: AcessoGuiaRegistro | null = null;
    if (existente) {
      existente.ultimoAcesso = agora;
      existente.entradas = Number(existente.entradas || 0) + 1;
      existente.nome = compra.nome;
      existente.email = compra.email;
      // Registro já conhecido nunca volta a alertar em entrada ou
      // recarregamento. Registros antigos, criados antes desta trava,
      // são marcados em silêncio na próxima entrada.
      existente.alertaCompartilhamentoEm ??= agora;
    } else {
      novoAparelho = {
        pagamentoId: compra.pagamentoId, slug: compra.slug, email: compra.email, nome: compra.nome,
        aparelho, ip, primeiroAcesso: agora, ultimoAcesso: agora, entradas: 1,
        // O primeiro aparelho/IP é o acesso esperado e não alerta.
        // Um par novo já nasce marcado: o push abaixo é a única
        // tentativa para este aparelho/IP, mesmo se a página recarregar.
        alertaCompartilhamentoEm: agora,
      };
      registros.push(novoAparelho);
    }
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(ACESSOS_GUIAS_FILE, JSON.stringify(registros.slice(-1000), null, 2), { mode: 0o600 });
    // IP sozinho muda em rede móvel, Wi-Fi e proxy; ele fica registrado,
    // mas não gera push repetido. O alerta sai uma vez quando surge um
    // aparelho novo para este acesso, com o IP daquela primeira entrada.
    const aparelhoConhecido = daCompra.some((r) => r.aparelho === aparelho);
    if (novoAparelho && daCompra.length > 0 && !aparelhoConhecido) {
      const total = daCompra.length + 1;
      const guia = GUIAS_PAGOS[compra.slug];
      const par = createHash("sha256").update(`${aparelho}|${ip}`).digest("hex").slice(0, 12);
      notificarFelipe(`acesso-guia-novo-aparelho:${compra.pagamentoId}:${aparelho}:${ip}`, {
        title: "⚠️ Possível compartilhamento de guia",
        body: `${compra.nome} entrou no ${guia?.nome ?? compra.slug} em outro aparelho/IP (${aparelho} · ${ip}). Já são ${total} registros de acesso. Confira no painel.`,
        url: "/painel/#acessos-guias",
        tag: `mago-acesso-guia-${compra.pagamentoId}-${par}`,
      });
    }
  } catch {}
}
function saveComprasGuias(compras: CompraGuia[]) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(COMPRAS_GUIAS_FILE, JSON.stringify(compras, null, 2), { mode: 0o600 });
}
function normalizaEmailGuia(email: string): string {
  return email.trim().toLowerCase();
}
function novoCodigoGuia(): string {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join("");
}
function hashCodigoGuia(codigo: string): string {
  return createHmac("sha256", SECRET).update("codigo-guia:" + codigo.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
}
function codigoGuiaConfere(c: CompraGuia, codigo: string): boolean {
  const limpo = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.codigoHash.startsWith("sha256:"))
    return c.codigoHash === "sha256:" + createHash("sha256").update(limpo).digest("hex");
  return c.codigoHash === hashCodigoGuia(codigo);
}
function cookieGuiaNome(slug: string): string {
  return "mago_guia_" + slug.replace(/-/g, "_");
}
function somaSeisMeses(iso: string): string {
  const d = new Date(iso);
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 6);
  const ultimoDia = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimoDia));
  return d.toISOString();
}
function vencimentoCompraGuia(c: CompraGuia): number {
  return Date.parse(c.expiraEm ?? somaSeisMeses(c.criadoEm));
}
function compraGuiaVigente(c: CompraGuia): boolean {
  return c.status === "aprovada" && vencimentoCompraGuia(c) > Date.now();
}
function assinaAcessoGuia(slug: string, email: string, expMs: number): string {
  const payload = Buffer.from(JSON.stringify({ slug, email, exp: expMs })).toString("base64url");
  const sig = createHmac("sha256", SECRET).update("acesso-guia:" + payload).digest("hex");
  return payload + "." + sig;
}
function compraAprovadaGuia(slug: string, email: string): CompraGuia | null {
  // Só compra vigente: reembolso revoga e, passados 6 meses da
  // compra, o acesso encerra mesmo com cookie antigo. Compra nova
  // do mesmo guia/e-mail (renovação) volta a liberar.
  const compra = loadComprasGuias().find((c) => c.slug === slug && c.email === email && compraGuiaVigente(c));
  if (compra) return compra;
  // Cortesia liberada na dashboard nova (MAGO Studio): mesma trava
  // e-mail+código, com validade e revogação conferidas a cada abertura.
  // A cortesia atual da Thamyres continua na lista de compras acima.
  const cortesia = cortesiaStudio(slug, email);
  if (cortesia && cortesia.status === "ativa" && Date.parse(cortesia.expiraEm) > Date.now()) {
    return {
      pagamentoId: `studio-cortesia:${cortesia.id}`,
      slug, email, nome: cortesia.nome,
      codigoHash: cortesia.codigoHash, status: "aprovada",
      criadoEm: cortesia.criadoEm, atualizadoEm: cortesia.criadoEm,
      expiraEm: cortesia.expiraEm,
      emailVencimentoEnviadoEm: cortesia.criadoEm,
    };
  }
  return null;
}
function compraEncerradaGuia(slug: string, email: string): CompraGuia | null {
  if (compraAprovadaGuia(slug, email)) return null;
  return loadComprasGuias().find((c) => c.slug === slug && c.email === email && c.status === "aprovada" && vencimentoCompraGuia(c) <= Date.now()) ?? null;
}
function emailDoCookieGuia(req: Request, slug: string): string | null {
  const cookie = req.headers.get("cookie") ?? "";
  const m = new RegExp("(?:^|;\\s*)" + cookieGuiaNome(slug) + "=([^;]+)").exec(cookie);
  if (!m) return null;
  const [payload, sig] = decodeURIComponent(m[1]).split(".");
  if (!payload || !sig) return null;
  const esperado = createHmac("sha256", SECRET).update("acesso-guia:" + payload).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(esperado);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const dados = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (dados.slug !== slug || !dados.email) return null;
    return String(dados.email);
  } catch {
    return null;
  }
}
function acessoGuiaValido(req: Request, slug: string): boolean {
  if (usuarioDaSessao(req) === ADMIN_USUARIO) return true;
  if (revisaoGuiasValida(req)) return true;
  const email = emailDoCookieGuia(req, slug);
  if (!email) return false;
  // Reembolso e fim dos 6 meses cortam mesmo com cookie antigo:
  // confere a compra de novo a cada abertura.
  return !!compraAprovadaGuia(slug, email);
}
async function enviaCodigoGuia(email: string, nome: string, slug: string, codigo: string): Promise<boolean> {
  const guia = GUIAS_PAGOS[slug];
  const chave = process.env.RESEND_API_KEY ?? "";
  if (!chave || !guia) return false;
  const link = "https://mago.tirofacil.com.br/" + slug + "/";
  const primeiroNome = nome.trim().split(/\s+/)[0] ?? "";
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1c1c1c;line-height:1.6">
    <p>Olá${primeiroNome ? ", " + primeiroNome : ""}!</p>
    <p>Sua compra do <strong>${guia.nome} — MAGO</strong> foi confirmada. Para entrar, abra o link abaixo e digite o e-mail desta compra + o código:</p>
    <p><a href="${link}">${link}</a></p>
    <p style="font-size:30px;font-weight:800;letter-spacing:6px;margin:18px 0">${codigo}</p>
    <p>Guarde este código: é ele que libera o seu acesso, no celular ou no computador. Não compartilhe com ninguém.</p>
    <p>Se você não comprou, ignore este e-mail.</p>
    <p>— Felipe Cruz, MAGO Treinador Desportivo</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "MAGO <suporte@tirofacil.com.br>",
        to: [email],
        subject: "Seu código de acesso — " + guia.nome + " MAGO",
        html,
      }),
    });
    if (!res.ok) console.error("[guias] e-mail do código falhou:", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.error("[guias] e-mail do código falhou:", e);
    return false;
  }
}
async function enviaEmailAcessoEncerrado(c: CompraGuia): Promise<boolean> {
  const guia = GUIAS_PAGOS[c.slug];
  const chave = process.env.RESEND_API_KEY ?? "";
  if (!chave || !guia) return false;
  const link = "https://mago.tirofacil.com.br/vitrine/?produto=" + c.slug;
  const primeiroNome = c.nome.trim().split(/\s+/)[0] ?? "";
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1c1c1c;line-height:1.6">
    <p>Olá${primeiroNome ? ", " + primeiroNome : ""}!</p>
    <p>Seu acesso de 6 meses ao <strong>${guia.nome} — MAGO</strong> foi encerrado.</p>
    <p>Para continuar usando o guia, libere seu acesso novamente por mais 6 meses:</p>
    <p><a href="${link}">${link}</a></p>
    <p>Depois da compra, um código novo chega neste e-mail.</p>
    <p>— Felipe Cruz, MAGO Treinador Desportivo</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "MAGO <suporte@tirofacil.com.br>",
        to: [c.email],
        subject: "Seu acesso de 6 meses foi encerrado — " + guia.nome + " MAGO",
        html,
      }),
    });
    if (!res.ok) console.error("[guias] e-mail de encerramento falhou:", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.error("[guias] e-mail de encerramento falhou:", e);
    return false;
  }
}
// Uma vez por compra vencida: marca emailVencimentoEnviadoEm só
// depois do envio confirmado; se falhar, tenta de novo na próxima
// varredura. Não repete todo dia.
const enviandoEmailVencimento = new Set<string>();
async function avisaComprasVencidasGuias(): Promise<void> {
  const compras = loadComprasGuias();
  let mudou = false;
  for (const c of compras) {
    if (c.status !== "aprovada" || c.emailVencimentoEnviadoEm) continue;
    if (vencimentoCompraGuia(c) > Date.now()) continue;
    // Renovou com compra nova vigente do mesmo guia: não avisa.
    if (compras.some((o) => o !== c && o.slug === c.slug && o.email === c.email && compraGuiaVigente(o))) continue;
    if (enviandoEmailVencimento.has(c.pagamentoId)) continue;
    enviandoEmailVencimento.add(c.pagamentoId);
    try {
      if (await enviaEmailAcessoEncerrado(c)) {
        c.emailVencimentoEnviadoEm = new Date().toISOString();
        mudou = true;
      }
    } finally {
      enviandoEmailVencimento.delete(c.pagamentoId);
    }
  }
  if (mudou) saveComprasGuias(compras);
}
setInterval(() => { void avisaComprasVencidasGuias(); }, 60 * 60 * 1000);
setTimeout(() => { void avisaComprasVencidasGuias(); }, 30 * 1000);


// Suporte de dúvidas e sugestões dentro de cada guia (pedido de
// Felipe em 2026-12-25): botão discreto injetado pelo servidor ao
// servir o guia, formulário simples e envio para o e-mail do SAC
// suporte@tirofacil.com.br. Sem WhatsApp pessoal, sem preço e sem
// consultoria dentro do guia. Só quem tem acesso válido ao guia
// (compra vigente, Felipe logado ou link de revisão) consegue enviar.
function escHtmlGuia(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
async function enviaSuporteGuia(slug: string, nome: string, email: string, tipo: string, mensagem: string): Promise<boolean> {
  const guia = GUIAS_PAGOS[slug];
  const chave = process.env.RESEND_API_KEY ?? "";
  if (!chave || !guia) return false;
  const rotulo = tipo === "sugestao" ? "Sugestão" : "Dúvida";
  const html = `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#1c1c1c;line-height:1.6">
    <p><strong>${rotulo} — ${escHtmlGuia(guia.nome)} MAGO</strong></p>
    <p>Nome: ${escHtmlGuia(nome)}<br>E-mail: ${escHtmlGuia(email)}<br>Guia: ${escHtmlGuia(guia.nome)}</p>
    <p style="white-space:pre-wrap">${escHtmlGuia(mensagem)}</p></div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + chave, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "MAGO <suporte@tirofacil.com.br>",
        to: ["suporte@tirofacil.com.br"],
        reply_to: email,
        subject: "[Suporte MAGO] " + rotulo + " — " + guia.nome,
        html,
        text: rotulo + " — " + guia.nome + " MAGO\nNome: " + nome + "\nE-mail: " + email + "\nGuia: " + guia.nome + "\n\n" + mensagem,
      }),
    });
    if (!res.ok) console.error("[guias] e-mail de suporte falhou:", res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.error("[guias] e-mail de suporte falhou:", e);
    return false;
  }
}
const enviosSuporteGuia = new Map<string, number[]>();
function muitosEnviosSuporte(chave: string): boolean {
  const agora = Date.now();
  const lista = (enviosSuporteGuia.get(chave) ?? []).filter((t) => agora - t < 60 * 60 * 1000);
  lista.push(agora);
  enviosSuporteGuia.set(chave, lista);
  return lista.length > 5;
}
function suporteGuiaHtml(slug: string, emailPreenchido: string): string {
  const guia = GUIAS_PAGOS[slug];
  return `<style>
#mago-suporte-botao{position:fixed;right:12px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:9998;display:flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid #b98a1e;background:rgba(10,10,10,.92);color:#e8c766;font:700 12.5px system-ui,-apple-system,Segoe UI,sans-serif;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.55)}
#mago-suporte-botao,#mago-instalar-botao{transition:transform .25s ease,opacity .25s ease}
.mago-flutuante-oculto{transform:translateY(90px);opacity:0;pointer-events:none!important}
#mago-suporte-botao span{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:linear-gradient(180deg,#e8c766,#b98a1e);color:#1a1200;font-weight:900}
#mago-suporte-fundo{display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);padding:18px;overflow:auto}
#mago-suporte-cartao{max-width:430px;margin:6vh auto;background:#121212;border:1px solid #6b551f;border-radius:24px;padding:24px 20px;color:#f5ead2;font-family:system-ui,-apple-system,Segoe UI,sans-serif}
#mago-suporte-cartao h2{margin:0 0 6px;font-size:22px}
#mago-suporte-cartao p{margin:0 0 8px;color:#d8c9a3;line-height:1.5;font-size:14px}
#mago-suporte-cartao label{display:block;font-size:13px;color:#d8c9a3;margin:13px 0 6px}
#mago-suporte-cartao input,#mago-suporte-cartao select,#mago-suporte-cartao textarea{display:block;width:100%;box-sizing:border-box;padding:13px;border-radius:13px;border:1px solid #6b551f;background:#1a1a1a;color:#fff;font-size:16px;font-family:inherit}
#mago-suporte-cartao textarea{min-height:120px}
#mago-suporte-enviar{width:100%;margin-top:18px;padding:15px;border:0;border-radius:999px;background:linear-gradient(180deg,#e8c766,#b98a1e);color:#1a1200;font-size:16px;font-weight:900;cursor:pointer}
#mago-suporte-fechar{width:100%;margin-top:10px;padding:11px;border:0;background:none;color:#d8c9a3;font-size:15px;cursor:pointer}
#mago-suporte-aviso{display:none;margin-top:14px;font-size:14px;line-height:1.5}
</style>
<button id="mago-suporte-botao" type="button" aria-label="Suporte: dúvidas e sugestões" title="Suporte: dúvidas e sugestões"><span>?</span></button>
<div id="mago-suporte-fundo" role="dialog" aria-modal="true" aria-label="Suporte MAGO">
<div id="mago-suporte-cartao">
<h2>Dúvidas e sugestões</h2>
<p>Escreva para o nosso suporte. Respondemos pelo e-mail que você informar aqui.</p>
<form id="mago-suporte-form">
<label for="mago-suporte-nome">Seu nome</label>
<input id="mago-suporte-nome" autocomplete="name" required maxlength="80" placeholder="Seu nome">
<label for="mago-suporte-email">Seu e-mail</label>
<input id="mago-suporte-email" type="email" autocomplete="email" required maxlength="120" placeholder="voce@email.com" value="${escHtmlGuia(emailPreenchido)}">
<label for="mago-suporte-guia">Guia</label>
<input id="mago-suporte-guia" readonly value="${escHtmlGuia(guia.nome)}">
<label for="mago-suporte-tipo">É uma dúvida ou uma sugestão?</label>
<select id="mago-suporte-tipo"><option value="duvida">Dúvida</option><option value="sugestao">Sugestão</option></select>
<label for="mago-suporte-mensagem">Mensagem</label>
<textarea id="mago-suporte-mensagem" required minlength="5" maxlength="2000" rows="5" placeholder="Escreva aqui a sua dúvida ou sugestão"></textarea>
<button id="mago-suporte-enviar" type="submit">Enviar para o suporte</button>
<div id="mago-suporte-aviso"></div>
<button id="mago-suporte-fechar" type="button">Fechar</button>
</form>
</div>
</div>
<script>
(function(){
var slug=${JSON.stringify(slug)};
var fundo=document.getElementById('mago-suporte-fundo');
var aviso=document.getElementById('mago-suporte-aviso');
var enviar=document.getElementById('mago-suporte-enviar');
function mostra(msg,cor){aviso.textContent=msg;aviso.style.color=cor;aviso.style.display='block'}
(function(){var ultimo=window.scrollY||0;function ajusta(){var y=window.scrollY||0;var pertoFim=(window.innerHeight+y)>=(document.documentElement.scrollHeight-160);var oculta=(y>140&&y>ultimo+4&&!pertoFim);['mago-suporte-botao','mago-instalar-botao'].forEach(function(id){var el=document.getElementById(id);if(el)el.classList.toggle('mago-flutuante-oculto',oculta);});ultimo=y;}window.addEventListener('scroll',ajusta,{passive:true});})();
document.getElementById('mago-suporte-botao').addEventListener('click',function(){fundo.style.display='block'});
document.getElementById('mago-suporte-fechar').addEventListener('click',function(){fundo.style.display='none'});
fundo.addEventListener('click',function(ev){if(ev.target===fundo)fundo.style.display='none'});
document.getElementById('mago-suporte-form').addEventListener('submit',function(ev){
ev.preventDefault();enviar.disabled=true;enviar.textContent='Enviando...';
fetch('/api/guias/suporte',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:slug,nome:document.getElementById('mago-suporte-nome').value,email:document.getElementById('mago-suporte-email').value,tipo:document.getElementById('mago-suporte-tipo').value,mensagem:document.getElementById('mago-suporte-mensagem').value})})
.then(function(r){return r.json().then(function(d){return{status:r.status,d:d}})})
.then(function(x){enviar.disabled=false;enviar.textContent='Enviar para o suporte';
if(x.d.ok){mostra(x.d.message||'Mensagem enviada para o suporte. Obrigado!','#9fe8b1');document.getElementById('mago-suporte-mensagem').value=''}
else{mostra(x.d.message||'Não consegui enviar agora. Tente de novo em instantes.','#ff9d8a')}})
.catch(function(){enviar.disabled=false;enviar.textContent='Enviar para o suporte';mostra('Sem conexão agora. Tente de novo em instantes.','#ff9d8a')});
});
})();
</script>`;
}

const APP_GUIAS: Record<string, string> = {
  "cardapio-pratico": "Cardápio MAGO", "biblioteca-mago": "Biblioteca MAGO",
  "desafio-21-dias": "Desafio MAGO", "guia-de-suplementos": "Suplementos MAGO",
  "guia-canetinha": "Canetinha MAGO", "rotina-lipedema": "Lipedema MAGO",
  "receitas-proteicas": "Receitas MAGO", "hormonios-femininos": "Hormônios MAGO",
  "diureticos": "Diuréticos MAGO", "shakes-proteicos": "Shakes MAGO", "peptideos-underground": "Peptídeos MAGO",
};
function instalarGuiaHead(slug: string): string {
  const curto = APP_GUIAS[slug] ?? "MAGO";
  const versaoIcone = slug === "peptideos-underground" ? "?v=logo-peptideos-20261226" : "";
  return `<link rel="manifest" href="/${slug}/manifest.webmanifest${versaoIcone}"><link rel="apple-touch-icon" href="/${slug}/icon-180.png${versaoIcone}"><link rel="icon" type="image/png" href="/${slug}/icon-192.png${versaoIcone}"><meta name="theme-color" content="#070707"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="${curto}">`;
}
function instalarGuiaHtml(slug: string): string {
  const curto = APP_GUIAS[slug] ?? "MAGO";
  const versaoIcone = slug === "peptideos-underground" ? "?v=logo-peptideos-20261226" : "";
  return `<style>
#mago-instalar-botao{position:fixed;left:12px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:9998;display:flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border-radius:50%;border:1px solid #b98a1e;background:rgba(10,10,10,.92);color:#e8c766;font:700 12.5px system-ui,-apple-system,Segoe UI,sans-serif;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.55)}
#mago-instalar-botao img{width:26px;height:26px;border-radius:50%}
#mago-instalar-fundo{display:none;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.72);padding:18px;overflow:auto}
#mago-instalar-cartao{max-width:430px;margin:6vh auto;background:#121212;border:1px solid #6b551f;border-radius:24px;padding:24px 20px;color:#f5ead2;font-family:system-ui,-apple-system,Segoe UI,sans-serif;text-align:center}
#mago-instalar-cartao img{width:84px;height:84px;border-radius:20px;border:1px solid #6b551f}
#mago-instalar-cartao h2{margin:12px 0 6px;font-size:22px}
#mago-instalar-cartao p,#mago-instalar-cartao li{color:#d8c9a3;line-height:1.55;font-size:15px;text-align:left}
#mago-instalar-cartao ol{margin:8px 0 14px;padding-left:22px}
#mago-instalar-direto{display:block;width:100%;margin-top:14px;padding:17px;border:0;border-radius:999px;background:linear-gradient(180deg,#e8c766,#b98a1e);color:#1a1200;font-size:16px;font-weight:900;cursor:pointer}
#mago-instalar-fechar{width:100%;margin-top:10px;padding:11px;border:0;background:none;color:#d8c9a3;font-size:15px;cursor:pointer}
</style>
<button id="mago-instalar-botao" type="button" aria-label="Instalar Aplicativo" title="Instalar Aplicativo"><img src="/${slug}/icon-192.png${versaoIcone}" alt=""></button>
<div id="mago-instalar-fundo" role="dialog" aria-modal="true" aria-label="Instalar Aplicativo">
<div id="mago-instalar-cartao">
<img src="/${slug}/icon-192.png${versaoIcone}" alt="Logo ${curto}">
<h2>Instalar Aplicativo</h2>
<p style="text-align:center;margin:0 0 10px;color:#e8c766;font-weight:700">Aplicativo no celular</p>
<p>Você já está na página certa. Toque no botão grande <strong>Instalar agora</strong> aqui embaixo e deixe o <strong>${curto}</strong> na tela inicial, como um aplicativo. Depois, abra pelo ícone e entre com o mesmo e-mail da compra e o mesmo código.</p>
<p><strong>iPhone:</strong> o botão mostra onde tocar, com uma seta — toque no ≡ à esquerda do endereço, na barra de baixo do Safari, depois em Compartilhar, em “Adicionar à Tela de Início”, confira o ícone e o nome ${curto} e toque em “Adicionar”.</p>
<p><strong>Android:</strong> o botão abre a confirmação — toque em “Instalar”. Se não abrir nada, toque nos três pontinhos do Chrome e em “Instalar aplicativo” ou “Adicionar à tela inicial”.</p>
<p>Só se você abriu o guia pelo WhatsApp ou pelo Instagram e não vê essas opções: abra no Safari ou no navegador pelos três pontinhos dentro desse aplicativo e repita.</p>
<button id="mago-instalar-direto" type="button">Instalar agora</button>
<style>
.inst-guia{position:fixed;left:12px;right:12px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:2147483000;max-width:430px;margin:0 auto;max-height:calc(100dvh - 132px);overflow-y:auto;background:#101418;color:#fff;border:2px solid #b98a1e;border-radius:16px;padding:10px 12px;box-shadow:0 18px 44px rgba(0,0,0,.55);font-family:system-ui,-apple-system,'Segoe UI',sans-serif;text-align:left;box-sizing:border-box}
.inst-guia h3{margin:0 30px 2px 0;font-size:15px;line-height:1.25;color:#fff}
.inst-guia ol{margin:4px 0 0;padding-left:20px}
.inst-passo{position:relative;margin:11px 0 5px}
.inst-num{position:absolute;left:-2px;top:-10px;z-index:2;width:25px;height:25px;border:2px solid #101418;border-radius:50%;background:#b98a1e;color:#fff;font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,.4);box-sizing:border-box}
.inst-visual{min-width:0}
.inst-linha{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:11px;padding:6px 10px;box-sizing:border-box}
.inst-linha-texto{flex:1 1 auto;min-width:0;font-size:14.5px;font-weight:700;line-height:1.25;color:#fff}
.inst-alvo{flex:0 0 35px;width:35px;height:35px;border-radius:50%;border:2px solid #e8c766;background:rgba(185,138,30,.25);display:flex;align-items:center;justify-content:center;color:#fff;box-sizing:border-box;animation:inst-pulso 1.1s ease-in-out infinite}
.inst-alvo svg{width:22px;height:22px}
.inst-seta-lado{flex:0 0 auto;color:#e8c766;line-height:0;animation:inst-avanca .7s ease-in-out infinite alternate}
.inst-seta-lado svg{width:17px;height:17px}
@keyframes inst-avanca{from{transform:translateX(-3px)}to{transform:translateX(3px)}}
.inst-topo-mock{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:11px;padding:6px 10px;box-sizing:border-box}
.inst-cancelar{flex:1 1 auto;color:rgba(255,255,255,.65);font-size:13px}
.inst-adicionar{flex:0 0 auto;border:2px solid #e8c766;background:rgba(185,138,30,.3);color:#fff;font-size:14.5px;font-weight:900;border-radius:999px;padding:6px 13px;animation:inst-pulso 1.1s ease-in-out infinite}
.inst-guia li{margin:4px 0;font-size:13.5px;line-height:1.35;color:#fff}
.inst-guia .inst-pequeno{margin:6px 0 0;font-size:11px;line-height:1.35;opacity:.8}
.inst-guia .inst-fechar{position:absolute;top:6px;right:6px;width:28px;height:28px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:15px;cursor:pointer}
.inst-guia .inst-entendi{display:block;width:100%;margin-top:8px;padding:9px;border:0;border-radius:999px;background:#b98a1e;color:#fff;font-size:14.5px;font-weight:900;cursor:pointer}
.inst-guia.inst-topo{bottom:auto;top:calc(64px + env(safe-area-inset-top,0px))}
.inst-seta-topo{position:fixed;top:8px;right:24px;z-index:2147483000;font-size:22px;line-height:1;color:#b98a1e;text-shadow:0 2px 10px rgba(0,0,0,.65);pointer-events:none;animation:inst-pula-topo .8s ease-in-out infinite alternate}
@keyframes inst-pula-topo{from{margin-top:8px}to{margin-top:0}}
.inst-icone{display:inline-block;vertical-align:-5px;width:20px;height:20px;color:#e8c766}
.inst-icone-pequeno{display:inline-block;vertical-align:-3px;width:13px;height:13px;color:#e8c766}
.inst-menu-simbolo{color:#e8c766;font-weight:900;font-size:15px}
/* Mini barra do Safari: voltar circular, capsula de endereco com o menu na
   esquerda interna, atualizar, abas circular. A seta curta fica dentro da
   mini barra, sobre o menu, nunca no centro da tela. */
.inst-safari{position:relative;display:flex;align-items:center;gap:6px;margin:0;padding:19px 6px 6px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:14px;box-sizing:border-box}
.inst-sf-btn{flex:0 0 33px;width:33px;height:33px;border-radius:50%;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;color:#fff;box-sizing:border-box}
.inst-sf-btn svg{width:16px;height:16px}
.inst-sf-endereco{flex:1 1 auto;min-width:0;height:37px;border-radius:999px;background:rgba(255,255,255,.18);display:flex;align-items:center;gap:5px;padding:0 9px 0 5px;box-sizing:border-box}
.inst-sf-menu{position:relative;flex:0 0 29px;width:29px;height:29px;border-radius:50%;border:2px solid #e8c766;background:rgba(185,138,30,.28);display:flex;align-items:center;justify-content:center;color:#fff;box-sizing:border-box;animation:inst-pulso 1.1s ease-in-out infinite}
.inst-sf-menu>svg{width:15px;height:15px}
@keyframes inst-pulso{0%,100%{box-shadow:0 0 0 0 rgba(232,199,102,.55)}50%{box-shadow:0 0 0 7px rgba(232,199,102,0)}}
.inst-sf-seta{position:absolute;left:50%;top:-18px;transform:translateX(-50%);color:#e8c766;line-height:0;animation:inst-desce .7s ease-in-out infinite alternate;pointer-events:none}
.inst-sf-seta svg{width:15px;height:15px}
@keyframes inst-desce{from{transform:translateX(-50%) translateY(-4px)}to{transform:translateX(-50%) translateY(2px)}}
.inst-sf-dominio{flex:1 1 auto;min-width:0;text-align:center;font-size:11px;font-weight:600;letter-spacing:-.2px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.inst-sf-atualizar{flex:0 0 auto;display:flex;color:rgba(255,255,255,.85)}
.inst-sf-atualizar svg{width:13px;height:13px}
</style>
<script>
/* Instalar no iPhone (28/12/2026): navigator.share NAO mostra a opcao
   Adicionar a Tela de Inicio (foto do Felipe). No Safari atual dele o
   Compartilhar fica dentro do menu de tres linhas, na esquerda interna da
   capsula de endereco da barra de baixo. Cada etapa tem imagem fiel grande do que tocar, numero e seta,
   com pouca palavra (pensado para quem le pouco). Nada de seta grande
   no centro da tela nem cartao cobrindo a navegacao de baixo. */
function __instIconeCompartilhar(classe){
 return '<svg class="'+classe+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.2V3.6"/><path d="M7.9 7.7 12 3.6l4.1 4.1"/><path d="M9.4 9.6H6.3a1.8 1.8 0 0 0-1.8 1.8v7a1.8 1.8 0 0 0 1.8 1.8h11.4a1.8 1.8 0 0 0 1.8-1.8v-7a1.8 1.8 0 0 0-1.8-1.8h-3.1"/></svg>';
}
function __instMiniSafari(){
 return '<div class="inst-safari" aria-hidden="true">'
 +'<span class="inst-sf-btn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 5 8 12l6.5 7"/></svg></span>'
 +'<span class="inst-sf-endereco">'
 +'<span class="inst-sf-menu"><span class="inst-sf-seta"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20 4.5 9.5h15z"/></svg></span>'
 +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4.5 7h15"/><path d="M4.5 12h15"/><path d="M4.5 17h15"/></svg></span>'
 +'<span class="inst-sf-dominio">mago.tirofacil.com.br</span>'
 +'<span class="inst-sf-atualizar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3.8v4h-4"/></svg></span>'
 +'</span>'
 +'<span class="inst-sf-btn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg></span>'
 +'</div>';
}
function __instSetaLado(){
 return '<span class="inst-seta-lado"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 12 9.5 4.5v15z"/></svg></span>';
}
function __instPasso(num,visual){
 return '<div class="inst-passo"><span class="inst-num">'+num+'</span><div class="inst-visual">'+visual+'</div></div>';
}
function __instGuia(titulo,conteudo,pequeno,modo){
 var velho=document.getElementById('inst-guia-caixa');if(velho)velho.remove();
 var velhaSeta=document.getElementById('inst-guia-seta');if(velhaSeta)velhaSeta.remove();
 var caixa=document.createElement('div');caixa.id='inst-guia-caixa';
 caixa.className='inst-guia'+(modo==='topo'?' inst-topo':'');caixa.setAttribute('role','dialog');caixa.setAttribute('aria-label',titulo);
 var html='<button type="button" class="inst-fechar" aria-label="Fechar">×</button><h3>'+titulo+'</h3>'+conteudo;
 html+=(pequeno?'<p class="inst-pequeno">'+pequeno+'</p>':'')+'<button type="button" class="inst-entendi">Entendi</button>';
 caixa.innerHTML=html;document.body.appendChild(caixa);
 var seta=null;
 if(modo==='topo'){
  seta=document.createElement('div');seta.id='inst-guia-seta';
  seta.className='inst-seta-topo';seta.textContent='▲';seta.setAttribute('aria-hidden','true');
  document.body.appendChild(seta);
 }
 function fechar(){caixa.remove();if(seta)seta.remove()}
 caixa.querySelector('.inst-fechar').addEventListener('click',fechar);
 caixa.querySelector('.inst-entendi').addEventListener('click',fechar);
}
function mostrarInstrucaoInstalarIOS(){
 var ipad=/ipad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 var iconePequeno=__instIconeCompartilhar('inst-icone-pequeno');
 var compartilhar='<div class="inst-linha"><span class="inst-linha-texto">Compartilhar</span>'+__instSetaLado()
  +'<span class="inst-alvo">'+__instIconeCompartilhar('')+'</span></div>';
 var telaInicio='<div class="inst-linha"><span class="inst-linha-texto">Adicionar à Tela de Início</span>'+__instSetaLado()
  +'<span class="inst-alvo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.5v7"/><path d="M8.5 12h7"/></svg></span></div>';
 var adicionar='<div class="inst-topo-mock"><span class="inst-cancelar">Cancelar</span>'+__instSetaLado()
  +'<span class="inst-adicionar">Adicionar</span></div>';
 var conteudo;
 if(ipad){
  conteudo=__instPasso(1,'<div class="inst-topo-mock"><span class="inst-cancelar">Safari</span>'+__instSetaLado()
   +'<span class="inst-alvo">'+__instIconeCompartilhar('')+'</span></div>')
   +__instPasso(2,telaInicio)+__instPasso(3,adicionar);
 }else{
  conteudo=__instPasso(1,__instMiniSafari())
   +__instPasso(2,compartilhar)+__instPasso(3,telaInicio)+__instPasso(4,adicionar);
 }
 __instGuia('Toque nesta ordem:',conteudo,
  ipad?'O Compartilhar '+iconePequeno+' fica no canto superior direito do Safari.'
      :'Compartilhar '+iconePequeno+' direto na barra? Toque nele e siga do 3. O menu pode ser <b>⋯</b>.',
  ipad?'topo':'ios');
}
function mostrarInstrucaoInstalarAndroid(){
 var passos=[
  'Toque nos <b>três pontinhos ⋮</b>, no canto superior direito do navegador.',
  'Toque em <b>Instalar aplicativo</b> ou <b>Adicionar à tela inicial</b>.',
  'Confirme em <b>Instalar</b> ou <b>Adicionar</b>. O ícone “${curto}” fica na tela inicial.'];
 var conteudo='<ol>';
 passos.forEach(function(p){conteudo+='<li>'+p+'</li>'});
 conteudo+='</ol>';
 __instGuia('Instalar pelo menu do navegador',conteudo,
  'Se não aparecer “Instalar aplicativo”, procure “Adicionar à tela inicial” no mesmo menu ⋮.','topo');
}
</script>

<p id="mago-instalar-dica" style="text-align:center">Android: abre a confirmação de instalação. iPhone: mostra onde tocar — ≡ à esquerda do endereço, na barra de baixo do Safari, depois Compartilhar, “Adicionar à Tela de Início” e “Adicionar”.</p>
<button id="mago-instalar-fechar" type="button">Fechar</button>
</div></div>
<script>
(function(){
var fundo=document.getElementById('mago-instalar-fundo');var direto=document.getElementById('mago-instalar-direto');var dica=document.getElementById('mago-instalar-dica');var promptInstalar=null;
var jaInstalado=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone;
function marcaInstalado(){jaInstalado=true;direto.textContent='✓ Já instalado neste aparelho';direto.disabled=true;direto.style.opacity='.75';if(dica)dica.textContent='Você já está usando o aplicativo instalado neste aparelho.';}
if(jaInstalado)marcaInstalado();
window.addEventListener('beforeinstallprompt',function(ev){ev.preventDefault();promptInstalar=ev;});
window.addEventListener('appinstalled',function(){marcaInstalado();});
document.getElementById('mago-instalar-botao').addEventListener('click',function(){fundo.style.display='block'});
document.getElementById('mago-instalar-fechar').addEventListener('click',function(){fundo.style.display='none'});
fundo.addEventListener('click',function(ev){if(ev.target===fundo)fundo.style.display='none'});
direto.addEventListener('click',function(){
if(jaInstalado)return;
if(promptInstalar){promptInstalar.prompt();promptInstalar.userChoice.then(function(escolha){if(escolha&&escolha.outcome==='accepted')marcaInstalado();promptInstalar=null;});return;}
if(/iphone|ipad|ipod/i.test(navigator.userAgent)){if(dica)dica.textContent='Toque no ≡ à esquerda do endereço, na barra de baixo do Safari, depois em Compartilhar, em “Adicionar à Tela de Início” e em “Adicionar”.';mostrarInstrucaoInstalarIOS();return;}
if(dica)dica.textContent='Toque nos três pontinhos do navegador e em “Instalar aplicativo” ou “Adicionar à tela inicial”.';mostrarInstrucaoInstalarAndroid();
});
})();
</script>`;
}

// Atualizar uma vez (28/12/2026, pedido de Felipe): botão Atualizar no
// topo da vitrine, dos 11 guias e das páginas dos 11 alunos mostra a
// animação MAGO (logo M dourado, anel e barra dourados sobre fundo
// transparente: página visível atrás, leve escurecimento e desfoque)
// por no mínimo 2,5s enquanto
// a atualização real acontece (service worker, caches e busca nova da
// página), grava a flag em sessionStorage antes do reload e, ao voltar,
// consome a flag e mostra o conteúdo direto, sem repetir a animação.
// Abertura normal não tem atraso artificial: sem clique, sem animação.
// Um trecho só, injetado pelo servidor, para não divergir entre páginas.
// Nos alunos o botão já existe no topo da capa (#btnAtualizarPagina) e
// o clique deles chama window.magoAtualizarUmaVez depois de guardar o
// estado do treino; onde falta botão (vitrine e guias), ele é criado aqui.
// Olho mostrar/ocultar senha e codigo (28/12/2026, pedido de Felipe:
// "colocar um olho pra visualizar as senhas digitadas em todas").
// Um trecho so, injetado pelo servidor: vitrine, 11 guias (trava de
// e-mail + codigo e guia aberto) e paginas dos 11 alunos recebem pelo
// trecho do Atualizar; login (senha, codigo de primeiro acesso e
// senha nova) e painel (senha do aluno, campo dinamico) recebem pelo
// serveHtmlComOlho. Campo que ja nascia visivel (codigo do guia,
// codigo de primeiro acesso, senha que o Felipe vai enviar no painel)
// continua visivel e o olho oculta; senha mascarada continua
// mascarada e o olho mostra. Valor, foco e cursor sao preservados.
function olhoSenhaHtml(): string {
  return `<style>
.mago-olho-wrap{display:block;position:relative;width:100%}
.mago-olho-wrap>input{padding-right:54px!important;box-sizing:border-box}
.mago-olho-btn{position:absolute;right:4px;top:50%;transform:translateY(-50%);z-index:2;display:flex;align-items:center;justify-content:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:transparent;color:#c9a227;cursor:pointer;-webkit-tap-highlight-color:transparent}
.mago-olho-btn svg{width:24px;height:24px;pointer-events:none}
.mago-olho-btn:active{transform:translateY(-50%) scale(.92)}
.mago-olho-btn:focus-visible{outline:2px solid #d4af37;outline-offset:2px}
</style>
<script>
(function(){
if(window.__magoOlhoSenha)return;window.__magoOlhoSenha=true;
var OLHO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
var OLHO_CORTADO='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/></svg>';
var SELETOR='input[type="password"],input[autocomplete="one-time-code"],input[autocomplete="current-password"],input[autocomplete="new-password"],input[name="senha"],input[name="codigo"]';
function nomeDoCampo(input){
  var pista=((input.id||'')+' '+(input.name||'')+' '+(input.getAttribute('autocomplete')||'')).toLowerCase();
  return /codigo|one-time/.test(pista)?'código':'senha';
}
function atualiza(input,btn){
  var visivel=input.type!=='password';
  var nome=nomeDoCampo(input);
  btn.innerHTML=visivel?OLHO_CORTADO:OLHO;
  btn.setAttribute('aria-label',(visivel?'Ocultar ':'Mostrar ')+nome);
  btn.title=(visivel?'Ocultar ':'Mostrar ')+nome;
  btn.setAttribute('aria-pressed',visivel?'true':'false');
}
function instala(input){
  if(!input||input.dataset.magoOlho||!input.parentNode)return;
  input.dataset.magoOlho='1';
  var wrap=document.createElement('span');
  wrap.className='mago-olho-wrap';
  input.parentNode.insertBefore(wrap,input);
  wrap.appendChild(input);
  var btn=document.createElement('button');
  btn.type='button';
  btn.className='mago-olho-btn';
  wrap.appendChild(btn);
  var estavaNoCampo=false;
  btn.addEventListener('pointerdown',function(){estavaNoCampo=document.activeElement===input;});
  btn.addEventListener('mousedown',function(ev){if(estavaNoCampo)ev.preventDefault();});
  btn.addEventListener('click',function(){
    var inicio=null,fim=null;
    try{inicio=input.selectionStart;fim=input.selectionEnd;}catch(e){}
    input.type=input.type==='password'?'text':'password';
    atualiza(input,btn);
    if(estavaNoCampo){
      try{input.focus({preventScroll:true});}catch(e){input.focus();}
      try{if(inicio!==null)input.setSelectionRange(inicio,fim);}catch(e){}
    }
    estavaNoCampo=false;
  });
  atualiza(input,btn);
}
function varre(){
  var campos=document.querySelectorAll(SELETOR);
  for(var i=0;i<campos.length;i++)instala(campos[i]);
}
var agendado=false;
function agenda(){
  if(agendado)return;agendado=true;
  requestAnimationFrame(function(){agendado=false;varre();});
}
varre();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',varre);
try{
  new MutationObserver(agenda).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}
})();
</script>`;
}
function injetarOlho(html: string): string {
  if (html.includes("__magoOlhoSenha")) return html;
  const pos = html.toLowerCase().lastIndexOf("</body>");
  const extra = olhoSenhaHtml();
  return pos >= 0 ? html.slice(0, pos) + extra + html.slice(pos) : html + extra;
}
function serveHtmlComOlho(file: string, cache: string): Response | null {
  if (!existsSync(file)) return null;
  return new Response(injetarOlho(readFileSync(file, "utf8")), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache, ...SEGURANCA },
  });
}
function atualizarUmaVezHtml(): string {
  return olhoSenhaHtml() + `<style>
#mago-atualizar-botao{flex:0 0 auto;margin-left:0;display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border-radius:50%;border:1px solid rgba(212,175,55,.65);background:rgba(10,10,10,.88);color:#e8c766;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.45)}
#mago-atualizar-botao svg{width:17px;height:17px}
#mago-atualizar-botao:active{transform:scale(.94)}
/* Topo sem sobreposicao (28/12/2026, pedido de Felipe apos foto de topo
   sobreposto): logo, titulo e botoes lado a lado, legiveis em 360px.
   - vitrine: "TREINADOR DESPORTIVO" nao passa mais por baixo do Atualizar;
   - guias: titulo longo quebra em duas linhas em vez de cortar com "...",
     posicao numa linha so, texto MAGO repetido do topo sai no celular
     (a logo central da capa continua) e Início/Atualizar ficam lado a lado;
   - alunos: logo pequena central sobre a capa de 3 fotos (capa intacta),
     Atualizar e Sair lado a lado no canto, respeitando a area segura;
   - painel: Atualizar ao lado do Sair (botao criado abaixo). */
.topo .tit,.topo-meio{flex:1 1 auto;min-width:0}
.topo .tit div,.topo-meio b{white-space:normal;overflow:visible;text-overflow:clip;line-height:1.15;letter-spacing:0!important}
.topo .tit small,.topo-meio span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header .brand{min-width:0}
@media(max-width:480px){
div.topo{top:calc(8px + env(safe-area-inset-top,0px));gap:8px;padding-left:10px;padding-right:10px}
.topo:has(.btn,.btn-inicio,.topo-inicio)>b,.topo .topo-logo{display:none}
.topo .btn,.topo .btn-inicio,.topo .topo-inicio{flex:0 0 auto;white-space:nowrap;padding:9px 11px!important;font-size:14.5px}
.topo .tit div,.topo-meio b{font-size:15.5px}
header:has(.wa-top){gap:8px;padding-left:14px;padding-right:14px}
header:has(.wa-top) .logo{width:38px;height:38px;flex:0 0 auto}
header .brand .name{font-size:18px;letter-spacing:.24em;white-space:nowrap}
header .brand .tag{font-size:8px;letter-spacing:.10em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header .wa-top{flex:0 0 auto;padding:8px 10px;font-size:11.5px}
.capa-acoes{top:calc(10px + env(safe-area-inset-top,0px));right:10px;gap:7px}
.capa-wrap .logo-mago{left:50%;right:auto;transform:translateX(-50%);bottom:10px;width:48px;height:48px}
}
#mago-atualizar-botao.mago-atualizar-fixo{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));right:12px;z-index:9997;margin-left:0}
#mago-atualizar-fundo{position:fixed;inset:0;z-index:2147483001;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:radial-gradient(circle at 50% 38%,rgba(212,175,55,.18),transparent 55%),rgba(3,3,3,.55);-webkit-backdrop-filter:blur(8px) saturate(1.1);backdrop-filter:blur(8px) saturate(1.1);color:#f5ead2;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;text-align:center;padding:24px;box-sizing:border-box}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){#mago-atualizar-fundo{background:radial-gradient(circle at 50% 38%,rgba(212,175,55,.18),transparent 55%),rgba(3,3,3,.74)}}
.mago-atualizar-anel{position:relative;width:132px;height:132px;display:grid;place-items:center}
.mago-atualizar-anel::before{content:"";position:absolute;inset:0;border-radius:50%;border:3px solid rgba(212,175,55,.18);border-top-color:#e8c766;border-right-color:#b98a1e;animation:mago-atualizar-girar 1.1s linear infinite}
.mago-atualizar-anel img{width:104px;height:104px;border-radius:50%;object-fit:cover;border:1px solid rgba(212,175,55,.85);box-shadow:0 0 34px rgba(212,175,55,.35);animation:mago-atualizar-pulsar 1.25s ease-in-out infinite}
@keyframes mago-atualizar-girar{to{transform:rotate(360deg)}}
@keyframes mago-atualizar-pulsar{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
.mago-atualizar-nome{font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:.42em;text-indent:.42em;color:#e8c766;line-height:1;text-shadow:0 2px 14px rgba(0,0,0,.85),0 0 4px rgba(0,0,0,.7)}
.mago-atualizar-texto{font-size:15px;color:#f0e2bd;margin-top:-8px;text-shadow:0 1px 10px rgba(0,0,0,.9),0 0 4px rgba(0,0,0,.7)}
.mago-atualizar-barra{width:min(220px,60vw);height:5px;border-radius:99px;background:rgba(212,175,55,.18);overflow:hidden}
.mago-atualizar-barra i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#b98a1e,#f3d27a);animation:mago-atualizar-encher 2.5s linear forwards}
@keyframes mago-atualizar-encher{to{width:100%}}
@media (prefers-reduced-motion:reduce){.mago-atualizar-anel::before,.mago-atualizar-anel img{animation:none}}
</style>
<script>
(function(){
var CHAVE='mago-atualizou-uma-vez';
var jaAtualizou=false;
try{if(sessionStorage.getItem(CHAVE)){jaAtualizou=true;sessionStorage.removeItem(CHAVE);}}catch(e){}
if(jaAtualizou){
  /* voltou do reload do Atualizar: conteudo direto, sem repetir a
     animacao; so limpa o marcador da URL, mantendo os demais
     parametros (v da vitrine, produto, revisao) */
  try{var u=new URL(location.href);if(u.searchParams.has('atualizar')){u.searchParams.delete('atualizar');history.replaceState(null,'',u.pathname+u.search+u.hash);}}catch(e){}
}
var atualizando=false;
function trabalhoReal(){
  var tarefas=[];
  try{
    if('serviceWorker' in navigator&&navigator.serviceWorker.getRegistrations){
      tarefas.push(navigator.serviceWorker.getRegistrations().then(function(regs){
        return Promise.all(regs.map(function(r){
          var p=[];
          try{p.push(r.update());}catch(e){}
          try{if(r.waiting)r.waiting.postMessage({type:'SKIP_WAITING'});}catch(e){}
          return Promise.all(p);
        }));
      }).catch(function(){}));
    }
  }catch(e){}
  try{
    if(window.caches&&caches.keys){
      tarefas.push(caches.keys().then(function(nomes){
        return Promise.all(nomes.map(function(n){return caches.delete(n);}));
      }).catch(function(){}));
    }
  }catch(e){}
  try{
    tarefas.push(fetch(location.href,{cache:'reload',credentials:'same-origin'}).then(function(){}).catch(function(){}));
  }catch(e){}
  var limite=new Promise(function(res){setTimeout(res,5000);});
  return Promise.race([Promise.all(tarefas),limite]);
}
window.magoAtualizarUmaVez=function(){
  if(atualizando)return;
  atualizando=true;
  var fundo=document.createElement('div');
  fundo.id='mago-atualizar-fundo';
  fundo.setAttribute('role','status');
  fundo.setAttribute('aria-live','polite');
  fundo.setAttribute('aria-label','Atualizando');
  fundo.innerHTML='<div class="mago-atualizar-anel"><img src="/assets/icon-192.png" alt=""></div><div class="mago-atualizar-nome">MAGO</div><div class="mago-atualizar-texto">Atualizando\\u2026</div><div class="mago-atualizar-barra"><i></i></div>';
  document.body.appendChild(fundo);
  var espera=new Promise(function(res){setTimeout(res,2500);});
  Promise.all([espera,trabalhoReal()]).then(function(){
    try{sessionStorage.setItem(CHAVE,'1');}catch(e){}
    var destino;
    try{var u=new URL(location.href);u.searchParams.set('atualizar',String(Date.now()));destino=u.pathname+u.search+u.hash;}
    catch(e){destino=location.pathname+'?atualizar='+Date.now();}
    location.replace(destino);
  });
};
/* alunos ja tem o botao no topo da capa; onde falta, cria no topo */
if(!document.getElementById('btnAtualizarPagina')&&!document.getElementById('mago-atualizar-botao')){
  var btn=document.createElement('button');
  btn.id='mago-atualizar-botao';
  btn.type='button';
  btn.setAttribute('aria-label','Atualizar');
  btn.title='Atualizar';
  btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/></svg>';
  btn.addEventListener('click',function(){window.magoAtualizarUmaVez();});
  var wa=document.querySelector('header .wa-top');
  var sair=document.querySelector('header.topo .sair');
  var brand=document.querySelector('header .brand');
  var topo=document.querySelector('.topo');
  if(wa&&wa.parentNode){wa.parentNode.insertBefore(btn,wa);}
  else if(sair&&sair.parentNode){sair.parentNode.insertBefore(btn,sair);}
  else if(brand&&brand.parentNode){brand.parentNode.appendChild(btn);}
  else if(topo){topo.appendChild(btn);}
  else{btn.classList.add('mago-atualizar-fixo');document.body.appendChild(btn);}
}
})();
</script>`;
}
function injetarAtualizar(html: string): string {
  if (html.includes("mago-atualizou-uma-vez")) return html;
  const pos = html.toLowerCase().lastIndexOf("</body>");
  const extra = atualizarUmaVezHtml();
  return pos >= 0 ? html.slice(0, pos) + extra + html.slice(pos) : html + extra;
}
function serveHtmlComAtualizar(file: string, cache: string): Response | null {
  if (!existsSync(file)) return null;
  return new Response(injetarAtualizar(readFileSync(file, "utf8")), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache, ...SEGURANCA },
  });
}

function paginaAcessoGuia(slug: string, encerrado = false): Response {
  const guia = GUIAS_PAGOS[slug];
  const preco = guia.preco.toFixed(2).replace(".", ",");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${guia.nome} — MAGO</title>${instalarGuiaHead(slug)}
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070707;color:#f5ead2;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:22px}.cartao{width:100%;max-width:430px;background:#121212;border:1px solid #6b551f;border-radius:26px;padding:30px 24px;text-align:center}.selo{color:#d4af37;letter-spacing:4px;font-size:12px;font-weight:800}h1{margin:10px 0 8px;font-size:27px;line-height:1.2}p{color:#d8c9a3;line-height:1.55;margin:0 0 18px}label{display:block;text-align:left;font-size:13px;color:#d8c9a3;margin:14px 0 6px}input{width:100%;padding:14px;border-radius:14px;border:1px solid #6b551f;background:#1a1a1a;color:#fff;font-size:16px}input#codigo{text-transform:uppercase;letter-spacing:4px;text-align:center;font-weight:800}button{width:100%;margin-top:18px;padding:15px;border:0;border-radius:999px;background:linear-gradient(180deg,#e8c766,#b98a1e);color:#1a1200;font-size:16px;font-weight:900;cursor:pointer}.erro{display:none;margin-top:14px;color:#ff9d8a;font-size:14px}.ok{display:none;margin-top:14px;color:#9fe8b1;font-size:14px}.links{margin-top:20px;font-size:14px;line-height:2}.links a{color:#d4af37}.reenviar{background:none;color:#d8c9a3;text-decoration:underline;font-weight:600;font-size:14px;margin-top:10px;padding:6px}</style></head>
<body><main class="cartao"><div class="selo">M A G O</div><h1>${guia.nome}</h1>
${encerrado ? `<p><strong>Seu acesso de 6 meses foi encerrado.</strong><br>Libere seu acesso novamente por mais 6 meses para continuar usando o guia.</p><a href="${guia.pagamento}" style="display:block;padding:15px;border-radius:999px;background:linear-gradient(180deg,#e8c766,#b98a1e);color:#1a1200;font-size:16px;font-weight:900;text-decoration:none;margin:0 0 18px">Liberar meu acesso · R$ ${preco}</a><p>Já liberou de novo? Digite o e-mail da compra e o código novo que chegou no seu e-mail.</p>` : `<p>Já comprou? Digite o e-mail da compra e o código que chegou no seu e-mail.</p>`}
<form id="form"><label for="email">E-mail da compra</label><input id="email" type="email" autocomplete="email" required placeholder="voce@email.com">
<label for="codigo">Código de acesso</label><input id="codigo" autocomplete="one-time-code" required maxlength="12" placeholder="CÓDIGO">
<button type="submit">Entrar no guia</button></form>
<div class="erro" id="erro"></div><div class="ok" id="ok"></div>
<button class="reenviar" id="reenviar" type="button">Não recebi o código — reenviar para o meu e-mail</button>
<div class="links">${guia.preco > 0 ? `Ainda não comprou?<br><a href="${guia.pagamento}">Comprar agora · R$ ${preco}</a><br><a href="/vitrine/?produto=${slug}">Ver os detalhes do guia</a><br>` : `Este guia ainda não está à venda.<br>`}<a href="https://wa.me/5522988388160?text=${encodeURIComponent("Olá, Felipe! Comprei o guia " + guia.nome + " e preciso de ajuda para entrar.")}">Falar com o Felipe no WhatsApp</a></div>${instalarGuiaHtml(slug)}${atualizarUmaVezHtml()}</main>
<script>
var slug=${JSON.stringify(slug)},erro=document.getElementById('erro'),ok=document.getElementById('ok');
function mostra(el,msg){erro.style.display='none';ok.style.display='none';el.textContent=msg;el.style.display='block'}
document.getElementById('form').addEventListener('submit',function(ev){ev.preventDefault();
fetch('/api/guias/acesso',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:slug,email:document.getElementById('email').value,codigo:document.getElementById('codigo').value})})
.then(function(r){return r.json().then(function(d){return{status:r.status,d:d}})})
.then(function(x){if(x.d.ok){location.reload()}else if(x.d.encerrado){location.href=location.pathname+'?acesso=encerrado'}else{mostra(erro,x.d.message||'Não consegui entrar. Confira o e-mail e o código.')}})
.catch(function(){mostra(erro,'Sem conexão agora. Tente de novo em instantes.')})});
document.getElementById('reenviar').addEventListener('click',function(){
var email=document.getElementById('email').value;if(!email){mostra(erro,'Digite o e-mail da compra primeiro.');return}
fetch('/api/guias/reenviar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:slug,email:email})})
.then(function(r){return r.json()}).then(function(d){mostra(d.ok?ok:erro,d.message||'Confira o seu e-mail.')})
.catch(function(){mostra(erro,'Sem conexão agora. Tente de novo em instantes.')})});
</script></body></html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SEGURANCA } });
}
const tentativasGuia = new Map<string, number[]>();
function muitasTentativasGuia(chave: string): boolean {
  const agora = Date.now();
  const lista = (tentativasGuia.get(chave) ?? []).filter((t) => agora - t < 10 * 60 * 1000);
  lista.push(agora);
  tentativasGuia.set(chave, lista);
  return lista.length > 12;
}

try {
  const seedStudio = garantirSeedStudio(studioCtx());
  console.log("[mago-studio] seed conferido:", seedStudio);
} catch (e) {
  console.error("[mago-studio] seed não aplicado; páginas e login atuais seguem no ar.", e);
}

// Aluno fake de demonstração (30/12/2026, pedido de Felipe): criado pelas
// mesmas rotas da dashboard (/api/studio/*), uma única vez, para ele
// verificar a página gerada igual à dos alunos reais. Não toca nos 11.
async function garantirAlunoDemo(): Promise<void> {
  const ctx = { ...studioCtx(), usuarioSessao: () => ADMIN_USUARIO };
  const chamar = async (metodo: string, caminho: string, corpo?: unknown) => {
    const r = await handleStudio(new Request(`https://mago.tirofacil.com.br${caminho}`, {
      method: metodo, headers: { "Content-Type": "application/json" },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    }), ctx);
    const d = await r.json().catch(() => ({})) as any;
    if (!r.ok || d.ok === false) throw new Error(`${metodo} ${caminho}: ${d.message ?? r.status}`);
    return d;
  };
  if (buscarAlunoStudio(ctx, "alunodemo")) {
    if (!registrosAlimPublicos("alunodemo").length) {
      salvarAlim("alunodemo", "alimentacao", "", "felipe", [
        { id: "demo-ref-1", horario: "Café da manhã", descricao: "4 ovos mexidos, 2 fatias de pão integral, 1 banana e café sem açúcar." },
        { id: "demo-ref-2", horario: "Almoço", descricao: "180 g de frango grelhado, 200 g de arroz cozido, feijão, salada à vontade e 1 fio de azeite." },
        { id: "demo-ref-3", horario: "Lanche da tarde", descricao: "Iogurte natural com 30 g de whey, aveia e morangos." },
        { id: "demo-ref-4", horario: "Jantar", descricao: "180 g de carne moída magra ou peixe, 250 g de batata-doce e legumes." },
        { id: "demo-ref-5", horario: "Ceia", descricao: "200 g de cottage ou 3 claras com 1 gema, quando sentir fome." },
      ] as any);
      salvarAlim("alunodemo", "suplementos", "", "felipe", [
        { id: "demo-sup-1", nome: "Whey protein", dose: "30 g", quando: "no lanche da tarde, todos os dias" },
        { id: "demo-sup-2", nome: "Creatina", dose: "5 g", quando: "por dia, no horário que lembrar, com água" },
        { id: "demo-sup-3", nome: "Ômega 3", dose: "2 cápsulas", quando: "no almoço" },
        { id: "demo-sup-4", nome: "Vitamina D", dose: "1 cápsula", quando: "pela manhã, conforme exame" },
      ] as any);
    }
    return;
  }
  await chamar("POST", "/api/studio/alunos", {
    nome: "Aluno Demonstração", nomeExibicao: "Aluno Demonstração", login: "alunodemo",
    email: "demo@mago.tirofacil.com.br", objetivo: "Hipertrofia e redução de gordura",
    nivel: "Intermediário", idade: "30 anos", altura: "1,75 m", peso: "80 kg",
    frequenciaSemana: 3, vencimento: "2027-12-30",
    plano: { tipo: "consultoria", valor: 250, inicio: "2026-12-30", vencimento: "2027-12-30", forma: "Pix" },
    treinoConfig: {
      organizacaoSemana: "Segunda: Treino A · Quarta: Treino B · Sexta: Treino C. Nos outros dias, descanso ou caminhada leve de 30 minutos.",
      regras: "Séries válidas pesadas, progressão de carga e execução perfeita antes de subir o peso. Anote a carga de cada exercício.",
      cuidados: "Dor articular não é esforço: pare e me avise na mensagem do treino. Hidrate-se e durma bem.",
    },
  });
  const ex = (nome: string, arquivo: string, series: number, repeticoes: string, descanso: string, tecnica: string) => ({
    nome, gifUrl: `/biblioteca-mago/assets-otimizados/${arquivo}`, series, repeticoes,
    carga: "Anote a carga usada", descanso, tecnica,
  });
  await chamar("PUT", "/api/studio/alunos/alunodemo/treinos", {
    mesLiberado: 1,
    meses: [{
      numero: 1, titulo: "1º mês", liberado: true,
      nota: "Mês de adaptação com carga progressiva. Um mês de cada vez.",
      divisoes: [
        { letra: "A", titulo: "Pernas e glúteos", tipo: "treino", exercicios: [
          ex("Agachamento no Smith", "agachamento-smith.webp", 4, "8 a 10 vezes", "2 minutos", "Desça controlado e suba empurrando o chão."),
          ex("Leg Press 45", "leg-press-45.webp", 3, "10 a 12 vezes", "1 minuto e meio", "Não trave o joelho no final."),
          ex("Cadeira extensora", "cadeira-extensora.webp", 3, "12 a 15 vezes", "1 minuto", "Segure 1 segundo em cima."),
          ex("Elevação de quadril com barra", "elevacao-quadril-barra.webp", 3, "10 a 12 vezes", "1 minuto e meio", "Aperte o glúteo no topo."),
          ex("Panturrilha em pé", "panturrilha-em-pe.webp", 4, "12 a 15 vezes", "1 minuto", "Amplitude completa, sem quicar."),
        ]},
        { letra: "B", titulo: "Costas e bíceps", tipo: "treino", exercicios: [
          ex("Puxada frontal na polia alta", "pulldown-polia.webp", 4, "8 a 10 vezes", "2 minutos", "Peito aberto, puxe até o queixo."),
          ex("Remada baixa com triângulo", "remada-baixa-triangulo.webp", 3, "10 a 12 vezes", "1 minuto e meio", "Aperte as escápulas no final."),
          ex("Face pull", "face-pull.webp", 3, "12 a 15 vezes", "1 minuto", "Cotovelos altos, sem balançar o tronco."),
          ex("Rosca alternada sentado", "rosca-alternada-sentado.webp", 3, "10 a 12 vezes", "1 minuto", "Sem roubar com o ombro."),
          ex("Rosca martelo", "rosca-martelo.webp", 2, "12 vezes", "1 minuto", "Controle a descida."),
        ]},
        { letra: "C", titulo: "Peito, ombros e tríceps", tipo: "treino", exercicios: [
          ex("Supino inclinado na máquina", "supino-inclinado-maquina.webp", 4, "8 a 10 vezes", "2 minutos", "Escápulas firmes no banco."),
          ex("Crucifixo na polia", "crucifixo-polia.webp", 3, "12 a 15 vezes", "1 minuto", "Alongue sem perder a tensão."),
          ex("Desenvolvimento com halteres", "desenvolvimento-halteres.webp", 3, "8 a 10 vezes", "1 minuto e meio", "Não arqueie a lombar."),
          ex("Elevação lateral", "elevacao-lateral.webp", 3, "12 a 15 vezes", "1 minuto", "Suba até a linha do ombro."),
          ex("Tríceps na corda", "triceps-corda.webp", 3, "10 a 12 vezes", "1 minuto", "Cotovelos colados ao corpo."),
        ]},
      ],
    }],
  });
  await chamar("PUT", "/api/studio/alunos/alunodemo/cardapio", {
    objetivo: "Hipertrofia com redução de gordura: proteína alta em todas as refeições.",
    macros: { kcal: 2600, proteina: 200, carboidrato: 280, gordura: 75 },
    refeicoes: [
      { horario: "Café da manhã", descricao: "4 ovos mexidos, 2 fatias de pão integral, 1 banana e café sem açúcar." },
      { horario: "Almoço", descricao: "180 g de frango grelhado, 200 g de arroz cozido, feijão, salada à vontade e 1 fio de azeite." },
      { horario: "Lanche da tarde", descricao: "Iogurte natural com 30 g de whey, aveia e morangos." },
      { horario: "Jantar", descricao: "180 g de carne moída magra ou peixe, 250 g de batata-doce e legumes." },
      { horario: "Ceia", descricao: "200 g de cottage ou 3 claras com 1 gema, quando sentir fome." },
    ],
    observacoes: "Beba 3 litros de água por dia. Pese os alimentos crus quando possível e me mande foto das refeições na primeira semana.",
    suplementos: [
      { nome: "Whey protein", dose: "30 g", quando: "no lanche da tarde, todos os dias" },
      { nome: "Creatina", dose: "5 g", quando: "por dia, no horário que lembrar, com água" },
      { nome: "Ômega 3", dose: "2 cápsulas", quando: "no almoço" },
      { nome: "Vitamina D", dose: "1 cápsula", quando: "pela manhã, conforme exame" },
    ],
  });
  // Código fixo de demonstração para Felipe entrar e verificar.
  await mutarAlunoStudio(ctx, "alunodemo", (aluno) => {
    aluno.acesso.codigoHash = hashSenha("DEMO1234");
    delete aluno.acesso.senhaHash;
  });
  console.log("[mago-studio] aluno demonstração criado pelas rotas da dashboard: alunodemo");
}
garantirAlunoDemo().catch((e) => console.error("[mago-studio] aluno demonstração não criado", e));


const server = Bun.serve({
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/healthz") return json({ ok: true, service: "mago", versao: "mago-notif-ativadas-uma-vez-20261230", campanhaFrequencia: loadPush().campanhas?.[CAMPANHA_FREQUENCIA] ?? null, limpezaTesteVitoria: LIMPEZA_VITORIA_TESTE, limpezaHistoricoClaudio: LIMPEZA_CLAUDIO, dietaClaudio: DIETA_CLAUDIO, dietaDouglas: DIETA_DOUGLAS, cadastroTalita: CADASTRO_TALITA, cadastroDouglas: CADASTRO_DOUGLAS, cadastroAnaCecilia: CADASTRO_ANA_CECILIA, cadastroThamyresMotta: CADASTRO_THAMYRES_MOTTA, correcaoIdadeThamyresMotta: CORRECAO_IDADE_THAMYRES_MOTTA, cadastroEduardoAlves: CADASTRO_EDUARDO_ALVES, cadastroAnaRangel: CADASTRO_ANA_RANGEL, cadastroLeonardoTeixeira: CADASTRO_LEONARDO_TEIXEIRA, whatsappLeonardoTeixeira: WHATSAPP_LEONARDO_TEIXEIRA, cadastroLeandroBarriga: CADASTRO_LEANDRO_BARRIGA, whatsappLeandroBarriga: WHATSAPP_LEANDRO_BARRIGA, remocaoLeonardoTeixeira: REMOCAO_LEONARDO });
    if (path === "/robots.txt")
      return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });

    // MAGO Studio: dashboard nova e aluno novo. A trava de admin e a
    // rota pública do próprio aluno ficam no studio-backend.ts.
    if (path === "/api/studio" || path.startsWith("/api/studio/"))
      return handleStudio(req, studioCtx());


    // Comprar guia: cria Checkout só Pix + cartão de crédito (sem
    // boleto, pedido de Felipe em 2026-12-25) e redireciona.
    if (path.startsWith("/comprar/") && req.method === "GET") {
      const slug = decodeURIComponent(path.slice("/comprar/".length)).replace(/\/$/, "");
      const guia = GUIAS_PAGOS[slug];
      if (!guia || guia.preco <= 0) return new Response("Guia não encontrado.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
      if (muitasTentativasGuia("comprar:" + ip))
        return new Response("Muitas tentativas. Aguarde alguns minutos e tente de novo.", { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const chave = process.env.ASAAS_API_KEY ?? "";
      const volta = "https://mago.tirofacil.com.br/vitrine/?produto=" + slug;
      if (!chave) return new Response(null, { status: 302, headers: { Location: volta } });
      try {
        const res = await fetch("https://api.asaas.com/v3/checkouts", {
          method: "POST",
          headers: { access_token: chave, "Content-Type": "application/json", "User-Agent": "MAGO/1.0" },
          body: JSON.stringify({
            billingTypes: ["PIX", "CREDIT_CARD"],
            chargeTypes: ["DETACHED"],
            minutesToExpire: 1440,
            externalReference: "mago:" + slug,
            callback: {
              successUrl: "https://mago.tirofacil.com.br/" + slug + "/",
              cancelUrl: volta,
              expiredUrl: volta,
            },
            items: [{
              name: (guia.nome + " MAGO").slice(0, 30),
              description: "Após o pagamento, o código de acesso chega no seu e-mail.",
              quantity: 1,
              value: guia.preco,
            }],
          }),
        });
        const dados: any = await res.json().catch(() => ({}));
        const link = String(dados?.link ?? (dados?.id ? "https://www.asaas.com/000/checkoutSession/show/" + dados.id : ""));
        if (!res.ok || !link) {
          console.error("[guias] checkout falhou:", res.status, JSON.stringify(dados).slice(0, 300));
          return new Response(null, { status: 302, headers: { Location: volta } });
        }
        return new Response(null, { status: 302, headers: { Location: link, "Cache-Control": "no-store" } });
      } catch (e) {
        console.error("[guias] checkout falhou:", e);
        return new Response(null, { status: 302, headers: { Location: volta } });
      }
    }

    // Webhook do pagamento dos guias MAGO: aprovação registra a compra
    // e manda o código por e-mail; reembolso/chargeback revoga.
    if (path === "/webhooks/asaas" && req.method === "POST") {
      const esperado = process.env.MAGO_ASAAS_WEBHOOK_TOKEN ?? "";
      if (!esperado || req.headers.get("asaas-access-token") !== esperado)
        return json({ ok: false, message: "Token do webhook inválido." }, 401);
      let corpo: any;
      try { corpo = JSON.parse(await req.text()); } catch { return json({ ok: false, message: "Corpo inválido." }, 400); }
      const evento = String(corpo?.event ?? "");
      // Checkout Pix/cartão aprovado: registra a compra e manda o código.
      if (evento === "CHECKOUT_PAID") {
        const checkout = corpo?.checkout ?? {};
        const refCheckout = String(checkout.externalReference ?? "");
        const slugCheckout = refCheckout.startsWith("mago:") ? refCheckout.slice(5) : "";
        if (!slugCheckout || !(slugCheckout in GUIAS_PAGOS))
          return json({ ok: true, message: "Checkout de outro produto, ignorado." });
        const checkoutId = String(checkout.id ?? "");
        if (!checkoutId) return json({ ok: false, message: "Checkout sem id." }, 400);
        const comprasCheckout = loadComprasGuias();
        if (comprasCheckout.some((c) => c.pagamentoId === checkoutId && c.status === "aprovada"))
          return json({ ok: true, message: "Compra já registrada." });
        const totalItens = (Array.isArray(checkout.items) ? checkout.items : [])
          .reduce((acc: number, item: any) => acc + Number(item?.value ?? 0) * Number(item?.quantity ?? 1), 0);
        if (totalItens > 0 && totalItens < GUIAS_PAGOS[slugCheckout].preco - 0.01)
          return json({ ok: true, message: "Valor abaixo do preço do guia, não liberado." });
        const chaveCheckout = process.env.ASAAS_API_KEY ?? "";
        if (!chaveCheckout) return json({ ok: false, message: "Pagamento ainda não configurado no servidor." }, 502);
        const resClienteCheckout = await fetch("https://api.asaas.com/v3/customers/" + encodeURIComponent(String(checkout.customer ?? "")), {
          headers: { access_token: chaveCheckout, "User-Agent": "MAGO/1.0" },
        });
        if (!resClienteCheckout.ok) return json({ ok: false, message: "Cliente não encontrado." }, 502);
        const clienteCheckout: any = await resClienteCheckout.json().catch(() => ({}));
        const emailCheckout = normalizaEmailGuia(String(clienteCheckout.email ?? ""));
        if (!emailCheckout) return json({ ok: false, message: "Cliente sem e-mail." }, 502);
        const codigoCheckout = novoCodigoGuia();
        const agoraCheckout = new Date().toISOString();
        comprasCheckout.push({
          pagamentoId: checkoutId, slug: slugCheckout, email: emailCheckout,
          nome: String(clienteCheckout.name ?? ""),
          codigoHash: hashCodigoGuia(codigoCheckout),
          status: "aprovada", criadoEm: agoraCheckout, atualizadoEm: agoraCheckout, expiraEm: somaSeisMeses(agoraCheckout),
        });
        saveComprasGuias(comprasCheckout);
        const enviadoCheckout = await enviaCodigoGuia(emailCheckout, String(clienteCheckout.name ?? ""), slugCheckout, codigoCheckout);
        return json({ ok: true, message: enviadoCheckout ? "Compra registrada e código enviado." : "Compra registrada; código pode ser reenviado na página do guia." });
      }
      const pagamento = corpo?.payment ?? {};
      const ref = String(pagamento.externalReference ?? "");
      const compras = loadComprasGuias();
      // Reembolso de compra feita pelo Checkout: acha pela sessão.
      const sessaoCheckout = String(pagamento.checkoutSession ?? "");
      const existente = compras.find((c) => c.pagamentoId === String(pagamento.id ?? ""))
        ?? (sessaoCheckout ? compras.find((c) => c.pagamentoId === sessaoCheckout) : undefined);
      const slug = ref.startsWith("mago:") ? ref.slice(5) : (existente?.slug ?? "");
      if (!slug || !(slug in GUIAS_PAGOS)) return json({ ok: true, message: "Pagamento de outro produto, ignorado." });
      const pagamentoId = String(pagamento.id ?? "");
      if (!pagamentoId) return json({ ok: false, message: "Pagamento sem id." }, 400);
      if (evento === "PAYMENT_REFUNDED" || evento === "PAYMENT_CHARGEBACK_REQUESTED") {
        if (existente && existente.status !== "revogada") {
          existente.status = "revogada";
          existente.atualizadoEm = new Date().toISOString();
          saveComprasGuias(compras);
        }
        return json({ ok: true, message: existente ? "Acesso ao guia revogado." : "Compra não registrada." });
      }
      if (evento !== "PAYMENT_CONFIRMED" && evento !== "PAYMENT_RECEIVED")
        return json({ ok: true, message: "Evento ignorado." });
      // Pagamento vindo do Checkout já é registrado no CHECKOUT_PAID;
      // não duplicar compra nem mandar segundo código.
      if (sessaoCheckout)
        return json({ ok: true, message: "Pagamento do checkout, registrado pelo CHECKOUT_PAID." });
      if (existente?.status === "aprovada") return json({ ok: true, message: "Compra já registrada." });
      if (Number(pagamento.value ?? 0) < GUIAS_PAGOS[slug].preco - 0.01)
        return json({ ok: true, message: "Valor abaixo do preço do guia, não liberado." });
      const chave = process.env.ASAAS_API_KEY ?? "";
      if (!chave) return json({ ok: false, message: "Pagamento ainda não configurado no servidor." }, 502);
      const resCliente = await fetch("https://api.asaas.com/v3/customers/" + encodeURIComponent(String(pagamento.customer ?? "")), {
        headers: { access_token: chave, "User-Agent": "MAGO/1.0" },
      });
      if (!resCliente.ok) return json({ ok: false, message: "Cliente não encontrado." }, 502);
      const cliente: any = await resCliente.json().catch(() => ({}));
      const email = normalizaEmailGuia(String(cliente.email ?? ""));
      if (!email) return json({ ok: false, message: "Cliente sem e-mail." }, 502);
      const codigo = novoCodigoGuia();
      const agora = new Date().toISOString();
      compras.push({
        pagamentoId, slug, email,
        nome: String(cliente.name ?? ""),
        codigoHash: hashCodigoGuia(codigo),
        status: "aprovada", criadoEm: agora, atualizadoEm: agora, expiraEm: somaSeisMeses(agora),
      });
      saveComprasGuias(compras);
      const enviado = await enviaCodigoGuia(email, String(cliente.name ?? ""), slug, codigo);
      return json({ ok: true, message: enviado ? "Compra registrada e código enviado." : "Compra registrada; código pode ser reenviado na página do guia." });
    }

    // Entrar no guia com e-mail da compra + código.
    if (path === "/api/guias/acesso" && req.method === "POST") {
      const corpo: any = await req.json().catch(() => ({}));
      const slug = String(corpo.slug ?? "");
      const email = normalizaEmailGuia(String(corpo.email ?? ""));
      const codigo = String(corpo.codigo ?? "");
      if (!(slug in GUIAS_PAGOS) || !email || !codigo)
        return json({ ok: false, message: "Digite o e-mail da compra e o código." }, 400);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
      if (muitasTentativasGuia(ip + ":" + slug))
        return json({ ok: false, message: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
      const comprasLogin = loadComprasGuias().filter((c) => c.slug === slug && c.email === email && c.status === "aprovada" && codigoGuiaConfere(c, codigo));
      let compra = comprasLogin.find((c) => compraGuiaVigente(c));
      if (!compra) {
        // Cortesia do MAGO Studio: código guardado só como hash scrypt,
        // conferido com a mesma comparação segura da senha.
        const cortesia = cortesiaStudio(slug, email);
        const codigoLimpo = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (cortesia && confereHash(codigoLimpo, cortesia.codigoHash)) {
          if (cortesia.status === "ativa" && Date.parse(cortesia.expiraEm) > Date.now()) {
            compra = compraAprovadaGuia(slug, email) ?? undefined;
          } else {
            return json({ ok: false, encerrado: true, message: "Seu acesso de cortesia foi encerrado. Fale com o Felipe para liberar de novo." }, 403, {
              "Set-Cookie": cookieGuiaNome(slug) + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
            });
          }
        }
      }
      if (!compra) {
        if (comprasLogin.length > 0) {
          void avisaComprasVencidasGuias();
          return json({ ok: false, encerrado: true, message: "Seu acesso de 6 meses foi encerrado. Libere seu acesso novamente por mais 6 meses." }, 403, {
            "Set-Cookie": cookieGuiaNome(slug) + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax",
          });
        }
        return json({ ok: false, message: "E-mail ou código não conferem com uma compra aprovada deste guia. Confira o e-mail usado no pagamento e o código recebido." }, 403);
      }
      registrarAcessoGuia(req, compra);
      const expiraMs = vencimentoCompraGuia(compra);
      return json({ ok: true }, 200, {
        "Set-Cookie": cookieGuiaNome(slug) + "=" + encodeURIComponent(assinaAcessoGuia(slug, email, expiraMs)) + "; Path=/; Max-Age=" + Math.max(0, Math.floor((expiraMs - Date.now()) / 1000)) + "; HttpOnly; Secure; SameSite=Lax",
      });
    }

    // Reenviar código: gera código novo (o antigo deixa de valer) e
    // manda para o e-mail da compra. Resposta igual exista ou não a
    // compra, para não revelar quem comprou.
    if (path === "/api/guias/reenviar" && req.method === "POST") {
      const corpo: any = await req.json().catch(() => ({}));
      const slug = String(corpo.slug ?? "");
      const email = normalizaEmailGuia(String(corpo.email ?? ""));
      if (!(slug in GUIAS_PAGOS) || !email)
        return json({ ok: false, message: "Digite o e-mail da compra." }, 400);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
      if (muitasTentativasGuia("reenviar:" + ip + ":" + slug))
        return json({ ok: false, message: "Muitos reenvios. Aguarde alguns minutos." }, 429);
      const compras = loadComprasGuias();
      const compra = compras.find((c) => c.slug === slug && c.email === email && compraGuiaVigente(c) && !CORTESIAS_GUIAS.some((cortesia) => cortesia.pagamentoId === c.pagamentoId));
      if (compra) {
        const codigo = novoCodigoGuia();
        for (const c of compras) {
          if (c.slug === slug && c.email === email && compraGuiaVigente(c) && !CORTESIAS_GUIAS.some((cortesia) => cortesia.pagamentoId === c.pagamentoId)) {
            c.codigoHash = hashCodigoGuia(codigo);
            c.atualizadoEm = new Date().toISOString();
          }
        }
        saveComprasGuias(compras);
        await enviaCodigoGuia(email, compra.nome, slug, codigo);
      }
      return json({ ok: true, message: "Se este e-mail comprou o guia, um código novo acabou de ser enviado para ele. Confira também o spam." });
    }

    // Suporte de dúvidas e sugestões de dentro do guia: envia para
    // o e-mail do SAC. Só com acesso válido ao guia, com limite de
    // envios por hora para não virar caixa de spam.
    if (path === "/api/guias/suporte" && req.method === "POST") {
      const corpo: any = await req.json().catch(() => ({}));
      const slug = String(corpo.slug ?? "");
      const nome = String(corpo.nome ?? "").trim().slice(0, 80);
      const email = normalizaEmailGuia(String(corpo.email ?? "")).slice(0, 120);
      const tipo = String(corpo.tipo ?? "duvida");
      const mensagem = String(corpo.mensagem ?? "").trim().slice(0, 2000);
      if (!(slug in GUIAS_PAGOS))
        return json({ ok: false, message: "Guia não encontrado." }, 400);
      if (!acessoGuiaValido(req, slug))
        return json({ ok: false, message: "Entre no guia com o e-mail da compra e o código para falar com o suporte." }, 403);
      if (nome.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || (tipo !== "duvida" && tipo !== "sugestao") || mensagem.length < 5)
        return json({ ok: false, message: "Preencha nome, e-mail válido e a mensagem." }, 400);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
      if (muitosEnviosSuporte("suporte:" + ip + ":" + slug))
        return json({ ok: false, message: "Você já enviou algumas mensagens. Aguarde um pouco e tente de novo." }, 429);
      const enviado = await enviaSuporteGuia(slug, nome, email, tipo, mensagem);
      if (!enviado)
        return json({ ok: false, message: "Não consegui enviar agora. Tente de novo em instantes." }, 502);
      return json({ ok: true, message: "Mensagem enviada para o suporte. Obrigado! Respondemos pelo seu e-mail." });
    }

    if (path === "/sair") {
      return new Response(null, {
        status: 302,
        headers: { Location: "/", "Set-Cookie": "mago_sessao=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" },
      });
    }


    if (path === "/api/painel/acessos-guias" && req.method === "GET") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      const registros = loadAcessosGuias().slice().sort((a, b) => String(b.ultimoAcesso).localeCompare(String(a.ultimoAcesso)));
      return json({ ok: true, registros });
    }

    if (path === "/api/painel/notificacoes") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      if (req.method === "GET") {
        const store = loadPush();
        return json({ ok: true, publicKey: vapidMago().publicKey, aparelhos: store.subs.length });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { acao?: string; subscription?: any; endpoint?: string };
        if (body.acao === "assinar") {
          const sub = subscriptionValida(body.subscription);
          if (!sub) return json({ ok: false, message: "Assinatura de notificação não reconhecida neste aparelho." }, 400);
          const store = loadPush();
          const primeiraVez = primeiraAtivacaoAparelho(store, sub.endpoint);
          const agora = new Date().toISOString();
          const existente = store.subs.find((x) => x.endpoint === sub.endpoint);
          if (existente) {
            existente.p256dh = sub.p256dh; existente.auth = sub.auth;
            existente.ua = String(req.headers.get("user-agent") ?? "").slice(0, 300);
            existente.atualizadoEm = agora;
          } else {
            store.subs.push({ ...sub, ua: String(req.headers.get("user-agent") ?? "").slice(0, 300), criadoEm: agora, atualizadoEm: agora });
          }
          savePush(store);
          const teste = primeiraVez ? await enviarPushMago({
            title: "🔔 Notificações ativadas",
            body: "Você será avisado quando aluno iniciar e finalizar treino, registrar carga e mandar observação.",
            url: "/painel/", tag: "mago-teste",
          }, sub.endpoint) : { enviados: 0 };
          return json({ ok: true, aparelhos: store.subs.length, testeEnviado: teste.enviados > 0 });
        }
        if (body.acao === "teste") {
          const endpoint = String(body.endpoint ?? "");
          const r = await enviarPushMago({
            title: "🔔 Teste MAGO",
            body: "Notificação de teste do painel. Está funcionando neste aparelho.",
            url: "/painel/", tag: "mago-teste",
          }, endpoint || undefined);
          return json({ ok: true, ...r });
        }
        if (body.acao === "desativar") {
          const endpoint = String(body.endpoint ?? "");
          const store = loadPush();
          store.subs = store.subs.filter((x) => x.endpoint !== endpoint);
          savePush(store);
          return json({ ok: true, aparelhos: store.subs.length });
        }
        return json({ ok: false, message: "Ação não reconhecida." }, 400);
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/mago-sw.js") {
      return new Response(MAGO_SW, {
        headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store", "Service-Worker-Allowed": "/", ...SEGURANCA },
      });
    }


    if (path === "/api/aluno/notificacoes") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para ativar as notificações." }, 401);
      if (req.method === "GET") {
        const store = loadPush();
        return json({ ok: true, publicKey: vapidMago().publicKey, aparelhos: (store.alunoSubs[usuario] ?? []).length });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { acao?: string; subscription?: any; endpoint?: string };
        const store = loadPush();
        const lista = store.alunoSubs[usuario] ?? [];
        if (body.acao === "assinar") {
          const sub = subscriptionValida(body.subscription);
          if (!sub) return json({ ok: false, message: "Assinatura de notificação não reconhecida neste aparelho." }, 400);
          const primeiraVez = primeiraAtivacaoAparelho(store, sub.endpoint);
          const agora = new Date().toISOString();
          const existente = lista.find((x) => x.endpoint === sub.endpoint);
          if (existente) {
            existente.p256dh = sub.p256dh; existente.auth = sub.auth;
            existente.ua = String(req.headers.get("user-agent") ?? "").slice(0, 300);
            existente.atualizadoEm = agora;
          } else {
            lista.push({ ...sub, ua: String(req.headers.get("user-agent") ?? "").slice(0, 300), criadoEm: agora, atualizadoEm: agora });
          }
          store.alunoSubs[usuario] = lista;
          savePush(store);
          const teste = primeiraVez ? await enviarPushMago({
            title: "Notificações ativadas",
            body: "Se você esquecer um treino aberto por mais de 4 horas, eu te aviso aqui.",
            url: `/${usuario}/`, tag: "mago-aluno-teste",
          }, undefined, lista.filter((x) => x.endpoint === sub.endpoint)) : { enviados: 0 };
          return json({ ok: true, aparelhos: lista.length, testeEnviado: teste.enviados > 0 });
        }
        if (body.acao === "desativar") {
          const endpoint = String(body.endpoint ?? "");
          store.alunoSubs[usuario] = lista.filter((x) => x.endpoint !== endpoint);
          savePush(store);
          return json({ ok: true, aparelhos: store.alunoSubs[usuario].length });
        }
        return json({ ok: false, message: "Ação não reconhecida." }, 400);
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/treinos") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para marcar o seu treino." }, 401);
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      const todos = loadTreinos();
      const registros = todos[usuario] ?? [];
      if (req.method === "GET") {
        const ativo = registros.find((r) => r.status === "em_andamento") ?? null;
        return json({ ok: true, ativo, registros: registros.slice(-500).reverse() });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as {
          acao?: string;
          treino?: string;
          id?: string;
          seriesMarcadas?: SerieMarcada[];
          observacao?: string;
        };
        if (body.acao === "iniciar") {
          const treino = String(body.treino ?? "").trim().toUpperCase();
          if (!letrasDoAluno(usuario).includes(treino))
            return json({ ok: false, message: "Escolha um treino válido antes de iniciar." }, 400);
          const ativo = registros.find((r) => r.status === "em_andamento");
          if (ativo) return json({ ok: true, ativo, jaEstavaEmAndamento: true });
          const novo: RegistroTreino = {
            id: randomBytes(12).toString("hex"),
            treino,
            inicio: new Date().toISOString(),
            seriesMarcadas: [],
            status: "em_andamento",
          };
          todos[usuario] = [...registros, novo];
          saveTreinos(todos);
          notificarFelipe(`treino-iniciado:${novo.id}`, {
            title: "🏋️ Treino iniciado",
            body: `${nomeDoAluno(usuario)} começou o Treino ${treino}.`,
            url: "/painel/", tag: `mago-treino-${usuario}`,
          });
          return json({ ok: true, ativo: novo });
        }
        if (body.acao === "finalizar") {
          const indice = registros.findIndex((r) => r.id === body.id && r.status === "em_andamento");
          if (indice < 0)
            return json({ ok: false, message: "Não encontrei um treino em andamento para finalizar." }, 404);
          const series = Array.isArray(body.seriesMarcadas)
            ? body.seriesMarcadas
                .slice(0, 200)
                .map((s) => ({
                  exercicio: String(s?.exercicio ?? "").trim().slice(0, 160),
                  serie: String(s?.serie ?? "").trim().slice(0, 40),
                }))
                .filter((s) => s.exercicio && s.serie)
            : [];
          const observacao = String(body.observacao ?? "").trim().slice(0, 2000);
          const fim = new Date();
          const registro: RegistroTreino = {
            ...registros[indice],
            fim: fim.toISOString(),
            duracaoSegundos: Math.max(
              0,
              Math.round((fim.getTime() - Date.parse(registros[indice].inicio)) / 1000),
            ),
            seriesMarcadas: series,
            ...(observacao ? { observacao } : {}),
            status: "finalizado",
          };
          registros[indice] = registro;
          todos[usuario] = registros;
          saveTreinos(todos);
          if (observacao) {
            const todasObs = loadObservacoes();
            todasObs[usuario] = [
              ...(todasObs[usuario] ?? []),
              { texto: observacao, criadoEm: fim.toISOString(), treino: registro.treino, enviada: true },
            ];
            saveObservacoes(todasObs);
          }
          notificarFelipe(`treino-finalizado:${registro.id}`, {
            title: "✅ Treino finalizado",
            body: `${nomeDoAluno(usuario)} finalizou o Treino ${registro.treino}${registro.duracaoSegundos ? " em " + fmtDuracaoPush(registro.duracaoSegundos) : ""} · ${series.length} série(s) marcada(s).${observacao ? " Observação: " + observacao.slice(0, 180) : ""}`,
            url: "/painel/", tag: `mago-treino-${usuario}`,
          });
          return json({ ok: true, registro });
        }
        return json({ ok: false, message: "Ação não reconhecida." }, 400);
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/pesos") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para anotar o peso." }, 401);
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      const todos = loadPesos();
      const registros = todos[usuario] ?? [];
      if (req.method === "GET") {
        return json({ ok: true, registros: registros.slice().reverse() });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as {
          treino?: string;
          exercicio?: string;
          peso?: string;
        };
        const treino = String(body.treino ?? "").trim().toUpperCase();
        const exercicio = String(body.exercicio ?? "").trim().slice(0, 160);
        const peso = String(body.peso ?? "").trim().replace(/\s+/g, " ").slice(0, 30);
        if (!letrasDoAluno(usuario).includes(treino))
          return json({ ok: false, message: "Treino não reconhecido para anotar o peso." }, 400);
        if (!exercicio)
          return json({ ok: false, message: "Exercício não reconhecido para anotar o peso." }, 400);
        if (!peso || !/\d/.test(peso))
          return json({ ok: false, message: "Escreva o peso usado, por exemplo 20 kg." }, 400);
        const anterior = [...registros]
          .reverse()
          .find((r) => r.treino === treino && r.exercicio === exercicio);
        if (anterior && anterior.peso.toLowerCase() === peso.toLowerCase())
          return json({ ok: true, registro: anterior, semMudanca: true });
        const novo: RegistroPeso = {
          id: randomBytes(12).toString("hex"),
          treino,
          exercicio,
          peso,
          criadoEm: new Date().toISOString(),
        };
        todos[usuario] = [...registros, novo];
        savePesos(todos);
        // Carga: no máximo 1 aviso a cada 10 minutos por aluno.
        notificarFelipe(`carga:${usuario}:${Math.floor(Date.now() / 600000)}`, {
          title: "🏋️ Carga registrada",
          body: `${nomeDoAluno(usuario)} · Treino ${treino} · ${exercicio}: ${peso}.`,
          url: "/painel/", tag: `mago-carga-${usuario}`,
        });
        return json({ ok: true, registro: novo });
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/alimentacao-suplementos") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para ver sua alimentação e seus suplementos." }, 401);
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      if (req.method === "GET") {
        return json({ ok: true, registros: registrosAlimPublicos(usuario) });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { tipo?: string; texto?: string; itens?: unknown };
        const tipo = String(body.tipo ?? "");
        if (tipo !== "alimentacao" && tipo !== "suplementos")
          return json({ ok: false, message: "Aba não reconhecida." }, 400);
        const texto = String(body.texto ?? "").trim().slice(0, 8000);
        const itens = body.itens === undefined ? undefined : normalizarItensAlim(tipo, body.itens);
        if (body.itens !== undefined && !itens)
          return json({ ok: false, message: "Confira os cartões e tente salvar de novo." }, 400);
        const registro = salvarAlim(usuario, tipo, texto, "aluno", itens ?? undefined);
        return json({ ok: true, registro, registros: registrosAlimPublicos(usuario) });
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/painel/alimentacao-suplementos" && req.method === "POST") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      const body = (await req.json().catch(() => ({}))) as { usuario?: string; tipo?: string; texto?: string; itens?: unknown };
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      const tipo = String(body.tipo ?? "");
      if (!(usuario in ALUNAS))
        return json({ ok: false, message: "Aluno não encontrado." }, 404);
      if (tipo !== "alimentacao" && tipo !== "suplementos")
        return json({ ok: false, message: "Aba não reconhecida." }, 400);
      const texto = String(body.texto ?? "").trim().slice(0, 8000);
      const itens = body.itens === undefined ? undefined : normalizarItensAlim(tipo, body.itens);
      if (body.itens !== undefined && !itens)
        return json({ ok: false, message: "Confira os cartões e tente salvar de novo." }, 400);
      const registro = salvarAlim(usuario, tipo, texto, "felipe", itens ?? undefined);
      return json({ ok: true, registro, registros: registrosAlimPublicos(usuario) });
    }

    if (path === "/api/painel/aluno-info" && req.method === "POST") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      const body = (await req.json().catch(() => ({}))) as {
        usuario?: string; whatsapp?: string; nascimento?: string; email?: string; idade?: string; altura?: string; peso?: string; observacoes?: string;
      };
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      if (!(usuario in ALUNAS)) return json({ ok: false, message: "Aluno não encontrado." }, 404);
      const whatsapp = String(body.whatsapp ?? "").replace(/\D/g, "").slice(0, 15);
      if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 15))
        return json({ ok: false, message: "Confira o WhatsApp com DDD, por exemplo 22 99999-9999." }, 400);
      const limpar = (valor: unknown, limite: number) => String(valor ?? "").trim().replace(/\s+/g, " ").slice(0, limite);
      const perfis = loadPerfis();
      const perfil: PerfilAluno = {
        whatsapp,
        nascimento: /^\d{4}-\d{2}-\d{2}$/.test(String(body.nascimento ?? "")) ? String(body.nascimento) : "",
        email: limpar(body.email, 160),
        idade: limpar(body.idade, 40),
        altura: limpar(body.altura, 40),
        peso: limpar(body.peso, 40),
        observacoes: String(body.observacoes ?? "").trim().slice(0, 2000),
        atualizadoEm: new Date().toISOString(),
      };
      perfis[usuario] = perfil;
      savePerfis(perfis);
      return json({ ok: true, perfil });
    }

    if (path === "/api/painel/definir-senha-aluno" && req.method === "POST") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      const body = (await req.json().catch(() => ({}))) as { usuario?: string; senha?: string };
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      const senha = String(body.senha ?? "");
      if (!(usuario in ALUNAS)) return json({ ok: false, message: "Aluno não encontrado." }, 404);
      if (senha.length < 6 || senha.length > 128)
        return json({ ok: false, message: "Escolha uma senha com pelo menos 6 caracteres." }, 400);
      const users = loadUsers();
      const atual = users[usuario] ?? {};
      const atualizadoEm = new Date().toISOString();
      // A senha em si nunca é gravada nem devolvida: só o hash scrypt.
      users[usuario] = {
        senhaHash: hashSenha(senha),
        setupUsado: true,
        atualizadoEm,
        sessaoVersao: (atual.sessaoVersao ?? 0) + 1,
      };
      saveUsers(users);
      return json({ ok: true, usuario, senhaDefinida: true, atualizadoEm });
    }

    if (path === "/api/painel/gestao") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      if (req.method === "GET") {
        const g = loadGestao();
        for (const usuario of Object.keys(ALUNAS)) gestaoDoAluno(g, usuario);
        return json({ ok: true, gestao: g });
      }
      if (req.method !== "POST")
        return json({ ok: false, message: "Método não permitido." }, 405);
      const body = (await req.json().catch(() => ({}))) as {
        acao?: string;
        usuario?: string;
        colecao?: string;
        item?: unknown;
        itens?: unknown;
        id?: string;
        plano?: Record<string, unknown>;
        ajustes?: Record<string, unknown>;
      };
      const g = loadGestao();
      const acao = String(body.acao ?? "");
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      const colecoesAluno = ["agenda", "avaliacoes", "evolucoes", "financeiro"];
      const colecoesGerais = ["bloqueios", "lancamentos"];
      if (acao === "salvar-item" || acao === "excluir-item") {
        const colecao = String(body.colecao ?? "");
        let lista: ItemGestao[] | null = null;
        if (colecoesAluno.includes(colecao)) {
          if (!(usuario in ALUNAS)) return json({ ok: false, message: "Aluno não encontrado." }, 404);
          lista = gestaoDoAluno(g, usuario)[colecao as "agenda" | "avaliacoes" | "evolucoes" | "financeiro"];
        } else if (colecoesGerais.includes(colecao)) {
          lista = g[colecao as "bloqueios" | "lancamentos"];
        }
        if (!lista) return json({ ok: false, message: "Coleção não reconhecida." }, 400);
        if (acao === "excluir-item") {
          const id = String(body.id ?? "");
          const indice = lista.findIndex((i) => i.id === id);
          if (indice < 0) return json({ ok: false, message: "Item não encontrado." }, 404);
          lista.splice(indice, 1);
        } else {
          const brutos = Array.isArray(body.itens) ? body.itens : [body.item];
          if (!brutos.length || brutos.length > 60)
            return json({ ok: false, message: "Nada para salvar." }, 400);
          for (const bruto of brutos) {
            const item = limparItemGestao(bruto);
            if (!item) return json({ ok: false, message: "Item inválido." }, 400);
            item.atualizadoEm = new Date().toISOString();
            const indice = lista.findIndex((i) => i.id === item.id);
            if (indice >= 0) lista[indice] = { ...lista[indice], ...item };
            else lista.push(item);
          }
        }
        saveGestao(g);
        return json({ ok: true, gestao: g });
      }
      if (acao === "salvar-plano") {
        if (!(usuario in ALUNAS)) return json({ ok: false, message: "Aluno não encontrado." }, 404);
        const plano: Record<string, string> = {};
        for (const chave of ["valor", "vencimentoDia", "forma", "inicio", "observacoes"])
          plano[chave] = String(body.plano?.[chave] ?? "").trim().slice(0, 500);
        gestaoDoAluno(g, usuario).plano = plano;
        saveGestao(g);
        return json({ ok: true, gestao: g });
      }
      if (acao === "salvar-ajustes") {
        for (const chave of Object.keys(AJUSTES_PADRAO))
          if (body.ajustes && chave in body.ajustes)
            g.ajustes[chave] = String(body.ajustes[chave] ?? "").trim().slice(0, 2000);
        saveGestao(g);
        return json({ ok: true, gestao: g });
      }
      if (acao === "desconectar") {
        if (!(usuario in ALUNAS) && usuario !== ADMIN_USUARIO)
          return json({ ok: false, message: "Usuário não encontrado." }, 404);
        const users = loadUsers();
        const atual = users[usuario] ?? {};
        users[usuario] = { ...atual, sessaoVersao: (atual.sessaoVersao ?? 0) + 1 };
        saveUsers(users);
        g.aparelhos = g.aparelhos.filter((a) => a.usuario !== usuario);
        saveGestao(g);
        return json({ ok: true, gestao: g });
      }
      return json({ ok: false, message: "Ação não reconhecida." }, 400);
    }

    if (path === "/api/painel/relatorio") {
      const usuario = usuarioDaSessao(req);
      if (usuario !== ADMIN_USUARIO)
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      const diasParam = Number(url.searchParams.get("dias") ?? 30);
      const dias = [7, 30, 90, 365].includes(diasParam) ? diasParam : 30;
      const desde = Date.now() - dias * 24 * 60 * 60 * 1000;
      const todos = loadTreinos();
      const todasObs = loadObservacoes();
      const todosPesos = loadPesos();
      const todosAlim = loadAlim();
      const planos = loadPlanosPainel();
      const perfis = loadPerfis();
      const usuarios = loadUsers();
      const agora = Date.now();
      const inicioMes = new Date();
      inicioMes.setDate(1);
      inicioMes.setHours(0, 0, 0, 0);
      const diaKey = (iso: string) =>
        new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      const alunas = Object.entries(ALUNAS).map(([usuarioAluna, dados]) => {
        const todosAluno = todos[usuarioAluna] ?? [];
        const registros = todosAluno
          .filter((r) => Date.parse(r.inicio) >= desde)
          .slice()
          .reverse();
        const finalizados = registros.filter((r) => r.status === "finalizado");
        const executados = [...new Set(finalizados.map((r) => r.treino))];
        const finalizadosTodos = todosAluno.filter((r) => r.status === "finalizado");
        const ultimo = finalizadosTodos.length
          ? finalizadosTodos.reduce((a, b) => (Date.parse(a.inicio) > Date.parse(b.inicio) ? a : b))
          : null;
        const diasUnicosDesde = (limite: number) =>
          new Set(
            finalizadosTodos
              .filter((r) => Date.parse(r.inicio) >= limite)
              .map((r) => diaKey(r.inicio)),
          ).size;
        const observacoesTodas = todasObs[usuarioAluna] ?? [];
        const obsRecentes = observacoesTodas.filter(
          (o) => Date.parse(o.criadoEm) >= agora - 7 * 24 * 60 * 60 * 1000,
        );
        const validoAte = ACESSO_VALIDO_ATE[usuarioAluna];
        return {
          usuario: usuarioAluna,
          nome: dados.nome,
          objetivo: dados.objetivo,
          mesAtual: dados.mesAtual,
          perfil: {
            whatsapp: perfis[usuarioAluna]?.whatsapp ?? "",
            nascimento: perfis[usuarioAluna]?.nascimento ?? "",
            email: perfis[usuarioAluna]?.email ?? "",
            idade: perfis[usuarioAluna]?.idade ?? dados.idade ?? "",
            altura: perfis[usuarioAluna]?.altura ?? dados.altura ?? "",
            peso: perfis[usuarioAluna]?.peso ?? dados.peso ?? "",
            observacoes: perfis[usuarioAluna]?.observacoes ?? "",
            atualizadoEm: perfis[usuarioAluna]?.atualizadoEm ?? null,
          },
          login: {
            usuario: usuarioAluna,
            pagina: `https://mago.tirofacil.com.br/${usuarioAluna}`,
            senhaDefinida: Boolean(usuarios[usuarioAluna]?.senhaHash),
            atualizadoEm: usuarios[usuarioAluna]?.atualizadoEm ?? null,
          },
          plano: planos[usuarioAluna] ?? null,
          treinosEsperados: dados.treinos,
          frequenciaSemana: dados.frequenciaSemana,
          vencimento: Number.isFinite(validoAte) ? new Date(validoAte).toISOString() : null,
          ultimoTreino: ultimo ? { inicio: ultimo.inicio, treino: ultimo.treino } : null,
          diasSemTreinar: ultimo
            ? Math.floor((agora - Date.parse(ultimo.inicio)) / (24 * 60 * 60 * 1000))
            : null,
          diasNaSemana: diasUnicosDesde(agora - 7 * 24 * 60 * 60 * 1000),
          diasNoMes: diasUnicosDesde(inicioMes.getTime()),
          observacoesNovas: obsRecentes.length,
          ultimaObservacao: obsRecentes.length
            ? obsRecentes[obsRecentes.length - 1]
            : null,
          registros,
          observacoes: observacoesTodas
            .filter((o) => Date.parse(o.criadoEm) >= desde)
            .slice()
            .reverse(),
          semRegistro: dados.treinos.filter((t) => !executados.includes(t)),
          pesos: (todosPesos[usuarioAluna] ?? []).slice().reverse(),
          alimentacaoSuplementos: registrosAlimPublicos(usuarioAluna),
        };
      });
      return json({ ok: true, dias, desde: new Date(desde).toISOString(), alunas });
    }

    if (path === "/api/ajustes" || path === "/api/ajustes/capa-foto") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para ajustar sua página." }, 401);
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      if (path === "/api/ajustes/capa-foto") {
        if (req.method === "GET") {
          const file = arquivoCapaFoto(usuario);
          if (!file) return json({ ok: false, message: "Nenhuma foto de capa enviada." }, 404);
          const foto = serveArquivo(file, "private, no-store");
          if (foto) return foto;
          return json({ ok: false, message: "Nenhuma foto de capa enviada." }, 404);
        }
        if (req.method === "POST") {
          const body = (await req.json().catch(() => ({}))) as { imagem?: string };
          const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body.imagem ?? ""));
          if (!m)
            return json({ ok: false, message: "Envie uma foto em JPG, PNG ou WebP." }, 400);
          const bytes = Buffer.from(m[2], "base64");
          if (bytes.length < 1024 || bytes.length > 3 * 1024 * 1024)
            return json({ ok: false, message: "A foto ficou grande demais. Envie uma foto menor." }, 400);
          const tipo = m[1];
          const assinaturaOk =
            (tipo === "jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) ||
            (tipo === "png" && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
            (tipo === "webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");
          if (!assinaturaOk)
            return json({ ok: false, message: "O arquivo enviado não é uma foto válida." }, 400);
          mkdirSync(CAPAS_DIR, { recursive: true });
          for (const ext of [".jpg", ".png", ".webp"]) {
            const antigo = join(CAPAS_DIR, usuario + ext);
            if (existsSync(antigo)) rmSync(antigo);
          }
          const ext = tipo === "jpeg" ? ".jpg" : "." + tipo;
          writeFileSync(join(CAPAS_DIR, usuario + ext), bytes);
          const todos = loadAjustes();
          todos[usuario] = { ...ajustesDoAluno(usuario), capa: "foto", atualizadoEm: new Date().toISOString() };
          saveAjustes(todos);
          return json({ ok: true, ajustes: todos[usuario] });
        }
        return json({ ok: false, message: "Método não permitido." }, 405);
      }
      if (req.method === "GET") return json({ ok: true, ajustes: ajustesDoAluno(usuario) });
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { tema?: string; capa?: string; acao?: string };
        if (body.acao === "voltar-padrao") {
          const todos = loadAjustes();
          delete todos[usuario];
          saveAjustes(todos);
          for (const ext of [".jpg", ".png", ".webp"]) {
            const foto = join(CAPAS_DIR, usuario + ext);
            if (existsSync(foto)) rmSync(foto);
          }
          return json({ ok: true, ajustes: { tema: "padrao", capa: "propria" } });
        }
        const atual = ajustesDoAluno(usuario);
        if (body.tema !== undefined) {
          if (!TEMAS_PAGINA.includes(body.tema as TemaPagina))
            return json({ ok: false, message: "Cor não reconhecida." }, 400);
          atual.tema = body.tema as TemaPagina;
        }
        if (body.capa !== undefined) {
          if (body.capa !== "propria" && body.capa !== "padrao")
            return json({ ok: false, message: "Capa não reconhecida." }, 400);
          atual.capa = body.capa;
        }
        atual.atualizadoEm = new Date().toISOString();
        const todos = loadAjustes();
        todos[usuario] = atual;
        saveAjustes(todos);
        return json({ ok: true, ajustes: atual });
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/observacoes") {
      const usuario = usuarioDaSessao(req);
      if (!usuarioEhAluno(usuario))
        return json({ ok: false, message: "Entre de novo para ver suas observações." }, 401);
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      if (req.method === "GET") {
        return json({ ok: true, observacoes: loadObservacoes()[usuario] ?? [] });
      }
      if (req.method === "POST") {
        const body = (await req.json().catch(() => ({}))) as { texto?: string; treino?: string; enviar?: boolean };
        const texto = String(body.texto ?? "").trim().slice(0, 2000);
        if (!texto) return json({ ok: false, message: "Escreva uma observação antes de salvar." }, 400);
        const treinoPedido = String(body.treino ?? "").trim().toUpperCase();
        const treino = letrasDoAluno(usuario).includes(treinoPedido) ? treinoPedido : "";
        // "Salvar observação" só guarda; "Enviar para o Felipe" guarda e
        // faz o texto aparecer na notificação do treinador (30/12/2026,
        // pedido de Felipe: nada de abrir o WhatsApp do aluno).
        const enviar = body.enviar === true;
        const todas = loadObservacoes();
        const nova: Observacao = {
          texto,
          criadoEm: new Date().toISOString(),
          ...(treino ? { treino } : {}),
          ...(enviar ? { enviada: true } : {}),
        };
        todas[usuario] = [...(todas[usuario] ?? []), nova];
        saveObservacoes(todas);
        const notificado = enviar
          ? notificarFelipe(`observacao:${usuario}:${nova.criadoEm}`, {
              title: `💬 ${nomeDoAluno(usuario)}${treino ? " · Treino " + treino : ""}`,
              body: texto.slice(0, 180),
              url: "/painel/", tag: `mago-obs-${usuario}`,
            })
          : false;
        return json({ ok: true, observacao: nova, observacoes: todas[usuario], notificado });
      }
      return json({ ok: false, message: "Método não permitido." }, 405);
    }

    if (path === "/api/login" && req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as { usuario?: string; senha?: string };
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      const senha = String(body.senha ?? "");
      // Aluno novo criado na dashboard (MAGO Studio): login pelo studio.json.
      // Admin e os 11 alunos atuais seguem no fluxo de sempre, abaixo.
      if (!(usuario in ALUNAS) && usuario !== ADMIN_USUARIO) {
        const alunoStudio = alunoStudioNovo(usuario);
        if (!alunoStudio?.acesso.senhaHash)
          return json({ ok: false, message: "Este acesso ainda não foi ativado. Use o primeiro acesso com o código que o treinador te passou." }, 401);
        const ipStudio = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
        if (muitasTentativasGuia(`studio-login:${ipStudio}:${usuario}`))
          return json({ ok: false, message: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
        if (!confereHash(senha, alunoStudio.acesso.senhaHash))
          return json({ ok: false, message: "Usuário ou senha não conferem. Confira e tente de novo." }, 401);
        const negadoStudio = acessoStudioNegado(alunoStudio);
        if (negadoStudio) return json({ ok: false, message: negadoStudio }, 403);
        registrarAparelho(req, usuario);
        await registrarEntradaStudioSeguro(req, usuario, true);
        return json(
          { ok: true, destino: destinoDoUsuario(usuario) },
          200,
          { "Set-Cookie": `mago_sessao=${encodeURIComponent(assina(usuario))}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax` },
        );
      }
      const user = loadUsers()[usuario];
      if (!user?.senhaHash)
        return json({ ok: false, message: "Este acesso ainda não foi ativado. Use o primeiro acesso com o código que o treinador te passou." }, 401);
      if (!confereHash(senha, user.senhaHash))
        return json({ ok: false, message: "Usuário ou senha não conferem. Confira e tente de novo." }, 401);
      if (acessoVencido(usuario)) {
        registrarAparelho(req, usuario);
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      }
      registrarAparelho(req, usuario);
      if (usuario in ALUNAS) await registrarEntradaStudioSeguro(req, usuario, false);
      return json(
        { ok: true, destino: destinoDoUsuario(usuario) },
        200,
        { "Set-Cookie": `mago_sessao=${encodeURIComponent(assina(usuario))}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax` },
      );
    }

    if (path === "/api/definir-senha" && req.method === "POST") {
      const body = (await req.json().catch(() => ({}))) as { usuario?: string; codigo?: string; senha?: string };
      const usuario = String(body.usuario ?? "").trim().toLowerCase();
      const codigo = String(body.codigo ?? "").trim();
      const senha = String(body.senha ?? "");
      if (!(usuario in SETUP_CODE_HASH)) {
        // Primeiro acesso do aluno novo do MAGO Studio: o código gerado
        // na dashboard (guardado só como hash) permite criar a senha.
        const alunoStudio = alunoStudioNovo(usuario);
        if (!alunoStudio)
          return json({ ok: false, message: "Usuário não encontrado. Confira o nome de acesso que o treinador te passou." }, 404);
        const negadoStudio = acessoStudioNegado(alunoStudio);
        if (negadoStudio) return json({ ok: false, message: negadoStudio }, 403);
        if (senha.length < 6)
          return json({ ok: false, message: "Escolha uma senha com pelo menos 6 caracteres." }, 400);
        if (!alunoStudio.acesso.codigoHash)
          return json({ ok: false, message: "Este acesso já foi ativado. Entre com a sua senha ou fale com o treinador." }, 409);
        const ipStudio = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
        if (muitasTentativasGuia(`studio-codigo:${ipStudio}:${usuario}`))
          return json({ ok: false, message: "Muitas tentativas. Aguarde alguns minutos e tente de novo." }, 429);
        const codigoLimpo = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!confereHash(codigoLimpo, alunoStudio.acesso.codigoHash))
          return json({ ok: false, message: "Código de primeiro acesso não confere. Confira o código que o treinador te passou." }, 401);
        await mutarAlunoStudio(studioCtx(), usuario, (aluno) => {
          aluno.acesso.senhaHash = hashSenha(senha);
          delete aluno.acesso.codigoHash;
          aluno.acesso.sessaoVersao++;
        });
        studioCacheStamp = "";
        registrarAparelho(req, usuario);
        await registrarEntradaStudioSeguro(req, usuario, true);
        return json(
          { ok: true, destino: destinoDoUsuario(usuario) },
          200,
          { "Set-Cookie": `mago_sessao=${encodeURIComponent(assina(usuario))}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax` },
        );
      }
      if (acessoVencido(usuario))
        return json({ ok: false, message: "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino." }, 403);
      if (senha.length < 6)
        return json({ ok: false, message: "Escolha uma senha com pelo menos 6 caracteres." }, 400);
      const users = loadUsers();
      const user = users[usuario] ?? {};
      const forcar = process.env.MAGO_SETUP_FORCE === "1";
      if (user.senhaHash && user.setupUsado && !forcar)
        return json({ ok: false, message: "Este acesso já foi ativado. Entre com a sua senha ou fale com o treinador." }, 409);
      if (!confereHash(codigo, SETUP_CODE_HASH[usuario]))
        return json({ ok: false, message: "Código de primeiro acesso não confere. Confira o código que o treinador te passou." }, 401);
      users[usuario] = { senhaHash: hashSenha(senha), setupUsado: true, atualizadoEm: new Date().toISOString() };
      saveUsers(users);
      registrarAparelho(req, usuario);
      return json(
        { ok: true, destino: destinoDoUsuario(usuario) },
        200,
        { "Set-Cookie": `mago_sessao=${encodeURIComponent(assina(usuario))}; Path=/; Max-Age=${30 * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax` },
      );
    }

    // Logo pública da raiz (a mesma da página da aluna).
    if (path === "/assets/logo-mago.png") {
      const logo = serveArquivo(join(ROOT, "vitoriagomes/assets/logo-mago.png"), "public, max-age=86400");
      if (logo) return logo;
    }

    // Instalação na tela inicial: manifesto e ícones públicos com a
    // logo MAGO, para o ícone instalado sair com nome e logo certos.
    if (path === "/manifest.webmanifest") {
      const manifesto = serveArquivo(join(ROOT, "manifest.webmanifest"), "public, max-age=86400");
      if (manifesto) return manifesto;
    }
    if (["/assets/apple-touch-icon.png","/assets/icon-192.png","/assets/icon-512.png","/assets/capa-padrao-logo-circulo-dourado.jpg","/assets/fundo-feminino-padrao.webp","/assets/fundo-feminino-padrao-escuro-v1.webp","/assets/fundo-masculino-padrao.webp","/assets/fundo-masculino-padrao-escuro.webp","/assets/fundo-masculino-claro-v2.webp","/assets/fundo-masculino-claro-v2-escuro.webp"].includes(path)) {
      const icone = serveArquivo(join(ROOT, path.slice(1)), "public, max-age=86400");
      if (icone) return icone;
    }

    // Raiz = login. Já logada, cai direto na página dela.
    if (path === "/" || path === "/index.html") {
      const usuario = usuarioDaSessao(req);
      if (usuario && acessoVencido(usuario)) return paginaAcessoVencido();
      if (usuario) return new Response(null, { status: 302, headers: { Location: destinoDoUsuario(usuario) } });
      const login = serveHtmlComOlho(join(ROOT, "login.html"), "no-store");
      if (login) return login;
    }

    // Painel do Felipe: dashboard nova (MAGO Studio) em /painel/ e o
    // painel antigo preservado em /painel/antigo/.
    if (path === "/painel" || path === "/painel/" || path === "/painel/antigo" || path === "/painel/antigo/") {
      if (usuarioDaSessao(req) !== ADMIN_USUARIO)
        return new Response(null, { status: 302, headers: { Location: "/" } });
      if (path === "/painel")
        return new Response(null, { status: 302, headers: { Location: "/painel/" } });
      if (path === "/painel/antigo")
        return new Response(null, { status: 302, headers: { Location: "/painel/antigo/" } });
      if (path === "/painel/antigo/") {
        const painelAntigo = serveHtmlComAtualizar(join(ROOT, "painel.html"), "no-store");
        if (painelAntigo) return painelAntigo;
      } else {
        const studio = serveArquivo(join(ROOT, "studio.html"), "no-store");
        if (studio) return studio;
      }
    }

    // Guias MAGO pagos: só abre com compra aprovada (e-mail + código)
    // ou Felipe logado no painel. Sem acesso, mostra a página de
    // entrada com comprar/reenviar código. Conteúdo e imagens do guia
    // ficam atrás da mesma trava; link repassado não abre.
    const slugGuia = Object.keys(GUIAS_PAGOS).find((s) => path === "/" + s || path.startsWith("/" + s + "/"));
    if (slugGuia) {
      const guia = GUIAS_PAGOS[slugGuia];
      const resto = path.slice(slugGuia.length + 1);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/" + slugGuia + "/" + url.search } });
      if (["/manifest.webmanifest", "/icon-180.png", "/icon-192.png", "/icon-512.png"].includes(resto)) {
        const arqApp = serveArquivo(join(ROOT, guia.pasta, resto), "public, max-age=86400");
        if (arqApp) return arqApp;
      }
      if (!acessoGuiaValido(req, slugGuia)) {
        if (resto === "/") {
          // Bateu 6 meses: desloga (apaga o cookie do guia), mostra
          // a tela de acesso encerrado e avisa por e-mail uma vez.
          const emailCookie = emailDoCookieGuia(req, slugGuia);
          const encerrado = url.searchParams.get("acesso") === "encerrado" || !!(emailCookie && compraEncerradaGuia(slugGuia, emailCookie));
          if (encerrado) {
            void avisaComprasVencidasGuias();
            const pagina = paginaAcessoGuia(slugGuia, true);
            pagina.headers.set("Set-Cookie", cookieGuiaNome(slugGuia) + "=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax");
            return pagina;
          }
          return paginaAcessoGuia(slugGuia);
        }
        return new Response("Acesso restrito a quem comprou o guia.", { status: 403, headers: SEGURANCA });
      }
      if (resto === "/") {
        const arquivoIndex = join(ROOT, guia.pasta, "index.html");
        if (existsSync(arquivoIndex)) {
          // Botão de suporte de dúvidas e sugestões injetado aqui,
          // igual nos 10 guias, sem mexer no conteúdo de cada um.
          let htmlGuia = readFileSync(arquivoIndex, "utf8");
          const suporte = suporteGuiaHtml(slugGuia, emailDoCookieGuia(req, slugGuia) ?? "");
          const posHead = htmlGuia.toLowerCase().indexOf("</head>");
          if (posHead >= 0 && !htmlGuia.includes("apple-mobile-web-app-title")) htmlGuia = htmlGuia.slice(0, posHead) + instalarGuiaHead(slugGuia) + htmlGuia.slice(posHead);
          const posBody = htmlGuia.toLowerCase().lastIndexOf("</body>");
          const extras = instalarGuiaHtml(slugGuia) + suporte + atualizarUmaVezHtml();
          htmlGuia = posBody >= 0 ? htmlGuia.slice(0, posBody) + extras + htmlGuia.slice(posBody) : htmlGuia + extras;
          const index = new Response(htmlGuia, {
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...SEGURANCA },
          });
          // Link de revisão aberto: grava o cookie para as imagens do
          // guia carregarem nas próximas aberturas sem pedir login.
          if (url.searchParams.get("revisao") === REVISAO_GUIAS_TOKEN && Date.now() <= REVISAO_GUIAS_ATE)
            index.headers.set("Set-Cookie", "mago_revisao=" + REVISAO_GUIAS_TOKEN + "; Path=/; Max-Age=691200; HttpOnly; Secure; SameSite=Lax");
          return index;
        }
      }
      if (resto.startsWith(guia.assets) && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, guia.pasta, resto), "private, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Cardápio Prático MAGO (produto digital): endereço limpo e público
    // por decisão de Felipe em 2026-12-23. Pagamento e liberação por
    // código ainda não ligados; não altera páginas dos alunos.
    if (path === "/cardapio-pratico" || path.startsWith("/cardapio-pratico/")) {
      const resto = path.slice("/cardapio-pratico".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/cardapio-pratico/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "cardapio-pratico", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "cardapio-pratico", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

// Desafio 21 Dias de Emagrecimento MAGO (produto digital): previa
    // publica para Felipe testar no Safari em 2026-12-24. Pagamento e
    // liberacao por codigo ainda nao ligados; nao altera paginas dos alunos.
    if (path === "/desafio-21-dias" || path.startsWith("/desafio-21-dias/")) {
      const resto = path.slice("/desafio-21-dias".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/desafio-21-dias/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "desafio-21-dias", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "desafio-21-dias", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }


    // Guia de Suplementos MAGO (produto digital): prévia pública para
    // Felipe testar no Safari em 2026-12-24. Pagamento e liberação por
    // código ainda não ligados; não altera páginas dos alunos.
    if (path === "/guia-de-suplementos" || path.startsWith("/guia-de-suplementos/")) {
      const resto = path.slice("/guia-de-suplementos".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/guia-de-suplementos/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "guia-de-suplementos", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "guia-de-suplementos", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }


    // Guia das Canetinhas MAGO: prévia pública com papel de parede para Felipe testar; sem trava por código.
    if (path === "/guia-canetinha" || path.startsWith("/guia-canetinha/")) {
      const resto = path.slice("/guia-canetinha".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/guia-canetinha/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "guia-canetinha", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "guia-canetinha", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Biblioteca MAGO: prévia pública com papel de parede para Felipe testar; sem trava por código.
    if (path === "/biblioteca-mago" || path.startsWith("/biblioteca-mago/")) {
      const resto = path.slice("/biblioteca-mago".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/biblioteca-mago/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "biblioteca-mago", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets-otimizados/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "biblioteca-mago", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Rotina para Lipedema MAGO (produto digital): prévia pública para
    // Felipe testar no Safari em 2026-12-24. Pagamento e liberação por
    // código ainda não ligados; não altera páginas dos alunos.
    if (path === "/rotina-lipedema" || path.startsWith("/rotina-lipedema/")) {
      const resto = path.slice("/rotina-lipedema".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/rotina-lipedema/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "rotina-lipedema", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "rotina-lipedema", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Receitas Proteicas MAGO (produto digital): prévia pública para
    // Felipe testar no Safari em 2026-12-24. Pagamento e liberação por
    // código ainda não ligados; não altera páginas dos alunos.
    if (path === "/receitas-proteicas" || path.startsWith("/receitas-proteicas/")) {
      const resto = path.slice("/receitas-proteicas".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/receitas-proteicas/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "receitas-proteicas", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "receitas-proteicas", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }


    // Guia de Contenção de Colaterais Hormonais Femininos MAGO: prévia
    // educacional pública para Felipe testar no Safari em 2026-12-24.
    // Pagamento e liberação por código ainda não ligados.
    if (path === "/colaterais-hormonais-femininos" || path.startsWith("/colaterais-hormonais-femininos/")) {
      const resto = path.slice("/colaterais-hormonais-femininos".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/colaterais-hormonais-femininos/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "colaterais-hormonais-femininos", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "colaterais-hormonais-femininos", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Hormônios Femininos MAGO: prévia educacional separada para Felipe
    // testar no Safari em 2026-12-25, fora da vitrine principal.
    // Sem dose, ciclo ou prescrição. Pagamento e trava ainda não ligados.
    if (path === "/hormonios-femininos" || path.startsWith("/hormonios-femininos/")) {
      const resto = path.slice("/hormonios-femininos".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/hormonios-femininos/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "hormonios-femininos", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "hormonios-femininos", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Diuréticos MAGO: prévia educacional separada para Felipe
    // testar no Safari em 2026-12-25, fora da vitrine principal.
    // Sem dose, protocolo de secagem ou prescrição. Pagamento e
    // trava por código ainda não ligados.
    if (path === "/diureticos" || path.startsWith("/diureticos/")) {
      const resto = path.slice("/diureticos".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/diureticos/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "diureticos", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "diureticos", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Página principal de produtos MAGO: prévia pública para Felipe
    // testar no Safari em 2026-12-25. Compra ainda pelo WhatsApp;
    // pagamento e trava por código ainda não ligados.
    // Endereço curto para a bio (2026-12-25): /vitrine é o principal
    // pedido por Felipe, /guias e /g continuam funcionando; todos
    // servem a mesma vitrine de /produtos/. O redirect versionado
    // abaixo força o webview do Instagram a buscar a vitrine atual
    // (2026-12-26: Felipe não via o Guia Peptídeos UNDERGROUND pelo
    // link da bio), preservando produto e demais parâmetros.
    // A raiz continua sendo o login dos alunos.
    const prefixoVitrine = ["/produtos", "/vitrine", "/guias", "/g"].find(
      (p) => path === p || path.startsWith(p + "/"),
    );
    if (prefixoVitrine) {
      const resto = path.slice(prefixoVitrine.length);
      if (resto === "" || resto === "/") {
        const versaoVitrine = "vitrine-sem-instalar-20261229";
        if (url.searchParams.get("v") !== versaoVitrine) {
          const destino = new URL(url);
          destino.pathname = prefixoVitrine + "/";
          destino.searchParams.set("v", versaoVitrine);
          return new Response(null, {
            status: 302,
            headers: { Location: destino.pathname + destino.search, "Cache-Control": "no-store" },
          });
        }
        const index = serveHtmlComAtualizar(join(ROOT, "produtos", "index.html"), "no-store, no-cache, must-revalidate");
        if (index) return index;
      }
      if (resto === "/manifest.webmanifest") {
        const manifesto = serveArquivo(join(ROOT, "produtos", "manifest.webmanifest"), "public, max-age=86400");
        if (manifesto) return manifesto;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "produtos", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo de GIFs para aprovação do Felipe: endereço não listado,
    // sem link a partir do site. Não altera treinos nem GIFs dos alunos.
    if (path === "/comparativo-gifs-7f3k9x" || path.startsWith("/comparativo-gifs-7f3k9x/")) {
      const resto = path.slice("/comparativo-gifs-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-gifs-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-gifs", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "comparativo-gifs", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo dos GIFs do Douglas para aprovação do Felipe: endereço
    // não listado, sem link a partir do site. Os GIFs são os mesmos
    // arquivos da página dele, sem duplicar peso.
    if (path === "/comparativo-douglas-7f3k9x" || path.startsWith("/comparativo-douglas-7f3k9x/")) {
      const resto = path.slice("/comparativo-douglas-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-douglas-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-douglas", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        // GIFs propostos da auditoria ficam na pasta do comparativo;
        // os atuais são os mesmos arquivos da página do Douglas.
        const pasta = resto.startsWith("/assets/proposto-") ? "comparativo-douglas" : "douglasfreitas";
        const file = serveArquivo(join(ROOT, pasta, resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo dos GIFs da Ana Cecília para aprovação do Felipe:
    // endereço não listado, sem link a partir do site. Os GIFs atuais
    // são os mesmos arquivos da página dela; os propostos da auditoria
    // ficam na pasta do comparativo.
    if (path === "/comparativo-ana-cecilia-7f3k9x" || path.startsWith("/comparativo-ana-cecilia-7f3k9x/")) {
      const resto = path.slice("/comparativo-ana-cecilia-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-ana-cecilia-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-ana-cecilia", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const pasta = resto.startsWith("/assets/proposto-") ? "comparativo-ana-cecilia" : "anacecilia";
        const file = serveArquivo(join(ROOT, pasta, resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo dos GIFs da Thamyres S Motta para conferência do
    // Felipe: endereço não listado, sem link a partir do site. Os GIFs
    // são os mesmos arquivos da página dela.
    if (path === "/comparativo-thamyresmotta-7f3k9x" || path.startsWith("/comparativo-thamyresmotta-7f3k9x/")) {
      const resto = path.slice("/comparativo-thamyresmotta-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-thamyresmotta-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-thamyresmotta", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "thamyresmotta", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo do treino e dos GIFs do Eduardo dos Santos Alves para
    // avaliação do Felipe: endereço não listado, sem link a partir do
    // site. Os GIFs são os mesmos arquivos da página dele.
    if (path === "/comparativo-eduardoalves-7f3k9x" || path.startsWith("/comparativo-eduardoalves-7f3k9x/")) {
      const resto = path.slice("/comparativo-eduardoalves-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-eduardoalves-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-eduardoalves", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "eduardoalves", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }


    // Comparativo dos GIFs da Ana Carolina Rangel para conferência do
    // Felipe: endereço não listado, sem link a partir do site. Os GIFs
    // são os mesmos arquivos da página dela.
    if (path === "/comparativo-anarangel-7f3k9x" || path.startsWith("/comparativo-anarangel-7f3k9x/")) {
      const resto = path.slice("/comparativo-anarangel-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-anarangel-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-anarangel", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "anarangel", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Comparativo dos GIFs do Leonardo Teixeira para conferência do
    // Felipe: endereço não listado, sem link a partir do site. Os GIFs
    // são os mesmos arquivos da página dele.
    if (path === "/comparativo-leonardoteixeira-7f3k9x" || path.startsWith("/comparativo-leonardoteixeira-7f3k9x/")) {
      const resto = path.slice("/comparativo-leonardoteixeira-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-leonardoteixeira-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-leonardoteixeira", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "leonardoteixeira", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }


    // Comparativo dos GIFs do Leandro Barriga para conferência do
    // Felipe: endereço não listado, sem link a partir do site. Os GIFs
    // são os mesmos arquivos da página dele.
    if (path === "/comparativo-leandrobarriga-7f3k9x" || path.startsWith("/comparativo-leandrobarriga-7f3k9x/")) {
      const resto = path.slice("/comparativo-leandrobarriga-7f3k9x".length);
      if (resto === "") return new Response(null, { status: 302, headers: { Location: "/comparativo-leandrobarriga-7f3k9x/" } });
      if (resto === "/") {
        const index = serveArquivo(join(ROOT, "comparativo-leandrobarriga", "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, "leandrobarriga", resto), "public, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    // Página da aluna: /vitoriagomes -> /vitoriagomes/ (caminhos
    // relativos assets/... da página aprovada resolvem dentro da pasta).
    const m = /^\/([a-z0-9]+)(\/.*)?$/.exec(path);
    if (m) {
      const usuario = m[1];
      const resto = m[2] ?? "";
      // Manifesto do aluno (auditoria de instalação, 28/12/2026): público
      // (só nome, ícone e endereço da página dele) e com start_url na
      // página do próprio aluno — instalar a partir da página aberta abre
      // de volta nela, não na raiz/login. O escopo continua a raiz para o
      // login e o sair abrirem dentro do aplicativo instalado.
      const ALUNOS_MANIFESTO = ["anacecilia", "anarangel", "claudiobergami", "douglasfreitas", "eduardoalves", "leandrobarriga", "leonardoteixeira", "talitaramos", "thamyresbaumgratz", "thamyresmotta", "vitoriagomes"];
      if (resto === "/manifest.webmanifest" && (ALUNOS_MANIFESTO.includes(usuario) || !!alunoStudioNovo(usuario))) {
        return new Response(JSON.stringify({
          name: "MAGO",
          short_name: "MAGO",
          description: "Sua página de treino MAGO.",
          id: `/${usuario}/`,
          start_url: `/${usuario}/`,
          scope: "/",
          display: "standalone",
          background_color: "#f2f5f8",
          theme_color: "#111111",
          lang: "pt-BR",
          icons: [
            { src: "/assets/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/assets/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/assets/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        }), { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=86400", ...SEGURANCA } });
      }
      const logada = usuarioDaSessao(req);
      // Aluno novo do Studio: mesma URL /<login>/, página pelo modelo
      // único. Aluno atual: prioridade total ao fluxo de sempre abaixo.
      if (!(usuario in ALUNAS) && alunoStudioNovo(usuario)) {
        if (logada !== usuario && logada !== ADMIN_USUARIO)
          return new Response(null, { status: 302, headers: { Location: "/" } });
        if (logada !== ADMIN_USUARIO && acessoVencido(usuario)) return paginaAcessoVencido();
        if (resto === "") return new Response(null, { status: 302, headers: { Location: `/${usuario}/` } });
        if (resto === "/") {
          const template = serveArquivo(join(ROOT, "studio-aluno-template.html"), "no-store");
          if (template) return template;
        }
        return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
      }
      if (logada !== usuario) return new Response(null, { status: 302, headers: { Location: "/" } });
      if (acessoVencido(usuario)) return paginaAcessoVencido();
      if (resto === "") return new Response(null, { status: 302, headers: { Location: `/${usuario}/` } });
      if (resto === "/") {
        const index = serveHtmlComAtualizar(join(ROOT, usuario, "index.html"), "no-store");
        if (index) return index;
      }
      if (resto.startsWith("/assets/") && !resto.includes("..")) {
        const file = serveArquivo(join(ROOT, usuario, resto), "private, max-age=86400");
        if (file) return file;
      }
      return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
    }

    return new Response("Página não encontrada.", { status: 404, headers: SEGURANCA });
  },
});

console.log(`MAGO no ar em http://localhost:${server.port} | DATA_DIR=${DATA_DIR}`);
