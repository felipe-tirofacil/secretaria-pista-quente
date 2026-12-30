// MAGO Studio — backend isolado da dashboard do personal (Fase 1, itens 1–13
// do plano em mago-dashboard-previa-20261230/PLANO-DASHBOARD-MAGO.md).
//
// COMO PLUGAR NO server.ts (única alteração necessária lá, feita por quem
// integra — este módulo NÃO toca em nenhuma rota existente):
//
//   import { handleStudio } from "./studio-backend.ts";
//   // dentro do fetch(req), antes das rotas de página:
//   if (path === "/api/studio" || path.startsWith("/api/studio/")) {
//     return handleStudio(req, {
//       dataDir: DATA_DIR,                 // obrigatório: grava DATA_DIR/studio.json
//       root: ROOT,                        // obrigatório: lê treinos-painel.json e as pastas dos alunos (seed)
//       usuarioSessao: usuarioDaSessao,     // obrigatório p/ autorizar (admin = "felipecruz")
//       // ehAdmin: (req) => usuarioDaSessao(req) === ADMIN_USUARIO, // opcional; tem prioridade
//       enviarPushTreinador: (payload) => enviarPushMago(payload),
//       enviarPushAluno: (usuario, payload) =>
//         enviarPushMago(payload, undefined, loadPush().alunoSubs[usuario] ?? []),
//       hashSenha,                         // opcional; sem ele usa scrypt no mesmo formato salt:hash
//     });
//   }
//
// Contrato da dashboard (studio.html) reconciliado neste módulo por
// aliases: /resumo, /exercicios (=biblioteca), /exportar (=backup sem
// hashes), /relatorio/:login, /notificacoes/enviar, /guias/cortesia
// {login,guia}, PUT em alunos/:login/agenda|financeiro|acesso e
// /alunos/:login/duplicar {destinoLogin}. A página do aluno novo lê
// GET /api/studio/aluno/:login/publico (próprio aluno logado ou admin;
// mês bloqueado nunca expõe exercícios nem dados internos).
//
// Regras de segurança deste módulo:
// - Só administrador: sem usuarioSessao/ehAdmin no ctx, tudo é negado (401).
// - Senha/código nunca são gravados nem devolvidos em texto puro: só hash.
//   O código gerado aparece UMA vez, na resposta de criação/reset.
// - Persistência em DATA_DIR/studio.json com escrita atômica (tmp + rename,
//   modo 0600). Arquivo corrompido NÃO é sobrescrito: responde 500.
// - Seed idempotente: importa os 11 alunos de treinos-painel.json + pastas,
//   a biblioteca de GIFs e os guias; nunca apaga nem sobrescreve o que já
//   existe no studio.json, e não altera pastas/páginas dos alunos.
// - Corpo JSON limitado a 2,5 MB; campos validados e cortados por tamanho.

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, scryptSync } from "node:crypto";

// ---------------------------------------------------------------------------
// Interface com o servidor principal
// ---------------------------------------------------------------------------
export interface StudioPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}
export type StudioPushResult = number | { enviados?: number; removidos?: number; aparelhos?: number } | void;

export interface StudioContext {
  /** Pasta de dados persistente (DATA_DIR do server.ts). */
  dataDir: string;
  /** Raiz do repositório (ROOT do server.ts), para o seed ler treinos-painel.json. */
  root: string;
  /** Usuário da sessão atual (usuarioDaSessao do server.ts). */
  usuarioSessao?: (req: Request) => string | null | Promise<string | null>;
  /** Alternativa/complemento: decide se a requisição é do administrador. */
  ehAdmin?: (req: Request) => boolean | Promise<boolean>;
  /** Login do administrador quando ehAdmin não é passado. Padrão: "felipecruz". */
  adminUsuario?: string;
  /** Push para o treinador (enviarPushMago sem subsAlvo). */
  enviarPushTreinador?: (payload: StudioPushPayload) => Promise<StudioPushResult>;
  /** Push para um aluno pelo login (enviarPushMago com alunoSubs[usuario]). */
  enviarPushAluno?: (usuario: string, payload: StudioPushPayload) => Promise<StudioPushResult>;
  /** Hash de senha/código (hashSenha do server.ts). Sem ele: scrypt salt:hash. */
  hashSenha?: (senha: string) => string | Promise<string>;
  /** URL pública base para a mensagem de WhatsApp. Padrão: https://mago.tirofacil.com.br */
  baseUrl?: string;
  /** Relógio injetável (testes). */
  agora?: () => Date;
  /**
   * Espelha bloqueio/vencimento/senha nos alunos atuais (página e login
   * de sempre), para a dashboard não fingir um bloqueio que não vale.
   * Aluno novo do Studio não precisa: o studio.json é a fonte dele.
   */
  /** Fonte única alimentação/suplementos (arquivo do server.ts, mesma do aluno). */
  lerAlim?: (login: string) => Array<Record<string, any>>;
  salvarAlim?: (login: string, tipo: "alimentacao" | "suplementos", itens: Array<Record<string, any>>) => void;
  aoAlterarAcesso?: (login: string, mudanca: {
    bloqueado?: boolean;
    vencimento?: string | null;
    senhaHash?: string;
  }) => void | Promise<void>;
}

// ---------------------------------------------------------------------------
// Tipos do domínio
// ---------------------------------------------------------------------------
export type TemaStudio =
  | "padrao" | "preto-dourado" | "azul" | "verde" | "rosa" | "roxo"
  | "vermelho" | "laranja" | "azul-marinho" | "turquesa" | "vinho";

export interface ExercicioTreino {
  id: string;
  bibliotecaId?: string;
  nome: string;
  subtitulo: string;
  series: number | null;
  repeticoes: string;
  carga: string;
  descansoSegundos: number | null;
  descanso: string;
  tecnica: string;
  observacoes: string;
  gifUrl: string;
  doseOriginal?: string;
  paraQueServe?: string; passos?: string[]; respiracao?: string; cuidado?: string; adaptacao?: string; doseLinhas?: string[];
}
export interface DivisaoTreino {
  id: string;
  letra: string;
  titulo: string;
  tipo: "treino" | "cardio" | "hyrox" | "descanso";
  exercicios: ExercicioTreino[];
}
export interface MesTreino {
  id: string;
  numero: number | null;
  titulo: string;
  liberado: boolean;
  nota: string;
  cardio: { tipo: string; minutos: number | string | null; progressao: string };
  divisoes: DivisaoTreino[];
}
export interface AparenciaAluno {
  tema: TemaStudio;
  capaModo: "tres-fotos" | "uma-foto" | "padrao" | "propria";
  capaFotos: string[];
  capaFrase: string;
  papelParede: "feminino" | "masculino" | "gestacao" | "personalizado" | "nenhum";
  papelParedeUrl: string;
  papelParedeEscuroUrl: string;
  logoSobreCapa: true;
  atualizadoEm: string;
}
export interface ItemColecao {
  id: string;
  [chave: string]: string | number | boolean | null | string[] | Record<string, number>;
}
export interface AlunoStudio {
  id: string;
  login: string;
  slug: string;
  nome: string;
  nomeExibicao: string;
  whatsapp: string;
  email: string;
  nascimento: string;
  idade: string;
  altura: string;
  peso: string;
  objetivo: string;
  nivel: string;
  frequenciaSemana: number | null;
  observacoesInternas: string;
  restricoes: string;
  status: "ativo" | "arquivado";
  arquivadoEm: string | null;
  motivoArquivo: string;
  paginaExiste: boolean;
  origem: "seed" | "studio";
  acesso: {
    bloqueado: boolean;
    liberadoManualmente: boolean;
    vencimento: string | null;
    sessaoVersao: number;
    primeiroAcesso: string | null;
    ultimoAcesso: string | null;
    entradas: number;
    senhaHash?: string;
    codigoHash?: string;
    codigoGeradoEm?: string;
  };
  aparencia: AparenciaAluno;
  aparenciaOriginal: AparenciaAluno;
  treinoConfig: { organizacaoSemana: string; regras: string; cuidados: string };
  meses: MesTreino[];
  cardapio: {
    objetivo: string;
    macros: { kcal: number | null; proteina: number | null; carboidrato: number | null; gordura: number | null };
    refeicoes: ItemColecao[];
    observacoes: string;
    advertencia: string;
  };
  suplementos: ItemColecao[];
  agenda: ItemColecao[];
  avaliacoes: ItemColecao[];
  bloqueios: ItemColecao[];
  financeiro: ItemColecao[];
  plano: { tipo: "consultoria" | "so-treino" | "a-definir"; valor: number | null; inicio: string; vencimento: string; forma: string };
  frequencia: { id: string; data: string; treino: string; importada: boolean; fonte: string }[];
  registrosTreino: {
    id: string; treino: string; inicio: string; fim: string | null;
    duracaoSegundos: number | null; status: "em_andamento" | "finalizado"; observacao: string;
  }[];
  observacoes: { id: string; texto: string; treino: string; criadoEm: string; lida: boolean }[];
  pesos: { id: string; treino: string; exercicio: string; peso: string; criadoEm: string }[];
  criadoEm: string;
  atualizadoEm: string;
}
export interface ComparativoGif {
  id: string;
  atualUrl: string;
  propostoUrl: string;
  pegada: string;
  equipamento: string;
  apoio: string;
  fidelidade: "fiel" | "aproximado" | "pendente";
  status: "pendente" | "aprovado" | "rejeitado";
  criadoEm: string;
  decididoEm: string | null;
}
export interface ExercicioBiblioteca {
  id: string;
  nome: string;
  grupo: string;
  pegada: string;
  equipamento: string;
  apoio: string;
  gifUrl: string;
  videoUrl: string;
  fidelidade: "fiel" | "aproximado" | "pendente";
  favorito: boolean;
  observacoes: string;
  comparativos: ComparativoGif[];
  criadoEm: string;
  atualizadoEm: string;
}
export interface GuiaStudio {
  id: string;
  slug: string;
  nome: string;
  preco: number | null;
  descricao: string;
  capaUrl: string;
  ativo: boolean;
  acessoMeses: number;
  conteudo: { secoes: { id: string; titulo: string; cartoes: ItemColecao[] }[] };
  criadoEm: string;
  atualizadoEm: string;
}
export interface CortesiaGuia {
  id: string;
  guiaId: string;
  alunoId: string;
  email: string;
  codigoHash: string;
  status: "ativa" | "revogada";
  criadoEm: string;
  expiraEm: string;
}
export interface AcessoRegistro {
  id: string;
  alunoId: string;
  guiaId: string;
  cortesiaId: string;
  email: string;
  aparelho: string;
  navegador: string;
  ip: string;
  primeiroAcesso: string;
  ultimoAcesso: string;
  entradas: number;
  alertaCompartilhamento: boolean;
}
export interface MarcaPersonal {
  nome: string;
  personal: string;
  pix: string;
  frasesStory: string[];
  logoUrl: string;
  corPrimaria: string;
  corSecundaria: string;
  corDestaque: string;
  slogan: string;
  descricao: string;
  whatsapp: string;
  instagram: string;
  rodape: string;
}
export interface StudioStore {
  versao: 1;
  criadoEm: string;
  atualizadoEm: string;
  marca: MarcaPersonal;
  alunos: AlunoStudio[];
  biblioteca: ExercicioBiblioteca[];
  guias: GuiaStudio[];
  cortesias: CortesiaGuia[];
  acessos: AcessoRegistro[];
  notificacoes: {
    id: string; titulo: string; corpo: string; url: string; destino: string;
    alunosAlvo: number; enviados: number; aparelhos: number; criadoEm: string;
  }[];
  historico: { id: string; em: string; ator: string; acao: string; entidade: string; entidadeId: string; detalhe: string }[];
  seed: { importadoEm: string | null; alunos: string[]; fonte: string };
}

// ---------------------------------------------------------------------------
// Utilidades e validação
// ---------------------------------------------------------------------------
const TEMAS: TemaStudio[] = ["padrao", "preto-dourado", "azul", "verde", "rosa", "roxo", "vermelho", "laranja", "azul-marinho", "turquesa", "vinho"];
const SLUGS_RESERVADOS = new Set([
  "api", "painel", "studio", "vitrine", "produtos", "login", "sair", "comprar",
  "webhooks", "assets", "padroes", "biblioteca-mago", "cardapio-pratico",
  "desafio-21-dias", "guia-de-suplementos", "guia-canetinha", "rotina-lipedema",
  "receitas-proteicas", "hormonios-femininos", "diureticos", "shakes-proteicos",
  "peptideos-underground", "felipecruz", "healthz", "robots", "manifest", "mago", "colaterais-hormonais-femininos",
]);
const LIMITE_CORPO = 2_500_000;

class ErroHttp extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}
function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers },
  });
}
const idNovo = () => randomBytes(9).toString("hex");
const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
function texto(v: unknown, limite = 500): string {
  return String(v ?? "").trim().slice(0, limite);
}
function textoObrigatorio(v: unknown, campo: string, limite = 500): string {
  const t = texto(v, limite);
  if (!t) throw new ErroHttp(400, `Informe ${campo}.`);
  return t;
}
function numero(v: unknown, min: number, max: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  const bruto = String(v).trim();
  const n = Number(bruto.includes(",") ? bruto.replace(/\./g, "").replace(",", ".") : bruto);
  if (!Number.isFinite(n) || n < min || n > max) throw new ErroHttp(400, "Número fora do limite permitido.");
  return n;
}
function inteiro(v: unknown, min: number, max: number): number | null {
  const n = numero(v, min, max);
  return n === null ? null : Math.round(n);
}
function booleano(v: unknown, padrao = false): boolean {
  return typeof v === "boolean" ? v : padrao;
}
function dataIso(v: unknown, campo: string): string {
  const t = texto(v, 40);
  if (!t) return "";
  if (!/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/.test(t) || Number.isNaN(Date.parse(t)))
    throw new ErroHttp(400, `Data inválida em ${campo}. Use AAAA-MM-DD.`);
  return t.slice(0, 10);
}
function emailValido(v: unknown): string {
  const e = texto(v, 200).toLowerCase();
  if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new ErroHttp(400, "E-mail inválido.");
  return e;
}
function whatsappValido(v: unknown): string {
  const digitos = texto(v, 30).replace(/\D/g, "");
  if (digitos && (digitos.length < 10 || digitos.length > 15)) throw new ErroHttp(400, "WhatsApp inválido.");
  return digitos;
}
/** URL externa https, caminho interno ou imagem embutida (referência de capa). */
function referenciaImagem(v: unknown): string {
  const t = texto(v, 800_000);
  if (!t) return "";
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t)) return t;
  if (/^https:\/\/[^\s"'<>]+$/.test(t) && t.length <= 2000) return t;
  if (/^\/(?!\/)[^\s"'<>]*$/.test(t) && !t.includes("..") && t.length <= 2000) return t;
  throw new ErroHttp(400, "Referência de imagem inválida. Use endereço https, caminho interno ou imagem enviada.");
}
function urlSegura(v: unknown): string {
  const t = texto(v, 2000);
  if (!t) return "";
  if (/^https:\/\/[^\s"'<>]+$/.test(t) || (/^\/(?!\/)[^\s"'<>]*$/.test(t) && !t.includes(".."))) return t;
  throw new ErroHttp(400, "Endereço inválido.");
}
function slugify(nome: string): string {
  return nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function loginSugerido(nome: string): string {
  const particulas = new Set(["de", "da", "do", "das", "dos", "e"]);
  const partes = nome.trim().split(/\s+/).filter((p) => p.replace(/\./g, "").length > 1 && !particulas.has(p.toLowerCase()));
  const base = slugify(partes.slice(0, 2).join(" ") || nome);
  return base.slice(0, 40) || "aluno";
}
function codigoNovo(): string {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(randomBytes(8), (b) => alfabeto[b % alfabeto.length]).join("");
}
async function hashDoCtx(ctx: StudioContext, valor: string): Promise<string> {
  if (ctx.hashSenha) return ctx.hashSenha(valor);
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(valor, salt, 64).toString("hex")}`;
}
function hojeSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}
function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}
function somaMeses(iso: string, meses: number): string {
  const d = new Date(iso);
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d.toISOString();
}

// ---------------------------------------------------------------------------
// Persistência atômica + seed idempotente
// ---------------------------------------------------------------------------
function marcaPadrao(): MarcaPersonal {
  return {
    nome: "TEAM MAGO",
    personal: "Felipe Cruz",
    pix: "",
    frasesStory: [],
    logoUrl: "/assets/logo-mago.png",
    corPrimaria: "#1565d8", // azul padrão MAGO
    corSecundaria: "#0a0a0a", // preto
    corDestaque: "#d4af37", // dourado
    slogan: "TEAM MAGO",
    descricao: "",
    whatsapp: "5522988388160",
    instagram: "@felipecruzoficial",
    rodape: "Sistema criado e desenvolvido por Felipe Cruz",
  };
}
function aparenciaPadrao(agoraIso: string): AparenciaAluno {
  return {
    tema: "padrao", capaModo: "propria", capaFotos: [], capaFrase: "",
    papelParede: "feminino", papelParedeUrl: "", papelParedeEscuroUrl: "",
    logoSobreCapa: true, atualizadoEm: agoraIso,
  };
}
function storeVazia(agoraIso: string): StudioStore {
  return {
    versao: 1, criadoEm: agoraIso, atualizadoEm: agoraIso, marca: marcaPadrao(),
    alunos: [], biblioteca: [], guias: [], cortesias: [], acessos: [],
    notificacoes: [], historico: [], seed: { importadoEm: null, alunos: [], fonte: "" },
  };
}
function arquivoStore(ctx: StudioContext): string {
  return join(ctx.dataDir, "studio.json");
}
function carregarStore(ctx: StudioContext, agoraIso: string): StudioStore {
  const arquivo = arquivoStore(ctx);
  if (!existsSync(arquivo)) return storeVazia(agoraIso);
  let bruto: unknown;
  try {
    bruto = JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    throw new ErroHttp(500, "O arquivo studio.json está ilegível e não foi sobrescrito. Confira o backup antes de continuar.");
  }
  if (!ehObjeto(bruto) || bruto.versao !== 1) throw new ErroHttp(500, "Versão do studio.json não reconhecida; nada foi sobrescrito.");
  const base = storeVazia(agoraIso);
  return {
    ...base, ...(bruto as Partial<StudioStore>),
    marca: { ...marcaPadrao(), ...(ehObjeto(bruto.marca) ? bruto.marca : {}) },
    alunos: (Array.isArray(bruto.alunos) ? (bruto.alunos as AlunoStudio[]) : []).map((aluno) => ({
      ...aluno,
      agenda: Array.isArray(aluno.agenda) ? aluno.agenda : [],
      avaliacoes: Array.isArray(aluno.avaliacoes) ? aluno.avaliacoes : [],
      bloqueios: Array.isArray(aluno.bloqueios) ? aluno.bloqueios : [],
      financeiro: Array.isArray(aluno.financeiro) ? aluno.financeiro : [],
      suplementos: Array.isArray(aluno.suplementos) ? aluno.suplementos : [],
      meses: Array.isArray(aluno.meses) ? aluno.meses : [],
      frequencia: Array.isArray(aluno.frequencia) ? aluno.frequencia : [],
      registrosTreino: Array.isArray(aluno.registrosTreino) ? aluno.registrosTreino : [],
      observacoes: Array.isArray(aluno.observacoes) ? aluno.observacoes : [],
      pesos: Array.isArray(aluno.pesos) ? aluno.pesos : [],
    })),
    biblioteca: Array.isArray(bruto.biblioteca) ? (bruto.biblioteca as ExercicioBiblioteca[]) : [],
    guias: Array.isArray(bruto.guias) ? (bruto.guias as GuiaStudio[]) : [],
    cortesias: Array.isArray(bruto.cortesias) ? (bruto.cortesias as CortesiaGuia[]) : [],
    acessos: Array.isArray(bruto.acessos) ? (bruto.acessos as AcessoRegistro[]) : [],
    notificacoes: Array.isArray(bruto.notificacoes) ? (bruto.notificacoes as StudioStore["notificacoes"]) : [],
    historico: Array.isArray(bruto.historico) ? (bruto.historico as StudioStore["historico"]) : [],
    seed: ehObjeto(bruto.seed) ? (bruto.seed as StudioStore["seed"]) : base.seed,
  } as StudioStore;
}
function salvarStore(ctx: StudioContext, store: StudioStore, agoraIso: string): void {
  mkdirSync(ctx.dataDir, { recursive: true });
  store.atualizadoEm = agoraIso;
  const destino = arquivoStore(ctx);
  const temporario = `${destino}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
  writeFileSync(temporario, JSON.stringify(store, null, 2), { mode: 0o600 });
  renameSync(temporario, destino);
}
function registrarHistorico(store: StudioStore, ator: string, acao: string, entidade: string, entidadeId: string, detalhe: string, agoraIso: string): void {
  store.historico.push({ id: idNovo(), em: agoraIso, ator, acao, entidade, entidadeId, detalhe: detalhe.slice(0, 500) });
  if (store.historico.length > 2000) store.historico = store.historico.slice(-2000);
}

// Metadados dos 11 alunos atuais (mesmos do cadastro ALUNAS do server.ts;
// sem senha, sem código, sem dado sensível).
const ALUNOS_SEED: Record<string, { nome: string; objetivo: string; frequenciaSemana: number; idade?: string; altura?: string; peso?: string; arquivado?: boolean }> = {
  vitoriagomes: { nome: "Vitória Gomes Mota", objetivo: "Treino na gravidez", frequenciaSemana: 3, idade: "26 anos", altura: "1,58 m", peso: "66 kg" },
  thamyresbaumgratz: { nome: "Thamyres Baumgratz", objetivo: "Hipertrofia e redução de gordura", frequenciaSemana: 5, idade: "37 anos" },
  claudiobergami: { nome: "Claudio Bergami", objetivo: "Redução de gordura", frequenciaSemana: 4 },
  talitaramos: { nome: "Talita Ramos", objetivo: "Hipertrofia e redução de gordura", frequenciaSemana: 6, idade: "30 anos" },
  douglasfreitas: { nome: "Douglas Freitas", objetivo: "Redução de gordura e hipertrofia", frequenciaSemana: 6, idade: "31 anos" },
  anacecilia: { nome: "Ana Cecília Santana Beltrão Lima", objetivo: "Redução de gordura e hipertrofia", frequenciaSemana: 6, idade: "29 anos" },
  thamyresmotta: { nome: "Thamyres S Motta", objetivo: "Emagrecimento", frequenciaSemana: 6, idade: "35 anos" },
  eduardoalves: { nome: "Eduardo dos Santos Alves", objetivo: "Redução de gordura e hipertrofia", frequenciaSemana: 6, idade: "46 anos" },
  anarangel: { nome: "Ana Carolina Rangel", objetivo: "Emagrecimento", frequenciaSemana: 6, idade: "25 anos" },
  leonardoteixeira: { nome: "Leonardo Teixeira", objetivo: "Redução de gordura e construção de massa magra", frequenciaSemana: 5, arquivado: true },
  leandrobarriga: { nome: "Leandro Barriga", objetivo: "Emagrecer de forma saudável", frequenciaSemana: 5, idade: "45 anos", altura: "1,72 m", peso: "120 kg" },
};
const GUIAS_SEED: { slug: string; nome: string; preco: number }[] = [
  { slug: "cardapio-pratico", nome: "Cardápio Prático", preco: 47.77 },
  { slug: "biblioteca-mago", nome: "Biblioteca MAGO", preco: 37.7 },
  { slug: "desafio-21-dias", nome: "Desafio 21 Dias de Emagrecimento", preco: 37.7 },
  { slug: "guia-de-suplementos", nome: "Guia de Suplementos", preco: 37.7 },
  { slug: "guia-canetinha", nome: "Guia Prático para Quem Usa Canetinha", preco: 57.7 },
  { slug: "rotina-lipedema", nome: "Rotina para Lipedema", preco: 67.7 },
  { slug: "receitas-proteicas", nome: "Receitas Proteicas", preco: 47.7 },
  { slug: "hormonios-femininos", nome: "Hormônios Femininos", preco: 97.7 },
  { slug: "diureticos", nome: "Diuréticos", preco: 77.27 },
  { slug: "shakes-proteicos", nome: "Shakes Proteicos e Hipercalóricos", preco: 27.77 },
  { slug: "peptideos-underground", nome: "Guia Peptídeos UNDERGROUND", preco: 97.7 },
];

function exercicioDoSeed(bruto: Record<string, unknown>): ExercicioTreino {
  const dose = texto(bruto.dose, 600);
  const series = dose.match(/(\d+)\s*s[ée]ries?/i);
  const reps = dose.match(/(\d+(?:\s*a\s*\d+)?)\s*repeti/i);
  return {
    id: idNovo(), nome: texto(bruto.nome, 200) || "Exercício", subtitulo: "",
    series: series ? Math.min(30, Number(series[1])) : null,
    repeticoes: reps ? reps[1].replace(/\s+/g, " ") : "",
    carga: "", descansoSegundos: null, descanso: "", tecnica: "",
    observacoes: "", gifUrl: "", doseOriginal: dose,
  };
}
function mesDoSeed(bruto: Record<string, unknown>, liberado: boolean): MesTreino {
  const divisoesBrutas = Array.isArray(bruto.divisoes) ? bruto.divisoes : [];
  const notaPartes = [texto(bruto.nota, 1000), texto(bruto.detalhe, 1000), texto(bruto.resumo, 1000),
    ...(Array.isArray(bruto.linhas) ? bruto.linhas.map((l) => texto(l, 500)) : [])].filter(Boolean);
  return {
    id: idNovo(), numero: null, titulo: texto(bruto.titulo, 200) || "Mês de treino",
    liberado, nota: notaPartes.join("\n").slice(0, 3000),
    cardio: { tipo: "", minutos: null, progressao: "" },
    divisoes: divisoesBrutas.filter(ehObjeto).slice(0, 12).map((d) => ({
      id: idNovo(),
      letra: (texto(d.letra, 3) || "A").toUpperCase(),
      titulo: texto(d.nome, 200),
      tipo: "treino" as const,
      exercicios: (Array.isArray(d.exercicios) ? d.exercicios : []).filter(ehObjeto).slice(0, 40).map(exercicioDoSeed),
    })),
  };
}
function alunoBase(login: string, nome: string, agoraIso: string): AlunoStudio {
  const aparencia = aparenciaPadrao(agoraIso);
  return {
    id: idNovo(), login, slug: login, nome, nomeExibicao: nome,
    whatsapp: "", email: "", nascimento: "", idade: "", altura: "", peso: "",
    objetivo: "", nivel: "", frequenciaSemana: null, observacoesInternas: "", restricoes: "",
    status: "ativo", arquivadoEm: null, motivoArquivo: "", paginaExiste: false, origem: "studio",
    acesso: { bloqueado: false, liberadoManualmente: false, vencimento: null, sessaoVersao: 0, primeiroAcesso: null, ultimoAcesso: null, entradas: 0 },
    aparencia, aparenciaOriginal: { ...aparencia, capaFotos: [] },
    treinoConfig: { organizacaoSemana: "", regras: "", cuidados: "" },
    meses: [],
    cardapio: { objetivo: "", macros: { kcal: null, proteina: null, carboidrato: null, gordura: null }, refeicoes: [], observacoes: "", advertencia: "Este cardápio é uma orientação geral e não substitui uma dieta individualizada." },
    suplementos: [], agenda: [], avaliacoes: [], bloqueios: [], financeiro: [],
    plano: { tipo: "a-definir", valor: null, inicio: "", vencimento: "", forma: "" },
    frequencia: [], registrosTreino: [], observacoes: [], pesos: [],
    criadoEm: agoraIso, atualizadoEm: agoraIso,
  };
}
function grupoPorArquivo(nome: string): string {
  const n = nome.toLowerCase();
  if (/(glute|abdu|quadril|eleva.*pelv|bridge|hip)/.test(n)) return "Glúteo";
  if (/(agach|leg|extensora|afundo|bulgaro|hack|passada)/.test(n)) return "Quadríceps";
  if (/(flexora|stiff|terra|posterior|mesa|flex)/.test(n)) return "Posterior";
  if (/(supino|peito|crucifixo|fly)/.test(n)) return "Peito";
  if (/(puxada|remada|costas|barra-fixa|pull)/.test(n)) return "Costas";
  if (/(ombro|desenvolvimento|elevacao-lateral|elevacao-frontal)/.test(n)) return "Ombro";
  if (/(triceps|biceps|rosca)/.test(n)) return "Braço";
  if (/(panturrilha|gemeo)/.test(n)) return "Panturrilha";
  if (/(abdom|prancha|core)/.test(n)) return "Abdômen";
  return "A classificar";
}
/** Importa o que falta; devolve quantos registros novos entraram. Nunca apaga. */
function aplicarSeed(ctx: StudioContext, store: StudioStore, agoraIso: string): { alunosNovos: number; bibliotecaNova: number; guiasNovos: number } {
  let alunosNovos = 0, bibliotecaNova = 0, guiasNovos = 0;
  let planos: Record<string, unknown> = {};
  try {
    const bruto = JSON.parse(readFileSync(join(ctx.root, "treinos-painel.json"), "utf8"));
    if (ehObjeto(bruto)) planos = bruto;
  } catch { /* sem arquivo: seed só com metadados conhecidos */ }

  for (const [login, meta] of Object.entries(ALUNOS_SEED)) {
    if (store.alunos.some((a) => a.login === login || a.slug === login)) continue;
    const aluno = alunoBase(login, meta.nome, agoraIso);
    aluno.origem = "seed";
    aluno.objetivo = meta.objetivo;
    aluno.frequenciaSemana = meta.frequenciaSemana;
    aluno.idade = meta.idade ?? "";
    aluno.altura = meta.altura ?? "";
    aluno.peso = meta.peso ?? "";
    aluno.paginaExiste = existsSync(join(ctx.root, login, "index.html"));
    if (meta.arquivado) {
      aluno.status = "arquivado";
      aluno.arquivadoEm = agoraIso;
      aluno.motivoArquivo = "Acesso removido antes do MAGO Studio; página e histórico preservados.";
      aluno.acesso.bloqueado = true;
    }
    // Capa existente da pasta vira referência (sem copiar nem mover arquivo).
    try {
      const assets = readdirSync(join(ctx.root, login, "assets"));
      const capa = assets.find((f) => /^capa.*\.(jpg|jpeg|png|webp)$/i.test(f) && !/padrao/i.test(f));
      if (capa) aluno.aparencia.capaFotos = [`/${login}/assets/${capa}`];
      aluno.aparenciaOriginal = { ...aluno.aparencia, capaFotos: [...aluno.aparencia.capaFotos] };
    } catch { /* pasta sem assets */ }
    const plano = ehObjeto(planos[login]) ? (planos[login] as Record<string, unknown>) : {};
    if (ehObjeto(plano.atual)) aluno.meses.push(mesDoSeed(plano.atual, true));
    if (Array.isArray(plano.futuros))
      for (const futuro of plano.futuros.filter(ehObjeto).slice(0, 11)) aluno.meses.push(mesDoSeed(futuro, false));
    store.alunos.push(aluno);
    alunosNovos++;
  }

  try {
    const pasta = join(ctx.root, "biblioteca-mago", "assets-otimizados");
    for (const arquivo of readdirSync(pasta).filter((f) => /\.(webp|gif|png|jpg|jpeg)$/i.test(f)).slice(0, 600)) {
      const gifUrl = `/biblioteca-mago/assets-otimizados/${arquivo}`;
      if (store.biblioteca.some((e) => e.gifUrl === gifUrl)) continue;
      const nome = arquivo.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
      store.biblioteca.push({
        id: idNovo(), nome: nome.charAt(0).toUpperCase() + nome.slice(1),
        grupo: grupoPorArquivo(arquivo), pegada: "", equipamento: "", apoio: "",
        gifUrl, videoUrl: "", fidelidade: "pendente", favorito: false,
        observacoes: "Importado da biblioteca atual; conferir pegada e fidelidade.",
        comparativos: [], criadoEm: agoraIso, atualizadoEm: agoraIso,
      });
      bibliotecaNova++;
    }
  } catch { /* biblioteca ainda não existe na raiz */ }

  for (const guia of GUIAS_SEED) {
    if (store.guias.some((g) => g.slug === guia.slug)) continue;
    store.guias.push({
      id: idNovo(), slug: guia.slug, nome: guia.nome, preco: guia.preco, descricao: "",
      capaUrl: "", ativo: true, acessoMeses: 6, conteudo: { secoes: [] },
      criadoEm: agoraIso, atualizadoEm: agoraIso,
    });
    guiasNovos++;
  }

  if (alunosNovos || bibliotecaNova || guiasNovos || !store.seed.importadoEm) {
    store.seed = {
      importadoEm: store.seed.importadoEm ?? agoraIso,
      alunos: [...new Set([...store.seed.alunos, ...Object.keys(ALUNOS_SEED)])],
      fonte: "treinos-painel.json + pastas dos alunos",
    };
  }
  return { alunosNovos, bibliotecaNova, guiasNovos };
}

// ---------------------------------------------------------------------------
// Visões públicas (nunca vazam hash) e validações de domínio
// ---------------------------------------------------------------------------
function alunoPublico(aluno: AlunoStudio): Record<string, unknown> {
  const copia = JSON.parse(JSON.stringify(aluno)) as Record<string, unknown>;
  const acesso = copia.acesso as Record<string, unknown>;
  acesso.temSenha = Boolean(aluno.acesso.senhaHash);
  acesso.codigoPendente = Boolean(aluno.acesso.codigoHash);
  delete acesso.senhaHash;
  delete acesso.codigoHash;
  return copia;
}
function alunoResumo(aluno: AlunoStudio): Record<string, unknown> {
  const ultimoTreino = [...aluno.frequencia.map((f) => f.data), ...aluno.registrosTreino.filter((r) => r.status === "finalizado").map((r) => r.inicio.slice(0, 10))].sort().at(-1) ?? null;
  const mesLiberado = [...aluno.meses].reverse().find((m) => m.liberado) ?? aluno.meses[0];
  return {
    id: aluno.id, login: aluno.login, slug: aluno.slug, nome: aluno.nome, nomeExibicao: aluno.nomeExibicao,
    whatsapp: aluno.whatsapp, email: aluno.email, nascimento: aluno.nascimento,
    idade: aluno.idade, altura: aluno.altura, peso: aluno.peso,
    objetivo: aluno.objetivo, nivel: aluno.nivel, restricoes: aluno.restricoes,
    observacoes: aluno.observacoesInternas, observacoesInternas: aluno.observacoesInternas,
    status: aluno.status, arquivado: aluno.status === "arquivado",
    bloqueado: aluno.acesso.bloqueado, vencimento: aluno.acesso.vencimento || aluno.plano.vencimento || null,
    frequenciaSemana: aluno.frequenciaSemana, frequenciaSemanal: aluno.frequenciaSemana,
    mesAtual: mesLiberado?.titulo ?? "",
    ultimoTreino,
    diasSemTreinar: ultimoTreino ? Math.max(0, diasEntre(ultimoTreino, hojeSaoPaulo(new Date()))) : null,
    pagina: `/${aluno.slug}/`, url: `/${aluno.slug}/`,
    observacoesNovas: aluno.observacoes.filter((o) => !o.lida).length,
    mensagensNovas: aluno.observacoes.filter((o) => !o.lida).length,
    origem: aluno.origem,
    atualizadoEm: aluno.atualizadoEm,
  };
}
function acharAluno(store: StudioStore, ref: string): AlunoStudio {
  const aluno = store.alunos.find((a) => a.id === ref || a.login === ref || a.slug === ref);
  if (!aluno) throw new ErroHttp(404, "Aluno não encontrado.");
  return aluno;
}
const TEMA_POR_COR: Record<string, TemaStudio> = {
  "#1565d8": "padrao", "#0b3d91": "azul-marinho", "#0891b2": "azul",
  "#7c3aed": "roxo", "#9333ea": "roxo", "#db2777": "rosa", "#be185d": "vinho",
  "#dc2626": "vermelho", "#ea580c": "laranja", "#16a34a": "verde",
  "#0d9488": "turquesa", "#14120e": "preto-dourado",
};
const COR_POR_TEMA: Record<TemaStudio, string> = {
  padrao: "#1565d8", "preto-dourado": "#14120e", azul: "#0891b2",
  verde: "#16a34a", rosa: "#db2777", roxo: "#7c3aed", vermelho: "#dc2626",
  laranja: "#ea580c", "azul-marinho": "#0b3d91", turquesa: "#0d9488", vinho: "#be185d",
};
function validarAparencia(bruto: Record<string, unknown>, atual: AparenciaAluno, agoraIso: string): AparenciaAluno {
  const temaBruto = texto(bruto.tema, 30).toLowerCase();
  const tema = TEMA_POR_COR[temaBruto] ?? (temaBruto || atual.tema);
  if (!TEMAS.includes(tema as TemaStudio)) throw new ErroHttp(400, "Tema não reconhecido.");
  const capaModo = texto(bruto.capaModo, 20) || atual.capaModo;
  if (!["tres-fotos", "uma-foto", "padrao", "propria"].includes(capaModo)) throw new ErroHttp(400, "Modo de capa não reconhecido.");
  let capaFotos = atual.capaFotos;
  if (Array.isArray(bruto.capaFotos)) {
    if (bruto.capaFotos.length > 3) throw new ErroHttp(400, "A capa aceita no máximo 3 fotos.");
    capaFotos = bruto.capaFotos.map(referenciaImagem).filter(Boolean);
    if (capaModo === "tres-fotos" && capaFotos.length !== 3) throw new ErroHttp(400, "A capa de 3 fotos precisa das 3 referências.");
    if (capaModo === "uma-foto" && capaFotos.length !== 1) throw new ErroHttp(400, "A capa de 1 foto precisa de 1 referência.");
  }
  const papelParede = texto(bruto.papelParede, 20) || atual.papelParede;
  if (!["feminino", "masculino", "gestacao", "personalizado", "nenhum"].includes(papelParede)) throw new ErroHttp(400, "Papel de parede não reconhecido.");
  return {
    tema: tema as TemaStudio,
    capaModo: capaModo as AparenciaAluno["capaModo"],
    capaFotos,
    capaFrase: bruto.capaFrase === undefined && bruto.frase === undefined ? atual.capaFrase : texto(bruto.capaFrase ?? bruto.frase, 200),
    papelParede: papelParede as AparenciaAluno["papelParede"],
    papelParedeUrl: bruto.papelParedeUrl === undefined ? atual.papelParedeUrl : referenciaImagem(bruto.papelParedeUrl),
    papelParedeEscuroUrl: bruto.papelParedeEscuroUrl === undefined ? atual.papelParedeEscuroUrl : referenciaImagem(bruto.papelParedeEscuroUrl),
    logoSobreCapa: true, // regra do Felipe: a logo sobre a capa nunca sai
    atualizadoEm: agoraIso,
  };
}
function validarExercicio(bruto: Record<string, unknown>, atual?: ExercicioTreino): ExercicioTreino {
  return {
    id: atual?.id ?? idNovo(),
    bibliotecaId: texto(bruto.bibliotecaId ?? atual?.bibliotecaId, 60) || undefined,
    nome: textoObrigatorio(bruto.nome ?? atual?.nome, "o nome do exercício", 200),
    subtitulo: texto(bruto.subtitulo ?? atual?.subtitulo, 300),
    series: bruto.series === undefined ? (atual?.series ?? null) : inteiro(bruto.series, 1, 30),
    repeticoes: texto(bruto.repeticoes ?? atual?.repeticoes, 60),
    carga: texto(bruto.carga ?? atual?.carga, 80),
    descansoSegundos: bruto.descansoSegundos === undefined ? (atual?.descansoSegundos ?? null) : inteiro(bruto.descansoSegundos, 0, 3600),
    descanso: texto(bruto.descanso ?? atual?.descanso, 80),
    tecnica: texto(bruto.tecnica ?? atual?.tecnica, 120),
    observacoes: texto(bruto.observacoes ?? atual?.observacoes, 1000),
    gifUrl: bruto.gifUrl === undefined ? (atual?.gifUrl ?? "") : urlSegura(bruto.gifUrl),
    doseOriginal: atual?.doseOriginal,
    paraQueServe: texto(bruto.paraQueServe ?? bruto.forwhat ?? atual?.paraQueServe, 1000),
    passos: (Array.isArray(bruto.passos) ? bruto.passos : Array.isArray(bruto.steps) ? bruto.steps : atual?.passos ?? []).map((v) => texto(v, 500)).filter(Boolean).slice(0, 12),
    respiracao: texto(bruto.respiracao ?? bruto.breath ?? atual?.respiracao, 500),
    cuidado: texto(bruto.cuidado ?? bruto.care ?? atual?.cuidado, 500),
    adaptacao: texto(bruto.adaptacao ?? bruto.adapt ?? atual?.adaptacao, 500),
    doseLinhas: (Array.isArray(bruto.doseLinhas) ? bruto.doseLinhas : Array.isArray(bruto.dose) ? bruto.dose : atual?.doseLinhas ?? []).map((v) => texto(v, 200)).filter(Boolean).slice(0, 12),
  };
}
function validarDivisao(bruto: Record<string, unknown>, atual?: DivisaoTreino): DivisaoTreino {
  const letra = (texto(bruto.letra ?? atual?.letra, 3) || "A").toUpperCase();
  if (!/^[A-F]$/.test(letra)) throw new ErroHttp(400, "A divisão do treino vai de A a F.");
  const tipoBruto = texto(bruto.tipo ?? atual?.tipo, 20) || "treino";
  const tipo = tipoBruto === "musculacao" ? "treino" : tipoBruto;
  if (!["treino", "cardio", "hyrox", "descanso"].includes(tipo)) throw new ErroHttp(400, "Tipo de divisão não reconhecido.");
  const exerciciosBrutos = Array.isArray(bruto.exercicios) ? bruto.exercicios : null;
  if (exerciciosBrutos && exerciciosBrutos.length > 40) throw new ErroHttp(400, "No máximo 40 exercícios por divisão.");
  return {
    id: atual?.id ?? idNovo(), letra,
    titulo: texto(bruto.titulo ?? atual?.titulo, 200),
    tipo: tipo as DivisaoTreino["tipo"],
    exercicios: exerciciosBrutos
      ? exerciciosBrutos.filter(ehObjeto).map((e) => validarExercicio(e, atual?.exercicios.find((x) => x.id === e.id)))
      : (atual?.exercicios ?? []),
  };
}
function validarMes(bruto: Record<string, unknown>, atual?: MesTreino): MesTreino {
  const divisoesBrutas = Array.isArray(bruto.divisoes) ? bruto.divisoes : null;
  if (divisoesBrutas && divisoesBrutas.length > 12) throw new ErroHttp(400, "No máximo 12 divisões por mês.");
  const cardio = ehObjeto(bruto.cardio) ? bruto.cardio : {};
  return {
    id: atual?.id ?? idNovo(),
    numero: bruto.numero === undefined ? (atual?.numero ?? null) : inteiro(bruto.numero, 1, 24),
    titulo: textoObrigatorio(bruto.titulo ?? atual?.titulo, "o título do mês", 200),
    liberado: bruto.liberado === undefined ? (atual?.liberado ?? false) : booleano(bruto.liberado),
    nota: texto(bruto.nota ?? atual?.nota, 3000),
    cardio: {
      tipo: texto(cardio.tipo ?? atual?.cardio.tipo, 120),
      minutos: cardio.minutos === undefined ? (atual?.cardio.minutos ?? null)
        : (typeof cardio.minutos === "number" || /^\d+$/.test(texto(cardio.minutos, 40))
          ? inteiro(cardio.minutos, 0, 600) : texto(cardio.minutos, 40) || null),
      progressao: texto(cardio.progressao ?? atual?.cardio.progressao, 500),
    },
    divisoes: divisoesBrutas
      ? divisoesBrutas.filter(ehObjeto).map((d) => validarDivisao(d, atual?.divisoes.find((x) => x.id === d.id)))
      : (atual?.divisoes ?? []),
  };
}
const CAMPOS_COLECAO: Record<string, Record<string, "texto" | "numero" | "data" | "bool" | "lista" | "medidas">> = {
  agenda: { titulo: "texto", data: "data", hora: "texto", tipo: "texto", status: "texto", observacoes: "texto" },
  avaliacoes: { data: "data", peso: "numero", altura: "numero", cintura: "numero", quadril: "numero", peito: "numero", braco: "numero", coxa: "numero", gordura: "numero", medidas: "medidas", fotos: "lista", observacoes: "texto" },
  financeiro: { descricao: "texto", competencia: "texto", valor: "numero", vencimento: "data", pagoEm: "data", status: "texto", forma: "texto", observacoes: "texto" },
  refeicoes: { horario: "texto", nome: "texto", descricao: "texto", itens: "lista", kcal: "numero", proteina: "numero", carboidrato: "numero", gordura: "numero" },
  suplementos: { nome: "texto", dose: "texto", quando: "texto", observacoes: "texto" },
  cartoes: { titulo: "texto", texto: "texto", imagemUrl: "texto" },
  bloqueios: { data: "data", motivo: "texto" },
};
function validarItem(colecao: string, bruto: Record<string, unknown>, atual?: ItemColecao): ItemColecao {
  const campos = CAMPOS_COLECAO[colecao];
  if (!campos) throw new ErroHttp(400, "Coleção não reconhecida.");
  const item: ItemColecao = { id: texto(bruto.id, 80) || atual?.id || idNovo() };
  for (const [campo, tipo] of Object.entries(campos)) {
    let valor = bruto[campo] === undefined ? atual?.[campo] : bruto[campo];
    if (valor === undefined && colecao === "refeicoes" && campo === "horario") valor = bruto.titulo;
    if (valor === undefined && colecao === "refeicoes" && campo === "descricao") valor = bruto.texto;
    if (valor === undefined && colecao === "suplementos" && campo === "nome") valor = bruto.titulo;
    if (valor === undefined && colecao === "suplementos" && campo === "quando") valor = bruto.texto;
    if (tipo === "texto") item[campo] = campo === "imagemUrl" ? urlSegura(valor) : texto(valor, campo === "observacoes" || campo === "descricao" || campo === "texto" ? 2000 : 200);
    else if (tipo === "numero") item[campo] = numero(valor, -100000, 1000000);
    else if (tipo === "data") item[campo] = dataIso(valor, campo);
    else if (tipo === "bool") item[campo] = booleano(valor);
    else if (tipo === "lista") {
      const lista = Array.isArray(valor) ? valor : [];
      if (lista.length > 60) throw new ErroHttp(400, "Lista longa demais.");
      item[campo] = lista.map((v) => (colecao === "avaliacoes" ? referenciaImagem(v) : texto(v, 500))).filter(Boolean);
    } else if (tipo === "medidas") {
      const medidas: Record<string, number> = {};
      if (ehObjeto(valor)) {
        for (const [chave, medida] of Object.entries(valor).slice(0, 40)) {
          if (!/^[a-zA-Z][a-zA-Z0-9_ ]{0,40}$/.test(chave)) continue;
          const n = numero(medida, 0, 1000);
          if (n !== null) medidas[chave] = n;
        }
      }
      item[campo] = medidas;
    }
  }
  return item;
}
function mensagemAcesso(ctx: StudioContext, aluno: AlunoStudio, codigo: string): { mensagem: string; whatsappUrl: string } {
  const base = (ctx.baseUrl ?? "https://mago.tirofacil.com.br").replace(/\/$/, "");
  const primeiroNome = aluno.nome.split(/\s+/)[0];
  const mensagem = [
    `Olá, ${primeiroNome}! Seu acesso ao TEAM MAGO está pronto.`,
    `Entre por aqui: ${base}/`,
    `Login: ${aluno.login}`,
    `Código de primeiro acesso: ${codigo}`,
    "No primeiro acesso você cria a sua senha. Qualquer dúvida, me chama aqui.",
  ].join("\n");
  const whatsappUrl = aluno.whatsapp ? `https://wa.me/${aluno.whatsapp.startsWith("55") ? aluno.whatsapp : `55${aluno.whatsapp}`}?text=${encodeURIComponent(mensagem)}` : "";
  return { mensagem, whatsappUrl };
}
function clonarEstrutura(origem: AlunoStudio, destino: AlunoStudio, incluir: string[], agoraIso: string): void {
  const copia = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  if (incluir.includes("treinos")) {
    destino.meses = copia(origem.meses);
    for (const mes of destino.meses) {
      mes.id = idNovo();
      for (const divisao of mes.divisoes) {
        divisao.id = idNovo();
        for (const exercicio of divisao.exercicios) exercicio.id = idNovo();
      }
    }
    destino.treinoConfig = copia(origem.treinoConfig);
  }
  if (incluir.includes("cardapio")) {
    destino.cardapio = copia(origem.cardapio);
    for (const refeicao of destino.cardapio.refeicoes) refeicao.id = idNovo();
  }
  if (incluir.includes("suplementos")) {
    destino.suplementos = copia(origem.suplementos);
    for (const item of destino.suplementos) item.id = idNovo();
  }
  if (incluir.includes("aparencia")) destino.aparencia = { ...copia(origem.aparencia), atualizadoEm: agoraIso };
}
function aplicarCamposAluno(aluno: AlunoStudio, corpo: Record<string, unknown>): void {
  if (corpo.nome !== undefined) aluno.nome = textoObrigatorio(corpo.nome, "o nome completo", 200);
  if (corpo.nomeExibicao !== undefined) aluno.nomeExibicao = texto(corpo.nomeExibicao, 120) || aluno.nome;
  if (corpo.whatsapp !== undefined) aluno.whatsapp = whatsappValido(corpo.whatsapp);
  if (corpo.email !== undefined) aluno.email = emailValido(corpo.email);
  if (corpo.nascimento !== undefined) aluno.nascimento = dataIso(corpo.nascimento, "nascimento");
  if (corpo.idade !== undefined) aluno.idade = texto(corpo.idade, 30);
  if (corpo.altura !== undefined) aluno.altura = texto(corpo.altura, 30);
  if (corpo.peso !== undefined) aluno.peso = texto(corpo.peso, 30);
  if (corpo.objetivo !== undefined) aluno.objetivo = texto(corpo.objetivo, 300);
  if (corpo.nivel !== undefined) aluno.nivel = texto(corpo.nivel, 80);
  if (corpo.frequenciaSemana !== undefined || corpo.frequenciaSemanal !== undefined)
    aluno.frequenciaSemana = inteiro(corpo.frequenciaSemana ?? corpo.frequenciaSemanal, 1, 7);
  if (corpo.observacoesInternas !== undefined) aluno.observacoesInternas = texto(corpo.observacoesInternas, 3000);
  else if (typeof corpo.observacoes === "string") aluno.observacoesInternas = texto(corpo.observacoes, 3000);
  if (corpo.restricoes !== undefined) aluno.restricoes = texto(corpo.restricoes, 2000);
  if (ehObjeto(corpo.treinoConfig)) {
    aluno.treinoConfig = {
      organizacaoSemana: texto(corpo.treinoConfig.organizacaoSemana ?? aluno.treinoConfig.organizacaoSemana, 3000),
      regras: texto(corpo.treinoConfig.regras ?? aluno.treinoConfig.regras, 5000),
      cuidados: texto(corpo.treinoConfig.cuidados ?? aluno.treinoConfig.cuidados, 5000),
    };
  }
  if (ehObjeto(corpo.plano)) {
    const tipoBruto = texto(corpo.plano.tipo ?? aluno.plano.tipo, 20);
    const tipo = tipoBruto === "treino" ? "so-treino" : tipoBruto;
    if (!["consultoria", "so-treino", "a-definir"].includes(tipo)) throw new ErroHttp(400, "Tipo de plano não reconhecido.");
    aluno.plano = {
      tipo: tipo as AlunoStudio["plano"]["tipo"],
      valor: corpo.plano.valor === undefined ? aluno.plano.valor : numero(corpo.plano.valor, 0, 100000),
      inicio: corpo.plano.inicio === undefined ? aluno.plano.inicio : dataIso(corpo.plano.inicio, "início do plano"),
      vencimento: corpo.plano.vencimento === undefined ? aluno.plano.vencimento : dataIso(corpo.plano.vencimento, "vencimento"),
      forma: texto(corpo.plano.forma ?? aluno.plano.forma, 80),
    };
  }
}

// ---------------------------------------------------------------------------
// Dashboard, alertas e relatórios
// ---------------------------------------------------------------------------
function ultimoDiaTreino(aluno: AlunoStudio): string | null {
  return [...aluno.frequencia.map((f) => f.data),
    ...aluno.registrosTreino.filter((r) => r.status === "finalizado").map((r) => r.inicio.slice(0, 10))].sort().at(-1) ?? null;
}
function montarDashboard(store: StudioStore, agora: Date): Record<string, unknown> {
  const hoje = hojeSaoPaulo(agora);
  const mesAtual = hoje.slice(0, 7);
  const ativos = store.alunos.filter((a) => a.status === "ativo");
  const alertas: { tipo: string; nivel: string; alunoId: string; login: string; nome: string; detalhe: string; mensagem: string }[] = [];
  const alerta = (tipo: string, nivel: string, aluno: AlunoStudio, detalhe: string) =>
    alertas.push({ tipo, nivel, alunoId: aluno.id, login: aluno.login, nome: aluno.nome, detalhe, mensagem: detalhe });
  let receitaMes = 0, pendenteMes = 0;
  for (const aluno of store.alunos) {
    for (const item of aluno.financeiro) {
      const valor = typeof item.valor === "number" ? item.valor : 0;
      if (String(item.pagoEm ?? "").startsWith(mesAtual)) receitaMes += valor;
      else if (String(item.vencimento ?? "").startsWith(mesAtual) && item.status !== "pago") pendenteMes += valor;
    }
  }
  for (const aluno of ativos) {
    const ultimo = ultimoDiaTreino(aluno);
    if (ultimo && diasEntre(ultimo, hoje) >= 3)
      alerta("sem-treinar", diasEntre(ultimo, hoje) >= 7 ? "vermelho" : "ambar", aluno, `${diasEntre(ultimo, hoje)} dias sem treinar (último em ${ultimo}).`);
    const vencimento = aluno.acesso.vencimento || aluno.plano.vencimento;
    if (vencimento) {
      const dias = diasEntre(hoje, vencimento);
      if (dias < 0) alerta("vencido", "vermelho", aluno, `Acesso vencido em ${vencimento}.`);
      else if (dias <= 7) alerta("vencendo", "ambar", aluno, `Vence em ${dias} dia(s), em ${vencimento}.`);
    }
    if (aluno.nascimento) {
      const [, mes, dia] = aluno.nascimento.split("-");
      const ano = Number(hoje.slice(0, 4));
      let proximo = `${ano}-${mes}-${dia}`;
      if (diasEntre(hoje, proximo) < 0) proximo = `${ano + 1}-${mes}-${dia}`;
      const dias = diasEntre(hoje, proximo);
      if (dias <= 7) alerta("aniversario", "azul", aluno, dias === 0 ? "Aniversário hoje." : `Aniversário em ${dias} dia(s).`);
    }
    for (const registro of aluno.registrosTreino)
      if (registro.status === "em_andamento" && agora.getTime() - Date.parse(registro.inicio) > 4 * 3600_000)
        alerta("treino-aberto", "vermelho", aluno, `Treino ${registro.treino} aberto há mais de 4 horas.`);
    const novas = aluno.observacoes.filter((o) => !o.lida).length;
    if (novas) alerta("mensagem", "azul", aluno, `${novas} mensagem(ns) nova(s).`);
    if (store.acessos.some((a) => a.alunoId === aluno.id && a.alertaCompartilhamento))
      alerta("compartilhamento", "vermelho", aluno, "Possível compartilhamento de acesso: outro aparelho/IP entrou.");
  }
  return {
    hoje,
    totais: {
      alunosAtivos: ativos.length,
      alunosArquivados: store.alunos.length - ativos.length,
      treinaramHoje: ativos.filter((a) => ultimoDiaTreino(a) === hoje).length,
      vencemEm7Dias: alertas.filter((a) => a.tipo === "vencendo").length,
      vencidos: alertas.filter((a) => a.tipo === "vencido").length,
      receitaMes, pendenteMes,
      biblioteca: store.biblioteca.length,
      guias: store.guias.length,
    },
    alertas,
    alunos: store.alunos.map(alunoResumo),
    marca: store.marca,
  };
}
function relatorioAluno(aluno: AlunoStudio, dias: number, agora: Date): Record<string, unknown> {
  const desde = new Date(agora.getTime() - dias * 86_400_000).toISOString().slice(0, 10);
  const hoje = hojeSaoPaulo(agora);
  const frequenciaPeriodo = aluno.frequencia.filter((f) => f.data >= desde);
  const registros = aluno.registrosTreino.filter((r) => r.inicio.slice(0, 10) >= desde);
  const porMes: Record<string, number> = {};
  for (const f of aluno.frequencia) porMes[f.data.slice(0, 7)] = (porMes[f.data.slice(0, 7)] ?? 0) + 1;
  // Calendário da dashboard: frequência importada + treinos finalizados,
  // sem duplicar o dia.
  const diasMapa = new Map<string, { data: string; treino: string; importada: boolean }>();
  for (const f of aluno.frequencia) diasMapa.set(f.data, { data: f.data, treino: f.treino, importada: f.importada });
  for (const r of aluno.registrosTreino.filter((x) => x.status === "finalizado")) {
    const data = r.inicio.slice(0, 10);
    if (!diasMapa.has(data)) diasMapa.set(data, { data, treino: r.treino, importada: false });
  }
  const frequencia = [...diasMapa.values()].sort((a, b) => a.data.localeCompare(b.data));
  const inicioSemana = new Date(`${hoje}T12:00:00Z`);
  inicioSemana.setUTCDate(inicioSemana.getUTCDate() - inicioSemana.getUTCDay());
  const semanaDesde = inicioSemana.toISOString().slice(0, 10);
  const mesLiberado = [...aluno.meses].reverse().find((m) => m.liberado) ?? aluno.meses[0];
  const ultimaAvaliacao = [...aluno.avaliacoes].sort((a, b) => String(b.data).localeCompare(String(a.data)))[0] ?? null;
  const ultimoRegistro = [...aluno.registrosTreino].sort((a, b) => b.inicio.localeCompare(a.inicio))[0] ?? null;
  return {
    aluno: alunoResumo(aluno), dias, desde,
    mesAtual: mesLiberado?.titulo ?? "",
    diasTreinados: frequencia.length,
    diasNaSemana: frequencia.filter((f) => f.data >= semanaDesde).length,
    diasNoMes: frequencia.filter((f) => f.data.startsWith(hoje.slice(0, 7))).length,
    ultimoTreino: ultimoRegistro ? { inicio: ultimoRegistro.inicio, treino: ultimoRegistro.treino } : (frequencia.at(-1) ? { inicio: frequencia.at(-1)!.data } : null),
    ultimaAvaliacao,
    pendentes: aluno.financeiro.filter((i) => i.status !== "pago").length,
    treinosNoPeriodo: frequenciaPeriodo.length + registros.filter((r) => r.status === "finalizado").length,
    frequencia, frequenciaPorMes: porMes, registros,
    pesos: aluno.pesos.slice(-200),
    avaliacoes: aluno.avaliacoes,
    financeiro: aluno.financeiro,
    plano: aluno.plano,
    observacoes: aluno.observacoes.slice(-100),
  };
}


// ---------------------------------------------------------------------------
// Visões reconciliadas com studio.html / studio-aluno-template.html
// ---------------------------------------------------------------------------
function marcaPublica(marca: MarcaPersonal): Record<string, unknown> {
  return { ...marca, cor: marca.corPrimaria, frases: marca.frasesStory };
}
function exercicioBibliotecaPublico(exercicio: ExercicioBiblioteca): Record<string, unknown> {
  return { ...exercicio, explicacao: exercicio.observacoes };
}
function aparenciaDashboard(aparencia: AparenciaAluno): Record<string, unknown> {
  return {
    ...aparencia,
    tema: COR_POR_TEMA[aparencia.tema] ?? "#1565d8",
    temaNome: aparencia.tema,
    frase: aparencia.capaFrase,
    fotos: aparencia.capaFotos,
  };
}
/** Motivo do bloqueio do aluno do Studio, ou null se pode entrar. */
export function acessoStudioNegado(aluno: AlunoStudio, agora = new Date()): string | null {
  if (aluno.status === "arquivado") return "Seu acesso foi pausado. Fale com o treinador para voltar a treinar.";
  if (aluno.acesso.bloqueado) return "Seu acesso está bloqueado. Fale com o treinador para liberar seu treino.";
  const vencimento = aluno.acesso.vencimento || aluno.plano.vencimento;
  if (vencimento && !aluno.acesso.liberadoManualmente && hojeSaoPaulo(agora) > vencimento.slice(0, 10))
    return "Seu acesso venceu. Fale com o treinador para renovar seu acesso ao treino.";
  return null;
}
function alunoTemplatePublico(store: StudioStore, aluno: AlunoStudio, agora: Date): Record<string, unknown> {
  const mesesOrdenados = aluno.meses.map((mes, indice) => ({ mes, numero: mes.numero ?? indice + 1 }));
  const atual = [...mesesOrdenados].reverse().find(({ mes }) => mes.liberado) ?? mesesOrdenados[0];
  const vencimento = aluno.acesso.vencimento || aluno.plano.vencimento || "";
  const diasRestantes = vencimento ? diasEntre(hojeSaoPaulo(agora), vencimento.slice(0, 10)) : null;
  return {
    login: aluno.login, slug: aluno.slug,
    nome: aluno.nome, nomeExibicao: aluno.nomeExibicao,
    primeiroNome: aluno.nomeExibicao.split(/\s+/)[0] || aluno.nome.split(/\s+/)[0],
    objetivo: aluno.objetivo, nivel: aluno.nivel,
    idade: aluno.idade, altura: aluno.altura, peso: aluno.peso,
    frequenciaSemana: aluno.frequenciaSemana,
    sexo: aluno.aparencia.papelParede === "masculino" ? "masculino" : "feminino",
    mesAtual: atual?.mes.titulo ?? "Treino atual",
    // Mês bloqueado expõe só título/nota: exercício de mês futuro nunca sai.
    meses: mesesOrdenados.map(({ mes, numero }) => ({
      numero, titulo: mes.titulo, descricao: mes.nota, nota: mes.nota, liberado: mes.liberado,
    })),
    treinos: (atual?.mes.divisoes ?? []).map((divisao) => ({
      letra: divisao.letra, nome: divisao.titulo, titulo: divisao.titulo, tipo: divisao.tipo,
      exercicios: divisao.exercicios,
    })),
    treinoConfig: aluno.treinoConfig,
    regras: aluno.treinoConfig.regras, cuidados: aluno.treinoConfig.cuidados,
    cardapio: { ...aluno.cardapio, suplementos: aluno.suplementos },
    suplementos: aluno.suplementos,
    aparencia: aluno.aparencia,
    capaUrl: aluno.aparencia.capaFotos[0] ?? "",
    logoUrl: store.marca.logoUrl,
    fundoUrl: aluno.aparencia.papelParedeUrl || (aluno.aparencia.papelParede === "masculino" ? "/assets/fundo-masculino-padrao.webp" : aluno.aparencia.papelParede === "nenhum" ? "" : "/assets/fundo-feminino-padrao.webp"),
    fundoEscuroUrl: aluno.aparencia.papelParedeEscuroUrl || (aluno.aparencia.papelParede === "masculino" ? "/assets/fundo-masculino-padrao-escuro.webp" : aluno.aparencia.papelParede === "nenhum" ? "" : "/assets/fundo-feminino-padrao-escuro-v1.webp"),
    tema: aluno.aparencia.tema,
    // No template, whatsapp é o do treinador (botão "Falar com o Felipe").
    whatsapp: store.marca.whatsapp,
    frequencia: aluno.frequencia,
    financeiro: {
      status: aluno.plano.tipo === "a-definir" ? "A definir com o Felipe" : aluno.financeiro.some((i) => i.status !== "pago") ? "Pagamento pendente" : "Pago · acesso ativo",
      valor: aluno.plano.valor ? `R$ ${Number(aluno.plano.valor).toFixed(2).replace(".", ",")}` : "",
      inicio: aluno.plano.inicio ? aluno.plano.inicio.slice(0, 10).split("-").reverse().join("/") : "",
      vencimento: vencimento ? vencimento.slice(0, 10).split("-").reverse().join("/") : "",
      diasRestantes: diasRestantes === null ? "" : String(Math.max(0, diasRestantes)),
      rotina: atual?.mes.titulo ?? "",
    },
    plano: { tipo: aluno.plano.tipo, vencimento: aluno.plano.vencimento },
    marca: marcaPublica(store.marca),
  };
}
function treinosDashboard(aluno: AlunoStudio): Record<string, unknown> {
  const meses = aluno.meses.map((mes, indice) => ({
    ...mes,
    numero: mes.numero ?? indice + 1,
    treinos: mes.divisoes.map((divisao) => ({
      ...divisao,
      nome: divisao.titulo,
      tipo: divisao.tipo === "treino" ? "musculacao" : divisao.tipo,
      cardio: { tipo: mes.cardio.tipo, minutos: mes.cardio.minutos ?? "" },
    })),
  }));
  const liberados = meses.filter((m) => m.liberado).map((m) => m.numero);
  return {
    meses,
    mesLiberado: liberados.length ? Math.max(...liberados) : 1,
    organizacaoSemana: aluno.treinoConfig.organizacaoSemana,
    regras: aluno.treinoConfig.regras,
    cuidados: aluno.treinoConfig.cuidados,
    treinoConfig: aluno.treinoConfig,
  };
}

// ---------------------------------------------------------------------------
// Handler principal
// ---------------------------------------------------------------------------
const filas = new Map<string, Promise<unknown>>();
export function handleStudio(req: Request, ctx: StudioContext): Promise<Response> {
  const anterior = filas.get(ctx.dataDir) ?? Promise.resolve();
  const atual = anterior.catch(() => undefined).then(() => handleStudioInterno(req, ctx));
  filas.set(ctx.dataDir, atual);
  return atual;
}

async function handleStudioInterno(req: Request, ctx: StudioContext): Promise<Response> {
  const agora = ctx.agora ? ctx.agora() : new Date();
  const agoraIso = agora.toISOString();
  try {
    const url = new URL(req.url);
    let segmentos = url.pathname.replace(/^\/api\/studio\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    const metodo = req.method.toUpperCase();

    // Página do aluno novo: só o próprio aluno logado ou o administrador.
    const loginPublico = segmentos[0] === "aluno" && segmentos[2] === "publico"
      ? segmentos[1]
      : segmentos[0] === "aluno" && segmentos[1] === "publico"
        ? texto(url.searchParams.get("login"), 80)
        : "";
    if (loginPublico) {
      if (metodo !== "GET") throw new ErroHttp(405, "Método não permitido.");
      const usuario = ctx.usuarioSessao ? await ctx.usuarioSessao(req) : null;
      if (!usuario) return json({ ok: false, message: "Entre de novo para ver a sua página." }, 401);
      const ehAdminPublico = ctx.ehAdmin ? await ctx.ehAdmin(req) : usuario === (ctx.adminUsuario ?? "felipecruz");
      if (usuario !== loginPublico && !ehAdminPublico)
        return json({ ok: false, message: "Esta página é de outro aluno." }, 403);
      const storePublico = carregarStore(ctx, agoraIso);
      const seedPublico = aplicarSeed(ctx, storePublico, agoraIso);
      if (seedPublico.alunosNovos + seedPublico.bibliotecaNova + seedPublico.guiasNovos > 0 || !existsSync(arquivoStore(ctx)))
        salvarStore(ctx, storePublico, agoraIso);
      const alunoPublicoReq = storePublico.alunos.find((a) => a.login === loginPublico || a.slug === loginPublico);
      if (!alunoPublicoReq) return json({ ok: false, message: "Aluno não encontrado." }, 404);
      const negado = acessoStudioNegado(alunoPublicoReq, agora);
      if (negado && !ehAdminPublico) return json({ ok: false, message: negado }, 403);
      return json({ ok: true, aluno: alunoTemplatePublico(storePublico, alunoPublicoReq, agora) });
    }

    // Autorização: só administrador, sempre.
    let ator = "";
    if (ctx.ehAdmin) {
      if (!(await ctx.ehAdmin(req))) return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      ator = (ctx.usuarioSessao ? await ctx.usuarioSessao(req) : null) ?? ctx.adminUsuario ?? "felipecruz";
    } else if (ctx.usuarioSessao) {
      const usuario = await ctx.usuarioSessao(req);
      if (!usuario || usuario !== (ctx.adminUsuario ?? "felipecruz"))
        return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
      ator = usuario;
    } else {
      return json({ ok: false, message: "Painel restrito ao treinador." }, 401);
    }

    let corpo: Record<string, unknown> = {};
    if (["POST", "PUT", "PATCH", "DELETE"].includes(metodo)) {
      const tamanho = Number(req.headers.get("content-length") ?? 0);
      if (tamanho > LIMITE_CORPO) return json({ ok: false, message: "Envio grande demais." }, 413);
      const bruto = await req.text();
      if (bruto.length > LIMITE_CORPO) return json({ ok: false, message: "Envio grande demais." }, 413);
      if (bruto.trim()) {
        try { corpo = JSON.parse(bruto); } catch { return json({ ok: false, message: "JSON inválido." }, 400); }
        if (!ehObjeto(corpo)) return json({ ok: false, message: "Corpo inválido." }, 400);
      }
    }

    // Aliases do contrato da dashboard (studio.html) para as rotas internas.
    if (segmentos[0] === "exportar") segmentos = ["backup"];
    else if (segmentos[0] === "exercicios") {
      segmentos = ["biblioteca", ...segmentos.slice(1)];
      if (corpo.explicacao !== undefined && corpo.observacoes === undefined)
        corpo.observacoes = corpo.explicacao;
    } else if (segmentos[0] === "notificacoes" && segmentos[1] === "enviar") {
      segmentos = ["notificacoes"];
      if (corpo.corpo === undefined) corpo.corpo = corpo.mensagem;
      if (corpo.alunoId === undefined && corpo.login) corpo.alunoId = corpo.login;
    } else if (segmentos[0] === "guias" && segmentos[1] === "cortesia" && metodo === "POST") {
      const guiaRef = texto(corpo.guia ?? corpo.guiaId ?? corpo.slug, 80);
      if (!guiaRef) throw new ErroHttp(400, "Escolha o guia da cortesia.");
      if (corpo.alunoId === undefined && corpo.login) corpo.alunoId = corpo.login;
      segmentos = ["guias", guiaRef, "cortesia"];
    } else if (segmentos[0] === "alunos" && segmentos[2] === "duplicar" && metodo === "POST") {
      const destino = texto(corpo.destinoLogin ?? corpo.destinoId ?? corpo.destino, 80);
      if (!destino) throw new ErroHttp(400, "Escolha o aluno que vai receber a cópia.");
      corpo.origemId = segmentos[1];
      if (!Array.isArray(corpo.incluir)) {
        corpo.incluir = [
          ...(corpo.treino === false ? [] : ["treinos"]),
          ...(corpo.cardapio === false ? [] : ["cardapio", "suplementos"]),
        ];
      }
      segmentos = ["alunos", destino, "duplicar-estrutura"];
    } else if (segmentos[0] === "alunos" && segmentos[2] === "limpar-testes") {
      if (corpo.confirmar === undefined) corpo.confirmar = true; // a tela já confirmou
    }

    const store = carregarStore(ctx, agoraIso);
    const seed = aplicarSeed(ctx, store, agoraIso);
    let alterou = seed.alunosNovos + seed.bibliotecaNova + seed.guiasNovos > 0 || !existsSync(arquivoStore(ctx));
    const marcar = (acao: string, entidade: string, entidadeId: string, detalhe: string) => {
      alterou = true;
      registrarHistorico(store, ator, acao, entidade, entidadeId, detalhe, agoraIso);
    };
    const concluir = (resposta: Response): Response => {
      if (alterou) salvarStore(ctx, store, agoraIso);
      return resposta;
    };
    const [raiz, p1, p2, p3, p4, p5, p6] = segmentos;

    // --- Dashboard / seed / marca / histórico / backup ---------------------
    if (!raiz || raiz === "dashboard") {
      if (metodo !== "GET") throw new ErroHttp(405, "Método não permitido.");
      return concluir(json({ ok: true, dashboard: montarDashboard(store, agora), seed }));
    }
    if (raiz === "resumo") {
      if (metodo !== "GET") throw new ErroHttp(405, "Método não permitido.");
      return concluir(json({ ok: true, ...montarDashboard(store, agora), seed }));
    }
    if (raiz === "relatorio" && p1) {
      if (metodo !== "GET") throw new ErroHttp(405, "Método não permitido.");
      return concluir(json({ ok: true, relatorio: relatorioAluno(acharAluno(store, p1), 365, agora) }));
    }
    if (raiz === "seed" && metodo === "POST") {
      marcar("seed", "studio", "", `Seed conferido: ${seed.alunosNovos} aluno(s), ${seed.bibliotecaNova} exercício(s), ${seed.guiasNovos} guia(s) novos.`);
      return concluir(json({ ok: true, seed, totalAlunos: store.alunos.length }));
    }
    if (raiz === "marca") {
      if (metodo === "GET") return concluir(json({ ok: true, marca: marcaPublica(store.marca) }));
      if (metodo === "PUT" || metodo === "PATCH") {
        const cor = (v: unknown, atual: string) => {
          const t = texto(v, 20);
          if (!t) return atual;
          if (!/^#[0-9a-fA-F]{6}$/.test(t)) throw new ErroHttp(400, "Cor inválida. Use o formato #RRGGBB.");
          return t.toLowerCase();
        };
        const frasesBrutas = corpo.frasesStory ?? corpo.frases;
        store.marca = {
          nome: texto(corpo.nome, 120) || store.marca.nome,
          personal: texto(corpo.personal ?? store.marca.personal, 120),
          pix: texto(corpo.pix ?? store.marca.pix, 160),
          frasesStory: Array.isArray(frasesBrutas)
            ? frasesBrutas.map((f) => texto(f, 200)).filter(Boolean).slice(0, 60)
            : (store.marca.frasesStory ?? []),
          logoUrl: corpo.logoUrl === undefined ? store.marca.logoUrl : referenciaImagem(corpo.logoUrl),
          corPrimaria: cor(corpo.corPrimaria ?? corpo.cor, store.marca.corPrimaria),
          corSecundaria: cor(corpo.corSecundaria, store.marca.corSecundaria),
          corDestaque: cor(corpo.corDestaque, store.marca.corDestaque),
          slogan: texto(corpo.slogan ?? store.marca.slogan, 200),
          descricao: texto(corpo.descricao ?? store.marca.descricao, 1000),
          whatsapp: corpo.whatsapp === undefined ? store.marca.whatsapp : whatsappValido(corpo.whatsapp),
          instagram: texto(corpo.instagram ?? store.marca.instagram, 80),
          rodape: texto(corpo.rodape ?? store.marca.rodape, 200),
        };
        marcar("editar", "marca", "", "Marca do personal atualizada.");
        return concluir(json({ ok: true, marca: marcaPublica(store.marca) }));
      }
      throw new ErroHttp(405, "Método não permitido.");
    }
    if (raiz === "historico" && metodo === "GET") {
      const limite = Math.min(500, Math.max(1, Number(url.searchParams.get("limite") ?? 100) || 100));
      return concluir(json({ ok: true, historico: store.historico.slice(-limite).reverse() }));
    }
    if (raiz === "backup" && metodo === "GET") {
      const incluirSegredos = url.searchParams.get("incluirSegredos") === "1";
      const copia = JSON.parse(JSON.stringify(store)) as StudioStore;
      if (!incluirSegredos) {
        for (const aluno of copia.alunos) { delete aluno.acesso.senhaHash; delete aluno.acesso.codigoHash; }
        for (const cortesia of copia.cortesias) delete (cortesia as Partial<CortesiaGuia>).codigoHash;
      }
      return concluir(json(
        { ok: true, exportadoEm: agoraIso, segredosIncluidos: incluirSegredos, dados: copia },
        200,
        { "Content-Disposition": `attachment; filename="mago-studio-backup-${hojeSaoPaulo(agora)}.json"` },
      ));
    }
    if (raiz === "backup" && p1 === "importar" && metodo === "POST") {
      if (corpo.confirmar !== true) throw new ErroHttp(400, "Confirme a importação para continuar.");
      if (!ehObjeto(corpo.dados) || corpo.dados.versao !== 1) throw new ErroHttp(400, "Arquivo de backup não reconhecido.");
      const dados = corpo.dados as unknown as StudioStore;
      const modo = texto(corpo.modo, 20) || "mesclar";
      if (modo === "substituir") {
        const importado = carregarStore({ ...ctx, dataDir: ctx.dataDir }, agoraIso); // valida o atual antes
        void importado;
        Object.assign(store, { ...storeVazia(agoraIso), ...dados, versao: 1 as const });
      } else if (modo === "mesclar") {
        for (const aluno of Array.isArray(dados.alunos) ? dados.alunos : [])
          if (ehObjeto(aluno) && !store.alunos.some((a) => a.login === aluno.login)) store.alunos.push(aluno as AlunoStudio);
        for (const exercicio of Array.isArray(dados.biblioteca) ? dados.biblioteca : [])
          if (ehObjeto(exercicio) && !store.biblioteca.some((e) => e.id === exercicio.id)) store.biblioteca.push(exercicio as ExercicioBiblioteca);
        for (const guia of Array.isArray(dados.guias) ? dados.guias : [])
          if (ehObjeto(guia) && !store.guias.some((g) => g.slug === guia.slug)) store.guias.push(guia as GuiaStudio);
      } else throw new ErroHttp(400, "Modo de importação não reconhecido.");
      marcar("importar-backup", "studio", "", `Backup importado no modo ${modo}.`);
      return concluir(json({ ok: true, totalAlunos: store.alunos.length }));
    }

    // --- Relatórios e financeiro geral --------------------------------------
    if (raiz === "relatorios") {
      const diasBruto = Number(url.searchParams.get("dias") ?? 30);
      const dias = [7, 30, 90, 365].includes(diasBruto) ? diasBruto : 30;
      if (p1 === "alunos" && p2) return concluir(json({ ok: true, relatorio: relatorioAluno(acharAluno(store, p2), dias, agora) }));
      return concluir(json({
        ok: true, dias,
        dashboard: montarDashboard(store, agora),
        alunos: store.alunos.map((a) => relatorioAluno(a, dias, agora)),
      }));
    }
    if (raiz === "financeiro" && metodo === "GET") {
      const mes = texto(url.searchParams.get("mes"), 7) || hojeSaoPaulo(agora).slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(mes)) throw new ErroHttp(400, "Mês inválido. Use AAAA-MM.");
      let recebido = 0, pendente = 0;
      const vencimentos: Record<string, unknown>[] = [];
      for (const aluno of store.alunos) {
        for (const item of aluno.financeiro) {
          const valor = typeof item.valor === "number" ? item.valor : 0;
          if (String(item.pagoEm ?? "").startsWith(mes)) recebido += valor;
          if (String(item.vencimento ?? "").startsWith(mes) && item.status !== "pago") {
            pendente += valor;
            vencimentos.push({ alunoId: aluno.id, nome: aluno.nome, ...item });
          }
        }
      }
      return concluir(json({ ok: true, mes, recebido, pendente, vencimentos }));
    }

    // --- Notificações ---------------------------------------------------------
    if (raiz === "notificacoes") {
      if (metodo === "GET") return concluir(json({ ok: true, notificacoes: store.notificacoes.slice(-100).reverse() }));
      if (metodo !== "POST") throw new ErroHttp(405, "Método não permitido.");
      const titulo = textoObrigatorio(corpo.titulo, "o título do aviso", 120);
      const textoCorpo = textoObrigatorio(corpo.corpo, "o texto do aviso", 500);
      const destinoUrl = corpo.url === undefined ? "/painel/" : urlSegura(corpo.url);
      const tag = `mago-studio-${idNovo()}`;
      let enviados = 0, aparelhos = 0, alunosAlvo = 0, destino = "";
      const contar = (resultado: StudioPushResult) => {
        if (typeof resultado === "number") { enviados += resultado; aparelhos += resultado; }
        else if (resultado && typeof resultado === "object") {
          enviados += Number(resultado.enviados ?? 0);
          aparelhos += Number(resultado.aparelhos ?? resultado.enviados ?? 0);
        }
      };
      if (p1 === "teste-treinador" || corpo.treinador === true) {
        destino = "treinador";
        if (ctx.enviarPushTreinador) contar(await ctx.enviarPushTreinador({ title: titulo, body: textoCorpo, url: destinoUrl, tag }));
      } else {
        const alvos = corpo.todos === true
          ? store.alunos.filter((a) => a.status === "ativo" && !a.acesso.bloqueado)
          : [acharAluno(store, textoObrigatorio(corpo.alunoId, "o aluno do aviso", 80))];
        alunosAlvo = alvos.length;
        destino = corpo.todos === true ? "todos" : alvos[0].login;
        if (ctx.enviarPushAluno)
          for (const aluno of alvos)
            contar(await ctx.enviarPushAluno(aluno.login, { title: titulo, body: textoCorpo, url: destinoUrl === "/painel/" ? `/${aluno.slug}/` : destinoUrl, tag }));
      }
      const registro = { id: idNovo(), titulo, corpo: textoCorpo, url: destinoUrl, destino, alunosAlvo, enviados, aparelhos, criadoEm: agoraIso };
      store.notificacoes.push(registro);
      if (store.notificacoes.length > 500) store.notificacoes = store.notificacoes.slice(-500);
      marcar("notificar", "notificacao", registro.id, `Aviso para ${destino}: ${enviados} enviado(s).`);
      return concluir(json({
        ok: true, notificacao: registro, enviados, aparelhos, alunosAlvo,
        aviso: ctx.enviarPushAluno || ctx.enviarPushTreinador ? undefined : "Push ainda não ligado no servidor principal; nada foi enviado.",
      }));
    }

    // --- Biblioteca de exercícios/GIFs ---------------------------------------
    if (raiz === "biblioteca") {
      if (!p1 && metodo === "GET") {
        const q = texto(url.searchParams.get("q"), 100).toLowerCase();
        const grupo = texto(url.searchParams.get("grupo"), 80).toLowerCase();
        const soFavoritos = url.searchParams.get("favorito") === "1";
        const lista = store.biblioteca.filter((e) =>
          (!q || e.nome.toLowerCase().includes(q)) &&
          (!grupo || e.grupo.toLowerCase() === grupo) &&
          (!soFavoritos || e.favorito));
        return concluir(json({ ok: true, exercicios: lista.map(exercicioBibliotecaPublico), grupos: [...new Set(store.biblioteca.map((e) => e.grupo))].sort() }));
      }
      const validarBiblioteca = (atual?: ExercicioBiblioteca): ExercicioBiblioteca => {
        const fidelidade = texto(corpo.fidelidade ?? atual?.fidelidade, 20) || "pendente";
        if (!["fiel", "aproximado", "pendente"].includes(fidelidade)) throw new ErroHttp(400, "Fidelidade não reconhecida.");
        return {
          id: atual?.id ?? idNovo(),
          nome: textoObrigatorio(corpo.nome ?? atual?.nome, "o nome do exercício", 200),
          grupo: texto(corpo.grupo ?? atual?.grupo, 80) || "A classificar",
          pegada: texto(corpo.pegada ?? atual?.pegada, 120),
          equipamento: texto(corpo.equipamento ?? atual?.equipamento, 120),
          apoio: texto(corpo.apoio ?? atual?.apoio, 120),
          gifUrl: corpo.gifUrl === undefined ? (atual?.gifUrl ?? "") : urlSegura(corpo.gifUrl),
          videoUrl: corpo.videoUrl === undefined ? (atual?.videoUrl ?? "") : urlSegura(corpo.videoUrl),
          fidelidade: fidelidade as ExercicioBiblioteca["fidelidade"],
          favorito: corpo.favorito === undefined ? (atual?.favorito ?? false) : booleano(corpo.favorito),
          observacoes: texto(corpo.observacoes ?? corpo.explicacao ?? atual?.observacoes, 1000),
          comparativos: atual?.comparativos ?? [],
          criadoEm: atual?.criadoEm ?? agoraIso,
          atualizadoEm: agoraIso,
        };
      };
      if (!p1 && metodo === "POST") {
        const exercicio = validarBiblioteca();
        store.biblioteca.push(exercicio);
        marcar("criar", "biblioteca", exercicio.id, `Exercício ${exercicio.nome} criado.`);
        return concluir(json({ ok: true, exercicio: exercicioBibliotecaPublico(exercicio) }, 201));
      }
      const exercicio = store.biblioteca.find((e) => e.id === p1);
      if (!exercicio) throw new ErroHttp(404, "Exercício não encontrado.");
      if (!p2 && metodo === "GET") return concluir(json({ ok: true, exercicio: exercicioBibliotecaPublico(exercicio) }));
      if (!p2 && (metodo === "PATCH" || metodo === "PUT")) {
        Object.assign(exercicio, validarBiblioteca(exercicio));
        marcar("editar", "biblioteca", exercicio.id, `Exercício ${exercicio.nome} editado.`);
        return concluir(json({ ok: true, exercicio: exercicioBibliotecaPublico(exercicio) }));
      }
      if (!p2 && metodo === "DELETE") {
        store.biblioteca = store.biblioteca.filter((e) => e.id !== exercicio.id);
        marcar("excluir", "biblioteca", exercicio.id, `Exercício ${exercicio.nome} excluído da biblioteca.`);
        return concluir(json({ ok: true }));
      }
      if (p2 === "comparativo" && !p3 && metodo === "POST") {
        const fidelidade = texto(corpo.fidelidade, 20) || "pendente";
        if (!["fiel", "aproximado", "pendente"].includes(fidelidade)) throw new ErroHttp(400, "Fidelidade não reconhecida.");
        const comparativo: ComparativoGif = {
          id: idNovo(), atualUrl: exercicio.gifUrl,
          propostoUrl: urlSegura(textoObrigatorio(corpo.gifPropostoUrl ?? corpo.propostoUrl, "o GIF proposto", 2000)),
          pegada: texto(corpo.pegada, 120), equipamento: texto(corpo.equipamento, 120), apoio: texto(corpo.apoio, 120),
          fidelidade: fidelidade as ComparativoGif["fidelidade"],
          status: "pendente", criadoEm: agoraIso, decididoEm: null,
        };
        exercicio.comparativos.push(comparativo);
        marcar("comparativo", "biblioteca", exercicio.id, `Comparativo de GIF aguardando aprovação em ${exercicio.nome}.`);
        return concluir(json({ ok: true, comparativo, atual: exercicio.gifUrl, proposto: comparativo.propostoUrl }, 201));
      }
      if (p2 === "comparativo" && p3 && (p4 === "aprovar" || p4 === "rejeitar") && metodo === "POST") {
        const comparativo = exercicio.comparativos.find((c) => c.id === p3);
        if (!comparativo) throw new ErroHttp(404, "Comparativo não encontrado.");
        if (comparativo.status !== "pendente") throw new ErroHttp(409, "Este comparativo já foi decidido.");
        comparativo.status = p4 === "aprovar" ? "aprovado" : "rejeitado";
        comparativo.decididoEm = agoraIso;
        if (p4 === "aprovar") {
          exercicio.gifUrl = comparativo.propostoUrl;
          if (comparativo.pegada) exercicio.pegada = comparativo.pegada;
          if (comparativo.equipamento) exercicio.equipamento = comparativo.equipamento;
          if (comparativo.apoio) exercicio.apoio = comparativo.apoio;
          exercicio.fidelidade = comparativo.fidelidade;
          exercicio.atualizadoEm = agoraIso;
        }
        marcar(p4 === "aprovar" ? "aprovar-gif" : "rejeitar-gif", "biblioteca", exercicio.id, `GIF de ${exercicio.nome} ${comparativo.status}.`);
        return concluir(json({ ok: true, exercicio: exercicioBibliotecaPublico(exercicio), comparativo }));
      }
      throw new ErroHttp(404, "Rota da biblioteca não encontrada.");
    }

    // --- Guias, cortesia e acessos -------------------------------------------
    if (raiz === "guias") {
      if (!p1 && metodo === "GET") {
        return concluir(json({
          ok: true,
          guias: store.guias.map((g) => ({
            ...g, titulo: g.nome, capa: g.capaUrl,
            cortesiasAtivas: store.cortesias.filter((c) => c.guiaId === g.id && c.status === "ativa").length,
            acessos: store.acessos.filter((a) => a.guiaId === g.id),
          })),
          cortesias: store.cortesias.map(({ codigoHash: _omitido, ...resto }) => resto),
        }));
      }
      if (p1 === "acessos" && metodo === "GET") return concluir(json({ ok: true, acessos: store.acessos.filter((a) => a.guiaId) }));
      if (p1 === "cortesias" && p2 && p3 === "revogar" && metodo === "POST") {
        const cortesia = store.cortesias.find((c) => c.id === p2);
        if (!cortesia) throw new ErroHttp(404, "Cortesia não encontrada.");
        cortesia.status = "revogada";
        marcar("revogar-cortesia", "guia", cortesia.guiaId, `Cortesia revogada para ${cortesia.email}.`);
        return concluir(json({ ok: true }));
      }
      const validarGuia = (atual?: GuiaStudio): GuiaStudio => {
        const slug = slugify(texto(corpo.slug ?? atual?.slug, 80)).replace(/([a-z])([0-9])/g, "$1$2");
        const slugFinal = texto(corpo.slug ?? atual?.slug, 80).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || slug;
        if (!slugFinal) throw new ErroHttp(400, "Informe o endereço do guia.");
        if (store.guias.some((g) => g.slug === slugFinal && g.id !== atual?.id)) throw new ErroHttp(409, "Já existe um guia com esse endereço.");
        let conteudo = atual?.conteudo ?? { secoes: [] };
        if (ehObjeto(corpo.conteudo) && Array.isArray(corpo.conteudo.secoes)) {
          if (corpo.conteudo.secoes.length > 60) throw new ErroHttp(400, "Seções demais no guia.");
          conteudo = {
            secoes: corpo.conteudo.secoes.filter(ehObjeto).map((secao) => {
              const cartoes = Array.isArray(secao.cartoes) ? secao.cartoes : [];
              if (cartoes.length > 200) throw new ErroHttp(400, "Cartões demais em uma seção.");
              return {
                id: texto(secao.id, 60) || idNovo(),
                titulo: texto(secao.titulo, 200),
                cartoes: cartoes.filter(ehObjeto).map((c) => validarItem("cartoes", c)),
              };
            }),
          };
        }
        return {
          id: atual?.id ?? idNovo(), slug: slugFinal,
          nome: textoObrigatorio(corpo.nome ?? atual?.nome, "o nome do guia", 200),
          preco: corpo.preco === undefined ? (atual?.preco ?? null) : numero(corpo.preco, 0, 100000),
          descricao: texto(corpo.descricao ?? atual?.descricao, 3000),
          capaUrl: corpo.capaUrl === undefined ? (atual?.capaUrl ?? "") : referenciaImagem(corpo.capaUrl),
          ativo: corpo.ativo === undefined ? (atual?.ativo ?? true) : booleano(corpo.ativo),
          acessoMeses: corpo.acessoMeses === undefined ? (atual?.acessoMeses ?? 6) : (inteiro(corpo.acessoMeses, 1, 60) ?? 6),
          conteudo, criadoEm: atual?.criadoEm ?? agoraIso, atualizadoEm: agoraIso,
        };
      };
      if (!p1 && metodo === "POST") {
        const guia = validarGuia();
        store.guias.push(guia);
        marcar("criar", "guia", guia.id, `Guia ${guia.nome} criado.`);
        return concluir(json({ ok: true, guia }, 201));
      }
      const guia = store.guias.find((g) => g.id === p1 || g.slug === p1);
      if (!guia) throw new ErroHttp(404, "Guia não encontrado.");
      if (!p2 && (metodo === "PATCH" || metodo === "PUT")) {
        Object.assign(guia, validarGuia(guia));
        marcar("editar", "guia", guia.id, `Guia ${guia.nome} editado.`);
        return concluir(json({ ok: true, guia }));
      }
      if (!p2 && metodo === "DELETE") {
        guia.ativo = false;
        guia.atualizadoEm = agoraIso;
        marcar("desativar", "guia", guia.id, `Guia ${guia.nome} desativado (registro preservado).`);
        return concluir(json({ ok: true, guia }));
      }
      if (p2 === "cortesia" && metodo === "POST") {
        const aluno = corpo.alunoId ? acharAluno(store, texto(corpo.alunoId, 80)) : null;
        const email = emailValido(corpo.email || aluno?.email);
        if (!email) throw new ErroHttp(400, "Informe o e-mail de acesso da cortesia.");
        const codigo = codigoNovo();
        const meses = inteiro(corpo.validadeMeses, 1, 60) ?? guia.acessoMeses;
        const cortesia: CortesiaGuia = {
          id: idNovo(), guiaId: guia.id, alunoId: aluno?.id ?? "", email,
          codigoHash: await hashDoCtx(ctx, codigo), status: "ativa",
          criadoEm: agoraIso, expiraEm: somaMeses(agoraIso, meses),
        };
        store.cortesias.push(cortesia);
        marcar("cortesia", "guia", guia.id, `Cortesia de ${guia.nome} para ${email}.`);
        const base = (ctx.baseUrl ?? "https://mago.tirofacil.com.br").replace(/\/$/, "");
        const mensagem = `Olá! Você ganhou acesso ao guia ${guia.nome}.\nEntre por aqui: ${base}/${guia.slug}/\nE-mail: ${email}\nCódigo: ${codigo}`;
        const { codigoHash: _omitido, ...cortesiaPublica } = cortesia;
        return concluir(json({ ok: true, cortesia: cortesiaPublica, codigo, codigoAcesso: codigo, link: `${base}/${guia.slug}/`, mensagemWhatsapp: mensagem }, 201));
      }
      if (p2 === "acessos" && p3 === "registrar" && metodo === "POST") {
        const resultado = await registrarAcesso(ctx, store, {
          alunoId: "", guiaId: guia.id, cortesiaId: texto(corpo.cortesiaId, 60),
          email: emailValido(corpo.email), nome: texto(corpo.nome, 120) || guia.nome,
          aparelho: texto(corpo.aparelho, 120), navegador: texto(corpo.navegador, 80), ip: texto(corpo.ip, 60),
        }, agoraIso);
        marcar("acesso", "guia", guia.id, `Acesso registrado em ${guia.nome}.`);
        return concluir(json({ ok: true, ...resultado }));
      }
      throw new ErroHttp(404, "Rota de guias não encontrada.");
    }

    // --- Alunos ----------------------------------------------------------------
    if (raiz === "alunos") {
      if (!p1 && metodo === "GET") {
        const q = texto(url.searchParams.get("q"), 100).toLowerCase();
        const status = texto(url.searchParams.get("status"), 20);
        const lista = store.alunos.filter((a) =>
          (!q || a.nome.toLowerCase().includes(q) || a.login.includes(q)) &&
          (!status || a.status === status));
        return concluir(json({ ok: true, alunos: lista.map(alunoResumo) }));
      }
      if (!p1 && metodo === "POST") {
        const nome = textoObrigatorio(corpo.nome, "o nome completo do aluno", 200);
        let login = slugify(texto(corpo.login, 60)) || loginSugerido(nome);
        if (SLUGS_RESERVADOS.has(login)) login = `${login}aluno`;
        if (store.alunos.some((a) => a.login === login || a.slug === login)) {
          if (corpo.login) throw new ErroHttp(409, "Esse login já está em uso.");
          let sufixo = 2;
          while (store.alunos.some((a) => a.login === `${login}${sufixo}`)) sufixo++;
          login = `${login}${sufixo}`;
        }
        const aluno = alunoBase(login, nome, agoraIso);
        aplicarCamposAluno(aluno, corpo);
        if (ehObjeto(corpo.aparencia)) aluno.aparencia = validarAparencia(corpo.aparencia, aluno.aparencia, agoraIso);
        aluno.aparenciaOriginal = { ...aluno.aparencia, capaFotos: [...aluno.aparencia.capaFotos] };
        if (corpo.duplicarDeId) {
          const origem = acharAluno(store, texto(corpo.duplicarDeId, 80));
          const incluir = Array.isArray(corpo.incluir) ? corpo.incluir.map((i) => texto(i, 30)) : ["treinos", "cardapio", "suplementos"];
          clonarEstrutura(origem, aluno, incluir, agoraIso);
        }
        const codigo = codigoNovo();
        aluno.acesso.codigoHash = await hashDoCtx(ctx, codigo);
        aluno.acesso.codigoGeradoEm = agoraIso;
        if (corpo.vencimento) {
          aluno.acesso.vencimento = dataIso(corpo.vencimento, "vencimento");
          aluno.plano.vencimento = aluno.acesso.vencimento;
        }
        store.alunos.push(aluno);
        marcar("criar", "aluno", aluno.id, `Aluno ${aluno.nome} criado com login ${aluno.login}.`);
        const { mensagem, whatsappUrl } = mensagemAcesso(ctx, aluno, codigo);
        return concluir(json({
          ok: true,
          aluno: { ...alunoPublico(aluno), codigo, codigoAcesso: codigo, pagina: `/${aluno.slug}/` },
          login: aluno.login, pagina: `/${aluno.slug}/`,
          codigo, codigoAcesso: codigo, codigoPrimeiroAcesso: codigo,
          mensagemWhatsapp: mensagem, whatsappUrl,
        }, 201));
      }

      const aluno = acharAluno(store, p1 ?? "");
      const tocar = () => { aluno.atualizadoEm = agoraIso; };

      if (!p2 && metodo === "GET") return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      if (!p2 && (metodo === "PATCH" || metodo === "PUT")) {
        if (corpo.login !== undefined && texto(corpo.login, 60).toLowerCase() !== aluno.login)
          throw new ErroHttp(409, "O login não muda depois de criado, para o link do aluno continuar o mesmo.");
        aplicarCamposAluno(aluno, corpo);
        let vencimentoMudou = false;
        if (corpo.vencimento !== undefined) {
          aluno.acesso.vencimento = corpo.vencimento ? dataIso(corpo.vencimento, "vencimento") : null;
          aluno.plano.vencimento = aluno.acesso.vencimento ?? "";
          vencimentoMudou = true;
        }
        tocar();
        marcar("editar", "aluno", aluno.id, `Cadastro de ${aluno.nome} editado.`);
        if (vencimentoMudou && ctx.aoAlterarAcesso)
          await ctx.aoAlterarAcesso(aluno.login, { vencimento: aluno.acesso.vencimento });
        return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      }
      if (p2 === "arquivar" && metodo === "POST") {
        aluno.status = "arquivado";
        aluno.arquivadoEm = agoraIso;
        aluno.motivoArquivo = texto(corpo.motivo, 500);
        aluno.acesso.bloqueado = true;
        aluno.acesso.sessaoVersao++;
        tocar();
        marcar("arquivar", "aluno", aluno.id, `${aluno.nome} arquivado sem apagar página nem histórico.`);
        if (ctx.aoAlterarAcesso) await ctx.aoAlterarAcesso(aluno.login, { bloqueado: true });
        return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      }
      if (p2 === "reativar" && metodo === "POST") {
        aluno.status = "ativo";
        aluno.arquivadoEm = null;
        aluno.motivoArquivo = "";
        aluno.acesso.bloqueado = false;
        if (corpo.vencimento) aluno.acesso.vencimento = dataIso(corpo.vencimento, "vencimento");
        tocar();
        marcar("reativar", "aluno", aluno.id, `${aluno.nome} reativado.`);
        if (ctx.aoAlterarAcesso)
          await ctx.aoAlterarAcesso(aluno.login, { bloqueado: false, vencimento: aluno.acesso.vencimento });
        return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      }
      if (p2 === "limpar-testes" && metodo === "POST") {
        if (corpo.confirmar !== true) throw new ErroHttp(400, "Confirme a limpeza do histórico de testes.");
        const escopos = Array.isArray(corpo.escopos) ? corpo.escopos.map((e) => texto(e, 30)) : ["treinos", "observacoes", "pesos", "frequencia"];
        const removidos: Record<string, number> = {};
        if (escopos.includes("treinos")) { removidos.treinos = aluno.registrosTreino.length; aluno.registrosTreino = []; }
        if (escopos.includes("observacoes")) { removidos.observacoes = aluno.observacoes.length; aluno.observacoes = []; }
        if (escopos.includes("pesos")) { removidos.pesos = aluno.pesos.length; aluno.pesos = []; }
        if (escopos.includes("frequencia")) { removidos.frequencia = aluno.frequencia.length; aluno.frequencia = []; }
        tocar();
        marcar("limpar-testes", "aluno", aluno.id, `Histórico de testes de ${aluno.nome} limpo; cadastro e acesso preservados.`);
        return concluir(json({ ok: true, removidos }));
      }
      if (p2 === "importar-frequencia" && metodo === "POST") {
        const datas = Array.isArray(corpo.datas) ? corpo.datas : [];
        if (!datas.length || datas.length > 1000) throw new ErroHttp(400, "Envie de 1 a 1000 datas para importar.");
        const fonte = texto(corpo.fonte, 80) || "importação";
        let importadas = 0;
        for (const bruto of datas) {
          const data = dataIso(ehObjeto(bruto) ? bruto.data : bruto, "data da frequência");
          if (!data || aluno.frequencia.some((f) => f.data === data && f.importada)) continue;
          aluno.frequencia.push({
            id: idNovo(), data,
            treino: ehObjeto(bruto) ? texto(bruto.treino, 10).toUpperCase() : "",
            importada: true, fonte,
          });
          importadas++;
        }
        aluno.frequencia.sort((a, b) => a.data.localeCompare(b.data));
        tocar();
        marcar("importar-frequencia", "aluno", aluno.id, `${importadas} data(s) de frequência importada(s) para ${aluno.nome}.`);
        return concluir(json({ ok: true, importadas, importados: importadas, frequencia: aluno.frequencia }));
      }
      if (p2 === "duplicar-estrutura" && metodo === "POST") {
        const origem = acharAluno(store, textoObrigatorio(corpo.origemId, "o aluno de origem", 80));
        const incluir = Array.isArray(corpo.incluir) ? corpo.incluir.map((i) => texto(i, 30)) : ["treinos", "cardapio", "suplementos"];
        clonarEstrutura(origem, aluno, incluir, agoraIso);
        tocar();
        marcar("duplicar-estrutura", "aluno", aluno.id, `Estrutura de ${origem.nome} copiada para ${aluno.nome}.`);
        return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      }
      if (p2 === "senha" && metodo === "POST") {
        if (corpo.gerarCodigo === true) {
          const codigo = codigoNovo();
          aluno.acesso.codigoHash = await hashDoCtx(ctx, codigo);
          aluno.acesso.codigoGeradoEm = agoraIso;
          aluno.acesso.sessaoVersao++;
          tocar();
          marcar("novo-codigo", "aluno", aluno.id, `Novo código de primeiro acesso para ${aluno.nome}.`);
          const { mensagem, whatsappUrl } = mensagemAcesso(ctx, aluno, codigo);
          return concluir(json({ ok: true, codigoPrimeiroAcesso: codigo, mensagemWhatsapp: mensagem, whatsappUrl }));
        }
        const senha = texto(corpo.senha, 200);
        if (senha.length < 6) throw new ErroHttp(400, "A senha precisa de pelo menos 6 caracteres.");
        aluno.acesso.senhaHash = await hashDoCtx(ctx, senha);
        delete aluno.acesso.codigoHash;
        aluno.acesso.sessaoVersao++;
        tocar();
        marcar("definir-senha", "aluno", aluno.id, `Senha de ${aluno.nome} redefinida pelo painel.`);
        if (ctx.aoAlterarAcesso)
          await ctx.aoAlterarAcesso(aluno.login, { senhaHash: aluno.acesso.senhaHash });
        return concluir(json({ ok: true }));
      }
      if (p2 === "acesso" && metodo === "GET") {
        const aparelhos = store.acessos.filter((a) => a.alunoId === aluno.id)
          .map((a) => ({ ...a, suspeito: a.alertaCompartilhamento }));
        return concluir(json({
          ok: true,
          acesso: {
            login: aluno.login, bloqueado: aluno.acesso.bloqueado,
            liberadoManualmente: aluno.acesso.liberadoManualmente,
            vencimento: aluno.acesso.vencimento || aluno.plano.vencimento || null,
            primeiroAcesso: aluno.acesso.primeiroAcesso, ultimoAcesso: aluno.acesso.ultimoAcesso,
            entradas: aluno.acesso.entradas,
            temSenha: Boolean(aluno.acesso.senhaHash), codigoPendente: Boolean(aluno.acesso.codigoHash),
            compartilhamentoSuspeito: aparelhos.some((a) => a.alertaCompartilhamento),
            aparelhos,
          },
        }));
      }
      if (p2 === "acesso" && (metodo === "PATCH" || metodo === "PUT" || metodo === "POST")) {
        const mudanca: { bloqueado?: boolean; vencimento?: string | null; senhaHash?: string } = {};
        if (corpo.bloqueado !== undefined) {
          aluno.acesso.bloqueado = booleano(corpo.bloqueado);
          mudanca.bloqueado = aluno.acesso.bloqueado;
        }
        if (corpo.liberadoManualmente !== undefined) aluno.acesso.liberadoManualmente = booleano(corpo.liberadoManualmente);
        if (corpo.vencimento !== undefined) {
          aluno.acesso.vencimento = corpo.vencimento ? dataIso(corpo.vencimento, "vencimento") : null;
          aluno.plano.vencimento = aluno.acesso.vencimento ?? "";
          mudanca.vencimento = aluno.acesso.vencimento;
        }
        const novaSenha = texto(corpo.novaSenha ?? corpo.senha, 200);
        if (novaSenha) {
          if (novaSenha.length < 6) throw new ErroHttp(400, "A senha precisa de pelo menos 6 caracteres.");
          aluno.acesso.senhaHash = await hashDoCtx(ctx, novaSenha);
          delete aluno.acesso.codigoHash;
          aluno.acesso.sessaoVersao++;
          mudanca.senhaHash = aluno.acesso.senhaHash;
        }
        if (corpo.desconectar === true) {
          aluno.acesso.sessaoVersao++;
          store.acessos = store.acessos.filter((a) => a.alunoId !== aluno.id);
        }
        tocar();
        marcar("acesso", "aluno", aluno.id, `Acesso de ${aluno.nome} atualizado.`);
        if (Object.keys(mudanca).length && ctx.aoAlterarAcesso)
          await ctx.aoAlterarAcesso(aluno.login, mudanca);
        return concluir(json({ ok: true, aluno: alunoPublico(aluno) }));
      }
      if (p2 === "acessos" && metodo === "GET")
        return concluir(json({ ok: true, acessos: store.acessos.filter((a) => a.alunoId === aluno.id) }));
      if (p2 === "acessos" && p3 === "registrar" && metodo === "POST") {
        const resultado = await registrarAcesso(ctx, store, {
          alunoId: aluno.id, guiaId: "", cortesiaId: "", email: aluno.email, nome: aluno.nome,
          aparelho: texto(corpo.aparelho, 120), navegador: texto(corpo.navegador, 80), ip: texto(corpo.ip, 60),
        }, agoraIso);
        aluno.acesso.entradas++;
        aluno.acesso.ultimoAcesso = agoraIso;
        aluno.acesso.primeiroAcesso ??= agoraIso;
        tocar();
        marcar("acesso", "aluno", aluno.id, `Entrada registrada para ${aluno.nome}.`);
        return concluir(json({ ok: true, ...resultado }));
      }
      if (p2 === "frequencia" && metodo === "GET")
        return concluir(json({ ok: true, frequencia: aluno.frequencia, registros: aluno.registrosTreino }));
      if (p2 === "observacoes" && p3 === "ler" && metodo === "POST") {
        for (const observacao of aluno.observacoes) observacao.lida = true;
        tocar();
        marcar("ler-mensagens", "aluno", aluno.id, `Mensagens de ${aluno.nome} marcadas como lidas.`);
        return concluir(json({ ok: true }));
      }

      // Aparência
      if (p2 === "aparencia") {
        if (!p3 && metodo === "GET") return concluir(json({ ok: true, aparencia: aparenciaDashboard(aluno.aparencia), original: aluno.aparenciaOriginal }));
        if (!p3 && (metodo === "PUT" || metodo === "PATCH")) {
          if (corpo.voltarAoPadrao === true) {
            aluno.aparencia = { ...aluno.aparenciaOriginal, tema: "padrao", capaFotos: [...aluno.aparenciaOriginal.capaFotos], logoSobreCapa: true, atualizadoEm: agoraIso };
          } else {
            aluno.aparencia = validarAparencia(corpo, aluno.aparencia, agoraIso);
          }
          tocar();
          marcar("aparencia", "aluno", aluno.id, `Aparência da página de ${aluno.nome} atualizada.`);
          return concluir(json({ ok: true, aparencia: aparenciaDashboard(aluno.aparencia) }));
        }
        if (p3 === "capa" && metodo === "POST") {
          const fotos = Array.isArray(corpo.fotos) ? corpo.fotos : [];
          aluno.aparencia = validarAparencia(
            { capaModo: fotos.length === 3 ? "tres-fotos" : fotos.length === 1 ? "uma-foto" : texto(corpo.capaModo, 20), capaFotos: fotos, capaFrase: corpo.capaFrase },
            aluno.aparencia, agoraIso,
          );
          tocar();
          marcar("capa", "aluno", aluno.id, `Capa de ${aluno.nome} atualizada com ${aluno.aparencia.capaFotos.length} foto(s).`);
          return concluir(json({ ok: true, aparencia: aluno.aparencia }));
        }
        if (p3 === "voltar-padrao" && metodo === "POST") {
          aluno.aparencia = { ...aluno.aparenciaOriginal, tema: "padrao", capaFotos: [...aluno.aparenciaOriginal.capaFotos], logoSobreCapa: true, atualizadoEm: agoraIso };
          tocar();
          marcar("voltar-padrao", "aluno", aluno.id, `Página de ${aluno.nome} voltou ao padrão (capa original e azul).`);
          return concluir(json({ ok: true, aparencia: aluno.aparencia }));
        }
        throw new ErroHttp(404, "Rota de aparência não encontrada.");
      }

      // Treinos: meses, divisões A–F e exercícios
      if (p2 === "treinos") {
        if (!p3 && metodo === "GET") return concluir(json({ ok: true, ...treinosDashboard(aluno) }));
        if (!p3 && metodo === "PUT") {
          const meses = Array.isArray(corpo.meses) ? corpo.meses : null;
          if (!meses || meses.length > 24) throw new ErroHttp(400, "Envie os meses do plano (no máximo 24).");
          const mesLiberado = inteiro(corpo.mesLiberado, 1, 24);
          aluno.meses = meses.filter(ehObjeto).map((bruto, indice) => {
            const numero = inteiro(bruto.numero, 1, 24) ?? indice + 1;
            const atualMes = aluno.meses.find((x) => x.id === bruto.id)
              ?? aluno.meses.find((x) => (x.numero ?? aluno.meses.indexOf(x) + 1) === numero);
            const divisoesBrutas = Array.isArray(bruto.divisoes) ? bruto.divisoes
              : Array.isArray(bruto.treinos) ? bruto.treinos : [];
            const divisoes = divisoesBrutas.filter(ehObjeto).map((divisaoBruta) => {
              const atualDivisao = atualMes?.divisoes.find((d) => d.id === divisaoBruta.id)
                ?? atualMes?.divisoes.find((d) => d.letra === texto(divisaoBruta.letra, 3).toUpperCase());
              const exercicios = (Array.isArray(divisaoBruta.exercicios) ? divisaoBruta.exercicios : [])
                .filter(ehObjeto).map((exercicioBruto) => {
                  const atualExercicio = atualDivisao?.exercicios.find((e) => e.id === exercicioBruto.id)
                    ?? atualDivisao?.exercicios.find((e) => e.nome === texto(exercicioBruto.nome, 200));
                  const seriesTexto = texto(exercicioBruto.series, 30);
                  return {
                    ...exercicioBruto,
                    id: atualExercicio?.id ?? exercicioBruto.id,
                    series: exercicioBruto.series === undefined || exercicioBruto.series === ""
                      ? exercicioBruto.series
                      : (seriesTexto.match(/\d+/) ? Number(seriesTexto.match(/\d+/)![0]) : exercicioBruto.series),
                    gifUrl: exercicioBruto.gifUrl ?? atualExercicio?.gifUrl,
                  };
                });
              return {
                ...divisaoBruta,
                id: atualDivisao?.id ?? divisaoBruta.id,
                titulo: divisaoBruta.titulo ?? divisaoBruta.nome ?? atualDivisao?.titulo,
                exercicios,
              };
            });
            const cardioDaTela = divisoesBrutas.filter(ehObjeto)
              .map((d) => (ehObjeto(d.cardio) ? d.cardio : null)).find((c) => c && (c.tipo || c.minutos));
            return validarMes({
              ...bruto,
              numero,
              liberado: mesLiberado !== null ? numero <= mesLiberado : bruto.liberado,
              divisoes,
              cardio: ehObjeto(bruto.cardio) && (bruto.cardio.tipo || bruto.cardio.minutos)
                ? bruto.cardio : (cardioDaTela ?? bruto.cardio),
            }, atualMes);
          });
          const configDaTela = ehObjeto(corpo.treinoConfig) ? corpo.treinoConfig : {
            organizacaoSemana: corpo.organizacaoSemana, regras: corpo.regras, cuidados: corpo.cuidados,
          };
          if (configDaTela.organizacaoSemana !== undefined || configDaTela.regras !== undefined || configDaTela.cuidados !== undefined)
            aplicarCamposAluno(aluno, { treinoConfig: configDaTela });
          tocar();
          marcar("treinos", "aluno", aluno.id, `Plano de treino de ${aluno.nome} salvo com ${aluno.meses.length} mês(es).`);
          return concluir(json({ ok: true, ...treinosDashboard(aluno) }));
        }
        if (p3 === "meses" && !p4 && metodo === "POST") {
          if (aluno.meses.length >= 24) throw new ErroHttp(400, "Limite de meses atingido.");
          const mes = validarMes(corpo);
          aluno.meses.push(mes);
          tocar();
          marcar("criar-mes", "aluno", aluno.id, `Mês "${mes.titulo}" criado para ${aluno.nome}.`);
          return concluir(json({ ok: true, mes }, 201));
        }
        const mes = aluno.meses.find((m) => m.id === p4);
        if (p3 !== "meses" || !mes) throw new ErroHttp(404, "Mês de treino não encontrado.");
        if (!p5 && (metodo === "PATCH" || metodo === "PUT")) {
          Object.assign(mes, validarMes(corpo, mes));
          tocar();
          marcar("editar-mes", "aluno", aluno.id, `Mês "${mes.titulo}" de ${aluno.nome} editado.`);
          return concluir(json({ ok: true, mes }));
        }
        if (!p5 && metodo === "DELETE") {
          aluno.meses = aluno.meses.filter((m) => m.id !== mes.id);
          tocar();
          marcar("excluir-mes", "aluno", aluno.id, `Mês "${mes.titulo}" de ${aluno.nome} excluído.`);
          return concluir(json({ ok: true }));
        }
        if (p5 === "liberar" && metodo === "POST") {
          mes.liberado = corpo.liberado === undefined ? true : booleano(corpo.liberado);
          tocar();
          marcar(mes.liberado ? "liberar-mes" : "bloquear-mes", "aluno", aluno.id, `Mês "${mes.titulo}" de ${aluno.nome} ${mes.liberado ? "liberado" : "bloqueado"}.`);
          return concluir(json({ ok: true, mes }));
        }
        if (p5 === "duplicar" && metodo === "POST") {
          const copia: MesTreino = JSON.parse(JSON.stringify(mes));
          copia.id = idNovo();
          copia.titulo = texto(corpo.titulo, 200) || `${mes.titulo} (cópia)`;
          copia.liberado = false;
          for (const divisao of copia.divisoes) {
            divisao.id = idNovo();
            for (const exercicio of divisao.exercicios) exercicio.id = idNovo();
          }
          aluno.meses.push(copia);
          tocar();
          marcar("duplicar-mes", "aluno", aluno.id, `Mês "${mes.titulo}" duplicado para ${aluno.nome}.`);
          return concluir(json({ ok: true, mes: copia }, 201));
        }
        if (p5 === "divisoes" && !p6 && metodo === "POST") {
          if (mes.divisoes.length >= 12) throw new ErroHttp(400, "Limite de divisões atingido.");
          const divisao = validarDivisao(corpo);
          mes.divisoes.push(divisao);
          tocar();
          marcar("criar-divisao", "aluno", aluno.id, `Treino ${divisao.letra} criado no mês "${mes.titulo}" de ${aluno.nome}.`);
          return concluir(json({ ok: true, divisao }, 201));
        }
        if (p5 === "divisoes" && p6) {
          // Sub-rotas da divisão vêm em segmentos seguintes; relê o caminho.
          const resto = segmentos.slice(7);
          const divisao = mes.divisoes.find((d) => d.id === p6);
          if (!divisao) throw new ErroHttp(404, "Divisão de treino não encontrada.");
          if (!resto.length && (metodo === "PATCH" || metodo === "PUT")) {
            Object.assign(divisao, validarDivisao(corpo, divisao));
            tocar();
            marcar("editar-divisao", "aluno", aluno.id, `Treino ${divisao.letra} de ${aluno.nome} editado.`);
            return concluir(json({ ok: true, divisao }));
          }
          if (!resto.length && metodo === "DELETE") {
            mes.divisoes = mes.divisoes.filter((d) => d.id !== divisao.id);
            tocar();
            marcar("excluir-divisao", "aluno", aluno.id, `Treino ${divisao.letra} de ${aluno.nome} excluído.`);
            return concluir(json({ ok: true }));
          }
          if (resto[0] === "duplicar" && metodo === "POST") {
            const destino = corpo.mesDestinoId ? aluno.meses.find((m) => m.id === texto(corpo.mesDestinoId, 60)) : mes;
            if (!destino) throw new ErroHttp(404, "Mês de destino não encontrado.");
            const copia: DivisaoTreino = JSON.parse(JSON.stringify(divisao));
            copia.id = idNovo();
            copia.letra = (texto(corpo.letraDestino, 3) || copia.letra).toUpperCase();
            if (!/^[A-F]$/.test(copia.letra)) throw new ErroHttp(400, "A divisão do treino vai de A a F.");
            for (const exercicio of copia.exercicios) exercicio.id = idNovo();
            destino.divisoes.push(copia);
            tocar();
            marcar("duplicar-divisao", "aluno", aluno.id, `Treino ${divisao.letra} duplicado para ${aluno.nome}.`);
            return concluir(json({ ok: true, divisao: copia }, 201));
          }
          if (resto[0] === "exercicios" && !resto[1] && metodo === "POST") {
            if (divisao.exercicios.length >= 40) throw new ErroHttp(400, "Limite de exercícios atingido.");
            const exercicio = validarExercicio(corpo);
            if (exercicio.bibliotecaId) {
              const daBiblioteca = store.biblioteca.find((e) => e.id === exercicio.bibliotecaId);
              if (!daBiblioteca) throw new ErroHttp(404, "Exercício da biblioteca não encontrado.");
              if (!exercicio.gifUrl) exercicio.gifUrl = daBiblioteca.gifUrl;
            }
            divisao.exercicios.push(exercicio);
            tocar();
            marcar("criar-exercicio", "aluno", aluno.id, `Exercício ${exercicio.nome} adicionado ao treino ${divisao.letra} de ${aluno.nome}.`);
            return concluir(json({ ok: true, exercicio: exercicioBibliotecaPublico(exercicio) }, 201));
          }
          if (resto[0] === "exercicios" && resto[1] === "reordenar" && metodo === "POST") {
            const ids = Array.isArray(corpo.ids) ? corpo.ids.map((i) => texto(i, 60)) : [];
            if (ids.length !== divisao.exercicios.length || ids.some((id) => !divisao.exercicios.some((e) => e.id === id)))
              throw new ErroHttp(400, "A nova ordem precisa listar todos os exercícios da divisão.");
            divisao.exercicios = ids.map((id) => divisao.exercicios.find((e) => e.id === id) as ExercicioTreino);
            tocar();
            marcar("reordenar-exercicios", "aluno", aluno.id, `Ordem do treino ${divisao.letra} de ${aluno.nome} atualizada.`);
            return concluir(json({ ok: true, divisao }));
          }
          if (resto[0] === "exercicios" && resto[1]) {
            const exercicio = divisao.exercicios.find((e) => e.id === resto[1]);
            if (!exercicio) throw new ErroHttp(404, "Exercício não encontrado.");
            if (metodo === "PATCH" || metodo === "PUT") {
              Object.assign(exercicio, validarExercicio(corpo, exercicio));
              tocar();
              marcar("editar-exercicio", "aluno", aluno.id, `Exercício ${exercicio.nome} de ${aluno.nome} editado.`);
              return concluir(json({ ok: true, exercicio }));
            }
            if (metodo === "DELETE") {
              divisao.exercicios = divisao.exercicios.filter((e) => e.id !== exercicio.id);
              tocar();
              marcar("excluir-exercicio", "aluno", aluno.id, `Exercício ${exercicio.nome} removido do treino de ${aluno.nome}.`);
              return concluir(json({ ok: true }));
            }
          }
        }
        throw new ErroHttp(404, "Rota de treinos não encontrada.");
      }

      // Cardápio e suplementos
      if (p2 === "cardapio") {
        if (!p3 && metodo === "GET") {
          const registros = ctx.lerAlim?.(aluno.login) ?? [];
          const ultimo = (tipo: string) => registros.find((r) => r.tipo === tipo);
          const ref = ultimo("alimentacao")?.itens;
          const sup = ultimo("suplementos")?.itens;
          if (Array.isArray(ref) && ref.length) aluno.cardapio.refeicoes = ref.map((r: any) => validarItem("refeicoes", r));
          if (Array.isArray(sup) && sup.length) aluno.suplementos = sup.map((r: any) => validarItem("suplementos", r));
          return concluir(json({ ok: true, cardapio: { ...aluno.cardapio, suplementos: aluno.suplementos } }));
        }
        if (!p3 && (metodo === "PUT" || metodo === "PATCH")) {
          const refeicoes = Array.isArray(corpo.refeicoes) ? corpo.refeicoes : aluno.cardapio.refeicoes;
          if (refeicoes.length > 30) throw new ErroHttp(400, "Refeições demais no cardápio.");
          const macros = ehObjeto(corpo.macros) ? corpo.macros : {};
          aluno.cardapio = {
            objetivo: texto(corpo.objetivo ?? aluno.cardapio.objetivo, 300),
            macros: {
              kcal: macros.kcal === undefined ? aluno.cardapio.macros.kcal : numero(macros.kcal, 0, 20000),
              proteina: macros.proteina === undefined ? aluno.cardapio.macros.proteina : numero(macros.proteina, 0, 2000),
              carboidrato: macros.carboidrato === undefined ? aluno.cardapio.macros.carboidrato : numero(macros.carboidrato, 0, 2000),
              gordura: macros.gordura === undefined ? aluno.cardapio.macros.gordura : numero(macros.gordura, 0, 2000),
            },
            refeicoes: refeicoes.filter(ehObjeto).map((r) => validarItem("refeicoes", r, aluno.cardapio.refeicoes.find((x) => x.id === r.id))),
            observacoes: texto(corpo.observacoes ?? aluno.cardapio.observacoes, 3000),
            advertencia: aluno.cardapio.advertencia,
          };
          if (Array.isArray(corpo.suplementos)) {
            if (corpo.suplementos.length > 60) throw new ErroHttp(400, "Envie os suplementos (no máximo 60).");
            aluno.suplementos = corpo.suplementos.filter(ehObjeto)
              .map((i) => validarItem("suplementos", i, aluno.suplementos.find((x) => x.id === i.id)));
          }
          tocar();
          marcar("cardapio", "aluno", aluno.id, `Cardápio de ${aluno.nome} atualizado.`);
          ctx.salvarAlim?.(aluno.login, "alimentacao", aluno.cardapio.refeicoes as any);
          ctx.salvarAlim?.(aluno.login, "suplementos", aluno.suplementos as any);
          return concluir(json({ ok: true, cardapio: { ...aluno.cardapio, suplementos: aluno.suplementos } }));
        }
        if (p3 === "copiar" && metodo === "POST") {
          const origem = acharAluno(store, textoObrigatorio(corpo.origemId, "o aluno de origem", 80));
          clonarEstrutura(origem, aluno, ["cardapio", "suplementos"], agoraIso);
          tocar();
          marcar("copiar-cardapio", "aluno", aluno.id, `Cardápio de ${origem.nome} copiado para ${aluno.nome}.`);
          return concluir(json({ ok: true, cardapio: aluno.cardapio, suplementos: aluno.suplementos }));
        }
        throw new ErroHttp(404, "Rota de cardápio não encontrada.");
      }
      if (p2 === "suplementos") {
        if (metodo === "GET") return concluir(json({ ok: true, suplementos: aluno.suplementos }));
        if (metodo === "PUT" || metodo === "PATCH") {
          const itens = Array.isArray(corpo.itens) ? corpo.itens : Array.isArray(corpo.suplementos) ? corpo.suplementos : null;
          if (!itens || itens.length > 60) throw new ErroHttp(400, "Envie os suplementos (no máximo 60).");
          aluno.suplementos = itens.filter(ehObjeto).map((i) => validarItem("suplementos", i, aluno.suplementos.find((x) => x.id === i.id)));
          tocar();
          marcar("suplementos", "aluno", aluno.id, `Suplementos de ${aluno.nome} atualizados.`);
          ctx.salvarAlim?.(aluno.login, "suplementos", aluno.suplementos as any);
          return concluir(json({ ok: true, suplementos: aluno.suplementos }));
        }
        throw new ErroHttp(405, "Método não permitido.");
      }

      // Agenda, avaliações e financeiro (coleções do aluno). A dashboard
      // lê e salva o conjunto inteiro com GET|PUT sem id; o CRUD por item
      // continua valendo para quem já usa as rotas internas.
      if (["agenda", "avaliacoes", "financeiro"].includes(p2 ?? "")) {
        const colecao = p2 as "agenda" | "avaliacoes" | "financeiro";
        const lista = aluno[colecao];
        const planoDashboard = {
          ...aluno.plano,
          tipo: aluno.plano.tipo === "so-treino" ? "treino" : aluno.plano.tipo,
        };
        if (!p3 && metodo === "GET") {
          if (colecao === "agenda")
            return concluir(json({ ok: true, agenda: aluno.agenda, avaliacoes: aluno.avaliacoes, bloqueios: aluno.bloqueios ?? [] }));
          if (colecao === "financeiro")
            return concluir(json({
              ok: true,
              financeiro: { plano: planoDashboard, mensalidades: aluno.financeiro },
              plano: planoDashboard, mensalidades: aluno.financeiro,
            }));
          return concluir(json({ ok: true, [colecao]: lista, plano: planoDashboard }));
        }
        if (!p3 && metodo === "PUT") {
          const substituir = (nome: "agenda" | "avaliacoes" | "financeiro" | "bloqueios", itens: unknown) => {
            if (!Array.isArray(itens)) return;
            if (itens.length > 1000) throw new ErroHttp(400, "Limite de registros atingido.");
            const atuais = aluno[nome] ?? [];
            const vistos = new Set<string>();
            aluno[nome] = itens.filter(ehObjeto).map((bruto) => {
              const item = validarItem(nome, bruto, atuais.find((i) => i.id === bruto.id));
              if (vistos.has(item.id)) item.id = idNovo();
              vistos.add(item.id);
              return item;
            });
          };
          if (colecao === "agenda") {
            substituir("agenda", corpo.agenda);
            substituir("avaliacoes", corpo.avaliacoes);
            substituir("bloqueios", corpo.bloqueios);
            tocar();
            marcar("agenda", "aluno", aluno.id, `Agenda de ${aluno.nome} atualizada.`);
            return concluir(json({ ok: true, agenda: aluno.agenda, avaliacoes: aluno.avaliacoes, bloqueios: aluno.bloqueios }));
          }
          if (colecao === "financeiro") {
            substituir("financeiro", corpo.mensalidades ?? corpo.lancamentos ?? corpo.financeiro);
            let vencimentoMudou = false;
            if (ehObjeto(corpo.plano)) {
              aplicarCamposAluno(aluno, { plano: corpo.plano });
              aluno.acesso.vencimento = aluno.plano.vencimento || null;
              vencimentoMudou = true;
            }
            tocar();
            marcar("financeiro", "aluno", aluno.id, `Financeiro de ${aluno.nome} atualizado.`);
            if (vencimentoMudou && ctx.aoAlterarAcesso)
              await ctx.aoAlterarAcesso(aluno.login, { vencimento: aluno.acesso.vencimento });
            const planoAtualizado = {
              ...aluno.plano,
              tipo: aluno.plano.tipo === "so-treino" ? "treino" : aluno.plano.tipo,
            };
            return concluir(json({
              ok: true,
              financeiro: { plano: planoAtualizado, mensalidades: aluno.financeiro },
              plano: planoAtualizado, mensalidades: aluno.financeiro,
            }));
          }
          substituir(colecao, corpo[colecao]);
          tocar();
          marcar(colecao, "aluno", aluno.id, `Registro de ${colecao} de ${aluno.nome} atualizado.`);
          return concluir(json({ ok: true, [colecao]: aluno[colecao] }));
        }
        if (!p3 && metodo === "POST") {
          if (lista.length >= 1000) throw new ErroHttp(400, "Limite de registros atingido.");
          const item = validarItem(colecao, corpo);
          lista.push(item);
          tocar();
          marcar(`criar-${colecao}`, "aluno", aluno.id, `Registro de ${colecao} criado para ${aluno.nome}.`);
          return concluir(json({ ok: true, item }, 201));
        }
        const item = lista.find((i) => i.id === p3);
        if (!item) throw new ErroHttp(404, "Registro não encontrado.");
        if (metodo === "PATCH" || metodo === "PUT") {
          Object.assign(item, validarItem(colecao, corpo, item));
          tocar();
          marcar(`editar-${colecao}`, "aluno", aluno.id, `Registro de ${colecao} de ${aluno.nome} editado.`);
          return concluir(json({ ok: true, item }));
        }
        if (metodo === "DELETE") {
          aluno[colecao] = lista.filter((i) => i.id !== item.id);
          tocar();
          marcar(`excluir-${colecao}`, "aluno", aluno.id, `Registro de ${colecao} de ${aluno.nome} excluído.`);
          return concluir(json({ ok: true }));
        }
        throw new ErroHttp(405, "Método não permitido.");
      }
      if (p2 === "cobranca-whatsapp" && metodo === "POST") {
        const valor = numero(corpo.valor ?? aluno.plano.valor, 0, 100000);
        const vencimento = dataIso(corpo.vencimento ?? aluno.plano.vencimento, "vencimento");
        const primeiroNome = aluno.nome.split(/\s+/)[0];
        const valorTexto = valor === null ? "a definir" : valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        const mensagem = `Olá, ${primeiroNome}! Passando para lembrar da sua mensalidade do TEAM MAGO no valor de ${valorTexto}${vencimento ? `, com vencimento em ${vencimento.split("-").reverse().join("/")}` : ""}. Qualquer dúvida, me chama aqui.`;
        const whatsappUrl = aluno.whatsapp ? `https://wa.me/${aluno.whatsapp.startsWith("55") ? aluno.whatsapp : `55${aluno.whatsapp}`}?text=${encodeURIComponent(mensagem)}` : "";
        return concluir(json({ ok: true, mensagem, whatsappUrl }));
      }
      throw new ErroHttp(404, "Rota de alunos não encontrada.");
    }

    throw new ErroHttp(404, "Rota do MAGO Studio não encontrada.");
  } catch (erro) {
    if (erro instanceof ErroHttp) return json({ ok: false, message: erro.message }, erro.status);
    console.error("[mago-studio] erro inesperado", erro);
    return json({ ok: false, message: "Erro interno do MAGO Studio." }, 500);
  }
}

/** Registra aparelho/IP e avisa o treinador se for um acesso novo (possível compartilhamento). */
async function registrarAcesso(
  ctx: StudioContext,
  store: StudioStore,
  dados: { alunoId: string; guiaId: string; cortesiaId: string; email: string; nome: string; aparelho: string; navegador: string; ip: string },
  agoraIso: string,
): Promise<{ acesso: AcessoRegistro; novoAparelho: boolean }> {
  const doMesmo = store.acessos.filter((a) =>
    (dados.alunoId && a.alunoId === dados.alunoId) ||
    (dados.cortesiaId && a.cortesiaId === dados.cortesiaId) ||
    (dados.guiaId && a.guiaId === dados.guiaId && a.email === dados.email));
  const existente = doMesmo.find((a) => a.aparelho === dados.aparelho && a.ip === dados.ip);
  if (existente) {
    existente.ultimoAcesso = agoraIso;
    existente.entradas++;
    if (dados.navegador) existente.navegador = dados.navegador;
    return { acesso: existente, novoAparelho: false };
  }
  const novoAparelho = doMesmo.length > 0;
  const acesso: AcessoRegistro = {
    id: idNovo(), alunoId: dados.alunoId, guiaId: dados.guiaId, cortesiaId: dados.cortesiaId,
    email: dados.email, aparelho: dados.aparelho || "Aparelho não identificado",
    navegador: dados.navegador, ip: dados.ip || "sem-ip",
    primeiroAcesso: agoraIso, ultimoAcesso: agoraIso, entradas: 1,
    alertaCompartilhamento: novoAparelho,
  };
  store.acessos.push(acesso);
  if (store.acessos.length > 2000) store.acessos = store.acessos.slice(-2000);
  if (novoAparelho && ctx.enviarPushTreinador) {
    try {
      await ctx.enviarPushTreinador({
        title: "⚠️ Possível compartilhamento de acesso",
        body: `${dados.nome} entrou em outro aparelho/IP (${acesso.aparelho} · ${acesso.ip}). Já são ${doMesmo.length + 1} registros. Confira no painel.`,
        url: "/painel/",
        tag: `mago-studio-compartilhamento-${acesso.id}`,
      });
    } catch { /* push nunca derruba o registro */ }
  }
  return { acesso, novoAparelho };
}

// ---------------------------------------------------------------------------
// Interface para o server.ts: seed na subida, login/página do aluno novo
// e cortesia de guia reconhecida na trava e-mail+código existente.
// ---------------------------------------------------------------------------

/** Semeia os 11 alunos/biblioteca/guias no studio.json, sem sobrescrever. */
export function garantirSeedStudio(ctx: StudioContext): { alunosNovos: number; bibliotecaNova: number; guiasNovos: number; totalAlunos: number } {
  const agoraIso = (ctx.agora ? ctx.agora() : new Date()).toISOString();
  const store = carregarStore(ctx, agoraIso);
  const seed = aplicarSeed(ctx, store, agoraIso);
  if (seed.alunosNovos + seed.bibliotecaNova + seed.guiasNovos > 0 || !existsSync(arquivoStore(ctx)))
    salvarStore(ctx, store, agoraIso);
  return { ...seed, totalAlunos: store.alunos.length };
}

/** Lê um aluno do studio.json (uso interno do servidor; inclui hashes). */
export function buscarAlunoStudio(ctx: StudioContext, ref: string): AlunoStudio | null {
  if (!existsSync(arquivoStore(ctx))) return null;
  const store = carregarStore(ctx, new Date().toISOString());
  return store.alunos.find((a) => a.login === ref || a.slug === ref || a.id === ref) ?? null;
}

/** Altera um aluno na mesma fila das rotas /api/studio/* e salva. */
export function mutarAlunoStudio(
  ctx: StudioContext,
  ref: string,
  mutacao: (aluno: AlunoStudio) => void,
): Promise<AlunoStudio | null> {
  const anterior = filas.get(ctx.dataDir) ?? Promise.resolve();
  const atual = anterior.catch(() => undefined).then(() => {
    const agoraIso = (ctx.agora ? ctx.agora() : new Date()).toISOString();
    const store = carregarStore(ctx, agoraIso);
    const aluno = store.alunos.find((a) => a.login === ref || a.slug === ref || a.id === ref);
    if (!aluno) return null;
    mutacao(aluno);
    aluno.atualizadoEm = agoraIso;
    salvarStore(ctx, store, agoraIso);
    return aluno;
  });
  filas.set(ctx.dataDir, atual);
  return atual;
}

/**
 * Registra a entrada do aluno (aparelho/IP) para a guia Acesso e avisa o
 * treinador se for aparelho novo. Nunca derruba o login: quem chama
 * envolve em try/catch.
 */
export function registrarEntradaStudio(
  ctx: StudioContext,
  login: string,
  dados: { aparelho: string; navegador?: string; ip: string; avisar?: boolean },
): Promise<void> {
  const anterior = filas.get(ctx.dataDir) ?? Promise.resolve();
  const atual = anterior.catch(() => undefined).then(async () => {
    const agoraIso = (ctx.agora ? ctx.agora() : new Date()).toISOString();
    const store = carregarStore(ctx, agoraIso);
    aplicarSeed(ctx, store, agoraIso);
    const aluno = store.alunos.find((a) => a.login === login || a.slug === login);
    if (!aluno) return;
    await registrarAcesso(
      dados.avisar === false ? { ...ctx, enviarPushTreinador: undefined } : ctx,
      store,
      {
        alunoId: aluno.id, guiaId: "", cortesiaId: "", email: aluno.email, nome: aluno.nome,
        aparelho: dados.aparelho, navegador: dados.navegador ?? "", ip: dados.ip,
      },
      agoraIso,
    );
    aluno.acesso.entradas++;
    aluno.acesso.ultimoAcesso = agoraIso;
    aluno.acesso.primeiroAcesso ??= agoraIso;
    salvarStore(ctx, store, agoraIso);
  });
  filas.set(ctx.dataDir, atual);
  return atual;
}

export interface CortesiaStudioInfo {
  id: string;
  slug: string;
  email: string;
  nome: string;
  codigoHash: string;
  status: "ativa" | "revogada";
  criadoEm: string;
  expiraEm: string;
}

/** Cortesia do Studio para um guia/e-mail, para a trava existente conferir. */
export function buscarCortesiaStudio(ctx: StudioContext, slug: string, email: string): CortesiaStudioInfo | null {
  if (!existsSync(arquivoStore(ctx))) return null;
  const store = carregarStore(ctx, new Date().toISOString());
  const guia = store.guias.find((g) => g.slug === slug);
  if (!guia) return null;
  const emailLimpo = email.trim().toLowerCase();
  const cortesia = [...store.cortesias].reverse()
    .find((c) => c.guiaId === guia.id && c.email === emailLimpo);
  if (!cortesia) return null;
  const aluno = store.alunos.find((a) => a.id === cortesia.alunoId);
  return {
    id: cortesia.id, slug, email: cortesia.email,
    nome: aluno?.nome ?? cortesia.email,
    codigoHash: cortesia.codigoHash, status: cortesia.status,
    criadoEm: cortesia.criadoEm, expiraEm: cortesia.expiraEm,
  };
}
