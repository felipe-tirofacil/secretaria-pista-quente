-- Gerenciador Tiro Fácil WhatsApp (guia "Clube de Tiro", 11/12/2026):
-- atendimento por setor no WhatsApp do clube, pela Cloud API oficial
-- da Meta. Token e segredos do webhook cifrados (AES-256-GCM).
CREATE TABLE IF NOT EXISTS whatsapp_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  numero TEXT NOT NULL DEFAULT '', phone_number_id TEXT NOT NULL DEFAULT '',
  waba_id TEXT NOT NULL DEFAULT '', token_enc TEXT NOT NULL DEFAULT '',
  verify_token_enc TEXT NOT NULL DEFAULT '', app_secret_enc TEXT NOT NULL DEFAULT '',
  connected_at INTEGER, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_configs_subscriber_email_unique ON whatsapp_configs (subscriber_email);
CREATE TABLE IF NOT EXISTS whatsapp_sectors (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL, ordem INTEGER NOT NULL DEFAULT 0,
  atendente TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  cliente_numero TEXT NOT NULL, cliente_nome TEXT NOT NULL DEFAULT '',
  sector_id INTEGER, menu_sent_at INTEGER, last_client_message_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_conversations_subscriber_cliente_unique ON whatsapp_conversations (subscriber_email, cliente_numero);
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
  direction TEXT NOT NULL, body TEXT NOT NULL DEFAULT '',
  wa_message_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_wa_id_unique ON whatsapp_messages (wa_message_id);
CREATE TABLE IF NOT EXISTS whatsapp_transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
  from_sector_id INTEGER, to_sector_id INTEGER NOT NULL,
  by_email TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
