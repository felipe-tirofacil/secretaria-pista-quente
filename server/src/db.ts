import { mkdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle, type BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import * as schema from "./schema";
import { gruposContasDuplicadas, normalizarEmailAtleta, normalizarWhatsappAtleta } from "./atletaIdentidade";

export type DB = BunSQLiteDatabase<typeof schema>;

let db: DB | null = null;
let sqlite: Database | null = null;

export function getDb(): DB {
  if (db) return db;
  const dataDir = process.env.DATA_DIR ?? "./data";
  mkdirSync(dataDir, { recursive: true });
  const path = `${dataDir.replace(/\/$/, "")}/app.db`;
  sqlite = new Database(path, { create: true });
  sqlite.exec("PRAGMA journal_mode = WAL;");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  db = drizzle(sqlite, { schema });
  migrate(sqlite);
  return db;
}

export function getSqlite(): Database {
  getDb();
  return sqlite!;
}

export function dataDir(): string {
  return (process.env.DATA_DIR ?? "./data").replace(/\/$/, "");
}

// Migracao consolidada (equivale as drizzle/0001-0009 do artefato +
// as tabelas novas). Arquivo SQL em drizzle/0001_secretaria.sql —
// este codigo aplica o mesmo conteudo se as tabelas ainda nao existirem,
// para o deploy nao depender de ferramenta de migracao.
const MIGRATION_SQL = `
CREATE TABLE IF NOT EXISTS circulars (
  id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL,
  size_bytes INTEGER NOT NULL, file_path TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aguardando_revisao', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cac_news (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '', category TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '', url TEXT NOT NULL UNIQUE,
  image_url TEXT NOT NULL DEFAULT '',
  published_at INTEGER NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscriber_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '', arquivo_path TEXT NOT NULL,
  arquivo_nome TEXT NOT NULL DEFAULT '',
  content_type TEXT NOT NULL DEFAULT 'application/pdf',
  validade TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS update_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL, url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
  detail TEXT NOT NULL DEFAULT '', fingerprint TEXT NOT NULL DEFAULT '',
  reviewed_fingerprint TEXT NOT NULL DEFAULT '',
  last_checked_at INTEGER, last_changed_at INTEGER, acknowledged_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tiro_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS instructor_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL DEFAULT '', slug TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '', instagram TEXT NOT NULL DEFAULT '',
  portaria TEXT NOT NULL DEFAULT '', cidade TEXT NOT NULL DEFAULT '',
  uf TEXT NOT NULL DEFAULT '', clubes TEXT NOT NULL DEFAULT '[]',
  armas TEXT NOT NULL DEFAULT '[]', foto_perfil_path TEXT NOT NULL DEFAULT '',
  foto_capa_path TEXT NOT NULL DEFAULT '', termo_aceito INTEGER NOT NULL DEFAULT 0,
  link_afiliado TEXT NOT NULL DEFAULT '', links_afiliados TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'em_preparacao',
  creation_status TEXT NOT NULL DEFAULT '', creation_note TEXT NOT NULL DEFAULT '',
  creation_task_id TEXT NOT NULL DEFAULT '', created_page_url TEXT NOT NULL DEFAULT '',
  cadastro_concluido_em INTEGER, notificacao_cadastro_enviada_em INTEGER,
  notificacao_cadastro_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dispatcher_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL DEFAULT '', slug TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '', instagram TEXT NOT NULL DEFAULT '',
  cidade TEXT NOT NULL DEFAULT '', uf TEXT NOT NULL DEFAULT '',
  servicos TEXT NOT NULL DEFAULT '', link_afiliado TEXT NOT NULL DEFAULT '',
  observacoes TEXT NOT NULL DEFAULT '',
  foto_perfil_path TEXT NOT NULL DEFAULT '', foto_capa_path TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'em_preparacao',
  creation_status TEXT NOT NULL DEFAULT '', creation_note TEXT NOT NULL DEFAULT '',
  created_page_url TEXT NOT NULL DEFAULT '',
  cadastro_concluido_em INTEGER, notificacao_cadastro_enviada_em INTEGER,
  notificacao_cadastro_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL,
  nome TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'aguardando_primeiro_acesso',
  senha_hash TEXT NOT NULL DEFAULT '', access_token TEXT NOT NULL DEFAULT '',
  access_token_expires_at INTEGER, plano TEXT NOT NULL DEFAULT '',
  kiwify_order_id TEXT NOT NULL DEFAULT '',
  kiwify_subscription_id TEXT NOT NULL DEFAULT '',
  last_event TEXT NOT NULL DEFAULT '', last_event_at INTEGER,
  news_interests TEXT NOT NULL DEFAULT '',
  news_custom_interests TEXT NOT NULL DEFAULT '[]',
  access_until INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_email_unique ON subscribers (email);
CREATE TABLE IF NOT EXISTS schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL DEFAULT '',
  cpf TEXT NOT NULL DEFAULT '', telefone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', cep TEXT NOT NULL DEFAULT '',
  endereco TEXT NOT NULL DEFAULT '', numero TEXT NOT NULL DEFAULT '',
  complemento TEXT NOT NULL DEFAULT '', bairro TEXT NOT NULL DEFAULT '',
  cidade TEXT NOT NULL DEFAULT '', uf TEXT NOT NULL DEFAULT '',
  data_laudo TEXT NOT NULL DEFAULT '', horario TEXT NOT NULL DEFAULT '',
  local TEXT NOT NULL DEFAULT '', finalidade TEXT NOT NULL DEFAULT '',
  arma TEXT NOT NULL DEFAULT '', despachante TEXT NOT NULL DEFAULT '',
  laudo_psicologico TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'parado_para_validacao',
  agent_task_id TEXT NOT NULL DEFAULT '', agent_status TEXT NOT NULL DEFAULT '',
  agent_note TEXT NOT NULL DEFAULT '', warnings TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL,
  subscriber_id INTEGER NOT NULL, email TEXT NOT NULL,
  device_hash TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_unique ON sessions (token_hash);
CREATE TABLE IF NOT EXISTS subscriber_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL DEFAULT '', device_hash TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'computador', nome TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '', revogado INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL, ultimo_acesso INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS subscriber_devices_subscriber_device_unique ON subscriber_devices (subscriber_id, device_hash);
CREATE TABLE IF NOT EXISTS device_upgrades (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT 'computador',
  quantidade INTEGER NOT NULL DEFAULT 1,
  preco_mensal_centavos INTEGER NOT NULL DEFAULT 1077,
  status TEXT NOT NULL DEFAULT 'pendente',
  asaas_payment_id TEXT NOT NULL DEFAULT '',
  asaas_checkout_url TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS simulado_purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL,
  nome TEXT NOT NULL DEFAULT '', product_key TEXT NOT NULL,
  product_name TEXT NOT NULL DEFAULT '', order_id TEXT NOT NULL,
  order_ref TEXT NOT NULL DEFAULT '', code_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aprovada',
  code_sent_at INTEGER, first_access_at INTEGER, last_access_at INTEGER,
  access_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS simulado_purchases_order_unique ON simulado_purchases (order_id);
CREATE TABLE IF NOT EXISTS webhook_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL, email TEXT NOT NULL DEFAULT '',
  received_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS webhook_events_unique ON webhook_events (order_id, event_type);
CREATE TABLE IF NOT EXISTS manual_activations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS club_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  clube_nome TEXT NOT NULL DEFAULT '', clube_logo_path TEXT NOT NULL DEFAULT '',
  clube_cnpj TEXT NOT NULL DEFAULT '', clube_cr TEXT NOT NULL DEFAULT '',
  assinatura_instrutor_path TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS club_settings_subscriber_email_unique ON club_settings (subscriber_email);
CREATE TABLE IF NOT EXISTS club_signatures (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'instrutor', nome TEXT NOT NULL DEFAULT '',
  path TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS course_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  token TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '',
  clube TEXT NOT NULL DEFAULT '', clube_cnpj TEXT NOT NULL DEFAULT '',
  clube_cr TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  dados TEXT NOT NULL DEFAULT '{}', nome TEXT NOT NULL DEFAULT '',
  cpf TEXT NOT NULL DEFAULT '', documento_path TEXT NOT NULL DEFAULT '',
  documento_nome TEXT NOT NULL DEFAULT '', documento_tipo TEXT NOT NULL DEFAULT '',
  documento_verso_path TEXT NOT NULL DEFAULT '',
  documento_verso_nome TEXT NOT NULL DEFAULT '', documento_verso_tipo TEXT NOT NULL DEFAULT '',
  assinatura_path TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL, submitted_at INTEGER,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS course_terms_token_unique ON course_terms (token);
CREATE TABLE IF NOT EXISTS login_attempts (
  key TEXT PRIMARY KEY, failed_count INTEGER NOT NULL DEFAULT 0,
  lock_count INTEGER NOT NULL DEFAULT 0, locked_until INTEGER,
  last_failed_at INTEGER);
CREATE TABLE IF NOT EXISTS two_factor_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_id INTEGER NOT NULL,
  email TEXT NOT NULL, purpose TEXT NOT NULL DEFAULT 'login',
  code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dispatcher_drive_connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  google_email TEXT NOT NULL DEFAULT '', refresh_token_enc TEXT NOT NULL DEFAULT '',
  root_folder_id TEXT NOT NULL DEFAULT '', connected_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS dispatcher_drive_subscriber_email_unique ON dispatcher_drive_connections (subscriber_email);
CREATE TABLE IF NOT EXISTS dispatcher_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  despachante_nome TEXT NOT NULL DEFAULT '', assinatura_path TEXT NOT NULL DEFAULT '',
  logo_path TEXT NOT NULL DEFAULT '', ident_tipo TEXT NOT NULL DEFAULT 'cpf',
  ident_numero TEXT NOT NULL DEFAULT '', clube_cr TEXT NOT NULL DEFAULT '',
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
  documento_path TEXT NOT NULL DEFAULT '', documento_nome TEXT NOT NULL DEFAULT '',
  documento_tipo TEXT NOT NULL DEFAULT '',
  pdf_assinado_icp_path TEXT NOT NULL DEFAULT '', pdf_assinado_icp_nome TEXT NOT NULL DEFAULT '',
  pdf_assinado_icp_em INTEGER,
  expires_at INTEGER NOT NULL, submitted_at INTEGER,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS gov_terms_token_unique ON gov_terms (token);
CREATE TABLE IF NOT EXISTS residencia_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  token TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '',
  despachante TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente',
  dados TEXT NOT NULL DEFAULT '{}',
  declarante_nome TEXT NOT NULL DEFAULT '', declarante_cpf TEXT NOT NULL DEFAULT '',
  declarante_rg TEXT NOT NULL DEFAULT '', declarante_condicao TEXT NOT NULL DEFAULT 'proprietario',
  declarado_nome TEXT NOT NULL DEFAULT '', declarado_cpf TEXT NOT NULL DEFAULT '',
  declarado_rg TEXT NOT NULL DEFAULT '',
  endereco_logradouro TEXT NOT NULL DEFAULT '', endereco_numero TEXT NOT NULL DEFAULT '',
  endereco_complemento TEXT NOT NULL DEFAULT '', endereco_bairro TEXT NOT NULL DEFAULT '',
  endereco_cidade TEXT NOT NULL DEFAULT '', endereco_uf TEXT NOT NULL DEFAULT '',
  endereco_cep TEXT NOT NULL DEFAULT '',
  vinculo TEXT NOT NULL DEFAULT '', reside_desde TEXT NOT NULL DEFAULT '',
  assinatura_declarante_path TEXT NOT NULL DEFAULT '',
  assinatura_declarado_path TEXT NOT NULL DEFAULT '',
  assinatura_tipo TEXT NOT NULL DEFAULT 'dedo',
  pdf_assinado_gov_path TEXT NOT NULL DEFAULT '', pdf_assinado_gov_em INTEGER,
  documento_path TEXT NOT NULL DEFAULT '', documento_nome TEXT NOT NULL DEFAULT '',
  documento_tipo TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL, submitted_at INTEGER,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS residencia_terms_token_unique ON residencia_terms (token);
CREATE TABLE IF NOT EXISTS processos_clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  nome TEXT NOT NULL DEFAULT '', cpf TEXT NOT NULL DEFAULT '',
  cpf_enc TEXT NOT NULL DEFAULT '', senha_enc TEXT NOT NULL DEFAULT '',
  consentimento TEXT NOT NULL DEFAULT '', consentimento_em INTEGER,
  tipo TEXT NOT NULL DEFAULT 'cac', numero_processo TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '', observacao TEXT NOT NULL DEFAULT '',
  ultima_consulta_em INTEGER, tem_verificacao_duas_etapas INTEGER NOT NULL DEFAULT 0,
  verificacao_detectada_em INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS processos_config (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  espera_minutos INTEGER NOT NULL DEFAULT 30, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS processos_config_subscriber_email_unique ON processos_config (subscriber_email);
CREATE TABLE IF NOT EXISTS whatsapp_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL DEFAULT '',
  numero TEXT NOT NULL DEFAULT '', phone_number_id TEXT NOT NULL DEFAULT '',
  waba_id TEXT NOT NULL DEFAULT '', token_enc TEXT NOT NULL DEFAULT '',
  verify_token_enc TEXT NOT NULL DEFAULT '', app_secret_enc TEXT NOT NULL DEFAULT '',
  token_expires_at INTEGER,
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
  calibre TEXT NOT NULL DEFAULT '', tipo_arma TEXT NOT NULL DEFAULT '',
  acao_arma TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL DEFAULT '',
  pontos TEXT NOT NULL DEFAULT '',
  foto_path TEXT NOT NULL DEFAULT '', resultado_token TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pendente',
  created_at INTEGER NOT NULL, reviewed_at INTEGER);
CREATE INDEX IF NOT EXISTS campanha_inscricoes_semana_cr_idx ON campanha_inscricoes (semana_id, cr_norm);
-- O indice de resultado_token NAO fica aqui: em bancos antigos a tabela
-- ainda nao tem essa coluna (ela so e criada pelo ALTER guardado em
-- migrate(), abaixo) e o CREATE INDEX quebraria a subida do servidor
-- com "no such column: resultado_token" — foi isso que derrubou a
-- Secretaria no deploy de 11/12/2026 (6d10620b). O indice e criado
-- depois do ALTER, em migrate().
CREATE TABLE IF NOT EXISTS campanha_calibres (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  calibre TEXT NOT NULL, contexto TEXT NOT NULL, classe TEXT NOT NULL,
  created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS campanha_calibres_assinante_calibre_contexto_unique ON campanha_calibres (subscriber_email, calibre, contexto);

CREATE TABLE IF NOT EXISTS prova_cha_fraldas_lancamentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  nome TEXT NOT NULL, categoria TEXT NOT NULL DEFAULT '',
  tempo_ms INTEGER NOT NULL, pontuacao REAL NOT NULL,
  penalidade REAL NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS prova_cha_fraldas_assinante_idx ON prova_cha_fraldas_lancamentos (subscriber_email);

CREATE TABLE IF NOT EXISTS athletes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '',
  senha_hash TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athletes_email_unique ON athletes (email);
CREATE TABLE IF NOT EXISTS athlete_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL UNIQUE,
  athlete_id INTEGER NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
  device_id TEXT NOT NULL DEFAULT '', security_locked INTEGER NOT NULL DEFAULT 0,
  last_seen_at INTEGER, background_at INTEGER, unlocked_until INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_sessions_token_unique ON athlete_sessions (token_hash);
CREATE INDEX IF NOT EXISTS athlete_sessions_athlete_idx ON athlete_sessions (athlete_id);
CREATE TABLE IF NOT EXISTS athlete_security_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  device_id TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL DEFAULT '', passkeys_json TEXT NOT NULL DEFAULT '[]',
  pin_attempts INTEGER NOT NULL DEFAULT 0, pin_blocked_until INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_security_device_unique ON athlete_security_devices (athlete_id, device_id);
CREATE INDEX IF NOT EXISTS athlete_security_athlete_idx ON athlete_security_devices (athlete_id);
CREATE TABLE IF NOT EXISTS athlete_club_memberships (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  subscriber_email TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_club_membership_unique ON athlete_club_memberships (athlete_id, subscriber_email);
CREATE INDEX IF NOT EXISTS athlete_club_subscriber_idx ON athlete_club_memberships (subscriber_email);
CREATE TABLE IF NOT EXISTS athlete_profile_change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  subscriber_email TEXT NOT NULL, antes_json TEXT NOT NULL DEFAULT '{}',
  depois_json TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'pendente',
  decided_by TEXT NOT NULL DEFAULT '', decided_at INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS athlete_profile_change_athlete_idx ON athlete_profile_change_requests (athlete_id);
CREATE INDEX IF NOT EXISTS athlete_profile_change_club_idx ON athlete_profile_change_requests (subscriber_email, status);
CREATE TABLE IF NOT EXISTS athlete_weapons (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  categoria TEXT NOT NULL, especificacao TEXT NOT NULL DEFAULT '', calibre TEXT NOT NULL DEFAULT '',
  tipo_arma TEXT NOT NULL DEFAULT '', marca TEXT NOT NULL DEFAULT '', modelo TEXT NOT NULL DEFAULT '',
  numero_serie TEXT NOT NULL DEFAULT '', numero_sigma_sinarm TEXT NOT NULL DEFAULT '',
  numero_registro TEXT NOT NULL DEFAULT '', sistema_registro TEXT NOT NULL DEFAULT '',
  amparo_legal TEXT NOT NULL DEFAULT '', data_expedicao_craf TEXT NOT NULL DEFAULT '',
  validade_craf TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS athlete_weapons_athlete_idx ON athlete_weapons (athlete_id);
CREATE TABLE IF NOT EXISTS athlete_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL, weapon_id INTEGER,
  tipo TEXT NOT NULL, titulo TEXT NOT NULL DEFAULT '', arquivo_path TEXT NOT NULL,
  arquivo_nome TEXT NOT NULL DEFAULT '', content_type TEXT NOT NULL DEFAULT 'application/pdf',
  validade TEXT NOT NULL DEFAULT '', dados_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS athlete_documents_athlete_idx ON athlete_documents (athlete_id);
CREATE INDEX IF NOT EXISTS athlete_documents_weapon_idx ON athlete_documents (weapon_id);
CREATE TABLE IF NOT EXISTS club_competitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL, nome TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '', hora TEXT NOT NULL DEFAULT '', local TEXT NOT NULL DEFAULT '',
  descricao TEXT NOT NULL DEFAULT '', categorias TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'rascunho', escopo TEXT NOT NULL DEFAULT 'clube',
  grupo_interclube TEXT NOT NULL DEFAULT '', regras_video_url TEXT NOT NULL DEFAULT '', regras_video_path TEXT NOT NULL DEFAULT '', regras_video_nome TEXT NOT NULL DEFAULT '', regras_video_tipo TEXT NOT NULL DEFAULT '', iat_responsavel_nome TEXT NOT NULL DEFAULT '', iat_responsavel_portaria TEXT NOT NULL DEFAULT '', valor_centavos INTEGER NOT NULL DEFAULT 0,
  vagas INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS club_competitions_subscriber_idx ON club_competitions (subscriber_email);
CREATE INDEX IF NOT EXISTS club_competitions_interclube_idx ON club_competitions (grupo_interclube);
CREATE TABLE IF NOT EXISTS club_competition_registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, competition_id INTEGER NOT NULL,
  subscriber_email TEXT NOT NULL, athlete_id INTEGER, nome TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL,
  origem_arma TEXT NOT NULL DEFAULT 'clube', weapon_id INTEGER,
  arma_especificacao TEXT NOT NULL DEFAULT '', arma_modelo TEXT NOT NULL DEFAULT '', arma_calibre TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'inscrito',
  checkin_at INTEGER, tempo_ms INTEGER, pontuacao REAL, penalidade REAL NOT NULL DEFAULT 0,
  resultado_at INTEGER, foto_alvo_path TEXT NOT NULL DEFAULT '', foto_alvo_nome TEXT NOT NULL DEFAULT '', foto_alvo_tipo TEXT NOT NULL DEFAULT '', resultado_finalizado_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS club_registrations_competition_idx ON club_competition_registrations (competition_id);
CREATE INDEX IF NOT EXISTS club_registrations_athlete_idx ON club_competition_registrations (athlete_id);
CREATE INDEX IF NOT EXISTS club_registrations_subscriber_idx ON club_competition_registrations (subscriber_email);
CREATE TABLE IF NOT EXISTS club_competition_financial_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, subscriber_email TEXT NOT NULL,
  competition_id INTEGER NOT NULL, registration_id INTEGER NOT NULL UNIQUE,
  athlete_id INTEGER, nome TEXT NOT NULL DEFAULT '', categoria TEXT NOT NULL DEFAULT '',
  valor_centavos INTEGER NOT NULL, parte_clube_centavos INTEGER NOT NULL,
  parte_tiro_facil_centavos INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pendente',
  competencia TEXT NOT NULL DEFAULT '', settled_at INTEGER, cancelled_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS club_comp_financial_registration_unique ON club_competition_financial_entries (registration_id);
CREATE INDEX IF NOT EXISTS club_comp_financial_club_idx ON club_competition_financial_entries (subscriber_email, status);
CREATE INDEX IF NOT EXISTS club_comp_financial_competition_idx ON club_competition_financial_entries (competition_id);
CREATE TABLE IF NOT EXISTS athlete_club_credits (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  subscriber_email TEXT NOT NULL, registration_id INTEGER,
  tipo TEXT NOT NULL DEFAULT 'credito', valor_centavos INTEGER NOT NULL,
  descricao TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS athlete_club_credits_idx ON athlete_club_credits (athlete_id, subscriber_email);
CREATE TABLE IF NOT EXISTS athlete_training_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  modelo_id TEXT NOT NULL, data TEXT NOT NULL, pontuacao REAL NOT NULL,
  pontuacao_maxima REAL NOT NULL, observacao TEXT NOT NULL DEFAULT '',
  foto_path TEXT NOT NULL DEFAULT '', foto_nome TEXT NOT NULL DEFAULT '',
  foto_tipo TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS athlete_training_athlete_idx ON athlete_training_records (athlete_id, modelo_id, data);
CREATE TABLE IF NOT EXISTS athlete_storage_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL UNIQUE,
  plano TEXT NOT NULL DEFAULT 'mensal', status TEXT NOT NULL DEFAULT 'pendente',
  asaas_customer_id TEXT NOT NULL DEFAULT '', asaas_subscription_id TEXT NOT NULL DEFAULT '',
  pago_ate INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_storage_athlete_unique ON athlete_storage_subscriptions (athlete_id);
CREATE TABLE IF NOT EXISTS athlete_push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
  endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '', device_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_push_endpoint_unique ON athlete_push_subscriptions (endpoint);
CREATE INDEX IF NOT EXISTS athlete_push_athlete_idx ON athlete_push_subscriptions (athlete_id);
CREATE TABLE IF NOT EXISTS athlete_push_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, dedupe_key TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS athlete_push_event_unique ON athlete_push_events (dedupe_key);
CREATE TABLE IF NOT EXISTS athlete_push_config (
  key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS joice_pacientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL,
  cpf TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', endereco TEXT NOT NULL DEFAULT '',
  nascimento TEXT NOT NULL DEFAULT '', queixa TEXT NOT NULL DEFAULT '',
  observacoes TEXT NOT NULL DEFAULT '', contrato INTEGER NOT NULL DEFAULT 0,
  assinatura TEXT NOT NULL DEFAULT '', rubrica TEXT NOT NULL DEFAULT '',
  assinado_em INTEGER, valor TEXT NOT NULL DEFAULT '',
  vencimento TEXT NOT NULL DEFAULT '', pago INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS joice_agenda (
  id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER,
  nome TEXT NOT NULL, whatsapp TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL, hora TEXT NOT NULL,
  duracao INTEGER NOT NULL DEFAULT 60, tipo TEXT NOT NULL DEFAULT 'Sessão',
  status TEXT NOT NULL DEFAULT 'agendado', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS joice_evolucao (
  id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
  data TEXT NOT NULL, dor INTEGER, observacoes TEXT NOT NULL DEFAULT '',
  conduta TEXT NOT NULL DEFAULT '', proximos TEXT NOT NULL DEFAULT '',
  fotos TEXT NOT NULL DEFAULT '[]', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS joice_compartilhamentos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, paciente_id INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE, expira_em INTEGER, revogado INTEGER NOT NULL DEFAULT 0,
  criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS joice_bloqueios (
  id INTEGER PRIMARY KEY AUTOINCREMENT, inicio TEXT NOT NULL, fim TEXT NOT NULL,
  motivo TEXT NOT NULL DEFAULT '', criado_em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS joice_config (
  chave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS joice_sessoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, token_hash TEXT NOT NULL,
  expira_em INTEGER NOT NULL, criado_em INTEGER NOT NULL);
`;

function migrate(sqliteDb: Database) {
  sqliteDb.exec(MIGRATION_SQL);
  const termoCols = sqliteDb.query("PRAGMA table_info(course_terms)").all() as { name: string }[];
  for (const col of ["documento_verso_path", "documento_verso_nome", "documento_verso_tipo"])
    if (termoCols.length > 0 && !termoCols.some((c) => c.name === col))
      sqliteDb.exec(`ALTER TABLE course_terms ADD COLUMN ${col} TEXT NOT NULL DEFAULT ''`);
  const clubAtletaCols = sqliteDb.query("PRAGMA table_info(club_settings)").all() as { name: string }[];
  if (clubAtletaCols.length > 0 && !clubAtletaCols.some((c) => c.name === "atleta_invite_token"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN atleta_invite_token TEXT NOT NULL DEFAULT ''");
  const pushCols = sqliteDb.query("PRAGMA table_info(athlete_push_subscriptions)").all() as { name: string }[];
  if (pushCols.length > 0 && !pushCols.some((c) => c.name === "device_id"))
    sqliteDb.exec("ALTER TABLE athlete_push_subscriptions ADD COLUMN device_id TEXT NOT NULL DEFAULT ''");
  const atletaDocCols = sqliteDb.query("PRAGMA table_info(athlete_documents)").all() as { name: string }[];
  if (atletaDocCols.length > 0 && !atletaDocCols.some((c) => c.name === "dados_json"))
    sqliteDb.exec("ALTER TABLE athlete_documents ADD COLUMN dados_json TEXT NOT NULL DEFAULT '{}'");
  if (atletaDocCols.length > 0 && !atletaDocCols.some((c) => c.name === "protocolado_at"))
    sqliteDb.exec("ALTER TABLE athlete_documents ADD COLUMN protocolado_at INTEGER");
  const atletaArmaCols = sqliteDb.query("PRAGMA table_info(athlete_weapons)").all() as { name: string }[];
  if (atletaArmaCols.length > 0 && !atletaArmaCols.some((c) => c.name === "craf_protocolado_at"))
    sqliteDb.exec("ALTER TABLE athlete_weapons ADD COLUMN craf_protocolado_at INTEGER");
  // Registro de acesso ao simulado em bancos antigos (16/12/2026):
  const simCols = sqliteDb
    .query("PRAGMA table_info(simulado_purchases)")
    .all() as { name: string }[];
  const simNames = new Set(simCols.map((c) => c.name));
  if (simNames.size > 0) {
    if (!simNames.has("code_sent_at"))
      sqliteDb.exec("ALTER TABLE simulado_purchases ADD COLUMN code_sent_at INTEGER;");
    if (!simNames.has("first_access_at"))
      sqliteDb.exec("ALTER TABLE simulado_purchases ADD COLUMN first_access_at INTEGER;");
    if (!simNames.has("last_access_at"))
      sqliteDb.exec("ALTER TABLE simulado_purchases ADD COLUMN last_access_at INTEGER;");
    if (!simNames.has("access_count"))
      sqliteDb.exec("ALTER TABLE simulado_purchases ADD COLUMN access_count INTEGER NOT NULL DEFAULT 0;");
  }
  // Colunas novas em bancos antigos (se o app.db do artefato for copiado):
  const cols = sqliteDb
    .query("PRAGMA table_info(subscribers)")
    .all() as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has("access_token_expires_at"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN access_token_expires_at INTEGER;");
  if (!names.has("access_until"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN access_until INTEGER;");
  if (!names.has("two_factor_enabled"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0;");
  if (!names.has("security_card_dismissed"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN security_card_dismissed INTEGER NOT NULL DEFAULT 0;");
  const pageCols = sqliteDb
    .query("PRAGMA table_info(instructor_pages)")
    .all() as { name: string }[];
  const pageNames = new Set(pageCols.map((c) => c.name));
  if (!pageNames.has("subscriber_email"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN subscriber_email TEXT NOT NULL DEFAULT '';");
  if (!pageNames.has("foto_perfil_path"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN foto_perfil_path TEXT NOT NULL DEFAULT '';");
  if (!pageNames.has("foto_capa_path"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN foto_capa_path TEXT NOT NULL DEFAULT '';");
  if (!pageNames.has("cadastro_concluido_em"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN cadastro_concluido_em INTEGER;");
  if (!pageNames.has("notificacao_cadastro_enviada_em"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN notificacao_cadastro_enviada_em INTEGER;");
  if (!pageNames.has("notificacao_cadastro_hash"))
    sqliteDb.exec("ALTER TABLE instructor_pages ADD COLUMN notificacao_cadastro_hash TEXT NOT NULL DEFAULT '';");
  const termCols = sqliteDb
    .query("PRAGMA table_info(course_terms)")
    .all() as { name: string }[];
  const termNames = new Set(termCols.map((c) => c.name));
  if (!termNames.has("assinatura_path"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN assinatura_path TEXT NOT NULL DEFAULT '';");
  if (!termNames.has("pdf_assinado_icp_path"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN pdf_assinado_icp_path TEXT NOT NULL DEFAULT '';");
  if (!termNames.has("pdf_assinado_icp_nome"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN pdf_assinado_icp_nome TEXT NOT NULL DEFAULT '';");
  if (!termNames.has("pdf_assinado_icp_em"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN pdf_assinado_icp_em INTEGER;");
  if (!termNames.has("clube_cnpj"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN clube_cnpj TEXT NOT NULL DEFAULT '';");
  if (!termNames.has("clube_cr"))
    sqliteDb.exec("ALTER TABLE course_terms ADD COLUMN clube_cr TEXT NOT NULL DEFAULT '';");
  // Colunas novas de club_settings em bancos antigos (volume /data):
  const clubCols = sqliteDb
    .query("PRAGMA table_info(club_settings)")
    .all() as { name: string }[];
  const clubNames = new Set(clubCols.map((c) => c.name));
  if (!clubNames.has("clube_logo_path"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN clube_logo_path TEXT NOT NULL DEFAULT '';");
  if (!clubNames.has("clube_cnpj"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN clube_cnpj TEXT NOT NULL DEFAULT '';");
  if (!clubNames.has("clube_cr"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN clube_cr TEXT NOT NULL DEFAULT '';");
  if (!clubNames.has("assinatura_instrutor_path"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN assinatura_instrutor_path TEXT NOT NULL DEFAULT '';");
  // Colunas novas da guia Processos em bancos antigos: CPF e senha
  // cifrados + consentimento (a primeira versao da guia so tinha cpf
  // em texto puro e nenhuma senha).
  const procCols = sqliteDb
    .query("PRAGMA table_info(processos_clientes)")
    .all() as { name: string }[];
  const procNames = new Set(procCols.map((c) => c.name));
  if (procNames.size > 0) {
    if (!procNames.has("cpf_enc"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN cpf_enc TEXT NOT NULL DEFAULT '';");
    if (!procNames.has("senha_enc"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN senha_enc TEXT NOT NULL DEFAULT '';");
    if (!procNames.has("consentimento"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN consentimento TEXT NOT NULL DEFAULT '';");
    if (!procNames.has("consentimento_em"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN consentimento_em INTEGER;");
    if (!procNames.has("whatsapp"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN whatsapp TEXT NOT NULL DEFAULT '';");
    if (!procNames.has("tem_verificacao_duas_etapas"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN tem_verificacao_duas_etapas INTEGER NOT NULL DEFAULT 0;");
    if (!procNames.has("verificacao_detectada_em"))
      sqliteDb.exec("ALTER TABLE processos_clientes ADD COLUMN verificacao_detectada_em INTEGER;");
  }
  // Interesses de notícias do assinante em bancos antigos (13/12/2026):
  const subCols = sqliteDb
    .query("PRAGMA table_info(subscribers)")
    .all() as { name: string }[];
  if (subCols.length > 0 && !subCols.some((c) => c.name === "news_interests"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN news_interests TEXT NOT NULL DEFAULT '';");
  if (subCols.length > 0 && !subCols.some((c) => c.name === "news_custom_interests"))
    sqliteDb.exec("ALTER TABLE subscribers ADD COLUMN news_custom_interests TEXT NOT NULL DEFAULT '[]';");
  // Foto da notícia da CAC News em bancos antigos (13/12/2026):
  const newsCols = sqliteDb
    .query("PRAGMA table_info(cac_news)")
    .all() as { name: string }[];
  const newsNames = new Set(newsCols.map((c) => c.name));
  if (newsNames.size > 0 && !newsNames.has("image_url"))
    sqliteDb.exec("ALTER TABLE cac_news ADD COLUMN image_url TEXT NOT NULL DEFAULT '';");
  // Colunas novas do Termo de autorização gov.br em bancos antigos:
  // opção de assinar pelo gov.br (baixar o PDF, assinar no Assinador
  // oficial e devolver o PDF assinado).
  const govCols = sqliteDb
    .query("PRAGMA table_info(gov_terms)")
    .all() as { name: string }[];
  const govNames = new Set(govCols.map((c) => c.name));
  if (govNames.size > 0) {
    if (!govNames.has("assinatura_tipo"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN assinatura_tipo TEXT NOT NULL DEFAULT 'dedo';");
    if (!govNames.has("pdf_assinado_gov_path"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN pdf_assinado_gov_path TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("pdf_assinado_gov_em"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN pdf_assinado_gov_em INTEGER;");
    if (!govNames.has("documento_path"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN documento_path TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("documento_nome"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN documento_nome TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("documento_tipo"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN documento_tipo TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("pdf_assinado_icp_path"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_path TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("pdf_assinado_icp_nome"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_nome TEXT NOT NULL DEFAULT '';");
    if (!govNames.has("pdf_assinado_icp_em"))
      sqliteDb.exec("ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_em INTEGER;");
  }
  // Colunas novas de dispatcher_settings em bancos antigos: logo e
  // identificação de quem assina (CPF/CNPJ + CR do clube de tiro).
  const dispCols = sqliteDb
    .query("PRAGMA table_info(dispatcher_settings)")
    .all() as { name: string }[];
  const dispNames = new Set(dispCols.map((c) => c.name));
  if (dispNames.size > 0) {
    if (!dispNames.has("logo_path"))
      sqliteDb.exec("ALTER TABLE dispatcher_settings ADD COLUMN logo_path TEXT NOT NULL DEFAULT '';");
    if (!dispNames.has("ident_tipo"))
      sqliteDb.exec("ALTER TABLE dispatcher_settings ADD COLUMN ident_tipo TEXT NOT NULL DEFAULT 'cpf';");
    if (!dispNames.has("ident_numero"))
      sqliteDb.exec("ALTER TABLE dispatcher_settings ADD COLUMN ident_numero TEXT NOT NULL DEFAULT '';");
    if (!dispNames.has("clube_cr"))
      sqliteDb.exec("ALTER TABLE dispatcher_settings ADD COLUMN clube_cr TEXT NOT NULL DEFAULT '';");
  }
  // Limite de dispositivos (11/12/2026) em bancos antigos: a sessao
  // passa a guardar o hash do aparelho que a criou.
  const sessCols = sqliteDb
    .query("PRAGMA table_info(sessions)")
    .all() as { name: string }[];
  const sessNames = new Set(sessCols.map((c) => c.name));
  if (sessNames.size > 0 && !sessNames.has("device_hash"))
    sqliteDb.exec("ALTER TABLE sessions ADD COLUMN device_hash TEXT NOT NULL DEFAULT '';");
  // Embedded Signup da Meta (11/12/2026): validade do token da
  // Cloud API em bancos antigos.
  const waCols = sqliteDb
    .query("PRAGMA table_info(whatsapp_configs)")
    .all() as { name: string }[];
  const waNames = new Set(waCols.map((c) => c.name));
  if (waNames.size > 0 && !waNames.has("token_expires_at"))
    sqliteDb.exec("ALTER TABLE whatsapp_configs ADD COLUMN token_expires_at INTEGER;");
  // Categorias de armas da campanha (11/12/2026) em bancos antigos:
  // tipo + ação + categoria na inscrição (envios antigos ficam com a
  // coluna vazia = "Sem categoria").
  const campInscCols = sqliteDb
    .query("PRAGMA table_info(campanha_inscricoes)")
    .all() as { name: string }[];
  const campInscNames = new Set(campInscCols.map((c) => c.name));
  if (campInscNames.size > 0) {
    if (!campInscNames.has("tipo_arma"))
      sqliteDb.exec("ALTER TABLE campanha_inscricoes ADD COLUMN tipo_arma TEXT NOT NULL DEFAULT '';");
    if (!campInscNames.has("acao_arma"))
      sqliteDb.exec("ALTER TABLE campanha_inscricoes ADD COLUMN acao_arma TEXT NOT NULL DEFAULT '';");
    if (!campInscNames.has("categoria"))
      sqliteDb.exec("ALTER TABLE campanha_inscricoes ADD COLUMN categoria TEXT NOT NULL DEFAULT '';");
    // Fluxo em dois passos (11/12/2026): link pessoal do resultado.
    if (!campInscNames.has("resultado_token"))
      sqliteDb.exec("ALTER TABLE campanha_inscricoes ADD COLUMN resultado_token TEXT NOT NULL DEFAULT '';");
    sqliteDb.exec("CREATE INDEX IF NOT EXISTS campanha_inscricoes_resultado_token_idx ON campanha_inscricoes (resultado_token);");
  }
  // Categorias da Prova Chá de Fraldas (27/12/2026): bancos criados
  // ontem não têm a coluna; lançamentos antigos ficam com '' =
  // Felipe confirmou em 27/12/2026: os inscritos atuais foram de
  // pistola; preservados e migrados para Pistola, sem apagar.
  const chaCols = sqliteDb.query("PRAGMA table_info(prova_cha_fraldas_lancamentos)").all() as { name: string }[];
  if (chaCols.length > 0 && !chaCols.some((c) => c.name === "categoria"))
    sqliteDb.exec("ALTER TABLE prova_cha_fraldas_lancamentos ADD COLUMN categoria TEXT NOT NULL DEFAULT '';");
  if (chaCols.length > 0)
    sqliteDb.exec("UPDATE prova_cha_fraldas_lancamentos SET categoria = 'pistola' WHERE categoria = '';");
  // Penalidade em pontos (27/12/2026): lançamentos existentes ficam
  // com penalidade 0, preservados; final = pontuação - penalidade.
  if (chaCols.length > 0 && !chaCols.some((c) => c.name === "penalidade"))
    sqliteDb.exec("ALTER TABLE prova_cha_fraldas_lancamentos ADD COLUMN penalidade REAL NOT NULL DEFAULT 0;");
  // Entre clubes (27/12/2026): vídeo das regras + IAT e Portaria na
  // prova e foto do alvo obrigatória para finalizar o resultado.
  // Colunas novas com ALTER guardado; dados existentes preservados.
  const compCols = sqliteDb.query("PRAGMA table_info(club_competitions)").all() as { name: string }[];
  const compNames = new Set(compCols.map((c) => c.name));
  if (compNames.size > 0) {
    for (const col of ["regras_video_url", "regras_video_path", "regras_video_nome", "regras_video_tipo", "iat_responsavel_nome", "iat_responsavel_portaria"])
      if (!compNames.has(col)) sqliteDb.exec(`ALTER TABLE club_competitions ADD COLUMN ${col} TEXT NOT NULL DEFAULT '';`);
    if (compNames.has("iat_responsavel_credencial"))
      sqliteDb.exec("UPDATE club_competitions SET iat_responsavel_portaria = iat_responsavel_credencial WHERE iat_responsavel_portaria = '' AND iat_responsavel_credencial <> '';");
  }
  const regCols = sqliteDb.query("PRAGMA table_info(club_competition_registrations)").all() as { name: string }[];
  const regNames = new Set(regCols.map((c) => c.name));
  if (regNames.size > 0) {
    for (const col of ["foto_alvo_path", "foto_alvo_nome", "foto_alvo_tipo", "arma_modelo", "arma_calibre"])
      if (!regNames.has(col)) sqliteDb.exec(`ALTER TABLE club_competition_registrations ADD COLUMN ${col} TEXT NOT NULL DEFAULT '';`);
    if (!regNames.has("resultado_finalizado_at"))
      sqliteDb.exec("ALTER TABLE club_competition_registrations ADD COLUMN resultado_finalizado_at INTEGER;");
  }
  // Pagamento Pix da inscrição (30/12/2026): colunas novas sem apagar
  // inscrições existentes (pagamento_status nasce 'confirmado').
  if (regNames.size > 0) {
    for (const col of ["pagamento_status","comprovante_path","comprovante_nome","comprovante_tipo"])
      if (!regNames.has(col)) sqliteDb.exec(`ALTER TABLE club_competition_registrations ADD COLUMN ${col} TEXT NOT NULL DEFAULT '${col === "pagamento_status" ? "confirmado" : ""}';`);
    for (const col of ["valor_centavos","credito_usado_centavos","valor_pix_centavos"])
      if (!regNames.has(col)) sqliteDb.exec(`ALTER TABLE club_competition_registrations ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0;`);
    for (const col of ["pagamento_prazo_at","pagamento_decidido_at","aviso_falta_at"])
      if (!regNames.has(col)) sqliteDb.exec(`ALTER TABLE club_competition_registrations ADD COLUMN ${col} INTEGER;`);
  }
  const pixClubCols = sqliteDb.query("PRAGMA table_info(club_settings)").all() as { name: string }[];
  const pixClubNames = new Set(pixClubCols.map((c) => c.name));
  if (pixClubNames.size > 0) for (const col of ["pix_chave","pix_nome","pix_cidade"])
    if (!pixClubNames.has(col)) sqliteDb.exec(`ALTER TABLE club_settings ADD COLUMN ${col} TEXT NOT NULL DEFAULT '';`);
  if (pixClubNames.size > 0 && !pixClubNames.has("pix_atualizado_em"))
    sqliteDb.exec("ALTER TABLE club_settings ADD COLUMN pix_atualizado_em INTEGER;");
  sqliteDb.exec(`CREATE TABLE IF NOT EXISTS athlete_club_credits (
    id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
    subscriber_email TEXT NOT NULL, registration_id INTEGER,
    tipo TEXT NOT NULL DEFAULT 'credito', valor_centavos INTEGER NOT NULL,
    descricao TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);`);
  sqliteDb.exec("CREATE INDEX IF NOT EXISTS athlete_club_credits_idx ON athlete_club_credits (athlete_id, subscriber_email);");
  // Aplicativo do atleta (28/12/2026): CRAF cadastra a arma e guarda
  // todos os campos conferidos pelo atleta. Bancos existentes ganham
  // as colunas sem apagar armas/documentos já cadastrados.
  const weaponCols = sqliteDb.query("PRAGMA table_info(athlete_weapons)").all() as { name: string }[];
  const weaponNames = new Set(weaponCols.map((c) => c.name));
  if (weaponNames.size > 0) {
    for (const col of ["tipo_arma", "marca", "modelo", "numero_serie", "numero_sigma_sinarm", "numero_registro", "sistema_registro", "amparo_legal", "data_expedicao_craf", "validade_craf"])
      if (!weaponNames.has(col)) sqliteDb.exec(`ALTER TABLE athlete_weapons ADD COLUMN ${col} TEXT NOT NULL DEFAULT '';`);
  }
  // Trava PIN + Face ID do atleta (28/12/2026): sessões existentes
  // ganham as colunas sem apagar login, documentos ou armas.
  const athleteSessionCols = sqliteDb.query("PRAGMA table_info(athlete_sessions)").all() as { name: string }[];
  const athleteSessionNames = new Set(athleteSessionCols.map((c) => c.name));
  if (athleteSessionNames.size > 0) {
    if (!athleteSessionNames.has("device_id")) sqliteDb.exec("ALTER TABLE athlete_sessions ADD COLUMN device_id TEXT NOT NULL DEFAULT '';");
    if (!athleteSessionNames.has("security_locked")) sqliteDb.exec("ALTER TABLE athlete_sessions ADD COLUMN security_locked INTEGER NOT NULL DEFAULT 0;");
    for (const col of ["last_seen_at", "background_at", "unlocked_until"])
      if (!athleteSessionNames.has(col)) sqliteDb.exec(`ALTER TABLE athlete_sessions ADD COLUMN ${col} INTEGER;`);
  }
  sqliteDb.exec(`CREATE TABLE IF NOT EXISTS athlete_security_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT, athlete_id INTEGER NOT NULL,
    device_id TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0,
    pin_hash TEXT NOT NULL DEFAULT '', passkeys_json TEXT NOT NULL DEFAULT '[]',
    pin_attempts INTEGER NOT NULL DEFAULT 0, pin_blocked_until INTEGER,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);`);
  sqliteDb.exec("CREATE UNIQUE INDEX IF NOT EXISTS athlete_security_device_unique ON athlete_security_devices (athlete_id, device_id);");
  sqliteDb.exec("CREATE INDEX IF NOT EXISTS athlete_security_athlete_idx ON athlete_security_devices (athlete_id);");
  // Conta única do atleta multi-clubes (28/12/2026): funde contas da
  // mesma pessoa (e-mail/WhatsApp normalizados) na conta mais antiga,
  // movendo documentos, armas, GTs, alertas, sessões, trava PIN/Face ID,
  // vínculos com clubes e inscrições. Idempotente: roda a cada subida
  // e só mexe se ainda houver duplicada.
  mesclarContasAtleta(sqliteDb);
  // Joice (14/12/2026): visibilidade da evolucao e controle de faltas.
  const evoCols = sqliteDb.query("PRAGMA table_info(joice_evolucao)").all() as { name: string }[];
  if (evoCols.length > 0) {
    if (!evoCols.some((c) => c.name === "visivel"))
      sqliteDb.exec("ALTER TABLE joice_evolucao ADD COLUMN visivel INTEGER NOT NULL DEFAULT 1;");
    if (!evoCols.some((c) => c.name === "fotos_visiveis"))
      sqliteDb.exec("ALTER TABLE joice_evolucao ADD COLUMN fotos_visiveis INTEGER NOT NULL DEFAULT 0;");
  }
  const agCols = sqliteDb.query("PRAGMA table_info(joice_agenda)").all() as { name: string }[];
  if (agCols.length > 0) {
    if (!agCols.some((c) => c.name === "justificada"))
      sqliteDb.exec("ALTER TABLE joice_agenda ADD COLUMN justificada INTEGER NOT NULL DEFAULT 0;");
    if (!agCols.some((c) => c.name === "reposicao"))
      sqliteDb.exec("ALTER TABLE joice_agenda ADD COLUMN reposicao INTEGER NOT NULL DEFAULT 0;");
  }
}

function mesclarContasAtleta(sqliteDb: Database) {
  const tabelas = new Set(
    (sqliteDb.query("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name),
  );
  if (!tabelas.has("athletes")) return;
  const contas = sqliteDb.query("SELECT id, nome, email, whatsapp FROM athletes ORDER BY id").all() as
    { id: number; nome: string; email: string; whatsapp: string }[];
  const grupos = gruposContasDuplicadas(contas);
  const porId = new Map(contas.map((c) => [c.id, c]));
  const transacao = sqliteDb.transaction(() => {
    for (const grupo of grupos) {
      const principal = grupo[0]!;
      for (const duplicada of grupo.slice(1)) {
        // Documentos (CR/CRAF/GT e alertas), armas, sessões e
        // inscrições passam inteiros para a conta principal.
        for (const tabela of ["athlete_documents", "athlete_weapons", "athlete_sessions", "club_competition_registrations"])
          if (tabelas.has(tabela))
            sqliteDb.query(`UPDATE ${tabela} SET athlete_id = ? WHERE athlete_id = ?`).run(principal, duplicada);
        // Vínculos com clubes: junta sem duplicar o mesmo clube.
        if (tabelas.has("athlete_club_memberships")) {
          sqliteDb.query(
            `INSERT OR IGNORE INTO athlete_club_memberships (athlete_id, subscriber_email, created_at)
             SELECT ?, subscriber_email, created_at FROM athlete_club_memberships WHERE athlete_id = ?`,
          ).run(principal, duplicada);
          sqliteDb.query("DELETE FROM athlete_club_memberships WHERE athlete_id = ?").run(duplicada);
        }
        // Trava PIN/Face ID por aparelho: move a da duplicada; se o
        // mesmo aparelho já tem trava na principal e a da duplicada é
        // a ativada, a ativada vence para não destrancar ninguém.
        if (tabelas.has("athlete_security_devices")) {
          const aparelhos = sqliteDb.query(
            "SELECT * FROM athlete_security_devices WHERE athlete_id = ?",
          ).all(duplicada) as Record<string, any>[];
          for (const aparelho of aparelhos) {
            const existente = sqliteDb.query(
              "SELECT id, enabled FROM athlete_security_devices WHERE athlete_id = ? AND device_id = ?",
            ).get(principal, aparelho.device_id) as { id: number; enabled: number } | null;
            if (!existente) {
              sqliteDb.query("UPDATE athlete_security_devices SET athlete_id = ? WHERE id = ?").run(principal, aparelho.id);
            } else {
              if (!existente.enabled && aparelho.enabled)
                sqliteDb.query(
                  `UPDATE athlete_security_devices SET enabled = ?, pin_hash = ?, passkeys_json = ?,
                   pin_attempts = ?, pin_blocked_until = ?, updated_at = ? WHERE id = ?`,
                ).run(aparelho.enabled, aparelho.pin_hash, aparelho.passkeys_json,
                  aparelho.pin_attempts, aparelho.pin_blocked_until, aparelho.updated_at, existente.id);
              sqliteDb.query("DELETE FROM athlete_security_devices WHERE id = ?").run(aparelho.id);
            }
          }
        }
        // Completa nome/WhatsApp/e-mail vazios da principal com os da
        // duplicada antes de apagar a conta repetida.
        const contaPrincipal = porId.get(principal)!;
        const contaDuplicada = porId.get(duplicada)!;
        if (!contaPrincipal.nome && contaDuplicada.nome) contaPrincipal.nome = contaDuplicada.nome;
        if (!normalizarWhatsappAtleta(contaPrincipal.whatsapp) && contaDuplicada.whatsapp)
          contaPrincipal.whatsapp = contaDuplicada.whatsapp;
        if (!normalizarEmailAtleta(contaPrincipal.email) && contaDuplicada.email)
          contaPrincipal.email = contaDuplicada.email;
        sqliteDb.query("DELETE FROM athletes WHERE id = ?").run(duplicada);
        porId.delete(duplicada);
      }
    }
    // Inscrição duplicada na mesma competição/categoria (criada nas
    // duas contas): fica a mais avançada, com resultado se houver.
    if (grupos.length && tabelas.has("club_competition_registrations")) {
      const inscricoes = sqliteDb.query(
        `SELECT id, competition_id, athlete_id, categoria, status, pontuacao
         FROM club_competition_registrations WHERE athlete_id IS NOT NULL ORDER BY id`,
      ).all() as { id: number; competition_id: number; athlete_id: number; categoria: string; status: string; pontuacao: number | null }[];
      const peso = (r: (typeof inscricoes)[number]) =>
        (r.status === "finalizado" ? 4 : r.pontuacao !== null ? 3 : r.status === "checkin" ? 2 : r.status === "inscrito" ? 1 : 0);
      const melhores = new Map<string, (typeof inscricoes)[number]>();
      for (const r of inscricoes) {
        const chave = `${r.athlete_id}:${r.competition_id}:${r.categoria}`;
        const atual = melhores.get(chave);
        if (!atual) melhores.set(chave, r);
        else if (peso(r) > peso(atual)) { sqliteDb.query("DELETE FROM club_competition_registrations WHERE id = ?").run(atual.id); melhores.set(chave, r); }
        else sqliteDb.query("DELETE FROM club_competition_registrations WHERE id = ?").run(r.id);
      }
    }
    // Identidade sempre normalizada, para o próximo cadastro/login
    // encontrar a conta única.
    for (const conta of porId.values())
      sqliteDb.query("UPDATE athletes SET nome = ?, email = ?, whatsapp = ? WHERE id = ?")
        .run(conta.nome, normalizarEmailAtleta(conta.email), normalizarWhatsappAtleta(conta.whatsapp), conta.id);
  });
  transacao();
  sqliteDb.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS athletes_whatsapp_unique ON athletes (whatsapp) WHERE whatsapp <> ''",
  );
}
