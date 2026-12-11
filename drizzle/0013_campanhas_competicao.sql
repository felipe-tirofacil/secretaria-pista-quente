-- Campanha mensal de competição (guia Clube de Tiro > Competições,
-- 11/12/2026): campanha de 1 mês com 1 prova por semana (4 provas).
-- O atirador se inscreve pelo link com nome, CR, modelo da arma e
-- calibre — SEM CPF — e envia a foto do alvo (obrigatória) com a
-- pontuação. Um CR vale uma inscrição por prova da semana. A pontuação
-- só entra no ranking depois que o instrutor aprova no painel.
CREATE TABLE IF NOT EXISTS campanhas_competicao (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  token TEXT NOT NULL, nome TEXT NOT NULL, mes TEXT NOT NULL,
  clube TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS campanhas_competicao_token_unique ON campanhas_competicao (token);
CREATE TABLE IF NOT EXISTS campanha_semanas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, campanha_id INTEGER NOT NULL,
  numero INTEGER NOT NULL, nome TEXT NOT NULL,
  modalidade TEXT NOT NULL DEFAULT '', data TEXT NOT NULL,
  encerramento TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS campanha_inscricoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, campanha_id INTEGER NOT NULL,
  semana_id INTEGER NOT NULL, nome TEXT NOT NULL, cr TEXT NOT NULL,
  cr_norm TEXT NOT NULL, arma_modelo TEXT NOT NULL DEFAULT '',
  calibre TEXT NOT NULL DEFAULT '', pontos TEXT NOT NULL DEFAULT '',
  foto_path TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  created_at INTEGER NOT NULL, reviewed_at INTEGER);
CREATE INDEX IF NOT EXISTS campanha_inscricoes_semana_cr_idx ON campanha_inscricoes (semana_id, cr_norm);
