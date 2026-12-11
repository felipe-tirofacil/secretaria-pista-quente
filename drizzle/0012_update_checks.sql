-- Verificação diária das fontes oficiais (11/12/2026) — ver
-- server/src/schema.ts (updateChecks) e server/src/dailyUpdates.ts.
-- A tabela também é criada por CREATE TABLE IF NOT EXISTS em
-- server/src/db.ts (MIGRATION_SQL); este arquivo é o registro.
CREATE TABLE IF NOT EXISTS update_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL, url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
  detail TEXT NOT NULL DEFAULT '', fingerprint TEXT NOT NULL DEFAULT '',
  reviewed_fingerprint TEXT NOT NULL DEFAULT '',
  last_checked_at INTEGER, last_changed_at INTEGER, acknowledged_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
