-- Secretaria Pista Quente — migracao 0008 (guia Despachante)
-- Declaracao de residencia no mesmo fluxo do termo de autorizacao
-- gov.br: o despachante informa so o WhatsApp do cliente e nasce um
-- token unico (link de uso unico, valido por 72 horas); o cliente
-- abre no celular, preenche quem declara (nome, CPF, RG,
-- proprietario/inquilino) e quem e declarado (nome, CPF, RG), o
-- endereco completo, o vinculo (grau de parentesco ou relacao) e
-- desde quando mora la, anexa o documento do declarante (CNH digital
-- ou RG digital) e assina — com o dedo (os dois) ou pelo gov.br (os
-- dois assinam o mesmo PDF, um depois do outro, no Assinador
-- oficial e devolvem o PDF assinado). A declaracao preenchida volta
-- para o painel do despachante, pronta para imprimir.
-- Nunca edite 0001-0007; o servidor (server/src/db.ts) aplica o mesmo
-- conteudo automaticamente se a tabela ainda nao existir.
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
