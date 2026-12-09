-- Assinaturas multiplas do Termo de Curso (guia "Clube de Tiro"):
-- ate 5 de instrutores (kind 'instrutor', com o nome do instrutor) e
-- 1 do clube (kind 'clube', com rotulo). A assinatura unica antiga
-- (club_settings.assinatura_instrutor_path) e migrada para ca na
-- primeira leitura (routes.ts: listarAssinaturasClube) e continua
-- sincronizada com o 1o instrutor. Aplicada tambem em server/src/db.ts
-- (MIGRATION_SQL), que e o que roda de verdade no deploy.
CREATE TABLE IF NOT EXISTS club_signatures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber_email TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'instrutor',
  nome TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
