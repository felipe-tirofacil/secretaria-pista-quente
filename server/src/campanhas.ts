// ---------------------------------------------------------------------------
// Campanha mensal de competição (guia Clube de Tiro > Competições, pedido
// do Felipe, 11/12/2026): campanha de 1 mês com 1 prova por semana (4
// provas). O instrutor cria a campanha e compartilha o link público no
// WhatsApp; o atirador abre o link, escolhe a prova da semana e se
// inscreve com nome, CR, modelo da arma e calibre — SEM CPF, por
// decisão do Felipe — e envia a foto do alvo (obrigatória) com a
// pontuação. Um CR vale uma inscrição por prova da semana. A pontuação
// só entra no ranking depois que o instrutor aprova no painel (a foto
// do alvo é a prova; sem aprovação, qualquer um digitaria 100). O
// ranking semanal é por prova (só aprovados) e o ranking do mês soma
// as pontuações aprovadas das 4 semanas; o ranking mostra só nome e
// pontos — nunca CR.
// ---------------------------------------------------------------------------
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { randomToken } from "./auth";
import { uploadUrl } from "./storage";
import type { DB } from "./db";
import * as schema from "./schema";

export type StatusInscricao = "pendente" | "aprovada" | "rejeitada";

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
  pontos: string;
  status: StatusInscricao;
  fotoUrl: string;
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

// --- Ranking (só aprovados; o painel e o WhatsApp usam estes) -----------
export type LinhaRanking = { nome: string; pontos: number };

export function rankingSemanal(
  inscricoes: Array<{ nome: string; pontos: string; status: StatusInscricao }>,
): LinhaRanking[] {
  return inscricoes
    .filter((i) => i.status === "aprovada")
    .map((i) => ({ nome: i.nome.trim(), pontos: parsePontos(i.pontos) }))
    .sort((a, b) => b.pontos - a.pontos);
}

export type LinhaRankingMes = { nome: string; total: number; provas: number };

// Ranking do mês: soma as pontuações aprovadas das 4 semanas. O mesmo
// atirador é agrupado pelo CR normalizado; quem faltar uma semana fica
// só com menos pontos — não há média nem descarte.
export function rankingMensal(
  inscricoes: Array<{ nome: string; cr: string; pontos: string; status: StatusInscricao; semanaId: number }>,
): LinhaRankingMes[] {
  const porCr = new Map<string, { nome: string; total: number; semanas: Set<number> }>();
  for (const i of inscricoes) {
    if (i.status !== "aprovada") continue;
    const chave = normalizarCr(i.cr);
    if (!chave) continue;
    const atual = porCr.get(chave) ?? { nome: i.nome.trim(), total: 0, semanas: new Set<number>() };
    atual.total += parsePontos(i.pontos);
    atual.semanas.add(i.semanaId);
    porCr.set(chave, atual);
  }
  return [...porCr.values()]
    .map((a) => ({ nome: a.nome, total: a.total, provas: a.semanas.size }))
    .sort((a, b) => b.total - a.total);
}

const MEDALHAS = ["🥇", "🥈", "🥉"];

export function textoRankingSemanalCampanha(args: {
  campanhaNome: string;
  semanaNome: string;
  data: string;
  clube: string;
  linhas: LinhaRanking[];
}): string {
  const linhas = args.linhas.map((l, i) => {
    const pts = l.pontos.toLocaleString("pt-BR");
    return `${MEDALHAS[i] ?? `${i + 1}º`} ${l.nome} — ${pts} pts`;
  });
  const dataFmt = args.data ? ` • ${args.data.split("-").reverse().join("/")}` : "";
  return `🏆 *RANKING — ${args.campanhaNome.toUpperCase()} — ${args.semanaNome.toUpperCase()}*\n${args.clube || "Clube de tiro"}${dataFmt}\n\n${linhas.join("\n")}\n\n— Mensagem emitida por tirofacil.com.br`;
}

export function textoRankingMensalCampanha(args: {
  campanhaNome: string;
  mes: string;
  clube: string;
  linhas: LinhaRankingMes[];
}): string {
  const [y = "", m = ""] = args.mes.split("-");
  const mesFmt = m && y ? `${m}/${y}` : args.mes;
  const linhas = args.linhas.map((l, i) => {
    const pts = l.total.toLocaleString("pt-BR");
    return `${MEDALHAS[i] ?? `${i + 1}º`} ${l.nome} — ${pts} pts (${l.provas} ${l.provas === 1 ? "prova" : "provas"})`;
  });
  return `🏆 *RANKING DO MÊS — ${args.campanhaNome.toUpperCase()}*\n${args.clube || "Clube de tiro"} • ${mesFmt}\n\n${linhas.join("\n")}\n\n— Mensagem emitida por tirofacil.com.br`;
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
      pontos: i.pontos,
      status: i.status as StatusInscricao,
      fotoUrl: i.fotoPath ? uploadUrl(i.fotoPath) : "",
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
    .select({ id: schema.campanhaInscricoes.id })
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
};

export async function buscarCampanhaPublica(db: DB, token: string): Promise<CampanhaPublica> {
  const rows = await db
    .select()
    .from(schema.campanhasCompeticao)
    .where(eq(schema.campanhasCompeticao.token, token))
    .limit(1);
  const c = rows[0];
  if (!c) return { status: "invalido", campanha: null, semanas: [] };
  const semanas = await db
    .select()
    .from(schema.campanhaSemanas)
    .where(eq(schema.campanhaSemanas.campanhaId, c.id))
    .orderBy(asc(schema.campanhaSemanas.numero));
  const hoje = dataHojeSP();
  const encerrada = hoje > ultimoDiaDoMes(c.mes);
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
  };
}

export type InscricaoPublicaInput = {
  semanaId: number;
  nome: string;
  cr: string;
  armaModelo: string;
  calibre: string;
  pontos: string;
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
  if (!input.calibre.trim() || input.calibre.trim().length > 30) {
    return { erro: "Informe o calibre.", campanhaId: c.id, semanaId: semana.id };
  }
  const pontos = parsePontos(input.pontos);
  if (String(input.pontos ?? "").trim() === "" || pontos < 0 || pontos > 1000) {
    return { erro: "Informe a sua pontuação.", campanhaId: c.id, semanaId: semana.id };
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
  fotoPath: string,
): Promise<void> {
  await db.insert(schema.campanhaInscricoes).values({
    campanhaId,
    semanaId,
    nome: input.nome.trim(),
    cr: input.cr.trim(),
    crNorm: normalizarCr(input.cr),
    armaModelo: input.armaModelo.trim(),
    calibre: input.calibre.trim(),
    pontos: String(input.pontos).trim(),
    fotoPath,
    status: "pendente",
  });
}
