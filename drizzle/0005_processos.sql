-- Guia "Processos" (pedido do Felipe, 10/12/2026; desenho corrigido
-- por ele em 10/12/2026 às 08:38): clientes do despachante para
-- acompanhar processos na PF. CPF e senha gov.br ficam CIFRADOS
-- (cpf_enc/senha_enc, AES-256-GCM, chave do SESSION_SECRET) — nunca em
-- texto puro no banco, em log ou em arquivo. A senha só é gravada com
-- o consentimento do cliente registrado (consentimento +
-- consentimento_em). O tempo de espera entre consultas (minutos) é
-- configurável por assinante: não há tempo oficial publicado pela
-- PF/gov.br; o valor inicial é 30 min (estimativa prudente).
CREATE TABLE IF NOT EXISTS processos_clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL DEFAULT '', cpf TEXT NOT NULL DEFAULT '',
  cpf_enc TEXT NOT NULL DEFAULT '', senha_enc TEXT NOT NULL DEFAULT '',
  consentimento TEXT NOT NULL DEFAULT '', consentimento_em INTEGER,
  tipo TEXT NOT NULL DEFAULT 'cac', numero_processo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '', observacao TEXT NOT NULL DEFAULT '',
  ultima_consulta_em INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS processos_config (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  espera_minutos INTEGER NOT NULL DEFAULT 30, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS processos_config_subscriber_email_unique ON processos_config (subscriber_email);
