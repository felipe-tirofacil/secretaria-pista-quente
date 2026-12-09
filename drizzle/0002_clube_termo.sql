-- Secretaria Pista Quente — migracao 0002 (guia Clube de Tiro)
-- Termo de Curso de Fundamentos Praticos: nome do clube fixo por
-- assinante + termos de uso unico (token de 48 caracteres, 72h).
-- Nunca edite 0001; o servidor (server/src/db.ts) aplica o mesmo
-- conteudo automaticamente se as tabelas ainda nao existirem.
CREATE TABLE IF NOT EXISTS club_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  clube_nome TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS club_settings_subscriber_email_unique ON club_settings (subscriber_email);
CREATE TABLE IF NOT EXISTS course_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  token TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '',
  clube TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  dados TEXT NOT NULL DEFAULT '{}', nome TEXT NOT NULL DEFAULT '',
  cpf TEXT NOT NULL DEFAULT '', documento_path TEXT NOT NULL DEFAULT '',
  documento_nome TEXT NOT NULL DEFAULT '', documento_tipo TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL, submitted_at INTEGER,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS course_terms_token_unique ON course_terms (token);
