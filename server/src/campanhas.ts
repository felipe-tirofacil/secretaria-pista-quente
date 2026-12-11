// ---------------------------------------------------------------------------
// Campanha mensal de competição (guia Clube de Tiro > Competições, pedido
// do Felipe, 11/12/2026): campanha de 1 mês com 1 prova por semana (4
// provas). O instrutor cria a campanha e compartilha o link público no
// WhatsApp; o atirador abre o link, escolhe a prova da semana e se
// inscreve com nome, CR, modelo da arma e calibre — SEM CPF, por
// decisão do Felipe — em dois passos (11/12/2026): primeiro a inscrição,
// de casa, antes da prova; depois da prova, a pontuação com a foto do
// alvo (obrigatória) pelo link pessoal /?resultado=<token>. Um CR vale
// uma inscrição por prova da semana. A pontuação só entra no ranking
// depois que o instrutor aprova no painel (a foto do alvo é a prova;
// sem aprovação, qualquer um digitaria 100). O ranking semanal é por
// prova (só aprovados) e o ranking do mês soma as pontuações aprovadas
// das 4 semanas; o ranking mostra só nome e pontos — nunca CR.
// ---------------------------------------------------------------------------
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { randomToken } from "./auth";
import { uploadUrl } from "./storage";
import type { DB } from "./db";
import * as schema from "./schema";
import {
  CATEGORIAS,
  CATEGORIA_SEM,
  classificarArma,
  normalizarCalibre,
  tipoArmaValido,
  type AcaoArma,
  type AjusteCalibre,
  type ClasseCalibre,
  type ContextoCalibre,
  type TipoArma,
} from "./categoriasArmas";

// "inscrito" = inscrição feita, aguardando o resultado;
// "pendente" = resultado enviado, aguardando aprovação do instrutor.
export type StatusInscricao = "inscrito" | "pendente" | "aprovada" | "rejeitada";

export type SemanaInput = {
  numero: number;
  nome: string;
  modalidade: string;
  data: string;
  encerramento: string;
};

export type NovaCampanhaInput = {
  nome: string;
  mes: string; // "YYYY-MM"
  clube: string;
  semanas: SemanaInput[];
};

export type InscricaoCampanha = {
  id: number;
  semanaId: number;
  nome: string;
  cr: string;
  armaModelo: string;
  calibre: string;
  tipoArma: string;
  acaoArma: string;
  categoria: string;
  pontos: string;
  status: StatusInscricao;
  fotoUrl: string;
  // Link pessoal do resultado (dois passos): só o dono vê no painel.
  resultadoToken: string;
  criadaEm: string;
};

// CR é a identidade do atirador na campanha: normalizado (só letras e
// números, maiúsculas) para "123.456" e "123456" contarem como o mesmo.
export function normalizarCr(cr: string): string {
  return cr.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

// Pontuação aceita vírgula decimal ("87,5"); inválido vale 0.
export function parsePontos(valor: string): number {
  const n = parseFloat(String(valor ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

// Data de hoje no fuso do clube (America/Sao_Paulo), "YYYY-MM-DD".
export function dataHojeSP(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function ultimoDiaDoMes(mes: string): string {
  const [y = "", m = ""] = mes.split("-");
  const ano = Number(y);
  const mesNum = Number(m);
  if (!ano || !mesNum || mesNum < 1 || mesNum > 12) return "";
  const ultimo = new Date(Date.UTC(ano, mesNum, 0)).getUTCDate();
  return `${y}-${m}-${String(ultimo).padStart(2, "0")}`;
}

export function mesValido(mes: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && ultimoDiaDoMes(mes) !== "";
}

function dataValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

// Validação da campanha nova: 4 provas, uma por semana, com data e
// encerramento dentro do mês. Devolve o erro em português ou "".
export function validarNovaCampanha(input: NovaCampanhaInput): string {
  if (!input.nome.trim() || input.nome.trim().length > 120) {
    return "Informe o nome da campanha.";
  }
  if (!mesValido(input.mes)) return "Informe o mês da campanha.";
  if (!Array.isArray(input.semanas) || input.semanas.length !== 4) {
    return "A campanha tem 4 provas, uma por semana.";
  }
  for (let i = 0; i < 4; i++) {
    const s = input.semanas[i];
    if (!s || s.numero !== i + 1) return "As provas são Semana 1, 2, 3 e 4, nesta ordem.";
    if (!s.nome.trim()) return `Informe o nome da prova da Semana ${i + 1}.`;
    if (!dataValida(s.data) || !s.data.startsWith(input.mes)) {
      return `A data da prova da Semana ${i + 1} precisa estar dentro do mês da campanha.`;
    }
    if (!dataValida(s.encerramento) || !s.encerramento.startsWith(input.mes)) {
      return `A data de encerramento da Semana ${i + 1} precisa estar dentro do mês da campanha.`;
    }
    if (s.encerramento < s.data) {
      return `O encerramento da Semana ${i + 1} não pode ser antes da data da prova.`;
    }
  }
  return "";
}

export function linkCampanha(token: string): string {
  return `?campanha=${token}`;
}

// Link pessoal do resultado (passo 2): o atirador recebe ao se
// inscrever e abre depois da prova para enviar pontuação + foto.
export function linkResultado(token: string): string {
  return `?resultado=${token}`;
}

// --- Ranking por categoria (só aprovados; o painel e o WhatsApp
// usam estes) ----------------------------------------------------------
// Um atirador só compete com quem está na mesma categoria: o ranking
// semanal de cada prova e o ranking do mês são separados por categoria
// (Pistola/Revólver/Carabina/Espingarda × Permitido/Restrito, mais
// .22). Envios antigos, sem categoria, caem no grupo "Sem categoria".
export type LinhaRanking = { nome: string; pontos: number };

export type GrupoRankingSemanal = { categoria: string; linhas: LinhaRanking[] };

type InscricaoRanking = {
  nome: string;
  cr: string;
  pontos: string;
  status: StatusInscricao;
  semanaId: number;
  categoria?: string;
};

function categoriaDe(i: { categoria?: string }): string {
  const c = (i.categoria ?? "").trim();
  return c || CATEGORIA_SEM;
}

function ordemCategoria(c: string): number {
  const i = CATEGORIAS.indexOf(c);
  return i === -1 ? CATEGORIAS.length : i;
}

export function rankingSemanal(
  inscricoes: Array<{ nome: string; pontos: string; status: StatusInscricao; categoria?: string }>,
): GrupoRankingSemanal[] {
  const grupos = new Map<string, LinhaRanking[]>();
  for (const i of inscricoes) {
    if (i.status !== "aprovada") continue;
    const cat = categoriaDe(i);
    const linhas = grupos.get(cat) ?? [];
    linhas.push({ nome: i.nome.trim(), pontos: parsePontos(i.pontos) });
    grupos.set(cat, linhas);
  }
  return [...grupos.entries()]
    .map(([categoria, linhas]) => ({
      categoria,
      linhas: linhas.sort((a, b) => b.pontos - a.pontos),
    }))
    .sort((a, b) => ordemCategoria(a.categoria) - ordemCategoria(b.categoria));
}

export type LinhaRankingMes = { nome: string; total: number; provas: number };

export type GrupoRankingMensal = { categoria: string; linhas: LinhaRankingMes[] };

// Ranking do mês: soma as pontuações aprovadas das 4 semanas, dentro
// de cada categoria. O mesmo atirador é agrupado pelo CR normalizado;
// quem faltar uma semana fica só com menos pontos — não há média nem
// descarte. O mesmo CR pode aparecer em duas categorias no mês (duas
// armas diferentes) — cada uma soma só dentro da sua categoria.
export function rankingMensal(
  inscricoes: Array<InscricaoRanking>,
): GrupoRankingMensal[] {
  const porGrupo = new Map<string, Map<string, { nome: string; total: number; semanas: Set<number> }>>();
  for (const i of inscricoes) {
    if (i.status !== "aprovada") continue;
    const chave = normalizarCr(i.cr);
    if (!chave) continue;
    const cat = categoriaDe(i);
    const porCr = porGrupo.get(cat) ?? new Map();
    const atual = porCr.get(chave) ?? { nome: i.nome.trim(), total: 0, semanas: new Set<number>() };
    atual.total += parsePontos(i.pontos);
    atual.semanas.add(i.semanaId);
    porCr.set(chave, atual);
    porGrupo.set(cat, porCr);
  }
  return [...porGrupo.entries()]
    .map(([categoria, porCr]) => ({
      categoria,
      linhas: [...porCr.values()]
        .map((a) => ({ nome: a.nome, total: a.total, provas: a.semanas.size }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => ordemCategoria(a.categoria) - ordemCategoria(b.categoria));
}

const MEDALHAS = ["🥇", "🥈", "🥉"];

export function textoRankingSemanalCampanha(args: {
  campanhaNome: string;
  semanaNome: string;
  data: string;
  clube: string;
  categoria?: string;
  linhas: LinhaRanking[];
}): string {
  const linhas = args.linhas.map((l, i) => {
    const pts = l.pontos.toLocaleString("pt-BR");
    return `${MEDALHAS[i] ?? `${i + 1}º`} ${l.nome} — ${pts} pts`;
  });
  const dataFmt = args.data ? ` • ${args.data.split("-").reverse().join("/")}` : "";
  const catFmt = args.categoria ? ` — ${args.categoria.toUpperCase()}` : "";
  return `🏆 *RANKING — ${args.campanhaNome.toUpperCase()} — ${args.semanaNome.toUpperCase()}${catFmt}*\n${args.clube || "Clube de tiro"}${dataFmt}\n\n${linhas.join("\n")}\n\n— Mensagem emitida por tirofacil.com.br`;
}

export function textoRankingMensalCampanha(args: {
  campanhaNome: string;
  mes: string;
  clube: string;
  categoria?: string;
  linhas: LinhaRankingMes[];
}): string {
  const [y = "", m = ""] = args.mes.split("-");
  const mesFmt = m && y ? `${m}/${y}` : args.mes;
  const linhas = args.linhas.map((l, i) => {
    const pts = l.total.toLocaleString("pt-BR");
    return `${MEDALHAS[i] ?? `${i + 1}º`} ${l.nome} — ${pts} pts (${l.provas} ${l.provas === 1 ? "prova" : "provas"})`;
  });
  const catFmt = args.categoria ? ` — ${args.categoria.toUpperCase()}` : "";
  return `🏆 *RANKING DO MÊS — ${args.campanhaNome.toUpperCase()}${catFmt}*\n${args.clube || "Clube de tiro"} • ${mesFmt}\n\n${linhas.join("\n")}\n\n— Mensagem emitida por tirofacil.com.br`;
}

// --- Tabela de calibres do instrutor (ajustes por assinante) -----------
export type AjusteCalibreSalvo = AjusteCalibre & { id: number };

export async function listarAjustesCalibres(db: DB, email: string): Promise<AjusteCalibreSalvo[]> {
  const rows = await db
    .select()
    .from(schema.campanhaCalibres)
    .where(eq(schema.campanhaCalibres.subscriberEmail, email))
    .orderBy(asc(schema.campanhaCalibres.calibre));
  return rows.map((r) => ({
    id: r.id,
    calibre: r.calibre,
    contexto: r.contexto as ContextoCalibre,
    classe: r.classe as ClasseCalibre,
  }));
}

// Validação do ajuste: devolve o erro em português ou "".
export function validarAjusteCalibre(input: {
  calibre: string;
  contexto: string;
  classe: string;
}): string {
  if (!normalizarCalibre(input.calibre)) return "Informe um calibre conhecido (ex.: 9mm, .38 SPL, 12).";
  if (input.contexto !== "curta" && input.contexto !== "longa_repeticao" && input.contexto !== "espingarda") {
    return "Escolha onde vale o ajuste: arma curta, carabina de repetição ou espingarda.";
  }
  if (input.classe !== "permitido" && input.classe !== "restrito") {
    return "Escolha a classe: permitido ou restrito.";
  }
  return "";
}

export async function salvarAjusteCalibre(
  db: DB,
  email: string,
  input: { calibre: string; contexto: ContextoCalibre; classe: ClasseCalibre },
): Promise<AjusteCalibreSalvo> {
  const erro = validarAjusteCalibre(input);
  if (erro) throw new Error(erro);
  const calibre = normalizarCalibre(input.calibre);
  const existentes = await db
    .select()
    .from(schema.campanhaCalibres)
    .where(
      and(
        eq(schema.campanhaCalibres.subscriberEmail, email),
        eq(schema.campanhaCalibres.calibre, calibre),
        eq(schema.campanhaCalibres.contexto, input.contexto),
      ),
    )
    .limit(1);
  if (existentes[0]) {
    await db
      .update(schema.campanhaCalibres)
      .set({ classe: input.classe })
      .where(eq(schema.campanhaCalibres.id, existentes[0].id));
    return { id: existentes[0].id, calibre, contexto: input.contexto, classe: input.classe };
  }
  const [row] = await db
    .insert(schema.campanhaCalibres)
    .values({ subscriberEmail: email, calibre, contexto: input.contexto, classe: input.classe })
    .returning({ id: schema.campanhaCalibres.id });
  return { id: row.id, calibre, contexto: input.contexto, classe: input.classe };
}

export async function removerAjusteCalibre(db: DB, email: string, id: number): Promise<boolean> {
  const rows = await db
    .select({ id: schema.campanhaCalibres.id })
    .from(schema.campanhaCalibres)
    .where(
      and(
        eq(schema.campanhaCalibres.id, id),
        eq(schema.campanhaCalibres.subscriberEmail, email),
      ),
    )
    .limit(1);
  if (!rows[0]) return false;
  await db.delete(schema.campanhaCalibres).where(eq(schema.campanhaCalibres.id, id));
  return true;
}

// --- Operações de banco -----------------------------------------------------
export async function criarCampanha(
  db: DB,
  email: string,
  input: NovaCampanhaInput,
): Promise<{ id: number; token: string }> {
  const erro = validarNovaCampanha(input);
  if (erro) throw new Error(erro);
  const token = randomToken(16);
  const ultimo = ultimoDiaDoMes(input.mes);
  const [row] = await db
    .insert(schema.campanhasCompeticao)
    .values({
      subscriberEmail: email,
      token,
      nome: input.nome.trim(),
      mes: input.mes,
      clube: input.clube.trim(),
      expiresAt: new Date(`${ultimo}T23:59:59-03:00`),
    })
    .returning({ id: schema.campanhasCompeticao.id });
  for (const s of input.semanas) {
    await db.insert(schema.campanhaSemanas).values({
      campanhaId: row.id,
      numero: s.numero,
      nome: s.nome.trim(),
      modalidade: s.modalidade.trim(),
      data: s.data,
      encerramento: s.encerramento,
    });
  }
  return { id: row.id, token };
}

export type ResumoCampanha = {
  id: number;
  nome: string;
  mes: string;
  clube: string;
  token: string;
  encerrada: boolean;
  totalInscricoes: number;
  pendentes: number;
};

export async function listarCampanhas(db: DB, email: string): Promise<ResumoCampanha[]> {
  const rows = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.subscriberEmail, email))
    .orderBy(desc(schema.campanhasCompeticao.id));
  const hoje = dataHojeSP();
  const out: ResumoCampanha[] = [];
  for (const c of rows) {
    const counts = await db
      .select({
        total: sql<number>`count(*)`,
        pendentes: sql<number>`count(case when ${schema.campanhaInscricoes.status} = 'pendente' then 1 end)`,
      })
      .from(schema.campanhaInscricoes)
      .where(eq(schema.campanhaInscricoes.campanhaId, c.id));
    out.push({
      id: c.id,
      nome: c.nome,
      mes: c.mes,
      clube: c.clube,
      token: c.token,
      encerrada: hoje > ultimoDiaDoMes(c.mes),
      totalInscricoes: Number(counts[0]?.total ?? 0),
      pendentes: Number(counts[0]?.pendentes ?? 0),
    });
  }
  return out;
}

export type DetalheCampanha = {
  campanha: { id: number; nome: string; mes: string; clube: string; token: string; encerrada: boolean };
  semanas: Array<{ id: number; numero: number; nome: string; modalidade: string; data: string; encerramento: string }>;
  inscricoes: InscricaoCampanha[];
};

export async function detalheCampanha(db: DB, email: string, id: number): Promise<DetalheCampanha | null> {
  const rows = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(
      and(
        eq(schema.campanhasCompeticao.id, id),
        eq(schema.campanhasCompeticao.subscriberEmail, email),
      ),
    )
    .limit(1);
  const c = rows[0];
  if (!c) return null;
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(eq(schema.campanhaSemanas.campanhaId, c.id))
    .orderBy(asc(schema.campanhaSemanas.numero));
  const insc = await db
    .select()
    .from(schema.campanhaInscricoes)
    .where(eq(schema.campanhaInscricoes.campanhaId, c.id))
    .orderBy(desc(schema.campanhaInscricoes.id));
  return {
    campanha: {
      id: c.id,
      nome: c.nome,
      mes: c.mes,
      clube: c.clube,
      token: c.token,
      encerrada: dataHojeSP() > ultimoDiaDoMes(c.mes),
    },
    semanas: semanas.map((s) => ({
      id: s.id,
      numero: s.numero,
      nome: s.nome,
      modalidade: s.modalidade,
      data: s.data,
      encerramento: s.encerramento,
    })),
    inscricoes: insc.map((i) => ({
      id: i.id,
      semanaId: i.semanaId,
      nome: i.nome,
      cr: i.cr,
      armaModelo: i.armaModelo,
      calibre: i.calibre,
      tipoArma: i.tipoArma ?? "",
      acaoArma: i.acaoArma ?? "",
      // Envios antigos não têm categoria gravada: o painel mostra
      // "Sem categoria" e o ranking os agrupa à parte.
      categoria: i.categoria ?? "",
      pontos: i.pontos,
      status: i.status as StatusInscricao,
      fotoUrl: i.fotoPath ? uploadUrl(i.fotoPath) : "",
      resultadoToken: i.resultadoToken ?? "",
      criadaEm: i.createdAt ? i.createdAt.toISOString() : "",
    })),
  };
}

export async function decidirInscricao(
  db: DB,
  email: string,
  campanhaId: number,
  inscricaoId: number,
  status: StatusInscricao,
): Promise<boolean> {
  if (status !== "aprovada" && status !== "rejeitada" && status !== "pendente") return false;
  // Só decide inscrição de campanha do próprio assinante.
  const rows = await db
    .select({ id: schema.campanhaInscricoes.id, status: schema.campanhaInscricoes.status })
    .from(schema.campanhaInscricoes)
    .innerJoin(
      schema.campanhasCompeticao,
      eq(schema.campanhaInscricoes.campanhaId, schema.campanhasCompeticao.id),
    )
    .where(
      and(
        eq(schema.campanhaInscricoes.id, inscricaoId),
        eq(schema.campanhaInscricoes.campanhaId, campanhaId),
        eq(schema.campanhasCompeticao.subscriberEmail, email),
      ),
    )
    .limit(1);
  if (!rows[0]) return false;
  // Inscrição sem resultado não tem o que aprovar nem rejeitar: o
  // atirador ainda nem atirou. O painel nem mostra os botões, mas o
  // servidor também recusa, para ninguém aprovar um "0 pts" vazio.
  if (rows[0].status === "inscrito") {
    throw new Error("Esta inscrição ainda não tem resultado para aprovar. Aguarde o atirador enviar a pontuação com a foto do alvo.");
  }
  await db
    .update(schema.campanhaInscricoes)
    .set({ status, reviewedAt: new Date() })
    .where(eq(schema.campanhaInscricoes.id, inscricaoId));
  return true;
}

// --- Fluxo público (link da campanha, sem login) ---------------------------
export type CampanhaPublica = {
  status: "ok" | "invalido" | "encerrada";
  campanha: { nome: string; mes: string; clube: string } | null;
  semanas: Array<{
    id: number;
    numero: number;
    nome: string;
    modalidade: string;
    data: string;
    encerramento: string;
    aberta: boolean;
  }>;
  // Ajustes da tabela de calibres do dono da campanha, para a prévia
  // da categoria no formulário bater com o cálculo do servidor.
  tabelaCalibres: AjusteCalibre[];
};

export async function buscarCampanhaPublica(db: DB, token: string): Promise<CampanhaPublica> {
  const rows = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.token, token))
    .limit(1);
  const c = rows[0];
  if (!c) return { status: "invalido", campanha: null, semanas: [], tabelaCalibres: [] };
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(eq(schema.campanhaSemanas.campanhaId, c.id))
    .orderBy(asc(schema.campanhaSemanas.numero));
  const hoje = dataHojeSP();
  const encerrada = hoje > ultimoDiaDoMes(c.mes);
  const ajustes = await listarAjustesCalibres(db, c.subscriberEmail);
  return {
    status: encerrada ? "encerrada" : "ok",
    campanha: { nome: c.nome, mes: c.mes, clube: c.clube },
    semanas: semanas.map((s) => ({
      id: s.id,
      numero: s.numero,
      nome: s.nome,
      modalidade: s.modalidade,
      data: s.data,
      encerramento: s.encerramento,
      aberta: !encerrada && hoje <= s.encerramento,
    })),
    tabelaCalibres: ajustes.map(({ calibre, contexto, classe }) => ({ calibre, contexto, classe })),
  };
}

export type InscricaoPublicaInput = {
  semanaId: number;
  nome: string;
  cr: string;
  armaModelo: string;
  calibre: string;
  tipoArma: string;
  acaoArma: string;
  // Passo 1 (inscrição): sem pontuação e sem foto — o resultado
  // chega depois da prova, pelo link pessoal.
};

// Validação do envio público (sem gravar nada): devolve o erro em
// português ou "". A foto é validada na rota (tipo e tamanho).
export async function validarInscricaoPublica(
  db: DB,
  token: string,
  input: InscricaoPublicaInput,
): Promise<{ erro: string; campanhaId: number; semanaId: number }> {
  const rows = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.token, token))
    .limit(1);
  const c = rows[0];
  if (!c) return { erro: "Este link de campanha não é válido. Peça um link novo ao instrutor.", campanhaId: 0, semanaId: 0 };
  const hoje = dataHojeSP();
  if (hoje > ultimoDiaDoMes(c.mes)) {
    return { erro: "Esta campanha já acabou. Acompanhe a próxima campanha do clube.", campanhaId: c.id, semanaId: 0 };
  }
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(
      and(
        eq(schema.campanhaSemanas.campanhaId, c.id),
        eq(schema.campanhaSemanas.id, input.semanaId),
      ),
    )
    .limit(1);
  const semana = semanas[0];
  if (!semana) return { erro: "Escolha a prova da semana.", campanhaId: c.id, semanaId: 0 };
  if (hoje > semana.encerramento) {
    return { erro: "O prazo de envio desta prova já acabou.", campanhaId: c.id, semanaId: semana.id };
  }
  if (!input.nome.trim() || input.nome.trim().length < 3 || input.nome.trim().length > 120) {
    return { erro: "Informe o seu nome completo.", campanhaId: c.id, semanaId: semana.id };
  }
  const crNorm = normalizarCr(input.cr);
  if (!crNorm || crNorm.length < 3 || crNorm.length > 20) {
    return { erro: "Informe o seu CR.", campanhaId: c.id, semanaId: semana.id };
  }
  if (!input.armaModelo.trim() || input.armaModelo.trim().length > 120) {
    return { erro: "Informe o modelo da arma.", campanhaId: c.id, semanaId: semana.id };
  }
  if (!tipoArmaValido(input.tipoArma)) {
    return { erro: "Escolha o tipo da arma.", campanhaId: c.id, semanaId: semana.id };
  }
  // Arma longa precisa da ação: semiautomática é restrita (exceto
  // .22 LR) e repetição segue o limite de 1.620 J. Vazio não vale
  // aqui — só "semi" ou "repeticao" (o vazio só existe para pistola
  // e revólver, que não têm ação).
  if (
    (input.tipoArma === "carabina" || input.tipoArma === "espingarda") &&
    input.acaoArma !== "semi" &&
    input.acaoArma !== "repeticao"
  ) {
    return { erro: "Informe se a arma é semiautomática ou de repetição.", campanhaId: c.id, semanaId: semana.id };
  }
  if (!input.calibre.trim() || input.calibre.trim().length > 30) {
    return { erro: "Informe o calibre.", campanhaId: c.id, semanaId: semana.id };
  }
  // Um CR vale uma inscrição por prova da semana. Inscrição rejeitada
  // não bloqueia: o atirador pode enviar de novo depois da correção.
  const existentes = await db
    .select()
    .from(schema.campanhaInscricoes)
    .where(
      and(
        eq(schema.campanhaInscricoes.semanaId, semana.id),
        eq(schema.campanhaInscricoes.crNorm, crNorm),
        ne(schema.campanhaInscricoes.status, "rejeitada"),
      ),
    )
    .limit(1);
  if (existentes[0]) {
    return {
      erro: "Este CR já tem uma inscrição nesta prova da semana. Se precisar corrigir, peça ao instrutor para rejeitar o envio anterior e envie de novo.",
      campanhaId: c.id,
      semanaId: semana.id,
    };
  }
  return { erro: "", campanhaId: c.id, semanaId: semana.id };
}

export async function gravarInscricaoPublica(
  db: DB,
  campanhaId: number,
  semanaId: number,
  input: InscricaoPublicaInput,
): Promise<{ resultadoToken: string }> {
  // A categoria é calculada no servidor, com os ajustes do dono da
  // campanha — o que o celular manda é só tipo, ação e calibre.
  const campanha = await db
    .select({ subscriberEmail: schema.campanhasCompeticao.subscriberEmail })
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.id, campanhaId))
    .limit(1);
  const ajustes = campanha[0]
    ? await listarAjustesCalibres(db, campanha[0].subscriberEmail)
    : [];
  const categoria = classificarArma(
    input.tipoArma as TipoArma,
    input.acaoArma as AcaoArma,
    input.calibre,
    ajustes,
  );
  // Link pessoal do resultado: o atirador recebe ao se inscrever e
  // abre depois da prova. Token aleatório de 16 bytes (32 hex).
  const resultadoToken = randomToken(16);
  await db.insert(schema.campanhaInscricoes).values({
    campanhaId,
    semanaId,
    nome: input.nome.trim(),
    cr: input.cr.trim(),
    crNorm: normalizarCr(input.cr),
    armaModelo: input.armaModelo.trim(),
    calibre: normalizarCalibre(input.calibre) || input.calibre.trim(),
    tipoArma: input.tipoArma,
    acaoArma: input.acaoArma === "semi" || input.acaoArma === "repeticao" ? input.acaoArma : "",
    categoria: categoria === CATEGORIA_SEM ? "" : categoria,
    pontos: "",
    fotoPath: "",
    resultadoToken,
    status: "inscrito",
  });
  return { resultadoToken };
}

// --- Passo 2 — resultado pelo link pessoal (sem login) ------------------
// O atirador abre /?resultado=<token> depois da prova e envia a
// pontuação com a foto do alvo. O link vale até o encerramento da
// semana da prova. O CR nunca volta na resposta: o link pessoal já
// é a prova de que é o dono da inscrição.
export type ResultadoPublico = {
  status: "ok" | "invalido" | "encerrado" | "ja_enviado";
  campanhaNome: string;
  clube: string;
  nome: string;
  semanaNome: string;
  data: string;
  encerramento: string;
  categoria: string;
};

export async function buscarResultadoPublico(db: DB, token: string): Promise<ResultadoPublico> {
  const vazio: ResultadoPublico = {
    status: "invalido",
    campanhaNome: "",
    clube: "",
    nome: "",
    semanaNome: "",
    data: "",
    encerramento: "",
    categoria: "",
  };
  if (!token) return vazio;
  const insc = await db
    .select()
    .from(schema.campanhaInscricoes)
    .where(eq(schema.campanhaInscricoes.resultadoToken, token))
    .limit(1);
  const i = insc[0];
  if (!i) return vazio;
  const camp = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.id, i.campanhaId))
    .limit(1);
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(
      and(
        eq(schema.campanhaSemanas.campanhaId, i.campanhaId),
        eq(schema.campanhaSemanas.id, i.semanaId),
      ),
    )
    .limit(1);
  const c = camp[0];
  const s = semanas[0];
  if (!c || !s) return vazio;
  const base: ResultadoPublico = {
    status: "ok",
    campanhaNome: c.nome,
    clube: c.clube,
    nome: i.nome,
    semanaNome: s.nome,
    data: s.data,
    encerramento: s.encerramento,
    categoria: i.categoria ?? "",
  };
  // Resultado já enviado (aguardando aprovação ou aprovado): não
  // aceita outro envio pelo mesmo link.
  if (i.status === "pendente" || i.status === "aprovada") {
    return { ...base, status: "ja_enviado" };
  }
  const hoje = dataHojeSP();
  if (hoje > s.encerramento || hoje > ultimoDiaDoMes(c.mes)) {
    return { ...base, status: "encerrado" };
  }
  return base;
}

export async function gravarResultadoPublico(
  db: DB,
  token: string,
  pontos: string,
  fotoPath: string,
): Promise<void> {
  const insc = await db
    .select()
    .from(schema.campanhaInscricoes)
    .where(eq(schema.campanhaInscricoes.resultadoToken, token))
    .limit(1);
  const i = insc[0];
  if (!i) {
    throw new Error("Este link não é válido. Peça um link novo ao instrutor.");
  }
  if (i.status === "pendente" || i.status === "aprovada") {
    throw new Error("O resultado desta prova já foi enviado.");
  }
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(
      and(
        eq(schema.campanhaSemanas.campanhaId, i.campanhaId),
        eq(schema.campanhaSemanas.id, i.semanaId),
      ),
    )
    .limit(1);
  const camp = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.id, i.campanhaId))
    .limit(1);
  const s = semanas[0];
  const c = camp[0];
  if (!s || !c) {
    throw new Error("Este link não é válido. Peça um link novo ao instrutor.");
  }
  const hoje = dataHojeSP();
  if (hoje > s.encerramento || hoje > ultimoDiaDoMes(c.mes)) {
    throw new Error("O prazo de envio desta prova já acabou.");
  }
  const pts = parsePontos(pontos);
  if (String(pontos ?? "").trim() === "" || pts < 0 || pts > 1000) {
    throw new Error("Informe a sua pontuação.");
  }
  await db
    .update(schema.campanhaInscricoes)
    .set({ pontos: String(pontos).trim(), fotoPath, status: "pendente" })
    .where(eq(schema.campanhaInscricoes.id, i.id));
}

// Busca da inscrição pelo CR no link da campanha: quem perdeu o link
// pessoal digita a semana e o CR e recebe o link de volta. Sem
// duplicata: se o resultado já foi enviado, avisa em vez de criar
// outra inscrição.
export async function buscarInscricaoPorCr(
  db: DB,
  token: string,
  semanaId: number,
  cr: string,
): Promise<{ ok: boolean; message: string; resultadoToken: string; nome: string; semanaNome: string }> {
  const camp = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.token, token))
    .limit(1);
  const c = camp[0];
  if (!c) {
    return { ok: false, message: "Este link de campanha não é válido. Peça um link novo ao instrutor.", resultadoToken: "", nome: "", semanaNome: "" };
  }
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(
      and(
        eq(schema.campanhaSemanas.campanhaId, c.id),
        eq(schema.campanhaSemanas.id, semanaId),
      ),
    )
    .limit(1);
  const s = semanas[0];
  if (!s) {
    return { ok: false, message: "Escolha a prova da semana.", resultadoToken: "", nome: "", semanaNome: "" };
  }
  const crNorm = normalizarCr(cr);
  if (!crNorm) {
    return { ok: false, message: "Informe o seu CR.", resultadoToken: "", nome: "", semanaNome: "" };
  }
  const insc = await db
    .select()
    .from(schema.campanhaInscricoes)
    .where(
      and(
        eq(schema.campanhaInscricoes.semanaId, s.id),
        eq(schema.campanhaInscricoes.crNorm, crNorm),
      ),
    )
    .limit(1);
  const i = insc[0];
  if (!i || !i.resultadoToken) {
    return { ok: false, message: "Não encontramos uma inscrição com este CR nesta prova. Confira o CR e a prova escolhida.", resultadoToken: "", nome: "", semanaNome: "" };
  }
  if (i.status === "pendente" || i.status === "aprovada") {
    return { ok: false, message: "O resultado desta prova já foi enviado.", resultadoToken: "", nome: "", semanaNome: "" };
  }
  return { ok: true, message: "", resultadoToken: i.resultadoToken, nome: i.nome, semanaNome: s.nome };
}
