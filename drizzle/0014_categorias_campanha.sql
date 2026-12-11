-- Categorias de armas da campanha mensal de competição (11/12/2026):
-- tipo + ação + categoria na inscrição (envios antigos ficam com a
-- coluna vazia = "Sem categoria") e tabela de ajustes de calibres por
-- assinante (o instrutor corrige a classificação quando o decreto muda).
ALTER TABLE campanha_inscricoes ADD COLUMN tipo_arma TEXT NOT NULL DEFAULT '';
ALTER TABLE campanha_inscricoes ADD COLUMN acao_arma TEXT NOT NULL DEFAULT '';
ALTER TABLE campanha_inscricoes ADD COLUMN categoria TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS campanha_calibres (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  calibre TEXT NOT NULL, contexto TEXT NOT NULL, classe TEXT NOT NULL,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS campanha_calibres_assinante_calibre_contexto_unique ON campanha_calibres (subscriber_email, calibre, contexto);
