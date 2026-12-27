// Prova Interna Chá de Fraldas (guia Clube de Tiro, pedido do Felipe,
// 26/12/2026): ranking interno simples, lançado pelo IAT/clube logado.
// Cada conta vê só os próprios lançamentos. Não mistura com a campanha
// mensal nem com o acervo de competições.
import { and, asc, desc, eq } from "drizzle-orm";
import type { DB } from "./db";
import * as schema from "./schema";

export const CATEGORIAS_CHA_FRALDAS = ["pistola", "revolver", "carabina-fuzil"] as const;
export type CategoriaChaFraldas = (typeof CATEGORIAS_CHA_FRALDAS)[number];

export type LancamentoChaFraldas = {
  id: number;
  nome: string;
  categoria: CategoriaChaFraldas;
  tempoMs: number;
  tempo: string;
  pontuacao: number;
  penalidade: number;
  pontuacaoFinal: number;
  criadoEm: string;
  atualizadoEm: string;
};

export type EntradaChaFraldas = {
  nome: string;
  categoria: string;
  tempo: string;
  pontuacao: string | number;
  penalidade?: string | number;
};

// Aceita "1:23", "1:23,45", "83", "83,45" e "83.45" (segundos).
// Guarda milissegundos para ordenar empate com precisão.
export function parseTempoMs(valor: string): number | null {
  const texto = String(valor ?? "").trim().replace(/\s+/g, "");
  if (!texto) return null;
  const partes = texto.split(":");
  if (partes.length > 2) return null;
  const numero = (v: string) => {
    if (!/^\d+(?:[,.]\d{1,3})?$/.test(v)) return null;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };
  if (partes.length === 2) {
    const minutos = numero(partes[0] ?? "");
    const segundos = numero(partes[1] ?? "");
    if (minutos === null || segundos === null || !Number.isInteger(minutos) || segundos >= 60) return null;
    const ms = Math.round((minutos * 60 + segundos) * 1000);
    return ms > 0 && ms <= 24 * 60 * 60 * 1000 ? ms : null;
  }
  const segundos = numero(texto);
  if (segundos === null) return null;
  const ms = Math.round(segundos * 1000);
  return ms > 0 && ms <= 24 * 60 * 60 * 1000 ? ms : null;
}

export function formatarTempoMs(ms: number): string {
  const totalCent = Math.round(ms / 10);
  const minutos = Math.floor(totalCent / 6000);
  const segundos = Math.floor((totalCent % 6000) / 100);
  const cent = totalCent % 100;
  const base = `${minutos}:${String(segundos).padStart(2, "0")}`;
  return cent ? `${base},${String(cent).padStart(2, "0")}` : base;
}

export function parsePontuacao(valor: string | number): number | null {
  const texto = String(valor ?? "").trim().replace(/\s+/g, "");
  if (!/^\d+(?:[,.]\d{1,3})?$/.test(texto)) return null;
  const n = Number(texto.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null;
}

export function validarEntrada(input: EntradaChaFraldas): { erro: string; nome: string; categoria: CategoriaChaFraldas | ""; tempoMs: number; pontuacao: number; penalidade: number } {
  const nome = String(input.nome ?? "").trim().replace(/\s+/g, " ");
  const categoriaBruta = String(input.categoria ?? "").trim().toLowerCase();
  const categoria = (CATEGORIAS_CHA_FRALDAS as readonly string[]).includes(categoriaBruta)
    ? (categoriaBruta as CategoriaChaFraldas)
    : "";
  if (nome.length < 2 || nome.length > 120) {
    return { erro: "Informe o nome do inscrito.", nome, categoria, tempoMs: 0, pontuacao: 0, penalidade: 0 };
  }
  if (!categoria) {
    return { erro: "Escolha a categoria: Pistola, Revólver ou Carabina/Fuzil.", nome, categoria, tempoMs: 0, pontuacao: 0, penalidade: 0 };
  }
  const tempoMs = parseTempoMs(String(input.tempo ?? ""));
  if (tempoMs === null) {
    return { erro: "Informe o tempo como 1:23, 1:23,45 ou só os segundos, como 83,45.", nome, categoria, tempoMs: 0, pontuacao: 0, penalidade: 0 };
  }
  const pontuacao = parsePontuacao(input.pontuacao);
  if (pontuacao === null) {
    return { erro: "Informe a pontuação, por exemplo 95 ou 95,5.", nome, categoria, tempoMs, pontuacao: 0, penalidade: 0 };
  }
  const penalidadeBruta = String(input.penalidade ?? "").trim();
  const penalidade = penalidadeBruta === "" ? 0 : parsePontuacao(penalidadeBruta);
  if (penalidade === null) {
    return { erro: "Informe a penalidade em pontos, por exemplo 0, 5 ou 2,5.", nome, categoria, tempoMs, pontuacao, penalidade: 0 };
  }
  return { erro: "", nome, categoria, tempoMs, pontuacao, penalidade };
}

export function pontuacaoFinalDe(l: { pontuacao: number; penalidade?: number; pontuacaoFinal?: number }): number {
  const final = typeof l.pontuacaoFinal === "number" ? l.pontuacaoFinal : l.pontuacao - (l.penalidade ?? 0);
  return Math.round(final * 1000) / 1000;
}

export function ordenarRanking<T extends { pontuacao: number; penalidade?: number; pontuacaoFinal?: number; tempoMs: number; nome: string }>(linhas: T[]): T[] {
  return [...linhas].sort((a, b) =>
    pontuacaoFinalDe(b) - pontuacaoFinalDe(a) || a.tempoMs - b.tempoMs || a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

function paraLancamento(row: typeof schema.provaChaFraldasLancamentos.$inferSelect): LancamentoChaFraldas {
  return {
    id: row.id,
    nome: row.nome,
    // Lançamentos anteriores às categorias foram de pistola
    // (confirmado por Felipe em 27/12/2026).
    categoria: (CATEGORIAS_CHA_FRALDAS as readonly string[]).includes(row.categoria)
      ? (row.categoria as CategoriaChaFraldas)
      : "pistola",
    tempoMs: row.tempoMs,
    tempo: formatarTempoMs(row.tempoMs),
    pontuacao: row.pontuacao,
    penalidade: row.penalidade ?? 0,
    pontuacaoFinal: pontuacaoFinalDe({ pontuacao: row.pontuacao, penalidade: row.penalidade ?? 0 }),
    criadoEm: row.createdAt.toISOString(),
    atualizadoEm: row.updatedAt.toISOString(),
  };
}

export async function listarChaFraldas(db: DB, email: string): Promise<LancamentoChaFraldas[]> {
  const rows = await db.select().from(schema.provaChaFraldasLancamentos)
    .where(eq(schema.provaChaFraldasLancamentos.subscriberEmail, email))
    .orderBy(desc(schema.provaChaFraldasLancamentos.pontuacao), asc(schema.provaChaFraldasLancamentos.tempoMs), asc(schema.provaChaFraldasLancamentos.nome));
  return ordenarRanking(rows.map(paraLancamento));
}

export async function criarChaFraldas(db: DB, email: string, input: EntradaChaFraldas) {
  const v = validarEntrada(input);
  if (v.erro) throw new Error(v.erro);
  const [row] = await db.insert(schema.provaChaFraldasLancamentos).values({
    subscriberEmail: email,
    nome: v.nome,
    categoria: v.categoria,
    tempoMs: v.tempoMs,
    pontuacao: v.pontuacao,
    penalidade: v.penalidade,
  }).returning();
  return paraLancamento(row!);
}

export async function editarChaFraldas(db: DB, email: string, id: number, input: EntradaChaFraldas) {
  const v = validarEntrada(input);
  if (v.erro) throw new Error(v.erro);
  const [row] = await db.update(schema.provaChaFraldasLancamentos)
    .set({ nome: v.nome, categoria: v.categoria, tempoMs: v.tempoMs, pontuacao: v.pontuacao, penalidade: v.penalidade, updatedAt: new Date() })
    .where(and(eq(schema.provaChaFraldasLancamentos.id, id), eq(schema.provaChaFraldasLancamentos.subscriberEmail, email)))
    .returning();
  return row ? paraLancamento(row) : null;
}

export async function excluirChaFraldas(db: DB, email: string, id: number): Promise<boolean> {
  const rows = await db.delete(schema.provaChaFraldasLancamentos)
    .where(and(eq(schema.provaChaFraldasLancamentos.id, id), eq(schema.provaChaFraldasLancamentos.subscriberEmail, email)))
    .returning({ id: schema.provaChaFraldasLancamentos.id });
  return rows.length > 0;
}

export async function limparChaFraldas(db: DB, email: string): Promise<number> {
  const rows = await db.delete(schema.provaChaFraldasLancamentos)
    .where(eq(schema.provaChaFraldasLancamentos.subscriberEmail, email))
    .returning({ id: schema.provaChaFraldasLancamentos.id });
  return rows.length;
}
