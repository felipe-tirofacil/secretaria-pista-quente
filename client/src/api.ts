// ---------------------------------------------------------------------------
// Cliente de API REST — SUBSTITUI o api.ts original do artefato, que usava
// createActionClient do @hatch/space-sdk (POST ./actions).
// Mesmos metodos e mesmos formatos de resposta do protótipo; as diferencas
// de transporte (base64 x multipart, nomes de campos) sao adaptadas aqui,
// para o App.tsx — copiado do prototipo — nao precisar mudar as chamadas.
// ---------------------------------------------------------------------------

// Sessão expirada — código padrão para todos os logins (11/12/2026):
// qualquer 401 em QUALQUER chamada autenticada significa que a sessão
// morreu no servidor. O aparelho volta a ser "não logado" (apaga as
// flags locais) e avisa o App pelo evento, que mostra a tela de login.
// Fica aqui — no transporte compartilhado por todas as guias e todas
// as contas — e não em cada tela. Sem isso, a sessão expirada deixava
// o app "logado" no cliente e a primeira lista autenticada quebrava o
// render: tela em branco em vez do login (visto no PC do clube em
// 11/12/2026). Não dispara em 403 (assinatura bloqueada — tem tela
// própria de renovação) nem em erro de login (que volta 200/429).
function sessaoExpirada() {
  try {
    localStorage.removeItem("iat-logged");
    localStorage.removeItem("iat-email");
  } catch { /* sem localStorage: segue sem gravar */ }
  window.dispatchEvent(new Event("spq-sessao-expirada"));
}

async function post(path: string, body?: unknown): Promise<any> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) sessaoExpirada();
  return res.json();
}

async function postForm(path: string, form: FormData): Promise<any> {
  // "Failed to fetch" cru é o que o cliente viu ao enviar o termo
  // gov.br (10/12/2026): o fetch joga TypeError quando a conexão cai
  // no meio do upload (foto grande no 4G, por exemplo) e o res.json()
  // joga quando o servidor devolve algo que não é JSON. Nos dois
  // casos, devolver uma mensagem em português em vez do texto cru.
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", body: form });
  } catch {
    throw new Error("Falha de conexão ao enviar. Confira a internet e toque em Enviar de novo.");
  }
  if (res.status === 401) sessaoExpirada();
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new Error("O servidor respondeu de forma inesperada. Toque em Enviar de novo.");
  }
  try {
    return await res.json();
  } catch {
    throw new Error("O servidor respondeu de forma inesperada. Toque em Enviar de novo.");
  }
}

async function get(path: string): Promise<any> {
  const res = await fetch(path);
  if (res.status === 401) sessaoExpirada();
  return res.json();
}

async function del(path: string): Promise<any> {
  const res = await fetch(path, { method: "DELETE" });
  if (res.status === 401) sessaoExpirada();
  return res.json();
}

function base64ToFile(b64: string, filename: string, type: string): File {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type });
}

// --- Limite de dispositivos por assinante (11/12/2026) -------------------
// O limite e POR DISPOSITIVO, nunca por IP: cada aparelho tem um
// identificador proprio, gerado aqui e guardado em localStorage
// (`spq_device_id`). Ele viaja no login (deviceId) e o servidor guarda
// so o SHA-256 dele. Limpar o navegador gera um identificador novo —
// e o aparelho passa a contar como outro (o antigo continua na lista
// em Configuracoes e pode ser desconectado la).
export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem("spq_device_id");
    if (existing) return existing;
    const id =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `spq-${Date.now()}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    localStorage.setItem("spq_device_id", id);
    return id;
  } catch {
    return `spq-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export function detectDeviceTipo(): "computador" | "celular" {
  try {
    return /Mobi|Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      ? "celular"
      : "computador";
  } catch {
    return "computador";
  }
}

export const api = {
  login: (args: { email: string; password: string }) =>
    post("/api/login", { ...args, deviceId: getDeviceId(), deviceTipo: detectDeviceTipo() }),
  loginVerify2fa: (args: { email: string; code: string }) =>
    post("/api/login/verify-2fa", { ...args, deviceId: getDeviceId(), deviceTipo: detectDeviceTipo() }),
  loginResend2fa: (args: { email: string }) =>
    post("/api/login/resend-2fa", args),
  logout: () => post("/api/logout"),
  // --- Dispositivos conectados (limite por assinante, 11/12/2026) --------
  // Lista os aparelhos (tipo, nome editavel, ultimo acesso), renomeia,
  // desconecta (libera a vaga) e prepara o upgrade pago (R$ 10,77/mes
  // por dispositivo, via Asaas — checkout ainda nao ligado, ver
  // server/src/asaas.ts). liberarVaga e para quem esta travado na tela
  // "Limite de acessos", sem estar logado (confirma com a senha).
  listDevices: async () =>
    get(`/api/devices?deviceId=${encodeURIComponent(getDeviceId())}&deviceTipo=${detectDeviceTipo()}`),
  // --- Admin: lista e contagem de assinantes (so o dono, 11/12/2026) ------
  // O servidor so responde para o e-mail do Felipe (ou x-admin-token);
  // qualquer outro assinante recebe 403. A tela so e montada para ele.
  listSubscribers: async () => get("/api/admin/subscribers"),
  // --- Admin: verificação diária das fontes oficiais (só o dono, 11/12/2026)
  // Lista as fontes vigiadas (listas de credenciados, editais, normas) com
  // o status da última verificação; "Já revisei" limpa o aviso de mudança;
  // "Verificar agora" força a rodada (CAC News + fontes) na hora.
  listUpdateChecks: async () => get("/api/admin/update-checks"),
  acknowledgeUpdateCheck: (key: string) =>
    post(`/api/admin/update-checks/${encodeURIComponent(key)}/acknowledge`, {}),
  runUpdateChecks: async () => post("/api/admin/update-checks/run", {}),
  renameDevice: (id: number, nome: string) =>
    post(`/api/devices/${id}/renomear`, { nome }),
  disconnectDevice: (id: number) =>
    post(`/api/devices/${id}/desconectar`, {}),
  requestDeviceUpgrade: (tipo: "computador" | "celular") =>
    post("/api/devices/upgrade", { tipo }),
  // --- Guia do Armeiro: anexar manual para revisão (11/12/2026) ------
  // O PDF vai para revisão e não publica nada direto.
  anexarManualArmeiro: (form: FormData) => postForm("/api/armeiro/manual", form),
  // --- Ajuda flutuante: falar com o SAC (11/12/2026) ------------------
  // Bug, correção de informação ou sugestão de melhoria — vai por e-mail
  // para suporte@tirofacil.com.br. O SAC só responde por e-mail.
  enviarAjudaSac: (args: { tipo: string; mensagem: string; contato?: string }) =>
    post("/api/ajuda/sac", args),
  liberarVaga: (args: { email: string; password: string; deviceId: number }) =>
    post("/api/login/liberar-vaga", args),
  // O prototipo recebe {found, status, plano, nome}; /api/me devolve
  // {ok, email, nome, status, plano, accessUntil, twoFactorEnabled}.
  // Sessão expirada (401) volta {ok:false} SEM status — found:false,
  // para o App voltar ao login. Assinatura bloqueada (403) volta
  // {ok:false} COM status — found:true com o status, para o App
  // mostrar a tela de renovação em vez de deslogar (11/12/2026: sem
  // essa distinção o bloqueado também caía na tela em branco).
  getMySubscription: async (args?: { email?: string }) => {
    const me = await get("/api/me");
    if (!me) {
      return { found: false, status: "", plano: "", nome: "", twoFactorEnabled: false, securityCardDismissed: false, accessUntil: null as string | null };
    }
    if (me.ok === false && !me.status) {
      return { found: false, status: "", plano: "", nome: "", twoFactorEnabled: false, securityCardDismissed: false, accessUntil: null as string | null };
    }
    return { found: true, status: me.status ?? "", plano: me.plano ?? "", nome: me.nome ?? "", twoFactorEnabled: !!me.twoFactorEnabled, securityCardDismissed: !!me.securityCardDismissed, accessUntil: me.accessUntil ?? null };
  },
  dismissSecurityCard: () => post("/api/me/dismiss-security-card"),
  showSecurityCard: () => post("/api/me/show-security-card"),
  changePassword: (args: { currentPassword: string; newPassword: string }) =>
    post("/api/me/change-password", args),
  updateName: (args: { nome: string }) => post("/api/me/nome", args),
  enable2fa: (args: { password: string }) => post("/api/2fa/enable", args),
  confirm2fa: (args: { code: string }) => post("/api/2fa/confirm", args),
  disable2fa: (args: { password: string }) => post("/api/2fa/disable", args),
  requestFirstAccess: (args: { email: string }) =>
    post("/api/request-first-access", args),
  // O prototipo manda `newPassword`; o servidor espera `password`.
  setPassword: (args: { email: string; token: string; newPassword: string }) =>
    post("/api/set-password", { email: args.email, token: args.token, password: args.newPassword }),
  requestManualActivation: (args: { email: string; nome?: string; message?: string }) =>
    post("/api/request-manual-activation", { email: args.email, message: args.message ?? args.nome ?? "" }),
  listCirculars: async (_args?: Record<string, unknown>) => get("/api/circulars"),
  // CAC News — notícias diárias sobre CAC e reação a assalto.
  listCacNews: async (_args?: Record<string, unknown>) => get("/api/cac-news"),
  refreshCacNews: async (_args?: Record<string, unknown>) => post("/api/cac-news/refresh", {}),
  getNewsInterests: async () => get("/api/cac-news/interests"),
  // Documentos do instrutor (13/12/2026)
  listDocumentos: async () => get("/api/documentos"),
  addDocumento: async (args: {
    tipo: string;
    titulo: string;
    validade: string;
    arquivoNome: string;
    dataBase64: string;
  }) => post("/api/documentos", args),
  deleteDocumento: async (id: number) => del(`/api/documentos/${id}`),
  saveNewsInterests: async (selecionados: string[], livres: string[] = []) =>
    post("/api/cac-news/interests", { selecionados, livres }),
  // O prototipo manda {filename, dataBase64}; o servidor recebe multipart.
  submitCircular: (args: { filename: string; dataBase64: string }) => {
    const file = base64ToFile(args.dataBase64, args.filename, "application/pdf");
    const form = new FormData();
    form.append("file", file);
    return postForm("/api/circulars", form);
  },
  getMyPage: async (_args?: Record<string, unknown>) => get("/api/page"),
  saveInstructorPage: (args: Record<string, unknown>) =>
    post("/api/page", args),
  // --- Página de despachante (mesmo cadastro do Google Forms, dentro
  // da Secretaria; fotos sobem pela rota generica photo-raw) -----------
  getDispatcherPage: async (_args?: Record<string, unknown>) => get("/api/dispatcher-page"),
  saveDispatcherPage: (args: Record<string, unknown>) =>
    post("/api/dispatcher-page", args),
  // --- Google Drive do despachante ---------------------------------------
  // Conectar e o navegador inteiro para o Google (GET /api/drive/connect
  // redireciona); na volta o servidor redireciona para /?drive=conectado.
  getDriveStatus: async (_args?: Record<string, unknown>) => get("/api/drive/status"),
  disconnectDrive: () => post("/api/drive/disconnect"),
  saveAffiliateLink: (args: { linkAfiliado: string }) =>
    post("/api/page/affiliate-link", args),
  saveProductAffiliateLink: (args: { product: string; linkAfiliado: string }) =>
    post("/api/page/product-affiliate-link", { product: args.product, link: args.linkAfiliado }),
  // --- Página pública do cliente do despachante (hospedada aqui) --------
  getPublicDispatcherPage: (slug: string) =>
    get(`/api/public/despachante/${encodeURIComponent(slug)}`),
  uploadDispatcherAttachment: (args: {
    slug: string; cliente: string; servico: string; item: string;
    filename: string; mimeType: string; dataBase64: string;
  }) => post(`/api/public/despachante/${encodeURIComponent(args.slug)}/anexo`, {
    cliente: args.cliente, servico: args.servico, item: args.item,
    filename: args.filename, mimeType: args.mimeType, dataBase64: args.dataBase64,
  }),
  // --- Guia "Processos" — clientes e consultas na PF ----------------------
  // CPF e senha gov.br ficam CIFRADOS no banco (AES-256-GCM); a senha
  // so e gravada com o consentimento do cliente registrado. O login no
  // portal e manual, na aba aberta pelo botao "Consultar".
  listProcessos: async (_args?: Record<string, unknown>) => get("/api/processos"),
  createProcesso: (args: { nome: string; cpf?: string; tipo?: string; numeroProcesso?: string; whatsapp?: string; status?: string; observacao?: string; senhaGov?: string; consentimento?: string }) =>
    post("/api/processos", args),
  updateProcesso: (id: number, args: { nome: string; cpf?: string; tipo?: string; numeroProcesso?: string; whatsapp?: string; status?: string; observacao?: string; senhaGov?: string; consentimento?: string }) =>
    post(`/api/processos/${id}`, args),
  removeProcesso: (id: number) => post(`/api/processos/${id}/remover`, {}),
  consultarProcesso: (id: number) => post(`/api/processos/${id}/consultar`, {}),
  // Resultado lido no portal pela extensão do Chrome: salva o status e
  // a observação do cliente, com a data/hora da consulta.
  saveProcessoResultado: (id: number, args: { status?: string; observacao?: string }) =>
    post(`/api/processos/${id}/resultado`, args),
  getProcessoCredenciais: (id: number) => post(`/api/processos/${id}/credenciais`, {}),
  saveProcessosConfig: (args: { esperaMinutos: number }) =>
    post("/api/processos/config", args),
  // --- Acesso ao simulado com codigo por compra (publico, sem login) ------
  simuladoAcesso: (args: { email: string; codigo: string }) =>
    post("/api/simulado/acesso", args),
  simuladoReenviarCodigo: (args: { email: string }) =>
    post("/api/simulado/reenviar-codigo", args),
  // O prototipo manda {dataBase64} e recebe {blobKey}; o servidor guarda
  // o arquivo sem tocar no cadastro (o cadastro liga a chave ao salvar).
  uploadPagePhoto: (args: { dataBase64: string }) =>
    post("/api/page/photo-raw", args),
  requestPageCreation: async (_args?: Record<string, unknown>) => {
    const res = await post("/api/page/request-creation");
    return { ok: res.ok, message: res.message ?? "", creationStatus: res.creationStatus ?? "", createdPageUrl: res.createdPageUrl ?? "" };
  },
  // --- Clube de Tiro — Termo de Curso de Fundamentos Práticos -------------
  // Nomes do prototipo adaptados para as rotas hospedadas (mesmo retorno).
  getFixedClubName: async (_args?: Record<string, unknown>) => get("/api/club/settings"),
  saveFixedClubName: (args: { clube: string; cnpj?: string; cr?: string }) =>
    post("/api/club/settings", args),
  getClubSettings: () => get("/api/club/settings"),
  saveClubSettings: (args: { clube: string; cnpj?: string; cr?: string }) =>
    post("/api/club/settings", args),
  // Logo do clube (multipart) e assinatura cadastrada do instrutor
  // (PNG do SignaturePad em base64) — salvas por assinante.
  uploadClubLogo: (file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return postForm("/api/club/settings/logo", form);
  },
  removeClubLogo: () => {
    const form = new FormData();
    form.append("remover", "1");
    return postForm("/api/club/settings/logo", form);
  },
  saveClubSignature: (args: { dataBase64: string; nome?: string }) =>
    post("/api/club/settings/assinatura", args),
  removeClubSignature: () =>
    post("/api/club/settings/assinatura", { remover: true }),
  // Várias assinaturas: até 5 de instrutores (kind "instrutor", com o
  // nome do instrutor) e 1 do clube (kind "clube", com rótulo).
  // Com {id}, atualiza a assinatura daquele id; sem {id}, adiciona.
  saveClubSignatureExtra: (args: { id?: number; kind: "instrutor" | "clube"; nome?: string; rotulo?: string; dataBase64?: string }) =>
    post("/api/club/settings/assinaturas", args),
  removeClubSignatureById: (id: number) =>
    post("/api/club/settings/assinaturas/remover", { id }),
  createCourseTerm: (args: { whatsapp: string }) =>
    post("/api/club/terms", args),
  listCourseTerms: async (_args?: Record<string, unknown>) => get("/api/club/terms"),
  getCourseTermDetail: (args: { id: number }) =>
    get(`/api/club/terms/${args.id}`),
  expireCourseTerm: (args: { id: number }) =>
    post(`/api/club/terms/${args.id}/close`),
  closeCourseTerm: (args: { id: number }) =>
    post(`/api/club/terms/${args.id}/close`),
  // PDF do termo com assinatura digital ICP (A1): o PDF já assinado é
  // gerado e assinado no navegador (ver IcpTermoSign.tsx) e só ele sobe.
  // O .pfx e a senha nunca passam por aqui.
  uploadTermoPdfAssinadoIcp: (id: number, file: File, signerName: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("signerName", signerName);
    return postForm(`/api/club/terms/${id}/pdf-assinado-icp`, form);
  },
  // --- Gerenciador Tiro Fácil WhatsApp (guia "Clube de Tiro") ------------
  // O token da Cloud API nunca volta do servidor — só "conectado / não".
  getWhatsAppConfig: () => get("/api/whatsapp/config"),
  getWhatsAppSignupConfig: () => get("/api/whatsapp/signup/config"),
  exchangeWhatsAppSignup: (args: { code: string; wabaId?: string; phoneNumberId?: string }) =>
    post("/api/whatsapp/signup/exchange", args),
  saveWhatsAppConfig: (args: { numero: string; phoneNumberId: string; wabaId: string; token?: string; verifyToken?: string; appSecret?: string }) =>
    post("/api/whatsapp/config", args),
  disconnectWhatsApp: () => post("/api/whatsapp/disconnect"),
  listWhatsAppSectors: () => get("/api/whatsapp/sectors"),
  saveWhatsAppSectors: (args: { sectors: { id?: number; nome: string; atendente?: string }[] }) =>
    post("/api/whatsapp/sectors", args),
  listWhatsAppConversations: (sector?: string) =>
    get(`/api/whatsapp/conversations${sector ? `?sector=${encodeURIComponent(sector)}` : ""}`),
  getWhatsAppConversation: (args: { id: number }) =>
    get(`/api/whatsapp/conversations/${args.id}`),
  replyWhatsApp: (args: { id: number; text: string }) =>
    post(`/api/whatsapp/conversations/${args.id}/reply`, { text: args.text }),
  sendWhatsAppTemplate: (args: { id: number; template: string; language?: string }) =>
    post(`/api/whatsapp/conversations/${args.id}/template`, { template: args.template, language: args.language ?? "pt_BR" }),
  transferWhatsApp: (args: { id: number; sectorId: number | null }) =>
    post(`/api/whatsapp/conversations/${args.id}/transfer`, { sectorId: args.sectorId }),
  resendWhatsAppMenu: (args: { id: number }) =>
    post(`/api/whatsapp/conversations/${args.id}/menu`),
  // --- Página pública do termo (link único, sem login) --------------------
  getCourseTermByToken: (args: { token: string }) =>
    get(`/api/public/term/${encodeURIComponent(args.token)}`),
  submitCourseTerm: (args: {
    token: string;
    nome: string;
    cpf: string;
    aceite: boolean;
    documentoNome: string;
    documentoBase64: string;
    documentoVersoNome: string;
    documentoVersoBase64: string;
    assinaturaBase64: string;
  }) => {
    const tipoDe = (nome: string) => nome.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg";
    const file = base64ToFile(args.documentoBase64, args.documentoNome, tipoDe(args.documentoNome));
    const verso = base64ToFile(args.documentoVersoBase64, args.documentoVersoNome, tipoDe(args.documentoVersoNome));
    const assinatura = base64ToFile(args.assinaturaBase64, "assinatura.png", "image/png");
    const form = new FormData();
    form.append("nome", args.nome);
    form.append("cpf", args.cpf);
    form.append("aceite", "true");
    form.append("documento", file);
    form.append("documentoVerso", verso);
    form.append("assinatura", assinatura);
    return postForm(`/api/public/term/${encodeURIComponent(args.token)}/submit`, form);
  },
  getPublicTerm: (token: string) =>
    get(`/api/public/term/${encodeURIComponent(token)}`),
  submitPublicTerm: (args: {
    token: string;
    nome: string;
    cpf: string;
    documento: File;
    assinatura: File;
  }) => {
    const form = new FormData();
    form.append("nome", args.nome);
    form.append("cpf", args.cpf);
    form.append("aceite", "true");
    form.append("documento", args.documento);
    form.append("assinatura", args.assinatura);
    return postForm(`/api/public/term/${encodeURIComponent(args.token)}/submit`, form);
  },
  // --- Despachante — Termo de autorização gov.br (mesmo fluxo do
  // termo do curso) ---------------------------------------------------
  // Nome e assinatura do(a) despachante fixados uma vez só; o termo
  // nasce só com o WhatsApp do cliente e volta preenchido ao painel.
  getGovTermSettings: () => get("/api/dispatcher/terms/settings"),
  saveGovTermSettings: (args: { despachante: string; identTipo?: string; identNumero?: string; clubeCr?: string }) =>
    post("/api/dispatcher/terms/settings", args),
  saveGovTermSignature: (args: { dataBase64: string }) =>
    post("/api/dispatcher/terms/settings/assinatura", args),
  removeGovTermSignature: () =>
    post("/api/dispatcher/terms/settings/assinatura", { remover: true }),
  // Logo do(a) despachante / clube de tiro / instrutor.
  uploadGovTermLogo: (file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return postForm("/api/dispatcher/terms/settings/logo", form);
  },
  removeGovTermLogo: () => {
    const form = new FormData();
    form.append("remover", "1");
    return postForm("/api/dispatcher/terms/settings/logo", form);
  },
  // PDF do termo gov.br com assinatura digital ICP do clube de tiro
  // (certificado A1) — mesmo fluxo do Termo de Curso.
  uploadGovTermPdfAssinadoIcp: (id: number, file: File, signerName: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("signerName", signerName);
    return postForm(`/api/dispatcher/terms/${id}/pdf-assinado-icp`, form);
  },
  createGovTerm: (args: { whatsapp: string }) =>
    post("/api/dispatcher/terms", args),
  listGovTerms: async (_args?: Record<string, unknown>) => get("/api/dispatcher/terms"),
  getGovTermDetail: (args: { id: number }) =>
    get(`/api/dispatcher/terms/${args.id}`),
  closeGovTerm: (args: { id: number }) =>
    post(`/api/dispatcher/terms/${args.id}/close`),
  // --- Página pública do termo gov.br (link único, sem login) ----------
  getPublicGovTerm: (token: string) =>
    get(`/api/public/gov-term/${encodeURIComponent(token)}`),
  submitPublicGovTerm: (args: {
    token: string;
    nome: string;
    cpf: string;
    assinatura: File;
    documento: File;
  }) => {
    const form = new FormData();
    form.append("nome", args.nome);
    form.append("cpf", args.cpf);
    form.append("aceite", "true");
    form.append("assinatura", args.assinatura);
    form.append("documento", args.documento);
    return postForm(`/api/public/gov-term/${encodeURIComponent(args.token)}/submit`, form);
  },
  // Devolução do PDF assinado no Assinador oficial do gov.br
  // (assinador.iti.br). Integração direta com a API de assinatura do
  // gov.br não existe para empresa privada — só para órgãos públicos.
  submitPublicGovTermGovBr: (args: {
    token: string;
    nome: string;
    cpf: string;
    arquivo: File;
    documento: File;
  }) => {
    const form = new FormData();
    form.append("nome", args.nome);
    form.append("cpf", args.cpf);
    form.append("aceite", "true");
    form.append("arquivo", args.arquivo);
    form.append("documento", args.documento);
    return postForm(`/api/public/gov-term/${encodeURIComponent(args.token)}/submit-govbr`, form);
  },
  // --- Despachante — Declaração de residência (mesmo fluxo do termo
  // gov.br): o despachante informa só o WhatsApp do cliente, a
  // declaração vai pelo WhatsApp e volta preenchida ao painel.
  createResidenciaTerm: (args: { whatsapp: string }) =>
    post("/api/dispatcher/residencia-terms", args),
  listResidenciaTerms: async (_args?: Record<string, unknown>) => get("/api/dispatcher/residencia-terms"),
  getResidenciaTermDetail: (args: { id: number }) =>
    get(`/api/dispatcher/residencia-terms/${args.id}`),
  closeResidenciaTerm: (args: { id: number }) =>
    post(`/api/dispatcher/residencia-terms/${args.id}/close`),
  // --- Página pública da Declaração de residência (link único, sem login)
  getPublicResidenciaTerm: (token: string) =>
    get(`/api/public/residencia-term/${encodeURIComponent(token)}`),
  submitPublicResidenciaTerm: (args: {
    token: string;
    declaranteNome: string; declaranteCpf: string; declaranteRg: string;
    declaranteCondicao: string; declaradoNome: string; declaradoCpf: string;
    declaradoRg: string; logradouro: string; numero: string; complemento: string;
    bairro: string; cidade: string; uf: string; cep: string; vinculo: string;
    resideDesde: string;
    documento: File;
  }) => {
    const form = new FormData();
    form.append("declaranteNome", args.declaranteNome);
    form.append("declaranteCpf", args.declaranteCpf);
    form.append("declaranteRg", args.declaranteRg);
    form.append("declaranteCondicao", args.declaranteCondicao);
    form.append("declaradoNome", args.declaradoNome);
    form.append("declaradoCpf", args.declaradoCpf);
    form.append("declaradoRg", args.declaradoRg);
    form.append("logradouro", args.logradouro);
    form.append("numero", args.numero);
    form.append("complemento", args.complemento);
    form.append("bairro", args.bairro);
    form.append("cidade", args.cidade);
    form.append("uf", args.uf);
    form.append("cep", args.cep);
    form.append("vinculo", args.vinculo);
    form.append("resideDesde", args.resideDesde);
    form.append("aceite", "true");
    form.append("documento", args.documento);
    return postForm(`/api/public/residencia-term/${encodeURIComponent(args.token)}/submit`, form);
  },
  // --- Clube de Tiro — Competições e aplicativo do atleta (27/12/2026) ---
  getClubeAtletasLink: async () => get("/api/clube/atletas/link"),
  listClubeAtletas: async () => get("/api/clube/atletas"),
  listPedidosCadastroAtletas: async () => get("/api/clube/atletas/pedidos-cadastro"),
  decidirPedidoCadastroAtleta: (id: number, acao: string) => post(`/api/clube/atletas/pedidos-cadastro/${id}/${acao}`, {}),
  listClubeCompeticoes: async () => get("/api/clube/competicoes"),
  createClubeCompeticao: (args: Record<string, unknown>) => post("/api/clube/competicoes", args),
  clubeCompeticaoAcao: (id: number, acao: string) => post(`/api/clube/competicoes/${id}/${acao}`, {}),
  clubeCompeticaoInterclubes: (id: number, args: Record<string, unknown>) => post(`/api/clube/competicoes/${id}/interclubes`, args),
  salvarPixClube: (args: Record<string, unknown>) => post("/api/clube/competicoes/pix", args),
  clubeCompeticaoInscreverNaHora: (id: number, args: Record<string, unknown>) => post(`/api/clube/competicoes/${id}/inscrever-na-hora`, args),
  clubeInscricaoAcao: (id: number, acao: string, args: Record<string, unknown>) => post(`/api/clube/competicoes/inscricoes/${id}/${acao}`, args),
  // --- Clube de Tiro — Prova Interna Chá de Fraldas (26/12/2026) -----
  listChaFraldas: async (_args?: Record<string, unknown>) => get("/api/clube/prova-cha-fraldas"),
  createChaFraldas: (args: { nome: string; categoria: string; tempo: string; pontuacao: string; penalidade: string }) =>
    post("/api/clube/prova-cha-fraldas", args),
  updateChaFraldas: (args: { id: number; nome: string; categoria: string; tempo: string; pontuacao: string; penalidade: string }) =>
    post(`/api/clube/prova-cha-fraldas/${args.id}`, args),
  deleteChaFraldas: (args: { id: number }) => del(`/api/clube/prova-cha-fraldas/${args.id}`),
  clearChaFraldas: async (_args?: Record<string, unknown>) => post("/api/clube/prova-cha-fraldas/limpar", {}),
  // --- Clube de Tiro — Campanha mensal de competição (pedido do Felipe,
  // 11/12/2026): campanha de 1 mês com 1 prova por semana. O instrutor
  // cria a campanha, compartilha o link e aprova ou rejeita cada envio
  // no painel; o atirador se inscreve pelo link com nome, CR, modelo
  // da arma e calibre — SEM CPF — em dois passos: primeiro a inscrição,
  // de casa; depois da prova, a pontuação com a foto do alvo, pelo link
  // pessoal. Só a pontuação aprovada entra no ranking.
  createCampanha: (args: {
    nome: string;
    mes: string;
    clube: string;
    semanas: Array<{ nome: string; modalidade: string; data: string; encerramento: string }>;
  }) => post("/api/clube/campanhas", args),
  listCampanhas: async (_args?: Record<string, unknown>) => get("/api/clube/campanhas"),
  getCampanhaDetail: (args: { id: number }) =>
    get(`/api/clube/campanhas/${args.id}`),
  decidirInscricaoCampanha: (args: { campanhaId: number; inscricaoId: number; status: string }) =>
    post(`/api/clube/campanhas/${args.campanhaId}/inscricoes/${args.inscricaoId}/decidir`, { status: args.status }),
  // --- Tabela de calibres da campanha (ajustes do instrutor) --------
  listCalibresCampanha: async (_args?: Record<string, unknown>) =>
    get("/api/clube/campanhas/calibres"),
  saveCalibreCampanha: (args: { calibre: string; contexto: string; classe: string }) =>
    post("/api/clube/campanhas/calibres", args),
  deleteCalibreCampanha: (args: { id: number }) =>
    del(`/api/clube/campanhas/calibres/${args.id}`),
  // --- Página pública da campanha (link multiuso, sem login) -----------
  getPublicCampanha: (token: string) =>
    get(`/api/public/campanha/${encodeURIComponent(token)}`),
  // Passo 1 — inscrição (sem pontuação e sem foto; o resultado chega
  // depois da prova, pelo link pessoal). Devolve o resultadoToken.
  submitPublicCampanhaInscricao: (args: {
    token: string;
    semanaId: number;
    nome: string;
    cr: string;
    armaModelo: string;
    calibre: string;
    tipoArma: string;
    acaoArma: string;
  }) => {
    const form = new FormData();
    form.append("semanaId", String(args.semanaId));
    form.append("nome", args.nome);
    form.append("cr", args.cr);
    form.append("armaModelo", args.armaModelo);
    form.append("calibre", args.calibre);
    form.append("tipoArma", args.tipoArma);
    form.append("acaoArma", args.acaoArma);
    return postForm(`/api/public/campanha/${encodeURIComponent(args.token)}/inscrever`, form);
  },
  // Passo 2 — resultado pelo link pessoal (pontuação + foto do alvo).
  getPublicResultado: (token: string) =>
    get(`/api/public/campanha/resultado/${encodeURIComponent(token)}`),
  submitPublicResultado: (args: { token: string; pontos: string; foto: File }) => {
    const form = new FormData();
    form.append("pontos", args.pontos);
    form.append("foto", args.foto);
    return postForm(`/api/public/campanha/resultado/${encodeURIComponent(args.token)}`, form);
  },
  // Quem perdeu o link pessoal: semana + CR devolvem o link.
  buscarInscricaoCampanha: (args: { token: string; semanaId: number; cr: string }) =>
    post(`/api/public/campanha/${encodeURIComponent(args.token)}/buscar-inscricao`, {
      semanaId: args.semanaId,
      cr: args.cr,
    }),
};
