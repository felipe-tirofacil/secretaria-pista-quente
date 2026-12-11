// ---------------------------------------------------------------------------
// Atualização diária das guias (pedido do Felipe, 11/12/2026): a própria
// Secretaria verifica 1x por dia, sozinha, o que precisa de atualização.
//
// O que é automático de verdade:
//   - CAC News: as notícias novas entram sozinhas (refreshCacNews).
// O que é só AVISO, sem publicar nada sozinho:
//   - Listas de credenciados (IATs, psicólogos, armeiros), editais de
//     credenciamento e normas (Estudos): o servidor baixa a página-índice
//     oficial da PF, tira a impressão digital (hash) do conteúdo e compara
//     com a última versão conferida. Se mudou, marca "changed" e o dono
//     revisa — a lista só muda depois de conferida, porque as fontes
//     mudam de nome de arquivo (ex.: RJ armeiros é
//     `rj-lista-atualizada-de-armeiros-2.pdf`, não o padrão) e trazem CPF
//     que nunca pode ser republicado. Erros são inaceitáveis (Felipe).
// O que fica manual:
//   - Circulares: a PF não tem página-índice pública de circulares
//     (o endereço .../assuntos/armas/circulares dá 404, conferido em
//     11/12/2026) — circular nova continua entrando pelo envio do PDF
//     para revisão (POST /api/circulars, rodapé da Guia do instrutor).
//   - Simulado: revisão humana questão por questão, por decisão do Felipe.
//
// Padrão técnico: igual ao backup (server/src/backup.ts) — 1x na subida
// (2 min depois, para não atrasar o healthcheck) e a cada 24h por
// temporizador interno (setInterval). Sem cron externo, sem custo extra:
// o processo do servidor já fica no ar 24h; se a Railway reiniciar, o
// temporizador recomeça e a verificação de subida cobre o dia.
// ---------------------------------------------------------------------------
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";
import { getDb } from "./db";
import { refreshCacNews } from "./cacNews";

export type UpdateCheckStatus = "ok" | "changed" | "erro";

export type WatchSource = {
  key: string;
  label: string;
  guia: string;
  url: string;
};

// Páginas-índice oficiais da PF — todas conferidas com 200 em 11/12/2026.
// São as páginas que listam os arquivos por estado; o hash é do conteúdo
// da página, não dos PDFs (baixar 81 PDFs todo dia seria pesado e a
// página-índice já muda quando um arquivo muda).
export const WATCH_SOURCES: WatchSource[] = [
  {
    key: "credenciados-iat",
    label: "IATs credenciados — página da PF",
    guia: "Guia do instrutor",
    url: "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/credenciados",
  },
  {
    key: "credenciados-psicologos",
    label: "Psicólogos credenciados — página da PF",
    guia: "Guia do instrutor",
    url: "https://www.gov.br/pf/pt-br/assuntos/armas/psicologos/psicologos-crediciados",
  },
  {
    key: "credenciados-armeiros",
    label: "Armeiros licenciados — página da PF",
    guia: "Guia do instrutor",
    url: "https://www.gov.br/pf/pt-br/assuntos/armas/armeiros/armeiros-licenciados",
  },
  {
    key: "editais-iat",
    label: "Editais de credenciamento IAT 2026 — página da PF",
    guia: "Credenciamento",
    url: "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026",
  },
  {
    key: "normas-estudos",
    label: "Normas e legislação (IN 111, decretos, portarias) — página da PF",
    guia: "Estudos",
    url: "https://www.gov.br/pf/pt-br/assuntos/armas/normativos/legislacao",
  },
];

export const DAILY_UPDATES_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 horas

type Db = BunSQLiteDatabase<typeof schema>;

export type UpdateCheckItem = {
  key: string;
  label: string;
  guia: string;
  url: string;
  status: UpdateCheckStatus;
  detail: string;
  lastCheckedAt: string | null;
  lastChangedAt: string | null;
};

// Normaliza o HTML antes do hash: tira scripts/estilos (mudam a cada
// acesso) e colapsa espaços — só mudança de conteúdo de verdade marca.
export function normalizeHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function fingerprintOf(html: string): string {
  return createHash("sha256").update(normalizeHtml(html), "utf8").digest("hex");
}

type FetchFn = (url: string) => Promise<string>;

async function defaultFetch(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Tiro Facil Secretaria)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`A página da PF devolveu ${res.status}`);
  return await res.text();
}

export async function listUpdateChecks(db: Db): Promise<UpdateCheckItem[]> {
  const rows = await db.select().from(schema.updateChecks);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return WATCH_SOURCES.map((s) => {
    const row = byKey.get(s.key);
    return {
      key: s.key,
      label: s.label,
      guia: s.guia,
      url: s.url,
      status: (row?.status ?? "ok") as UpdateCheckStatus,
      detail: row?.detail ?? "Ainda não verificado — a primeira verificação roda na subida do servidor.",
      lastCheckedAt: row?.lastCheckedAt?.toISOString() ?? null,
      lastChangedAt: row?.lastChangedAt?.toISOString() ?? null,
    };
  });
}

// Confere uma fonte: baixa, tira a impressão digital e compara com a
// última versão conferida. Nunca joga erro para cima — falha de rede vira
// status "erro" e a verificação seguinte tenta de novo.
export async function checkSource(
  db: Db,
  source: WatchSource,
  fetchFn: FetchFn = defaultFetch,
): Promise<UpdateCheckItem> {
  const now = new Date();
  const rows = await db
    .select()
    .from(schema.updateChecks)
    .where(eq(schema.updateChecks.key, source.key));
  const row = rows[0];
  try {
    const html = await fetchFn(source.url);
    const fingerprint = fingerprintOf(html);
    if (!row) {
      // Primeira verificação: grava a referência; não há o que comparar.
      await db.insert(schema.updateChecks).values({
        key: source.key,
        label: source.label,
        url: source.url,
        status: "ok",
        detail: "Primeira verificação — referência gravada.",
        fingerprint,
        reviewedFingerprint: fingerprint,
        lastCheckedAt: now,
        updatedAt: now,
      });
      return { ...source, status: "ok", detail: "Primeira verificação — referência gravada.", lastCheckedAt: now.toISOString(), lastChangedAt: null };
    }
    if (fingerprint === row.reviewedFingerprint) {
      await db
        .update(schema.updateChecks)
        .set({ status: "ok", detail: "Sem mudança desde a última revisão.", fingerprint, lastCheckedAt: now, updatedAt: now })
        .where(eq(schema.updateChecks.id, row.id));
      return { ...source, status: "ok", detail: "Sem mudança desde a última revisão.", lastCheckedAt: now.toISOString(), lastChangedAt: row.lastChangedAt?.toISOString() ?? null };
    }
    // Mudou desde a última versão conferida — só avisa, não publica nada.
    const changedAt = row.status === "changed" && row.lastChangedAt ? row.lastChangedAt : now;
    await db
      .update(schema.updateChecks)
      .set({ status: "changed", detail: "A página oficial mudou desde a última revisão — confira antes de atualizar a lista.", fingerprint, lastCheckedAt: now, lastChangedAt: changedAt, updatedAt: now })
      .where(eq(schema.updateChecks.id, row.id));
    return { ...source, status: "changed", detail: "A página oficial mudou desde a última revisão — confira antes de atualizar a lista.", lastCheckedAt: now.toISOString(), lastChangedAt: changedAt.toISOString() };
  } catch (e) {
    const detail = `Não foi possível verificar agora (${String(e).slice(0, 120)}). A próxima verificação tenta de novo — nada foi alterado.`;
    if (!row) {
      await db.insert(schema.updateChecks).values({
        key: source.key,
        label: source.label,
        url: source.url,
        status: "erro",
        detail,
        lastCheckedAt: now,
        updatedAt: now,
      });
    } else {
      await db
        .update(schema.updateChecks)
        .set({ status: row.status === "changed" ? "changed" : "erro", detail, lastCheckedAt: now, updatedAt: now })
        .where(eq(schema.updateChecks.id, row.id));
    }
    return { ...source, status: row?.status === "changed" ? "changed" : "erro", detail, lastCheckedAt: now.toISOString(), lastChangedAt: row?.lastChangedAt?.toISOString() ?? null };
  }
}

export async function checkAllSources(
  db: Db,
  fetchFn: FetchFn = defaultFetch,
): Promise<UpdateCheckItem[]> {
  const out: UpdateCheckItem[] = [];
  for (const source of WATCH_SOURCES) {
    out.push(await checkSource(db, source, fetchFn));
  }
  return out;
}

// "Já revisei": a versão atual da fonte vira a referência conferida e o
// aviso some. Não muda nenhum dado da guia — só o controle de revisão.
export async function acknowledgeUpdateCheck(db: Db, key: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(schema.updateChecks)
    .where(eq(schema.updateChecks.key, key));
  const row = rows[0];
  if (!row) return false;
  await db
    .update(schema.updateChecks)
    .set({
      status: "ok",
      detail: "Revisado pelo dono — versão atual conferida.",
      reviewedFingerprint: row.fingerprint,
      acknowledgedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(schema.updateChecks.id, row.id));
  return true;
}

export type DailyUpdateSummary = {
  cacAdded: number | null;
  cacError: string | null;
  checks: UpdateCheckItem[];
};

// A rodada diária: notícias da CAC News entram sozinhas + verificação
// das fontes oficiais. Falha de rede numa parte não derruba a outra.
export async function runDailyUpdates(
  db: Db,
  fetchFn: FetchFn = defaultFetch,
): Promise<DailyUpdateSummary> {
  let cacAdded: number | null = null;
  let cacError: string | null = null;
  try {
    const r = await refreshCacNews(db);
    cacAdded = r.added;
  } catch (e) {
    cacError = String(e).slice(0, 200);
  }
  const checks = await checkAllSources(db, fetchFn);
  return { cacAdded, cacError, checks };
}

/** Agenda a rodada diária; devolve o timer (para testes poderem limpar). */
export function scheduleDailyUpdates(
  getDbFn: () => Db = getDb,
): ReturnType<typeof setInterval> {
  const run = async () => {
    try {
      const summary = await runDailyUpdates(getDbFn());
      const changed = summary.checks.filter((c) => c.status === "changed").length;
      const errors = summary.checks.filter((c) => c.status === "erro").length;
      console.log(
        `[atualizacoes-diarias] CAC News: ${summary.cacAdded === null ? `falhou (${summary.cacError ?? "?"})` : `${summary.cacAdded} novas`}; fontes: ${changed} mudaram, ${errors} com erro.`,
      );
    } catch (e) {
      console.log(`[atualizacoes-diarias] FALHOU: ${String(e).slice(0, 200)}`);
    }
  };
  // Verificação de subida (2 min depois, para não atrasar o healthcheck)
  // e depois a cada 24h.
  setTimeout(() => void run(), 120_000);
  return setInterval(() => void run(), DAILY_UPDATES_INTERVAL_MS);
}
