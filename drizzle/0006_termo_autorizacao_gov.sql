-- Secretaria Pista Quente — migracao 0006 (guia Despachante)
-- Termo de autorizacao gov.br no mesmo fluxo do Termo de Curso do
-- clube: o despachante informa so o WhatsApp do cliente e nasce um
-- token unico (link de uso unico, valido por 72 horas); o cliente
-- abre no celular, preenche nome e CPF, assina com o dedo e envia;
-- o termo preenchido volta para o painel do despachante. Nome e
-- assinatura do(a) despachante ficam fixados/salvos uma vez so
-- (dispatcher_settings), sem assinar de novo a cada termo.
-- Nunca edite 0001-0005; o servidor (server/src/db.ts) aplica o mesmo
-- conteudo automaticamente se as tabelas ainda nao existirem.
CREATE TABLE IF NOT EXISTS dispatcher_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  despachante_nome TEXT NOT NULL DEFAULT '', assinatura_path TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS dispatcher_settings_subscriber_email_unique ON dispatcher_settings (subscriber_email);
CREATE TABLE IF NOT EXISTS gov_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  token TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '',
  despachante TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  dados TEXT NOT NULL DEFAULT '{}', nome TEXT NOT NULL DEFAULT '',
  cpf TEXT NOT NULL DEFAULT '', assinatura_path TEXT NOT NULL DEFAULT '',
  assinatura_tipo TEXT NOT NULL DEFAULT 'dedo',
  pdf_assinado_gov_path TEXT NOT NULL DEFAULT '', pdf_assinado_gov_em INTEGER,
  expires_at INTEGER NOT NULL, submitted_at INTEGER,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS gov_terms_token_unique ON gov_terms (token);
