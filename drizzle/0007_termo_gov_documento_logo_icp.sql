-- Secretaria Pista Quente — migracao 0007 (guia Despachante)
-- Termo de autorizacao gov.br, ajustes do Felipe (10/12/2026 as
-- 12:57, com o detalhe das 12:58): igual ao Termo de Curso, o
-- cliente anexa um documento com foto (CNH ou identidade); campo de
-- logo do despachante / clube de tiro / instrutor; assinatura
-- "Despachante / Clube de Tiro" com CPF ou CNPJ de quem assina e
-- CR do clube de tiro quando houver; assinatura digital ICP-Brasil
-- do clube (certificado A1), como no Termo de Curso — o clube
-- escolhe entre assinar pelo dedo (salva uma vez so) ou pelo ICP.
-- Nunca edite 0001-0006; o servidor (server/src/db.ts) aplica o
-- mesmo conteudo automaticamente se as tabelas ainda nao existirem.
ALTER TABLE dispatcher_settings ADD COLUMN logo_path TEXT NOT NULL DEFAULT '';
ALTER TABLE dispatcher_settings ADD COLUMN ident_tipo TEXT NOT NULL DEFAULT 'cpf';
ALTER TABLE dispatcher_settings ADD COLUMN ident_numero TEXT NOT NULL DEFAULT '';
ALTER TABLE dispatcher_settings ADD COLUMN clube_cr TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN documento_path TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN documento_nome TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN documento_tipo TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_path TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_nome TEXT NOT NULL DEFAULT '';
ALTER TABLE gov_terms ADD COLUMN pdf_assinado_icp_em INTEGER;
