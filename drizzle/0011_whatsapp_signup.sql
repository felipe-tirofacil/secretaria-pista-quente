-- Embedded Signup da Meta (conexão em 1 clique, 11/12/2026):
-- validade do token da Cloud API, para avisar quando reconectar.
ALTER TABLE whatsapp_configs ADD COLUMN token_expires_at INTEGER;
