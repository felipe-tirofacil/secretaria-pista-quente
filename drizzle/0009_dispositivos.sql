-- Migração 0009 — limite de dispositivos por assinante (pedido do
-- Felipe, 11/12/2026): 4 computadores e 2 celulares por assinante,
-- por DISPOSITIVO (fingerprint do aparelho), nunca por IP. Upgrade
-- pago de R$ 10,77/mês por dispositivo extra, via Asaas (venda direta).
-- As mesmas tabelas também são criadas por server/src/db.ts
-- (MIGRATION_SQL) para bancos que já existem no volume.
CREATE TABLE IF NOT EXISTS subscriber_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL DEFAULT '', device_hash TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'computador', nome TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '', revogado INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL, ultimo_acesso INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS subscriber_devices_subscriber_device_unique
  ON subscriber_devices (subscriber_id, device_hash);
CREATE TABLE IF NOT EXISTS device_upgrades (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT 'computador',
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_mensal_centavos INTEGER NOT NULL DEFAULT 1077,
  status TEXT NOT NULL DEFAULT 'pendente',
  asaas_payment_id TEXT NOT NULL DEFAULT '',
  asaas_checkout_url TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
ALTER TABLE sessions ADD COLUMN device_hash TEXT NOT NULL DEFAULT '';
