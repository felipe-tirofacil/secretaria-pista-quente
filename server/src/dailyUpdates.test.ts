// Atualização diária das guias (11/12/2026) — testes sem rede e sem tocar
// no DATA_DIR: banco SQLite em memória, só com a tabela update_checks
// (os outros arquivos de teste usam DATA_DIR temporário e o
// process.env é global — um arquivo a mais muda a ordem e quebra o
// teste de backup do security.test.ts na suíte inteira).
// Regras: hash ignora script/estilo e espaços; primeira verificação grava
// referência; mudança marca "changed" sem publicar nada; erro de rede vira
// "erro" e não apaga o aviso de mudança; "Já revisei" limpa o aviso.
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { describe, expect, test } from "bun:test";

import * as schema from "./schema";
import {
  WATCH_SOURCES,
  acknowledgeUpdateCheck,
  checkSource,
  fingerprintOf,
  listUpdateChecks,
  normalizeHtml,
} from "./dailyUpdates";

const sqlite = new Database(":memory:");
sqlite.exec(`CREATE TABLE update_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL, url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
  detail TEXT NOT NULL DEFAULT '', fingerprint TEXT NOT NULL DEFAULT '',
  reviewed_fingerprint TEXT NOT NULL DEFAULT '',
  last_checked_at INTEGER, last_changed_at INTEGER, acknowledged_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`);
const db = drizzle(sqlite, { schema });

const SOURCE = WATCH_SOURCES[0];
const PAGE_A = `<html><head><script>var x = ${Date.now()};</script><style>.a{color:red}</style></head><body><h1>  Credenciados  </h1><p>Lista 2026</p></body></html>`;
const PAGE_A2 = `<html><head><script>var x = ${Date.now() + 99999};</script></head><body><h1>Credenciados</h1><p>Lista 2026</p></body></html>`;
const PAGE_B = `<html><body><h1>Credenciados</h1><p>Lista 2027 — atualizada</p></body></html>`;

describe("impressão digital da página", () => {
  test("script, estilo e espaços não mudam o hash; conteúdo sim", () => {
    expect(normalizeHtml(PAGE_A)).toBe(normalizeHtml(PAGE_A2));
    expect(fingerprintOf(PAGE_A)).toBe(fingerprintOf(PAGE_A2));
    expect(fingerprintOf(PAGE_A)).not.toBe(fingerprintOf(PAGE_B));
  });

  test("5 fontes vigiadas, todas na PF", () => {
    expect(WATCH_SOURCES).toHaveLength(5);
    expect(WATCH_SOURCES.every((s) => s.url.startsWith("https://www.gov.br/pf/"))).toBe(true);
  });
});

describe("checkSource", () => {
  test("primeira verificação grava referência e fica ok; sem mudança continua ok", async () => {
    const first = await checkSource(db, SOURCE, async () => PAGE_A);
    expect(first.status).toBe("ok");
    const again = await checkSource(db, SOURCE, async () => PAGE_A2);
    expect(again.status).toBe("ok");
    expect(again.detail).toMatch(/Sem mudança/);
  });

  test("mudança marca changed e não some sozinha; Já revisei limpa", async () => {
    const changed = await checkSource(db, SOURCE, async () => PAGE_B);
    expect(changed.status).toBe("changed");
    expect(changed.lastChangedAt).not.toBeNull();
    // Na verificação seguinte a fonte continua mudada — o aviso fica.
    const still = await checkSource(db, SOURCE, async () => PAGE_B);
    expect(still.status).toBe("changed");
    expect(await acknowledgeUpdateCheck(db, SOURCE.key)).toBe(true);
    const after = await checkSource(db, SOURCE, async () => PAGE_B);
    expect(after.status).toBe("ok");
  });

  test("erro de rede vira erro e não apaga aviso de mudança anterior", async () => {
    const other = WATCH_SOURCES[1];
    await checkSource(db, other, async () => PAGE_A);
    await checkSource(db, other, async () => PAGE_B);
    const err = await checkSource(db, other, async () => {
      throw new Error("rede caiu");
    });
    // A fonte já estava marcada como mudada: o aviso sobrevive ao erro.
    expect(err.status).toBe("changed");
    expect(await acknowledgeUpdateCheck(db, other.key)).toBe(true);
    const err2 = await checkSource(db, other, async () => {
      throw new Error("rede caiu");
    });
    expect(err2.status).toBe("erro");
    const list = await listUpdateChecks(db);
    expect(list.find((c) => c.key === other.key)?.status).toBe("erro");
  });

  test("acknowledge de fonte inexistente devolve false", async () => {
    expect(await acknowledgeUpdateCheck(db, "nao-existe")).toBe(false);
  });
});
