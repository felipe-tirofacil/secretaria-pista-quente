// ---------------------------------------------------------------------------
// Campanha mensal de competição (guia Clube de Tiro > Competições) —
// ranking no painel do instrutor. A campanha tem 4 provas (uma por
// semana); o atirador se inscreve pelo link com nome, CR, modelo da
// arma e calibre — SEM CPF — em dois passos (11/12/2026): primeiro a
// inscrição, de casa, antes da prova; depois da prova, a pontuação
// com a foto do alvo, pelo link pessoal.
// Só a pontuação APROVADA entra no ranking (a aprovação acontece no
// painel). O ranking semanal é por prova e o ranking do mês soma as
// pontuações aprovadas das 4 semanas. O ranking mostra só nome e
// pontos — nunca CR. As inscrições ficam no servidor; aqui ficam só
// as contas de ranking e os textos de WhatsApp.
// ---------------------------------------------------------------------------

export type StatusInscricaoCampanha = "inscrito" | "pendente" | "aprovada" | "rejeitada";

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
  status: StatusInscricaoCampanha;
  fotoUrl: string;
  // Link pessoal do resultado (dois passos): só o dono vê no painel.
  resultadoToken?: string;
  criadaEm: string;
};

export type SemanaCampanha = {
  id: number;
  numero: number;
  nome: string;
  modalidade: string;
  data: string;
  encerramento: string;
  aberta?: boolean;
};

// CR é a identidade do atirador na campanha: normalizado (só letras e
// números, maiúsculas) para "123.456" e "123456" contarem como o mesmo.
export function normalizarCr(cr: string): string {
  return cr.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

// Pontuação aceita vírgula decimal ("87,5") como no Brasil; inválido
// vale 0, igual ao ranking das modalidades.
export function parsePontos(valor: string): number {
  const n = parseFloat(String(valor ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function fmtPontos(valor: string): string {
  return parsePontos(valor).toLocaleString("pt-BR");
}

// Mês atual no formato do <input type="month"> ("YYYY-MM").
export function mesAtual(): string {
  return new Date().toISOString().slice(0, 7);
}

export function criarId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `rr-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export type LinhaRanking = { nome: string; pontos: number };

export type GrupoRankingSemanal = { categoria: string; linhas: LinhaRanking[] };

export type LinhaRankingMes = { nome: string; total: number; provas: number };

export type GrupoRankingMensal = { categoria: string; linhas: LinhaRankingMes[] };

const CATEGORIA_SEM = "Sem categoria";

const ORDEM_CATEGORIAS = [
  "Pistola — Calibre Permitido",
  "Pistola — Calibre Restrito",
  "Revólver — Calibre Permitido",
  "Revólver — Calibre Restrito",
  "Carabina/Fuzil — Calibre Permitido",
  "Carabina/Fuzil — Calibre Restrito",
  "Espingarda — Calibre Permitido",
  "Espingarda — Calibre Restrito",
  ".22",
];

function categoriaDe(i: { categoria?: string }): string {
  const c = (i.categoria ?? "").trim();
  return c || CATEGORIA_SEM;
}

function ordemCategoria(c: string): number {
  const i = ORDEM_CATEGORIAS.indexOf(c);
  return i === -1 ? ORDEM_CATEGORIAS.length : i;
}

// Ranking de uma prova, separado por categoria: um atirador só compete
// com quem está na mesma categoria. Só aprovados, do maior para o menor.
export function rankingSemanalCampanha(
  inscricoes: InscricaoCampanha[],
  semanaId: number,
): GrupoRankingSemanal[] {
  const grupos = new Map<string, LinhaRanking[]>();
  for (const i of inscricoes) {
    if (i.semanaId !== semanaId || i.status !== "aprovada") continue;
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

// Ranking do mês, separado por categoria: soma as pontuações aprovadas
// das 4 semanas, dentro de cada categoria. O mesmo atirador é agrupado
// pelo CR normalizado; quem faltar uma semana fica só com menos pontos.
export function rankingMensalCampanha(
  inscricoes: InscricaoCampanha[],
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

export function fmtDataBR(iso: string): string {
  const [y = "", m = "", d = ""] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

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
  const dataFmt = args.data ? ` • ${fmtDataBR(args.data)}` : "";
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
