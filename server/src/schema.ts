import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// ---------------------------------------------------------------------------
// Esquema adaptado de ~/workspace/ts-spaces/assistente-iat/server/src/schema.ts
// (lido para mapear as tabelas; reescrito aqui sem ctx.db / ctx.blobs).
// Tabelas legadas (tiro_connections, schedules) sao mantidas so para
// preservar o historico ja gravado — nenhuma rota nova as usa.
// Novas tabelas: sessions (sessao de verdade) e webhook_events
// (idempotencia do webhook da Kiwify).
// ---------------------------------------------------------------------------

export const circulars = sqliteTable("circulars", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  filename: text("filename").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  // Antes era uma chave de blob do Muse; aqui e o caminho relativo do
  // arquivo dentro de DATA_DIR/uploads (ex.: "circulares/abc123.pdf").
  filePath: text("file_path").notNull(),
  status: text("status", { enum: ["aguardando_revisao"] })
    .notNull()
    .default("aguardando_revisao"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const tiroConnections = sqliteTable("tiro_connections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const instructorPages = sqliteTable("instructor_pages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Um cadastro por assinante: identificado pelo e-mail do assinante.
  subscriberEmail: text("subscriber_email").notNull().default(""),
  nome: text("nome").notNull().default(""),
  slug: text("slug").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  instagram: text("instagram").notNull().default(""),
  portaria: text("portaria").notNull().default(""),
  cidade: text("cidade").notNull().default(""),
  uf: text("uf").notNull().default(""),
  clubes: text("clubes").notNull().default("[]"),
  armas: text("armas").notNull().default("[]"),
  fotoPerfilPath: text("foto_perfil_path").notNull().default(""),
  fotoCapaPath: text("foto_capa_path").notNull().default(""),
  termoAceito: integer("termo_aceito").notNull().default(0),
  linkAfiliado: text("link_afiliado").notNull().default(""),
  linksAfiliados: text("links_afiliados").notNull().default("{}"),
  status: text("status", { enum: ["em_preparacao", "publicada"] })
    .notNull()
    .default("em_preparacao"),
  // Criacao da pagina publica: na hospedagem nao ha agente Muse
  // (ctx.agent.spawnTask). O fluxo vira gerador de template
  // (server/src/pageGenerator.ts). creationStatus: "" | "criando" |
  // "pronta" | "nao_concluida" | "falha_ao_acionar".
  creationStatus: text("creation_status").notNull().default(""),
  creationNote: text("creation_note").notNull().default(""),
  creationTaskId: text("creation_task_id").notNull().default(""),
  createdPageUrl: text("created_page_url").notNull().default(""),
  // Notificacao de cadastro concluido (para a Lume criar a pagina na
  // hora que for notificada): quando o cadastro foi concluido pela
  // primeira/ultima vez, quando a notificacao foi enviada e o hash dos
  // dados notificados (reenviar sem mudanca nao gera outro e-mail).
  cadastroConcluidoEm: integer("cadastro_concluido_em", { mode: "timestamp_ms" }),
  notificacaoCadastroEnviadaEm: integer("notificacao_cadastro_enviada_em", {
    mode: "timestamp_ms",
  }),
  notificacaoCadastroHash: text("notificacao_cadastro_hash").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Página de despachante: mesmo modelo de cadastro pendente da página
// de instrutor, mas com os campos do formulário de despachante
// (Google Forms 1J6W_jxoOncLomNpTUMBcYmrxVG3HwOp7TjkM6vMtECg):
// nome, slug, WhatsApp, Instagram opcional, cidade/UF, serviços que
// atende, link de afiliado do Combo opcional, observações opcional e
// fotos de perfil e capa obrigatórias. Um cadastro por assinante.
export const dispatcherPages = sqliteTable("dispatcher_pages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull().default(""),
  nome: text("nome").notNull().default(""),
  slug: text("slug").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  instagram: text("instagram").notNull().default(""),
  cidade: text("cidade").notNull().default(""),
  uf: text("uf").notNull().default(""),
  servicos: text("servicos").notNull().default(""),
  linkAfiliado: text("link_afiliado").notNull().default(""),
  observacoes: text("observacoes").notNull().default(""),
  fotoPerfilPath: text("foto_perfil_path").notNull().default(""),
  fotoCapaPath: text("foto_capa_path").notNull().default(""),
  status: text("status", { enum: ["em_preparacao", "publicada"] })
    .notNull()
    .default("em_preparacao"),
  creationStatus: text("creation_status").notNull().default(""),
  creationNote: text("creation_note").notNull().default(""),
  createdPageUrl: text("created_page_url").notNull().default(""),
  cadastroConcluidoEm: integer("cadastro_concluido_em", { mode: "timestamp_ms" }),
  notificacaoCadastroEnviadaEm: integer("notificacao_cadastro_enviada_em", {
    mode: "timestamp_ms",
  }),
  notificacaoCadastroHash: text("notificacao_cadastro_hash").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Conexao do Google Drive do despachante (uma por assinante): o
// despachante conecta o Drive DELE em um toque (OAuth, escopo minimo
// drive.file — o app so ve o que ele mesmo criou). O refresh token fica
// cifrado (AES-256-GCM, chave do SESSION_SECRET — ver server/src/drive.ts);
// nunca gravar token em texto puro. root_folder_id e a pasta "Tiro Facil"
// criada pelo app no Drive dele; dentro dela ficam as pastas por cliente
// e servico com os anexos renomeados pelo item do checklist.
export const dispatcherDriveConnections = sqliteTable(
  "dispatcher_drive_connections",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull().default(""),
    googleEmail: text("google_email").notNull().default(""),
    refreshTokenEnc: text("refresh_token_enc").notNull().default(""),
    rootFolderId: text("root_folder_id").notNull().default(""),
    connectedAt: integer("connected_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("dispatcher_drive_subscriber_email_unique").on(t.subscriberEmail)],
);

// NOVA — Guia "Processos" (pedido do Felipe, 10/12/2026; desenho
// corrigido por ele em 10/12/2026 às 08:38): lista de clientes do
// despachante para acompanhar os processos na PF. CPF e senha gov.br
// ficam CIFRADOS (cpfEnc/senhaEnc, AES-256-GCM, chave do
// SESSION_SECRET — ver processos.ts); nunca em texto puro no banco, em
// log ou em arquivo. A senha so e gravada com o consentimento do
// cliente registrado (consentimento + consentimentoEm). A coluna `cpf`
// antiga fica vazia para clientes novos (compatibilidade com a
// primeira versao da guia, que ainda nao foi para o ar).
export const processosClientes = sqliteTable("processos_clientes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull().default(""),
  nome: text("nome").notNull().default(""),
  cpf: text("cpf").notNull().default(""),
  // CPF cifrado (AES-256-GCM) — e este que vale; `cpf` fica vazio.
  cpfEnc: text("cpf_enc").notNull().default(""),
  // Senha gov.br cifrada (AES-256-GCM) — nunca em texto puro.
  senhaEnc: text("senha_enc").notNull().default(""),
  // Como o cliente autorizou o uso da senha dele (ex.: "Autorizado
  // pelo cliente no WhatsApp em 10/12/2026") + quando foi registrado.
  consentimento: text("consentimento").notNull().default(""),
  consentimentoEm: integer("consentimento_em", { mode: "timestamp_ms" }),
  // Sistema do processo: "portal" (Portal PF — CAC), "cac"
  // (Sinarm-CAC) ou "defesa" (Sinarm Defesa Pessoal).
  tipo: text("tipo").notNull().default("cac"),
  numeroProcesso: text("numero_processo").notNull().default(""),
  // WhatsApp do cliente (pedido do Felipe, 10/12/2026): usado pelo
  // botão "Enviar status no WhatsApp" da consulta de processos.
  // Texto puro (não cifrado — é dado de contato, como o nome);
  // clientes antigos ficam com "" e o despachante preenche ao editar.
  whatsapp: text("whatsapp").notNull().default(""),
  // Status do processo, editavel pelo despachante (texto livre).
  status: text("status").notNull().default(""),
  observacao: text("observacao").notNull().default(""),
  // Data/hora da ultima consulta registrada (botao "Consultar
  // processo"); alimenta o temporizador de espera entre consultas.
  ultimaConsultaEm: integer("ultima_consulta_em", { mode: "timestamp_ms" }),
  // Verificacao em duas etapas do gov.br (pedido do Felipe, 10/12/2026
  // as 12:47): 1 = a extensao JA VIU a tela do codigo de 2FA numa
  // consulta deste cliente. Detectado AUTOMATICAMENTE pela extensao —
  // nunca preenchido a mao. Se a extensao nunca viu a tela, fica 0 e
  // a Secretaria NAO afirma que o cliente nao tem 2FA — so mostra o
  // selo quando detectado.
  temVerificacaoDuasEtapas: integer("tem_verificacao_duas_etapas").notNull().default(0),
  verificacaoDetectadaEm: integer("verificacao_detectada_em", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — configuracao da guia "Processos": tempo de espera entre
// consultas no mesmo navegador, em minutos (uma linha por assinante).
// Nao ha tempo oficial publicado pela PF/gov.br — o valor inicial e
// 30 min (estimativa prudente) e o despachante ajusta na guia.
export const processosConfig = sqliteTable(
  "processos_config",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull().default(""),
    esperaMinutos: integer("espera_minutos").notNull().default(30),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("processos_config_subscriber_email_unique").on(t.subscriberEmail)],
);

export const subscribers = sqliteTable(
  "subscribers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull().unique(),
    nome: text("nome").notNull().default(""),
    status: text("status", {
      enum: [
        "aguardando_primeiro_acesso",
        "ativa",
        "atrasada",
        "cancelada",
        "reembolsada",
        "chargeback",
        "pendente_manual",
      ],
    })
      .notNull()
      .default("aguardando_primeiro_acesso"),
    // bcrypt via Bun.password.hash (nunca texto puro, nunca SHA-256 simples).
    senhaHash: text("senha_hash").notNull().default(""),
    // Token do link de primeiro acesso; limpo quando a senha e criada.
    // Expira em 7 dias (ver auth.ts).
    accessToken: text("access_token").notNull().default(""),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    plano: text("plano").notNull().default(""),
    // Interesses de notícias da CAC News (ids separados por vírgula),
    // escolhidos pelo assinante na guia — pedido do Felipe, 13/12/2026.
    newsInterests: text("news_interests").notNull().default(""),
    // Interesses livres escritos pelo assinante (JSON), buscados pela
    // plataforma no Google Noticias — pedido do Felipe, 14/12/2026.
    newsCustomInterests: text("news_custom_interests").notNull().default("[]"),
    kiwifyOrderId: text("kiwify_order_id").notNull().default(""),
    kiwifySubscriptionId: text("kiwify_subscription_id").notNull().default(""),
    lastEvent: text("last_event").notNull().default(""),
    lastEventAt: integer("last_event_at", { mode: "timestamp_ms" }),
    // Fim do periodo ja pago, quando a Kiwify informa
    // (customer_access.access_until). Quem cancela mantem o acesso ate aqui.
    accessUntil: integer("access_until", { mode: "timestamp_ms" }),
    // Verificacao em duas etapas (2FA por codigo no e-mail): 0 = desligado
    // (padrao), 1 = ligado. Opt-in pelo assinante; ninguem e travado sem ativar.
    twoFactorEnabled: integer("two_factor_enabled").notNull().default(0),
    // Cartao de seguranca/2FA dispensado com o X no topo da area logada:
    // 1 = nao mostrar mais (a 2FA continua em Configuracoes).
    securityCardDismissed: integer("security_card_dismissed").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("subscribers_email_unique").on(t.email)],
);

export const schedules = sqliteTable("schedules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nome: text("nome").notNull().default(""),
  cpf: text("cpf").notNull().default(""),
  telefone: text("telefone").notNull().default(""),
  email: text("email").notNull().default(""),
  cep: text("cep").notNull().default(""),
  endereco: text("endereco").notNull().default(""),
  numero: text("numero").notNull().default(""),
  complemento: text("complemento").notNull().default(""),
  bairro: text("bairro").notNull().default(""),
  cidade: text("cidade").notNull().default(""),
  uf: text("uf").notNull().default(""),
  dataLaudo: text("data_laudo").notNull().default(""),
  horario: text("horario").notNull().default(""),
  local: text("local").notNull().default(""),
  finalidade: text("finalidade").notNull().default(""),
  arma: text("arma").notNull().default(""),
  despachante: text("despachante").notNull().default(""),
  laudoPsicologico: text("laudo_psicologico").notNull().default(""),
  status: text("status", { enum: ["parado_para_validacao"] })
    .notNull()
    .default("parado_para_validacao"),
  agentTaskId: text("agent_task_id").notNull().default(""),
  agentStatus: text("agent_status").notNull().default(""),
  agentNote: text("agent_note").notNull().default(""),
  warnings: text("warnings").notNull().default("[]"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — Limite de dispositivos por assinante (pedido do Felipe,
// 11/12/2026): limite base por tipo de aparelho (ver LIMITE_BASE em
// devices.ts), por DISPOSITIVO (fingerprint/identificador do aparelho),
// NUNCA por IP.
// O aparelho e identificado pelo SHA-256 do deviceId gerado no
// navegador (localStorage `spq_device_id`); o identificador em texto
// puro nunca e guardado. Desconectar (revogado=1) libera a vaga e
// derruba as sessoes daquele aparelho (sessions.device_hash).
export const subscriberDevices = sqliteTable(
  "subscriber_devices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberId: integer("subscriber_id").notNull(),
    email: text("email").notNull().default(""),
    deviceHash: text("device_hash").notNull(),
    tipo: text("tipo", { enum: ["computador", "celular"] })
      .notNull()
      .default("computador"),
    // Nome editavel pelo assinante ("PC do escritorio", "Celular pessoal").
    nome: text("nome").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    revogado: integer("revogado").notNull().default(0),
    criadoEm: integer("criado_em", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    ultimoAcesso: integer("ultimo_acesso", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("subscriber_devices_subscriber_device_unique").on(t.subscriberId, t.deviceHash)],
);

// NOVA — Upgrades de dispositivo (R$ 10,77/mes por aparelho extra,
// via Asaas — venda direta). Uma linha por compra; a vaga extra so
// conta quando status="aprovada" (confirmada pelo webhook do Asaas
// — ver server/src/asaas.ts). Sem a chave de API do Asaas (caso
// atual, 11/12/2026), nenhuma linha nasce por aqui.
export const deviceUpgrades = sqliteTable("device_upgrades", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberId: integer("subscriber_id").notNull(),
  email: text("email").notNull().default(""),
  tipo: text("tipo", { enum: ["computador", "celular"] })
    .notNull()
    .default("computador"),
  quantidade: integer("quantidade").notNull().default(1),
  precoMensalCentavos: integer("preco_mensal_centavos").notNull().default(1077),
  status: text("status", {
    enum: ["pendente", "aprovada", "cancelada", "reembolsada"],
  })
    .notNull()
    .default("pendente"),
  asaasPaymentId: text("asaas_payment_id").notNull().default(""),
  asaasCheckoutUrl: text("asaas_checkout_url").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — sessao de verdade (antes era so um flag em localStorage).
export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tokenHash: text("token_hash").notNull().unique(),
  subscriberId: integer("subscriber_id").notNull(),
  email: text("email").notNull(),
  // SHA-256 do identificador do aparelho que criou a sessao (limite
  // de dispositivos, 11/12/2026): desconectar o aparelho derruba as
  // sessoes dele. Vazio em sessoes criadas antes desta coluna.
  deviceHash: text("device_hash").notNull().default(""),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — compras de simulado com codigo de acesso (sem area de
// membros da Kiwify): uma linha por pedido aprovado (Essencial,
// Avancado, video ou Combo). O codigo em texto puro nunca fica
// guardado: so o SHA-256 dele (codeHash). O order_ref da Kiwify e
// o codigo quando existe; sem ele, o codigo e derivado do order_id
// (ver simulado.ts). Reembolso/chargeback muda o status e revoga o
// acesso. Compras de antes deste sistema sao cadastradas pelo admin
// (POST /api/admin/simulado/compra).
export const simuladoPurchases = sqliteTable(
  "simulado_purchases",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull(),
    nome: text("nome").notNull().default(""),
    productKey: text("product_key").notNull(),
    productName: text("product_name").notNull().default(""),
    orderId: text("order_id").notNull(),
    orderRef: text("order_ref").notNull().default(""),
    codeHash: text("code_hash").notNull(),
    status: text("status", { enum: ["aprovada", "reembolsada", "chargeback", "cancelada"] })
      .notNull()
      .default("aprovada"),
    // Registro de acesso (16/12/2026): quando o codigo foi enviado
    // por e-mail e quando o aluno entrou de verdade (primeiro e
    // ultimo acesso + quantas vezes). Nulo = ainda nao aconteceu.
    codeSentAt: integer("code_sent_at", { mode: "timestamp_ms" }),
    firstAccessAt: integer("first_access_at", { mode: "timestamp_ms" }),
    lastAccessAt: integer("last_access_at", { mode: "timestamp_ms" }),
    accessCount: integer("access_count").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("simulado_purchases_order_unique").on(t.orderId)],
);

// NOVA — idempotencia do webhook: (order_id + evento) processado 1x.
export const webhookEvents = sqliteTable(
  "webhook_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    orderId: text("order_id").notNull().default(""),
    eventType: text("event_type").notNull(),
    email: text("email").notNull().default(""),
    receivedAt: integer("received_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("webhook_events_unique").on(t.orderId, t.eventType)],
);

// NOVA — configuracao da guia "Clube de Tiro": o nome do clube de tiro
// FIXO, definido uma vez so pelo assinante e editavel por ele na guia
// Clube. Uma linha por assinante (subscriber_email unico). Todo termo
// nasce com esse nome gravado (course_terms.clube) e o cliente NUNCA
// preenche clube — ele so informa nome e CPF.
export const clubSettings = sqliteTable(
  "club_settings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    clubeNome: text("clube_nome").notNull().default(""),
    // Logo do clube (imagem enviada pelo assinante): caminho relativo
    // em uploads/clube/ (ex.: "clube/abc123.png"); aparece no termo do
    // cliente e no termo impresso/PDF.
    clubeLogoPath: text("clube_logo_path").notNull().default(""),
    // CNPJ e CR do clube: aparecem no termo junto do nome do clube.
    clubeCnpj: text("clube_cnpj").notNull().default(""),
    clubeCr: text("clube_cr").notNull().default(""),
    // Assinatura cadastrada do Clube/Instrutor (feita uma vez com o
    // dedo/mouse no SignaturePad): PNG em uploads/clube/; aparece
    // automaticamente no termo impresso/PDF, na linha do instrutor,
    // junto da assinatura do aluno.
    assinaturaInstrutorPath: text("assinatura_instrutor_path").notNull().default(""),
    // Link único de cadastro do atleta deste clube (27/12/2026).
    atletaInviteToken: text("atleta_invite_token").notNull().default(""),
    // Pix do clube para inscrição de competição (30/12/2026): o atleta
    // paga direto ao clube; a Secretaria só registra e confere.
    pixChave: text("pix_chave").notNull().default(""),
    pixNome: text("pix_nome").notNull().default(""),
    pixCidade: text("pix_cidade").notNull().default(""),
    pixAtualizadoEm: integer("pix_atualizado_em", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("club_settings_subscriber_email_unique").on(t.subscriberEmail)],
);

// NOVA — Termos do Curso de Fundamentos Praticos (guia "Clube de Tiro").
// O clube cria um termo informando so o WhatsApp do cliente: nasce um
// token unico de 48 caracteres (link de uso unico, valido por 72 horas).
// O cliente abre o link, preenche nome e CPF e anexa o documento com
// foto; ao enviar, o termo vira "preenchido", o token e consumido (o link
// expira) e o termo pronto fica no painel do clube para imprimir e
// assinar. Data/hora do envio sao o submittedAt automatico — o cliente
// nao informa data nem hora.
// NOVA — assinaturas cadastradas do clube/instrutores para o Termo de
// Curso (guia "Clube de Tiro"): até 5 de instrutores (kind "instrutor",
// cada uma com o nome do instrutor) e 1 do clube (kind "clube", com
// rótulo, ex. "Assinatura do clube"). Uma linha por assinatura, por
// assinante; o PNG fica em uploads/clube/. A assinatura única antiga
// (club_settings.assinatura_instrutor_path) é migrada para cá na
// primeira leitura (ver routes.ts) e continua sincronizada com o
// 1º instrutor, para compatibilidade. Nenhuma é obrigatória: o termo
// sai com 0, 1 ou várias assinaturas.
export const clubSignatures = sqliteTable("club_signatures", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull(),
  kind: text("kind", { enum: ["instrutor", "clube"] })
    .notNull()
    .default("instrutor"),
  // Instrutor: nome do instrutor (aparece no termo, embaixo da
  // assinatura). Clube: rótulo (ex.: "Assinatura do clube").
  nome: text("nome").notNull().default(""),
  // Caminho relativo em uploads/clube/ (ex.: "clube/abc123.png").
  path: text("path").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const courseTerms = sqliteTable(
  "course_terms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    token: text("token").notNull(),
    whatsapp: text("whatsapp").notNull().default(""),
    // Nome do clube fixado pelo assinante no momento da criacao do termo
    // (copia de club_settings.clube_nome); o cliente nunca digita o clube.
    clube: text("clube").notNull().default(""),
    // CNPJ e CR do clube na epoca da criacao do termo (copia de
    // club_settings); aparecem no termo junto do nome do clube.
    clubeCnpj: text("clube_cnpj").notNull().default(""),
    clubeCr: text("clube_cr").notNull().default(""),
    status: text("status", { enum: ["pendente", "preenchido", "encerrado"] })
      .notNull()
      .default("pendente"),
    // Dados do termo (JSON): nome e cpf preenchidos pelo cliente, clube
    // fixado pelo assinante, aceite (true).
    dados: text("dados").notNull().default("{}"),
    nome: text("nome").notNull().default(""),
    cpf: text("cpf").notNull().default(""),
    documentoPath: text("documento_path").notNull().default(""),
    documentoNome: text("documento_nome").notNull().default(""),
    documentoTipo: text("documento_tipo").notNull().default(""),
    // Verso do documento (frente fica em documento_*): o cliente anexa
    // ou fotografa frente E verso no formulário do termo.
    documentoVersoPath: text("documento_verso_path").notNull().default(""),
    documentoVersoNome: text("documento_verso_nome").notNull().default(""),
    documentoVersoTipo: text("documento_verso_tipo").notNull().default(""),
    // Assinatura manual do cliente, feita com o dedo na tela do celular
    // (canvas no formulario): PNG salvo em uploads/termos, mostrado no
    // termo impresso/PDF no lugar da linha em branco — o clube só imprime.
    assinaturaPath: text("assinatura_path").notNull().default(""),
    // PDF do termo com assinatura digital ICP-Brasil (certificado A1):
    // o PDF é gerado e assinado NO NAVEGADOR do instrutor (o .pfx e a
    // senha nunca chegam ao servidor) e só o PDF já assinado sobe aqui,
    // em uploads/termos. Nome do titular lido do certificado.
    pdfAssinadoIcpPath: text("pdf_assinado_icp_path").notNull().default(""),
    pdfAssinadoIcpNome: text("pdf_assinado_icp_nome").notNull().default(""),
    pdfAssinadoIcpEm: integer("pdf_assinado_icp_em", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("course_terms_token_unique").on(t.token)],
);

// NOVA — Termo de autorização gov.br (guia "Despachante"): mesmo
// fluxo do Termo de Curso do clube. O despachante informa só o
// WhatsApp do cliente: nasce um token único de 48 caracteres (link de
// uso único, válido por 72 horas). O cliente abre o link no celular,
// preenche nome e CPF, assina com o dedo e envia; o termo vira
// "preenchido", o token é consumido (o link expira) e o termo pronto
// volta para o painel do despachante, para imprimir. Data/hora do
// envio são o submittedAt automático — o cliente não informa data
// nem hora. O nome do(a) despachante fica fixado (dispatcher_settings)
// e a assinatura dele(a) fica salva uma vez só, sem assinar de novo
// a cada termo. As 5 cláusulas estão em client/src/icpSign.ts
// (TERMO_AUTORIZACAO_GOV_CLAUSULAS) — não mudar sem o Felipe pedir.
export const dispatcherSettings = sqliteTable(
  "dispatcher_settings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    despachanteNome: text("despachante_nome").notNull().default(""),
    // PNG da assinatura do(a) despachante, feita com o dedo/mouse uma
    // vez só (uploads/despachante/); aparece em todos os termos.
    assinaturaPath: text("assinatura_path").notNull().default(""),
    // Logo do(a) despachante / clube de tiro / instrutor (uploads/):
    // aparece no topo do termo e no PDF. Igual à logo do clube no
    // Termo de Curso (pedido do Felipe, 10/12/2026 às 12:57).
    logoPath: text("logo_path").notNull().default(""),
    // Identificação de quem assina pelo(a) despachante / clube de
    // tiro — aparece junto do nome no termo e embaixo da assinatura:
    // CPF ou CNPJ (ident_tipo "cpf"|"cnpj") + número, e CR do clube
    // de tiro quando houver (opcional). Nos moldes do Termo de Curso
    // (nome, CNPJ/CPF, CR, logo).
    identTipo: text("ident_tipo").notNull().default("cpf"),
    identNumero: text("ident_numero").notNull().default(""),
    clubeCr: text("clube_cr").notNull().default(""),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("dispatcher_settings_subscriber_email_unique").on(t.subscriberEmail)],
);

export const govTerms = sqliteTable(
  "gov_terms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    token: text("token").notNull(),
    whatsapp: text("whatsapp").notNull().default(""),
    // Nome do(a) despachante fixado no momento da criação do termo
    // (cópia de dispatcher_settings); o cliente nunca digita.
    despachante: text("despachante").notNull().default(""),
    status: text("status", { enum: ["pendente", "preenchido", "encerrado"] })
      .notNull()
      .default("pendente"),
    // Dados do termo (JSON): nome e cpf preenchidos pelo cliente,
    // despachante fixado, aceite (true).
    dados: text("dados").notNull().default("{}"),
    nome: text("nome").notNull().default(""),
    cpf: text("cpf").notNull().default(""),
    // Assinatura do cliente, feita com o dedo na tela do celular:
    // PNG salvo em uploads/termos, mostrado no termo impresso/PDF.
    assinaturaPath: text("assinatura_path").notNull().default(""),
    // Como o cliente assinou: "dedo" (assinatura na tela, padrão) ou
    // "govbr" (assinou o PDF no Assinador oficial do gov.br e devolveu
    // o PDF assinado). Integração direta com a API de assinatura do
    // gov.br NÃO é possível para empresa privada: a API só atende
    // órgãos da administração pública (federal, estadual, municipal),
    // com Login Único e credenciais liberadas pela SGD — por isso o
    // fluxo gov.br é baixar o PDF, assinar em assinador.iti.br e
    // devolver o PDF assinado (pdfAssinadoGovPath, abaixo).
    assinaturaTipo: text("assinatura_tipo").notNull().default("dedo"),
    // PDF devolvido pelo cliente depois de assinar no Assinador do
    // gov.br (uploads/termos, com assinatura digital embutida).
    pdfAssinadoGovPath: text("pdf_assinado_gov_path").notNull().default(""),
    pdfAssinadoGovEm: integer("pdf_assinado_gov_em", { mode: "timestamp_ms" }),
    // Documento com foto do cliente (CNH ou identidade, foto ou PDF —
    // igual ao Termo de Curso): anexado no celular, guardado em
    // uploads/termos e impresso junto do termo, na mesma folha A4.
    documentoPath: text("documento_path").notNull().default(""),
    documentoNome: text("documento_nome").notNull().default(""),
    documentoTipo: text("documento_tipo").notNull().default(""),
    // PDF do termo com assinatura digital ICP-Brasil do clube de tiro
    // (certificado A1): gerado e assinado no navegador do despachante
    // (o .pfx e a senha nunca chegam ao servidor) ou anexado já
    // assinado fora — mesmo fluxo do Termo de Curso. O clube escolhe
    // entre assinar pelo dedo (assinatura salva uma vez só) ou pelo
    // ICP; o PDF assinado fica guardado junto do termo.
    pdfAssinadoIcpPath: text("pdf_assinado_icp_path").notNull().default(""),
    pdfAssinadoIcpNome: text("pdf_assinado_icp_nome").notNull().default(""),
    pdfAssinadoIcpEm: integer("pdf_assinado_icp_em", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("gov_terms_token_unique").on(t.token)],
);

// DECLARAÇÃO DE RESIDÊNCIA — guia Despachante (pedido do Felipe,
// 10/12/2026): mesmo fluxo do termo de autorização gov.br — o
// despachante informa só o WhatsApp do cliente e nasce um token
// único (link de uso único, válido por 72 horas); o cliente abre no
// celular, preenche quem declara e quem é declarado, o endereço, o
// vínculo e desde quando mora lá, anexa o documento do declarante
// (CNH digital ou RG digital) e assina — com o dedo (os dois, cada
// um na sua caixa) ou pelo gov.br (os dois assinam o mesmo PDF, um
// depois do outro, no Assinador oficial e devolvem o PDF assinado).
// O documento anexado é SEMPRE o do declarante (quem declara que a
// pessoa mora no endereço dele). A declaração preenchida volta para
// o painel do despachante, pronta para imprimir.
export const residenciaTerms = sqliteTable(
  "residencia_terms",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    token: text("token").notNull(),
    whatsapp: text("whatsapp").notNull().default(""),
    // Nome do(a) despachante fixado no momento da criação (cópia de
    // dispatcher_settings); o cliente nunca digita.
    despachante: text("despachante").notNull().default(""),
    status: text("status", { enum: ["pendente", "preenchido", "encerrado"] })
      .notNull()
      .default("pendente"),
    // Dados da declaração (JSON): declarante, declarado, endereço,
    // vínculo, desde quando mora lá, aceite.
    dados: text("dados").notNull().default("{}"),
    // Quem declara (dono/inquilino do imóvel).
    declaranteNome: text("declarante_nome").notNull().default(""),
    declaranteCpf: text("declarante_cpf").notNull().default(""),
    declaranteRg: text("declarante_rg").notNull().default(""),
    declaranteCondicao: text("declarante_condicao").notNull().default("proprietario"),
    // Quem é declarado (mora no endereço do declarante).
    declaradoNome: text("declarado_nome").notNull().default(""),
    declaradoCpf: text("declarado_cpf").notNull().default(""),
    declaradoRg: text("declarado_rg").notNull().default(""),
    // Endereço, vínculo e desde quando mora lá.
    enderecoLogradouro: text("endereco_logradouro").notNull().default(""),
    enderecoNumero: text("endereco_numero").notNull().default(""),
    enderecoComplemento: text("endereco_complemento").notNull().default(""),
    enderecoBairro: text("endereco_bairro").notNull().default(""),
    enderecoCidade: text("endereco_cidade").notNull().default(""),
    enderecoUf: text("endereco_uf").notNull().default(""),
    enderecoCep: text("endereco_cep").notNull().default(""),
    vinculo: text("vinculo").notNull().default(""),
    resideDesde: text("reside_desde").notNull().default(""),
    // Assinaturas com o dedo, uma de cada: PNG salvo em uploads/termos.
    assinaturaDeclarantePath: text("assinatura_declarante_path").notNull().default(""),
    assinaturaDeclaradoPath: text("assinatura_declarado_path").notNull().default(""),
    assinaturaTipo: text("assinatura_tipo").notNull().default("dedo"),
    // PDF devolvido depois de assinado no Assinador oficial do
    // gov.br (os dois assinam o mesmo PDF, um depois do outro).
    pdfAssinadoGovPath: text("pdf_assinado_gov_path").notNull().default(""),
    pdfAssinadoGovEm: integer("pdf_assinado_gov_em", { mode: "timestamp_ms" }),
    // Documento com foto DO DECLARANTE (CNH digital ou RG digital,
    // foto ou PDF): anexado no celular, guardado em uploads/termos
    // e impresso junto da declaração, na mesma folha A4.
    documentoPath: text("documento_path").notNull().default(""),
    documentoNome: text("documento_nome").notNull().default(""),
    documentoTipo: text("documento_tipo").notNull().default(""),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    submittedAt: integer("submitted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("residencia_terms_token_unique").on(t.token)],
);

// NOVA — pedidos de ativacao manual (antes so existia o status
// "pendente_manual" no assinante; agora o pedido fica registrado).
export const manualActivations = sqliteTable("manual_activations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull(),
  message: text("message").notNull().default(""),
  status: text("status", { enum: ["pendente", "resolvida"] })
    .notNull()
    .default("pendente"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — seguranca (2FA por e-mail + limite de tentativas de login).
// subscribers.two_factor_enabled: 0 = desligado (padrao; o login atual
// de ninguem muda), 1 = ligado (o login passa a pedir o codigo de
// 6 digitos enviado ao e-mail do assinante).
export const loginAttempts = sqliteTable("login_attempts", {
  // Chave: "login:email:<email>" ou "login:ip:<ip>".
  key: text("key").primaryKey(),
  failedCount: integer("failed_count").notNull().default(0),
  lockCount: integer("lock_count").notNull().default(0),
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  lastFailedAt: integer("last_failed_at", { mode: "timestamp_ms" }),
});

export const twoFactorCodes = sqliteTable("two_factor_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberId: integer("subscriber_id").notNull(),
  email: text("email").notNull(),
  // purpose: "login" (codigo do login) ou "enable" (codigo de ativacao).
  purpose: text("purpose").notNull().default("login"),
  // SHA-256 do codigo de 6 digitos — o codigo em texto puro nunca e
  // guardado no banco (so vai no e-mail e, em teste local, no log).
  codeHash: text("code_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  used: integer("used").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// NOVA — Gerenciador Tiro Fácil WhatsApp (guia "Clube de Tiro",
// 11/12/2026): atendimento por setor no WhatsApp do clube, pela
// Cloud API oficial da Meta. Escopo fechado (ver
// ~/workspace/especificacao-whatsapp-setores-clube.md): menu de
// escolha de setor, roteamento por setor, caixa por setor e
// transferência entre setores. Nada de multi-assinante aqui: cada
// assinante conecta o SEU número e só vê as conversas dele.
// O token da Cloud API e os segredos do webhook ficam CIFRADOS
// (AES-256-GCM, mesmo padrão da senha gov.br em processos.ts) e
// nunca voltam para o cliente em texto puro.
export const whatsappConfigs = sqliteTable(
  "whatsapp_configs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    // Número do clube com DDI (só dígitos, ex.: 5522999998888).
    numero: text("numero").notNull().default(""),
    phoneNumberId: text("phone_number_id").notNull().default(""),
    wabaId: text("waba_id").notNull().default(""),
    // Token da Cloud API cifrado; "" = ainda não conectado.
    tokenEnc: text("token_enc").notNull().default(""),
    // Segredo de verificação do webhook (hub.verify_token), cifrado.
    verifyTokenEnc: text("verify_token_enc").notNull().default(""),
    // App Secret da Meta (validação X-Hub-Signature-256), cifrado.
    appSecretEnc: text("app_secret_enc").notNull().default(""),
    // Validade do token da Cloud API (só o Embedded Signup preenche;
    // conexão manual = null, sem validade conhecida).
    tokenExpiresAt: integer("token_expires_at", { mode: "timestamp_ms" }),
    connectedAt: integer("connected_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("whatsapp_configs_subscriber_email_unique").on(t.subscriberEmail)],
);

// Setores de atendimento do clube (editáveis pelo responsável:
// renomear, criar, excluir, mudar a ordem, definir quem atende).
// Padrão na primeira abertura: Vendas, Processos, Atendimento.
export const whatsappSectors = sqliteTable("whatsapp_sectors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull(),
  nome: text("nome").notNull(),
  // Ordem no menu que o cliente recebe (0 = primeiro).
  ordem: integer("ordem").notNull().default(0),
  // Quem atende o setor (nome da pessoa / computador) — texto livre.
  atendente: text("atendente").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Uma conversa = um cliente (número) falando com o número do clube.
// sectorId null = fila "Sem setor" (cliente ainda não escolheu).
export const whatsappConversations = sqliteTable(
  "whatsapp_conversations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    clienteNumero: text("cliente_numero").notNull(),
    clienteNome: text("cliente_nome").notNull().default(""),
    sectorId: integer("sector_id"),
    // Quando o menu de setores foi enviado pela última vez.
    menuSentAt: integer("menu_sent_at", { mode: "timestamp_ms" }),
    // Última mensagem DO CLIENTE (abre a janela de 24h da Meta).
    lastClientMessageAt: integer("last_client_message_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("whatsapp_conversations_subscriber_cliente_unique").on(
      t.subscriberEmail,
      t.clienteNumero,
    ),
  ],
);

export const whatsappMessages = sqliteTable(
  "whatsapp_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    conversationId: integer("conversation_id").notNull(),
    direction: text("direction", { enum: ["entrada", "saida"] }).notNull(),
    body: text("body").notNull().default(""),
    // ID da mensagem no WhatsApp (wamid): idempotência do webhook.
    waMessageId: text("wa_message_id").notNull().default(""),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("whatsapp_messages_wa_id_unique").on(t.waMessageId)],
);

// Histórico de transferências entre setores (quem, de onde, para onde,
// quando). A conversa transferida chega no outro setor com a marcação
// "Transferida de [setor de origem]".
export const whatsappTransfers = sqliteTable("whatsapp_transfers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id").notNull(),
  fromSectorId: integer("from_sector_id"),
  toSectorId: integer("to_sector_id").notNull(),
  byEmail: text("by_email").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// CAC News (pedido do Felipe, 11/12/2026): notícias diárias sobre CAC e
// reação a assalto, buscadas no Google Notícias (RSS, sem chave) e guardadas
// aqui. A URL é a chave — a mesma notícia nunca entra duas vezes.
// ---------------------------------------------------------------------------
export const cacNews = sqliteTable(
  "cac_news",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    category: text("category", { enum: ["cac", "reacao", "livre"] }).notNull(),
    source: text("source").notNull().default(""),
    url: text("url").notNull(),
    // Foto da notícia (og:image da página da fonte), buscada pelo
    // servidor na atualização diária — pedido do Felipe em 13/12/2026.
    imageUrl: text("image_url").notNull().default(""),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }).notNull(),
    fetchedAt: integer("fetched_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("cac_news_url_unique").on(t.url)],
);

// ---------------------------------------------------------------------------
// Documentos do instrutor (pedido do Felipe, 13/12/2026): CRAF das armas,
// guias de trânsito, certificado de instrutor e portaria de publicação,
// anexados pelo assinante e acessíveis a qualquer momento na guia
// Documentos. Arquivo em uploads/documentos/ (NUNCA público: só o dono,
// logado, abre — ver index.ts e routes.ts). A validade alimenta o aviso
// de vencimento da guia de trânsito (37 dias de antecedência).
// ---------------------------------------------------------------------------
export const subscriberDocuments = sqliteTable("subscriber_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberId: integer("subscriber_id").notNull(),
  email: text("email").notNull().default(""),
  tipo: text("tipo", {
    enum: ["craf", "craf_sinarm", "guia_transito", "porte_instrucional", "porte_defesa", "certificado_instrutor", "portaria", "outro"],
  }).notNull(),
  titulo: text("titulo").notNull().default(""),
  arquivoPath: text("arquivo_path").notNull(),
  arquivoNome: text("arquivo_nome").notNull().default(""),
  contentType: text("content_type").notNull().default("application/pdf"),
  // Validade (data, AAAA-MM-DD); vazia quando o documento não vence.
  validade: text("validade").notNull().default(""),
  criadoEm: integer("criado_em", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Verificação diária das fontes oficiais (pedido do Felipe, 11/12/2026):
// o servidor confere 1x por dia se as páginas-índice da PF mudaram
// (listas de credenciados, editais, normas) e avisa o dono para revisar.
// NADA aqui publica dado sozinho: "changed" só diz que a fonte mudou e
// precisa de conferência humana — as listas trazem CPF que nunca pode ser
// republicado e os arquivos mudam de nome (ex.: RJ armeiros é
// `rj-lista-atualizada-de-armeiros-2.pdf`, não o padrão). A CAC News não
// está aqui: notícia entra sozinha todo dia (ver server/src/cacNews.ts).
// `fingerprint` = hash do conteúdo na última verificação;
// `reviewedFingerprint` = hash da última versão já conferida pelo dono.
// "changed" = os dois diferem. "Já revisei" iguala os dois.
// ---------------------------------------------------------------------------
export const updateChecks = sqliteTable(
  "update_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    key: text("key").notNull(),
    label: text("label").notNull(),
    url: text("url").notNull(),
    status: text("status", { enum: ["ok", "changed", "erro"] })
      .notNull()
      .default("ok"),
    detail: text("detail").notNull().default(""),
    fingerprint: text("fingerprint").notNull().default(""),
    reviewedFingerprint: text("reviewed_fingerprint").notNull().default(""),
    lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
    lastChangedAt: integer("last_changed_at", { mode: "timestamp_ms" }),
    acknowledgedAt: integer("acknowledged_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("update_checks_key_unique").on(t.key)],
);

// CAMPANHA MENSAL DE COMPETIÇÃO — guia Clube de Tiro > Competições
// (pedido do Felipe, 11/12/2026): campanha de 1 mês com 1 prova por
// semana (4 provas). O instrutor cria a campanha e compartilha o link
// público (token, multiuso, válido até o fim do mês); o atirador se
// inscreve pelo link com nome, CR, modelo da arma e calibre — SEM CPF,
// por decisão do Felipe — em dois passos (11/12/2026): primeiro a
// inscrição, de casa; depois da prova, a pontuação com a foto do alvo
// (obrigatória) pelo link pessoal /?resultado=<token>. Um CR vale uma
// inscrição por prova da semana (a duplicata é bloqueada em código,
// ignorando inscrição rejeitada, para o atirador poder enviar de novo
// depois da correção). A pontuação só entra no ranking depois que o
// instrutor aprova no painel.
export const campanhasCompeticao = sqliteTable(
  "campanhas_competicao",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    token: text("token").notNull(),
    nome: text("nome").notNull(),
    mes: text("mes").notNull(), // "YYYY-MM"
    clube: text("clube").notNull().default(""),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("campanhas_competicao_token_unique").on(t.token)],
);

export const campanhaSemanas = sqliteTable("campanha_semanas", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campanhaId: integer("campanha_id").notNull(),
  numero: integer("numero").notNull(), // 1 a 4
  nome: text("nome").notNull(),
  modalidade: text("modalidade").notNull().default(""),
  data: text("data").notNull(), // "YYYY-MM-DD" — data da prova
  encerramento: text("encerramento").notNull(), // "YYYY-MM-DD" — prazo de envio
});

export const campanhaInscricoes = sqliteTable(
  "campanha_inscricoes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campanhaId: integer("campanha_id").notNull(),
    semanaId: integer("semana_id").notNull(),
    nome: text("nome").notNull(),
    cr: text("cr").notNull(),
    crNorm: text("cr_norm").notNull(),
    armaModelo: text("arma_modelo").notNull().default(""),
    calibre: text("calibre").notNull().default(""),
    // Categorias de armas (11/12/2026): tipo + ação + calibre da
    // inscrição; categoria é preenchida pelo servidor na gravação
    // (vazia em envios antigos = "Sem categoria").
    tipoArma: text("tipo_arma").notNull().default(""),
    acaoArma: text("acao_arma").notNull().default(""),
    categoria: text("categoria").notNull().default(""),
    pontos: text("pontos").notNull().default(""),
    fotoPath: text("foto_path").notNull().default(""),
    // Link pessoal do resultado (dois passos, 11/12/2026): o atirador
    // recebe /?resultado=<resultado_token> ao se inscrever e envia a
    // pontuação com a foto do alvo depois da prova. Inscrições
    // antigas ficam com o token vazio.
    resultadoToken: text("resultado_token").notNull().default(""),
    // "inscrito" = inscrição feita, aguardando o resultado;
    // "pendente" = resultado enviado, aguardando aprovação.
    status: text("status", { enum: ["inscrito", "pendente", "aprovada", "rejeitada"] })
      .notNull()
      .default("pendente"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("campanha_inscricoes_semana_cr_idx").on(t.semanaId, t.crNorm),
    index("campanha_inscricoes_resultado_token_idx").on(t.resultadoToken),
  ],
);

// Ajustes da tabela de calibres, por assinante (11/12/2026): o
// instrutor pode adicionar ou corrigir um calibre, porque a
// classificação permitido/restrito muda por decreto. O ajuste vence a
// tabela padrão do código para aquele calibre e contexto (curta =
// pistola/revólver; longa_repeticao = carabina/fuzil de repetição;
// espingarda = calibre do chumbo).
export const campanhaCalibres = sqliteTable(
  "campanha_calibres",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    calibre: text("calibre").notNull(),
    contexto: text("contexto", { enum: ["curta", "longa_repeticao", "espingarda"] }).notNull(),
    classe: text("classe", { enum: ["permitido", "restrito"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("campanha_calibres_assinante_calibre_contexto_unique").on(
      t.subscriberEmail,
      t.calibre,
      t.contexto,
    ),
  ],
);

// Prova Interna Chá de Fraldas (26/12/2026): lançamentos do ranking
// interno, por conta do assinante/IAT. Tempo em milissegundos e
// pontuação decimal para ordenar maior pontuação e, no empate,
// menor tempo.
export const provaChaFraldasLancamentos = sqliteTable(
  "prova_cha_fraldas_lancamentos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    subscriberEmail: text("subscriber_email").notNull(),
    nome: text("nome").notNull(),
    categoria: text("categoria").notNull().default(""),
    tempoMs: integer("tempo_ms").notNull(),
    pontuacao: real("pontuacao").notNull(),
    penalidade: real("penalidade").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  },
  (t) => [index("prova_cha_fraldas_assinante_idx").on(t.subscriberEmail)],
);


// ---------------------------------------------------------------------------
// Aplicativo do atleta + Competições do clube (aprovado por Felipe,
// 27/12/2026). Conta do atleta é global (uma só para vários clubes);
// vínculo, competições e inscrições são isolados por subscriber_email
// (tenant = conta Secretaria do clube). Documentos são privados do
// atleta: o clube vê validade/status, nunca o arquivo nesta fase.
// ---------------------------------------------------------------------------
export const athletes = sqliteTable("athletes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  nome: text("nome").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  senhaHash: text("senha_hash").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athletes_email_unique").on(t.email)]);

export const athleteSessions = sqliteTable("athlete_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tokenHash: text("token_hash").notNull().unique(),
  athleteId: integer("athlete_id").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  // Trava por aparelho/perfil (28/12/2026): sessão amarrada ao
  // aparelho, com tolerância de 15 minutos após segundo plano.
  deviceId: text("device_id").notNull().default(""),
  securityLocked: integer("security_locked").notNull().default(0),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
  backgroundAt: integer("background_at", { mode: "timestamp_ms" }),
  unlockedUntil: integer("unlocked_until", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_sessions_token_unique").on(t.tokenHash), index("athlete_sessions_athlete_idx").on(t.athleteId)]);

// PIN + Face ID/passkey do aplicativo do atleta, por aparelho/perfil.
export const athleteSecurityDevices = sqliteTable("athlete_security_devices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  deviceId: text("device_id").notNull(),
  enabled: integer("enabled").notNull().default(0),
  pinHash: text("pin_hash").notNull().default(""),
  passkeysJson: text("passkeys_json").notNull().default("[]"),
  pinAttempts: integer("pin_attempts").notNull().default(0),
  pinBlockedUntil: integer("pin_blocked_until", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_security_device_unique").on(t.athleteId, t.deviceId), index("athlete_security_athlete_idx").on(t.athleteId)]);

export const athleteClubMemberships = sqliteTable("athlete_club_memberships", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  subscriberEmail: text("subscriber_email").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_club_membership_unique").on(t.athleteId, t.subscriberEmail), index("athlete_club_subscriber_idx").on(t.subscriberEmail)]);

export const athleteWeapons = sqliteTable("athlete_weapons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  categoria: text("categoria").notNull(),
  especificacao: text("especificacao").notNull().default(""),
  calibre: text("calibre").notNull().default(""),
  tipoArma: text("tipo_arma").notNull().default(""),
  marca: text("marca").notNull().default(""),
  modelo: text("modelo").notNull().default(""),
  numeroSerie: text("numero_serie").notNull().default(""),
  numeroSigmaSinarm: text("numero_sigma_sinarm").notNull().default(""),
  numeroRegistro: text("numero_registro").notNull().default(""),
  sistemaRegistro: text("sistema_registro").notNull().default(""),
  amparoLegal: text("amparo_legal").notNull().default(""),
  dataExpedicaoCraf: text("data_expedicao_craf").notNull().default(""),
  validadeCraf: text("validade_craf").notNull().default(""),
  crafProtocoladoAt: integer("craf_protocolado_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("athlete_weapons_athlete_idx").on(t.athleteId)]);

export const athleteDocuments = sqliteTable("athlete_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  weaponId: integer("weapon_id"),
  tipo: text("tipo", { enum: ["cr", "craf", "guia_transito"] }).notNull(),
  titulo: text("titulo").notNull().default(""),
  arquivoPath: text("arquivo_path").notNull(),
  arquivoNome: text("arquivo_nome").notNull().default(""),
  contentType: text("content_type").notNull().default("application/pdf"),
  validade: text("validade").notNull().default(""),
  // Campos lidos do documento (CR/GT) e conferidos pelo atleta.
  dadosJson: text("dados_json").notNull().default("{}"),
  protocoladoAt: integer("protocolado_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("athlete_documents_athlete_idx").on(t.athleteId), index("athlete_documents_weapon_idx").on(t.weaponId)]);

export const clubCompetitions = sqliteTable("club_competitions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull(),
  nome: text("nome").notNull(),
  data: text("data").notNull().default(""),
  hora: text("hora").notNull().default(""),
  local: text("local").notNull().default(""),
  descricao: text("descricao").notNull().default(""),
  categorias: text("categorias").notNull().default("[]"),
  status: text("status", { enum: ["rascunho", "publicada", "encerrada"] }).notNull().default("rascunho"),
  // Arquitetura entre clubes: competições locais de clubes diferentes
  // com o mesmo grupo_interclube alimentam um ranking conjunto.
  escopo: text("escopo", { enum: ["clube", "interclubes"] }).notNull().default("clube"),
  grupoInterclube: text("grupo_interclube").notNull().default(""),
  regrasVideoUrl: text("regras_video_url").notNull().default(""),
  regrasVideoPath: text("regras_video_path").notNull().default(""),
  regrasVideoNome: text("regras_video_nome").notNull().default(""),
  regrasVideoTipo: text("regras_video_tipo").notNull().default(""),
  iatResponsavelNome: text("iat_responsavel_nome").notNull().default(""),
  iatResponsavelPortaria: text("iat_responsavel_portaria").notNull().default(""),
  valorCentavos: integer("valor_centavos").notNull().default(0),
  vagas: integer("vagas").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("club_competitions_subscriber_idx").on(t.subscriberEmail), index("club_competitions_interclube_idx").on(t.grupoInterclube)]);

export const clubCompetitionRegistrations = sqliteTable("club_competition_registrations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  competitionId: integer("competition_id").notNull(),
  subscriberEmail: text("subscriber_email").notNull(),
  athleteId: integer("athlete_id"),
  nome: text("nome").notNull(),
  whatsapp: text("whatsapp").notNull().default(""),
  categoria: text("categoria").notNull(),
  origemArma: text("origem_arma", { enum: ["propria", "clube"] }).notNull().default("clube"),
  weaponId: integer("weapon_id"),
  armaEspecificacao: text("arma_especificacao").notNull().default(""),
  // Modelo e calibre separados (29/12/2026): ranking/PDF mostram os
  // dois; arma cedida pelo clube exige os dois na inscrição/check-in.
  armaModelo: text("arma_modelo").notNull().default(""),
  armaCalibre: text("arma_calibre").notNull().default(""),
  status: text("status", { enum: ["inscrito", "checkin", "cancelado", "finalizado"] }).notNull().default("inscrito"),
  checkinAt: integer("checkin_at", { mode: "timestamp_ms" }),
  tempoMs: integer("tempo_ms"),
  pontuacao: real("pontuacao"),
  penalidade: real("penalidade").notNull().default(0),
  resultadoAt: integer("resultado_at", { mode: "timestamp_ms" }),
  fotoAlvoPath: text("foto_alvo_path").notNull().default(""),
  fotoAlvoNome: text("foto_alvo_nome").notNull().default(""),
  fotoAlvoTipo: text("foto_alvo_tipo").notNull().default(""),
  resultadoFinalizadoAt: integer("resultado_finalizado_at", { mode: "timestamp_ms" }),
  // Pagamento da inscrição (30/12/2026): Pix direto ao clube com
  // comprovante conferido na Secretaria; crédito do atleta no clube
  // pode pagar parte ou tudo. Vaga reservada até pagamentoPrazoAt.
  pagamentoStatus: text("pagamento_status").notNull().default("confirmado"),
  valorCentavos: integer("valor_centavos").notNull().default(0),
  creditoUsadoCentavos: integer("credito_usado_centavos").notNull().default(0),
  valorPixCentavos: integer("valor_pix_centavos").notNull().default(0),
  comprovantePath: text("comprovante_path").notNull().default(""),
  comprovanteNome: text("comprovante_nome").notNull().default(""),
  comprovanteTipo: text("comprovante_tipo").notNull().default(""),
  pagamentoPrazoAt: integer("pagamento_prazo_at", { mode: "timestamp_ms" }),
  pagamentoDecididoAt: integer("pagamento_decidido_at", { mode: "timestamp_ms" }),
  avisoFaltaAt: integer("aviso_falta_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [
  index("club_registrations_competition_idx").on(t.competitionId),
  index("club_registrations_athlete_idx").on(t.athleteId),
  index("club_registrations_subscriber_idx").on(t.subscriberEmail),
]);

// Financeiro das competições (30/12/2026, tabela aprovada por
// Felipe): cada inscrição paga gera um lançamento com a divisão
// fixa clube/Tiro Fácil. A parte da Tiro Fácil fica como saldo
// devido do clube para cobrança mensal posterior; cancelar a
// inscrição estorna o lançamento pendente.
export const clubCompetitionFinancialEntries = sqliteTable("club_competition_financial_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriberEmail: text("subscriber_email").notNull(),
  competitionId: integer("competition_id").notNull(),
  registrationId: integer("registration_id").notNull().unique(),
  athleteId: integer("athlete_id"),
  nome: text("nome").notNull().default(""),
  categoria: text("categoria").notNull().default(""),
  valorCentavos: integer("valor_centavos").notNull(),
  parteClubeCentavos: integer("parte_clube_centavos").notNull(),
  parteTiroFacilCentavos: integer("parte_tiro_facil_centavos").notNull(),
  status: text("status", { enum: ["pendente", "pago", "estornado"] }).notNull().default("pendente"),
  competencia: text("competencia").notNull().default(""),
  settledAt: integer("settled_at", { mode: "timestamp_ms" }),
  cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [
  uniqueIndex("club_comp_financial_registration_unique").on(t.registrationId),
  index("club_comp_financial_club_idx").on(t.subscriberEmail, t.status),
  index("club_comp_financial_competition_idx").on(t.competitionId),
]);

// Pedido de alteração de cadastro (30/12/2026): atleta edita em
// Ajustes, nada muda até a Secretaria do clube aprovar comparando
// antes/depois. Negar mantém os dados atuais.
export const athleteProfileChangeRequests = sqliteTable("athlete_profile_change_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  subscriberEmail: text("subscriber_email").notNull(),
  antesJson: text("antes_json").notNull().default("{}"),
  depoisJson: text("depois_json").notNull().default("{}"),
  status: text("status", { enum: ["pendente", "aprovado", "negado"] }).notNull().default("pendente"),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("athlete_profile_change_athlete_idx").on(t.athleteId), index("athlete_profile_change_club_idx").on(t.subscriberEmail, t.status)]);

// Registro de treino do atleta (30/12/2026): por modelo de prova,
// com data, pontuação e foto privada do alvo. Só o próprio atleta
// vê; clube nenhum acessa.
export const athleteTrainingRecords = sqliteTable("athlete_training_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  modeloId: text("modelo_id").notNull(),
  data: text("data").notNull(),
  pontuacao: real("pontuacao").notNull(),
  pontuacaoMaxima: real("pontuacao_maxima").notNull(),
  observacao: text("observacao").notNull().default(""),
  fotoPath: text("foto_path").notNull().default(""),
  fotoNome: text("foto_nome").notNull().default(""),
  fotoTipo: text("foto_tipo").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("athlete_training_athlete_idx").on(t.athleteId, t.modeloId, t.data)]);

// Espaço extra das fotos de treino (30/12/2026): sem ele, o atleta
// guarda as últimas 50 fotos; com assinatura ativa, mantém todas.
export const athleteStorageSubscriptions = sqliteTable("athlete_storage_subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull().unique(),
  plano: text("plano", { enum: ["mensal", "anual"] }).notNull().default("mensal"),
  status: text("status", { enum: ["pendente", "ativa", "atrasada", "cancelada"] }).notNull().default("pendente"),
  asaasCustomerId: text("asaas_customer_id").notNull().default(""),
  asaasSubscriptionId: text("asaas_subscription_id").notNull().default(""),
  pagoAte: integer("pago_ate", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_storage_athlete_unique").on(t.athleteId)]);

// Notificações Web Push do aplicativo do atleta (29/12/2026, pedido
// de Felipe): opt-in por aparelho, aviso de competição nova do clube
// vinculado e de ranking publicado, com posição personalizada para
// 1º, 2º e 3º de cada categoria. Eventos com chave única evitam
// envio duplicado do mesmo aviso.
export const athletePushSubscriptions = sqliteTable("athlete_push_subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent").notNull().default(""),
  deviceId: text("device_id").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_push_endpoint_unique").on(t.endpoint), index("athlete_push_athlete_idx").on(t.athleteId)]);

export const athletePushEvents = sqliteTable("athlete_push_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dedupeKey: text("dedupe_key").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("athlete_push_event_unique").on(t.dedupeKey)]);

// Chaves VAPID geradas uma vez e guardadas no banco do servidor
// (volume de dados), ou vindas de VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY.
export const athletePushConfig = sqliteTable("athlete_push_config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Crédito do atleta em um clube (30/12/2026): falta avisada antes e
// aprovada pelo clube vira saldo; próxima inscrição usa parcial ou
// total. Livro-caixa: crédito positivo, uso negativo, estorno positivo.
export const athleteClubCredits = sqliteTable("athlete_club_credits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  athleteId: integer("athlete_id").notNull(),
  subscriberEmail: text("subscriber_email").notNull(),
  registrationId: integer("registration_id"),
  tipo: text("tipo").notNull().default("credito"),
  valorCentavos: integer("valor_centavos").notNull(),
  descricao: text("descricao").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("athlete_club_credits_idx").on(t.athleteId, t.subscriberEmail)]);
