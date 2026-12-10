-- Conexao do Google Drive do despachante (uma por assinante).
-- O refresh token fica CIFRADO na coluna refresh_token_enc
-- (AES-256-GCM, chave do SESSION_SECRET — ver server/src/drive.ts);
-- nunca gravar token em texto puro.
CREATE TABLE IF NOT EXISTS dispatcher_drive_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscriber_email TEXT NOT NULL DEFAULT '',
  google_email TEXT NOT NULL DEFAULT '',
  refresh_token_enc TEXT NOT NULL DEFAULT '',
  root_folder_id TEXT NOT NULL DEFAULT '',
  connected_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS dispatcher_drive_subscriber_email_unique
  ON dispatcher_drive_connections (subscriber_email);
