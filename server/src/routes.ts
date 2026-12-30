// ---------------------------------------------------------------------------
// Rotas REST — substituem as 16 acoes do artefato original
// (server/src/actions.ts). Mesmos nomes, mesmos retornos, sem ctx.*:
//   login, requestFirstAccess, setPassword, requestManualActivation,
//   activateSubscriber (admin), getMySubscription, submitCircular,
//   listCirculars, uploadPagePhoto, getMyPage, saveInstructorPage,
//   saveAffiliateLink, saveProductAffiliateLink, requestPageCreation,
//   reportPageCreationOutcome (admin/interno)
//   + POST /webhooks/kiwify (em kiwify.ts, montado no index.ts)
// ---------------------------------------------------------------------------
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { dataDir, getDb } from "./db";
import * as schema from "./schema";
import {
  BLOCKED_MESSAGES,
  FIRST_ACCESS_TTL_MS,
  checkPassword,
  clearSessionCookieHeader,
  createSession,
  destroySession,
  getSessionSubscriber,
  hashPassword,
  isAccessActive,
  isAdminToken,
  normalizeEmail,
  resolveLoginEmail,
  randomToken,
  sessionCookieHeader,
  type SubscriberRow,
} from "./auth";
import { sendDispatcherPageRegistrationEmail, sendEmail, sendFirstAccessEmail, sendPageRegistrationEmail, sendTwoFactorCodeEmail, type DispatcherPageRegistrationData, type PageRegistrationData } from "./email";
import {
  checkSimuladoAccess,
  emailFromVideoToken,
  hasApprovedSimuladoPurchase,
  hasApprovedVideoPurchase,
  identifyKiwifyProduct,
  recordSimuladoPurchase,
  listSimuladoPurchases,
  cancelSimuladoAccessByEmail,
  resendSimuladoCode,
} from "./simulado";
import { listBackups, runBackup } from "./backup";
import {
  checkLoginAllowed,
  clearLoginAttempts,
  clientIp,
  createTwoFactorCode,
  invalidateTwoFactorCodes,
  lockMessage,
  loginAttemptKeyEmail,
  loginAttemptKeyIp,
  recordLoginFailure,
  verifyTwoFactorCode,
} from "./security";
import { detectImage, isPdf, saveUpload, uploadPath, uploadUrl } from "./storage";
import { LIMITE_FOTOS_TREINO, PRECOS_ESPACO_EXTRA, TAMANHO_MAX_FOTO_TREINO, espacoExtraAtivo, publicRegistroTreino, validarRegistroTreino } from "./treinosAtleta";
import { DOCUMENTO_TIPOS, isDocumentoTipo, listDocumentos } from "./documentos";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { generateInstructorPage, type PageData } from "./pageGenerator";
import {
  DRIVE_ROOT_FOLDER_NAME,
  decryptRefreshToken,
  driveAuthUrl,
  driveConfigured,
  driveAccountEmail,
  ensureDriveFolder,
  encryptRefreshToken,
  exchangeDriveCode,
  refreshDriveAccessToken,
  revokeDriveToken,
  uploadClientDocument,
  verifyDriveState,
} from "./drive";
import {
  PROCESSOS_ESPERA_PADRAO_MINUTOS,
  PROCESSOS_HUB_URL,
  PROCESSOS_TIPOS,
  cifrarCredencial,
  clampEsperaMinutos,
  decifrarCredencialSeguro,
  faltaSegundosParaProximaConsulta,
  portalUrlForTipo,
  proximaConsultaEm,
  validateProcessoInput,
} from "./processos";
import {
  LIMITE_ACESSOS_MSG,
  UPGRADE_PRECO_MENSAL,
  checkAndRegisterDevice,
  adminDeviceStatus,
  deviceSummary,
  grantManualExtraSlot,
  hashDeviceId,
  renameDevice,
  revokeDevice,
} from "./devices";
import { asaasConfigured, cancelarAssinaturaEspacoExtra, createDeviceUpgradeCheckout, criarAssinaturaEspacoExtra } from "./asaas";
import {
  disconnectWhatsApp,
  ensureDefaultSectors,
  formatRemainingMs,
  getConversationDetail,
  completeEmbeddedSignup,
  getWhatsAppConfig,
  listConversations,
  metaSignupConfig,
  publicConfig,
  saveSectors,
  saveWhatsAppConfig,
  sendMenu,
  sendTemplateReply,
  sendTextReply,
  transferConversation,
  validateConfigInput,
  whatsappWebhookUrl,
} from "./whatsapp";
import { buscarInteressesLivres, listCacNews, NEWS_INTERESTS, refreshCacNews, sanitizeCustomInterests, sanitizeInterests } from "./cacNews";
import {
  buscarCampanhaPublica,
  buscarInscricaoPorCr,
  buscarResultadoPublico,
  criarCampanha,
  decidirInscricao,
  detalheCampanha,
  gravarInscricaoPublica,
  gravarResultadoPublico,
  listarAjustesCalibres,
  listarCampanhas,
  removerAjusteCalibre,
  salvarAjusteCalibre,
  validarAjusteCalibre,
  validarInscricaoPublica,
  validarNovaCampanha,
  type NovaCampanhaInput,
} from "./campanhas";
import {
  criarChaFraldas,
  editarChaFraldas,
  excluirChaFraldas,
  limparChaFraldas,
  listarChaFraldas,
} from "./provaChaFraldas";
import {
  atletaCookieHeader, athleteDashboard, clearAtletaCookieHeader, clubByInvite,
  createAthleteSession, destroyAthleteSession, ensureClubInvite, getAthleteSession,
  getAthleteSessionContext, type AthleteRow,
  isCategoria, joinClub, loginAthlete, ordenarResultados, parseCategorias,
  normalizarDadosArmaCraf, parseNumero, parseTempoMs, publicAthlete, publicCompetition,
  publicRegistration, registerAthlete, divisaoInscricaoCompeticao, registrarFinanceiroInscricao, estornarFinanceiroInscricao, publicFinancialEntry, resumoFinanceiroCompeticoes, sanitizarDadosDocumento, resultadoInterclubeFinalizavel, validarDadosArmaCraf,
  validarInterclubes, podeProtocolarDocumento, normalizarArmaInscricao, erroArmaCedidaSemModeloCalibre, descricaoArmaInscricao, saldoCreditoAtleta, lancarCredito, expirarReservasPagamento,
} from "./atletas";
import {
  bloquearSessao, conferirPin, criarChallenge, desbloquearSessao, deviceIdValido,
  estadoTravaSessao, hashPin, hostDaRequisicao, passkeysDoAparelho, pinValido, securityDevice, sessaoPodeTrocarAparelho,
  publicSecurity, registrarSegundoPlano, tocarSessao, verificarDesbloqueioPasskey,
  verificarRegistroPasskey, type AthleteSessionRow,
} from "./atletaSeguranca";
import {
  contagemPushClube, estadoPushAtleta, notificarAtletas, notificarNovaCompeticao, notificarRankingPublicado,
  notificarTeste, pushPublicKey, removerAssinaturaPush, salvarAssinaturaPush,
} from "./atletaPush";
import { criarPedidoCadastro, decidirPedidoCadastro, publicPedido } from "./atletaCadastro";
import { parteTiroFacilComCredito, PRAZO_PAGAMENTO_MS, validarPixClube } from "./pixInscricao";
import {
  acknowledgeUpdateCheck,
  listUpdateChecks,
  runDailyUpdates,
} from "./dailyUpdates";

const RENEW_MENSAL = process.env.RENEW_MENSAL ?? "https://www.asaas.com/000/c/4m3j9j262uq5s7b3";
const RENEW_ANUAL = process.env.RENEW_ANUAL ?? "https://www.asaas.com/000/c/jvainkycnutstcdc";

export function json(data: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function loginResult(ok: boolean, status: string, message: string) {
  return { ok, status, message, renewMensal: RENEW_MENSAL, renewAnual: RENEW_ANUAL };
}

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

const RESERVED_SLUGS = new Set([
  "instrutorfelipecruz", "simulado", "despachante-demo", "demonstracao-despachante",
  "admin", "login", "api", "secretaria", "mago",
]);

// Pagina premium do Felipe Cruz: ja existe e ja esta publicada em
// tirofacil.com.br/instrutorfelipecruz (artefato premium, via
// Cloudflare), antes de existir qualquer cadastro na Secretaria.
// Por isso a Minha pagina dele NAO pode ficar "em preparacao" nem
// exigir que ele conclua o cadastro de novo ou envie as fotos de
// novo: para ele, a pagina ja esta pronta e o link e esse. So vale
// para este e-mail + este slug; nenhum outro instrutor e afetado.
const FELIPE_EMAIL = "iatfelipecruz@gmail.com";
const FELIPE_SLUG = "instrutorfelipecruz";
const FELIPE_PAGE_URL = "https://tirofacil.com.br/instrutorfelipecruz";
const FELIPE_PAGE_NOTE =
  "Sua página premium já está publicada em tirofacil.com.br/instrutorfelipecruz — não precisa concluir o cadastro de novo nem enviar as fotos de novo.";
function felipeExistingPage() {
  return {
    nome: "Felipe Cruz",
    slug: FELIPE_SLUG,
    whatsapp: "22 98838-8160",
    instagram: "@instrutorfelipecruz",
    portaria: "Port. 164/2026 DREX/SR/PF/RJ",
    cidade: "São Pedro da Aldeia",
    uf: "RJ",
    clubes: ["Clube de Tiro 7.62"],
    armas: [
      { nome: "Pistola Israelense IWI MASSADA", fotoBlobKey: "", fotoUrl: null },
      { nome: "Revólver TAURUS RT66", fotoBlobKey: "", fotoUrl: null },
      { nome: "Carabina / Fuzil CBC PUMA 24 Polegadas", fotoBlobKey: "", fotoUrl: null },
      { nome: "Espingarda CAL.12", fotoBlobKey: "", fotoUrl: null },
    ],
    linkAfiliado: "",
    affiliateLinks: {},
    fotoPerfilBlobKey: "",
    fotoCapaBlobKey: "",
    fotoPerfilUrl: "",
    fotoCapaUrl: "",
    status: "publicada",
    link: FELIPE_PAGE_URL,
    creationStatus: "pronta",
    creationNote: FELIPE_PAGE_NOTE,
    createdPageUrl: FELIPE_PAGE_URL,
    updatedAt: new Date().toISOString(),
    cadastroConcluidoEm: null,
    notificacaoCadastroEnviadaEm: null,
    // A pagina ja existe fora da Secretaria (premium publicada): o
    // cadastro aqui e so o registro dela, nao um pedido de criacao.
    paginaExistente: true,
  };
}

async function bodyJson(req: Request): Promise<Record<string, any>> {
  try {
    return (await req.json()) as Record<string, any>;
  } catch {
    return {};
  }
}

async function requireAuth(req: Request): Promise<SubscriberRow | Response> {
  const sub = await getSessionSubscriber(req);
  if (!sub) return json({ ok: false, message: "Sessão expirada. Entre de novo." }, 401);
  if (!isAccessActive(sub)) {
    return json(
      { ok: false, status: sub.status, message: BLOCKED_MESSAGES[sub.status] ?? "Assinatura não está ativa." },
      403,
    );
  }
  return sub;
}

function parseArmas(raw: unknown): { nome: string; fotoBlobKey: string }[] {
  if (typeof raw === "string") {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.map((a) => ({ nome: String(a?.nome ?? ""), fotoBlobKey: String(a?.fotoBlobKey ?? a?.fotoPath ?? "") }));
    } catch { return []; }
  }
  if (Array.isArray(raw)) return raw.map((a) => ({ nome: String(a?.nome ?? ""), fotoBlobKey: String(a?.fotoBlobKey ?? a?.fotoPath ?? "") }));
  return [];
}


// Vídeo das regras / foto do alvo (entre clubes, 27/12/2026): arquivo
// nunca público; abre para o clube dono, clube participante do grupo
// ou atleta vinculado a um clube do grupo (foto: também o próprio).
function detectVideo(bytes: Uint8Array): { ext: string; contentType: string } | null {
  const head = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  if (head.slice(4, 8) === "ftyp") {
    const brand = head.slice(8, 12);
    return brand.startsWith("qt") ? { ext: "mov", contentType: "video/quicktime" } : { ext: "mp4", contentType: "video/mp4" };
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3)
    return { ext: "webm", contentType: "video/webm" };
  return null;
}
async function competicaoAcessivel(req: Request, comp: typeof schema.clubCompetitions.$inferSelect): Promise<boolean> {
  const db = getDb();
  const sub = await getSessionSubscriber(req);
  if (sub && isAccessActive(sub)) {
    if (sub.email === comp.subscriberEmail) return true;
    if (comp.escopo === "interclubes" && comp.grupoInterclube) {
      const own = await db.select().from(schema.clubCompetitions)
        .where(and(eq(schema.clubCompetitions.subscriberEmail, sub.email), eq(schema.clubCompetitions.grupoInterclube, comp.grupoInterclube))).limit(1);
      if (own[0]) return true;
    }
  }
  const athlete = await getAthleteSession(req);
  if (athlete) {
    const emails = [comp.subscriberEmail];
    if (comp.escopo === "interclubes" && comp.grupoInterclube) {
      const group = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.grupoInterclube, comp.grupoInterclube));
      emails.push(...group.map((c) => c.subscriberEmail));
    }
    const member = await db.select().from(schema.athleteClubMemberships)
      .where(and(eq(schema.athleteClubMemberships.athleteId, athlete.id), inArray(schema.athleteClubMemberships.subscriberEmail, [...new Set(emails)]))).limit(1);
    if (member[0]) return true;
  }
  return false;
}
// Nome de arquivo com acento/simbolo (ex.: "CR antigo – certidão.pdf")
// nao pode ir cru no cabecalho: caractere fora do latim-1 faz o
// Response lancar erro e o olho do documento abre um JSON de erro.
// Fallback ASCII + filename* UTF-8 (RFC 5987), sempre inline.
function disposicaoInline(nome: string) {
  const limpo = String(nome || "arquivo").replace(/["\r\n]/g, "").trim() || "arquivo";
  const ascii = limpo.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]/g, "-").replace(/\s+/g, " ").trim() || "arquivo";
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(limpo)}`;
}
function arquivoResposta(rel: string, contentType: string, nome: string) {
  const file = uploadPath(rel);
  if (!rel || !existsSync(file)) return json({ ok: false, message: "Arquivo não encontrado." }, 404);
  return new Response(readFileSync(file), { headers: { "Content-Type": contentType || "application/octet-stream", "Cache-Control": "private, no-store", "Content-Disposition": disposicaoInline(nome) } });
}


// --- Trava PIN + Face ID/passkey do atleta (28/12/2026) -------------
// Por aparelho/perfil, tolerância de 15 minutos após segundo plano,
// troca de tela ou fechamento. Passou, o servidor responde 423 e não
// entrega documentos/armas até desbloquear. PIN é a alternativa do
// Face ID; senha da conta continua valendo ao sair e entrar de novo.
async function handleAtletaSeguranca(
  req: Request, url: URL, path: string,
  athlete: AthleteRow, session: AthleteSessionRow,
): Promise<Response | null> {
  if (!path.startsWith("/api/atleta/seguranca/")) return null;
  const body = req.method === "GET" ? {} : await bodyJson(req);
  const deviceId = deviceIdValido(url.searchParams.get("deviceId") || body.deviceId || req.headers.get("x-atleta-device") || session.deviceId);
  if (!deviceId) return json({ ok: false, message: "Aparelho não reconhecido. Toque em Atualizar e tente de novo." }, 400);
  if (session.deviceId && session.deviceId !== deviceId) {
    const [devAtual, devNovo] = await Promise.all([
      securityDevice(athlete.id, session.deviceId),
      securityDevice(athlete.id, deviceId),
    ]);
    if (!sessaoPodeTrocarAparelho(devAtual, devNovo))
      return json({ ok: false, message: "Esta sessão é de outro aparelho. Saia e entre de novo neste aparelho." }, 403);
    await getDb().update(schema.athleteSessions).set({ deviceId }).where(eq(schema.athleteSessions.id, session.id));
    session.deviceId = deviceId;
  }
  if (!session.deviceId) {
    // Sessão criada antes da trava: amarra neste aparelho agora. Se a
    // trava já estava ativada nele, o último sinal de vida decide.
    await getDb().update(schema.athleteSessions).set({ deviceId }).where(eq(schema.athleteSessions.id, session.id));
    session.deviceId = deviceId;
  }
  const estado = await estadoTravaSessao(session);
  const dev = estado.dev;
  const status = () => publicSecurity(dev, estado.locked, session);

  if (path === "/api/atleta/seguranca/status" && req.method === "GET") {
    if (!estado.locked) await tocarSessao(session);
    return json({ ...publicSecurity(dev, estado.locked, session), athlete: publicAthlete(athlete) });
  }
  if (path === "/api/atleta/seguranca/segundo-plano" && req.method === "POST") {
    if (dev?.enabled && !estado.locked) await registrarSegundoPlano(session);
    return json(status());
  }
  if (path === "/api/atleta/seguranca/presenca" && req.method === "POST") {
    if (estado.locked) return json({ ok: false, locked: true, message: "Desbloqueie o aplicativo do atleta primeiro." }, 423);
    await tocarSessao(session);
    return json(publicSecurity(dev, false, session));
  }
  if (path === "/api/atleta/seguranca/bloquear" && req.method === "POST") {
    if (dev?.enabled) { await bloquearSessao(session); estado.locked = true; }
    return json(publicSecurity(dev, estado.locked, session));
  }
  if (path === "/api/atleta/seguranca/desbloquear/pin" && req.method === "POST") {
    if (!dev?.enabled || !dev.pinHash) return json({ ok: false, message: "A trava por PIN não está ativada neste aparelho." }, 400);
    if (dev.pinBlockedUntil && dev.pinBlockedUntil > new Date()) {
      const espera = Math.ceil((dev.pinBlockedUntil.getTime() - Date.now()) / 1000);
      return json({ ok: false, message: `Muitas tentativas. Aguarde ${espera} segundos e tente de novo.` }, 429);
    }
    const pin = String(body.pin ?? "");
    if (!pinValido(pin) || !conferirPin(pin, dev.pinHash)) {
      const tentativas = (dev.pinAttempts ?? 0) + 1;
      await getDb().update(schema.athleteSecurityDevices).set({
        pinAttempts: tentativas >= 5 ? 0 : tentativas,
        pinBlockedUntil: tentativas >= 5 ? new Date(Date.now() + 60_000) : null,
        updatedAt: new Date(),
      }).where(eq(schema.athleteSecurityDevices.id, dev.id));
      return json({ ok: false, message: "PIN não confere. Tente de novo com calma." }, 401);
    }
    await getDb().update(schema.athleteSecurityDevices)
      .set({ pinAttempts: 0, pinBlockedUntil: null, updatedAt: new Date() })
      .where(eq(schema.athleteSecurityDevices.id, dev.id));
    await desbloquearSessao(session);
    return json(publicSecurity(dev, false, session));
  }
  if (path === "/api/atleta/seguranca/desbloquear/passkey/opcoes" && req.method === "POST") {
    const passkeys = passkeysDoAparelho(dev);
    if (!dev?.enabled || !passkeys.length) return json({ ok: false, message: "Face ID ainda não foi cadastrado neste aparelho. Use o PIN." }, 400);
    return json({ ok: true, publicKey: {
      challenge: criarChallenge(athlete.id, deviceId, "unlock"),
      rpId: hostDaRequisicao(req).split(":")[0],
      allowCredentials: passkeys.map((k: any) => ({ type: "public-key", id: k.id, transports: k.transports || ["internal"] })),
      userVerification: "required", timeout: 60000,
    } });
  }
  if (path === "/api/atleta/seguranca/desbloquear/passkey/verificar" && req.method === "POST") {
    const passkeys = passkeysDoAparelho(dev);
    if (!dev?.enabled || !passkeys.length) return json({ ok: false, message: "Face ID ainda não foi cadastrado neste aparelho. Use o PIN." }, 400);
    const cred = body.credential ?? {};
    const stored = passkeys.find((k: any) => k.id === cred.id);
    if (!stored) return json({ ok: false, message: "Esta chave não pertence a este aparelho. Use o PIN." }, 401);
    try {
      stored.signCount = verificarDesbloqueioPasskey(req, athlete.id, deviceId, cred, stored);
      stored.lastUsedAt = new Date().toISOString();
      await getDb().update(schema.athleteSecurityDevices)
        .set({ passkeysJson: JSON.stringify(passkeys), pinAttempts: 0, pinBlockedUntil: null, updatedAt: new Date() })
        .where(eq(schema.athleteSecurityDevices.id, dev.id));
      await desbloquearSessao(session);
      return json(publicSecurity(dev, false, session));
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Face ID não confere. Use o PIN." }, 401);
    }
  }
  // Daqui para baixo só com o aplicativo já desbloqueado.
  if (estado.locked) return json({ ok: false, locked: true, message: "Desbloqueie o aplicativo do atleta primeiro." }, 423);

  if ((path === "/api/atleta/seguranca/ativar" || path === "/api/atleta/seguranca/trocar-pin") && req.method === "POST") {
    const pin = String(body.pin ?? "");
    if (!pinValido(pin)) return json({ ok: false, message: "Crie um PIN de 4 a 6 números." }, 400);
    if (dev?.enabled && dev.pinHash) {
      const atual = String(body.currentPin ?? "");
      const senhaOk = body.password ? await checkPassword(String(body.password), athlete.senhaHash) : false;
      if (!(pinValido(atual) && conferirPin(atual, dev.pinHash)) && !senhaOk)
        return json({ ok: false, message: "Digite o PIN atual para trocar o PIN." }, 401);
    }
    const valores = { enabled: 1, pinHash: hashPin(pin), pinAttempts: 0, pinBlockedUntil: null, updatedAt: new Date() };
    let row = dev;
    if (dev) {
      const [atualizado] = await getDb().update(schema.athleteSecurityDevices).set(valores)
        .where(eq(schema.athleteSecurityDevices.id, dev.id)).returning();
      row = atualizado!;
    } else {
      const [criado] = await getDb().insert(schema.athleteSecurityDevices)
        .values({ athleteId: athlete.id, deviceId, ...valores }).returning();
      row = criado!;
    }
    await desbloquearSessao(session);
    return json(publicSecurity(row, false, session));
  }
  if (path === "/api/atleta/seguranca/desativar" && req.method === "POST") {
    if (!dev?.enabled) return json(publicSecurity(dev, false, session));
    const pin = String(body.pin ?? "");
    const senhaOk = body.password ? await checkPassword(String(body.password), athlete.senhaHash) : false;
    if (!(pinValido(pin) && dev.pinHash && conferirPin(pin, dev.pinHash)) && !senhaOk)
      return json({ ok: false, message: "Digite o PIN atual para desativar a trava." }, 401);
    const [atualizado] = await getDb().update(schema.athleteSecurityDevices)
      .set({ enabled: 0, pinHash: "", passkeysJson: "[]", pinAttempts: 0, pinBlockedUntil: null, updatedAt: new Date() })
      .where(eq(schema.athleteSecurityDevices.id, dev.id)).returning();
    await desbloquearSessao(session);
    return json(publicSecurity(atualizado!, false, session));
  }
  if (path === "/api/atleta/seguranca/passkey/cadastrar/opcoes" && req.method === "POST") {
    if (!dev?.enabled || !dev.pinHash) return json({ ok: false, message: "Ative primeiro a trava com PIN. O PIN é a alternativa se o Face ID falhar." }, 400);
    return json({ ok: true, publicKey: {
      challenge: criarChallenge(athlete.id, deviceId, "register"),
      rp: { name: "Atleta Tiro Fácil", id: hostDaRequisicao(req).split(":")[0] },
      user: { id: Buffer.from(String(athlete.id)).toString("base64url"), name: athlete.email, displayName: athlete.nome || athlete.email },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
      attestation: "none",
      excludeCredentials: passkeysDoAparelho(dev).map((k: any) => ({ type: "public-key", id: k.id, transports: k.transports || ["internal"] })),
      timeout: 60000,
    } });
  }
  if (path === "/api/atleta/seguranca/passkey/cadastrar/verificar" && req.method === "POST") {
    if (!dev?.enabled || !dev.pinHash) return json({ ok: false, message: "Ative primeiro a trava com PIN. O PIN é a alternativa se o Face ID falhar." }, 400);
    try {
      const nova = verificarRegistroPasskey(req, athlete.id, deviceId, body.credential ?? {});
      const passkeys = passkeysDoAparelho(dev).filter((k: any) => k.id !== nova.id);
      passkeys.push(nova);
      const [atualizado] = await getDb().update(schema.athleteSecurityDevices)
        .set({ passkeysJson: JSON.stringify(passkeys), updatedAt: new Date() })
        .where(eq(schema.athleteSecurityDevices.id, dev.id)).returning();
      return json(publicSecurity(atualizado!, false, session));
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Cadastro do Face ID inválido. Use o PIN." }, 400);
    }
  }
  return json({ ok: false, message: "Segurança do atleta não encontrada." }, 404);
}

export async function handleApi(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;

  // --- Login ---------------------------------------------------------------
  if (path === "/api/login" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = resolveLoginEmail(String(b.email ?? ""));
    const password = String(b.password ?? "");
    const ip = clientIp(req);
    const emailKey = loginAttemptKeyEmail(email);
    const ipKey = loginAttemptKeyIp(ip);
    // Bloqueio por tentativas (e-mail e IP): 5 erradas -> 15 min (dobra
    // a cada bloqueio, teto 60 min, nunca permanente).
    const emailLock = await checkLoginAllowed(emailKey);
    if (!emailLock.allowed) {
      return json(
        loginResult(false, "bloqueado_temporariamente", lockMessage(emailLock.retryAfterSeconds)),
        429,
      );
    }
    const ipLock = await checkLoginAllowed(ipKey);
    if (!ipLock.allowed) {
      return json(
        loginResult(false, "bloqueado_temporariamente", lockMessage(ipLock.retryAfterSeconds)),
        429,
      );
    }
    const fail = async () => {
      await recordLoginFailure(emailKey);
      await recordLoginFailure(ipKey);
    };
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub) {
      await fail();
      return json(loginResult(false, "nao_encontrado", "Não encontramos uma assinatura com este e-mail. Use o mesmo e-mail da compra na Kiwify. Se você assinou e o acesso não chegou, peça a ativação manual aqui embaixo."));
    }
    if (sub.status === "aguardando_primeiro_acesso" || !sub.senhaHash) {
      return json(loginResult(false, "aguardando_primeiro_acesso", "Sua assinatura está ativa, mas você ainda não criou a sua senha. Use o link de primeiro acesso aqui embaixo para criar a senha e entrar."));
    }
    if (sub.status === "pendente_manual") {
      return json(loginResult(false, "pendente_manual", "Seu pedido de ativação manual foi registrado e está com a equipe Tiro Fácil. Assim que a assinatura for conferida na Kiwify, o seu acesso é liberado e você recebe o link de primeiro acesso neste e-mail."));
    }
    if (!isAccessActive(sub)) {
      return json(loginResult(false, sub.status, BLOCKED_MESSAGES[sub.status] ?? "Sua assinatura não está ativa no momento. Renove para voltar a entrar."));
    }
    if (!(await checkPassword(password, sub.senhaHash))) {
      await fail();
      const after = await checkLoginAllowed(emailKey);
      if (!after.allowed) {
        return json(
          loginResult(false, "bloqueado_temporariamente", lockMessage(after.retryAfterSeconds)),
          429,
        );
      }
      return json(loginResult(false, "senha_incorreta", "Senha incorreta. Confira a senha e tente de novo."));
    }
    // Senha certa: zera as tentativas de senha. Se o 2FA estiver ligado,
    // a sessao so nasce depois do codigo (abaixo) — e o limite de
    // dispositivos e conferido la, depois do codigo.
    await clearLoginAttempts(emailKey);
    await clearLoginAttempts(ipKey);
    if (sub.twoFactorEnabled) {
      const code = await createTwoFactorCode(sub.id, sub.email, "login");
      const sent = await sendTwoFactorCodeEmail(sub.email, code, "login");
      if (!sent.ok) console.error(`[2fa] e-mail FALHOU para ${sub.email}: ${sent.detail}`);
      return json({
        ...loginResult(false, "two_factor_required", "Enviamos um código de 6 dígitos para o seu e-mail. Digite o código para entrar."),
        twoFactorRequired: true,
      });
    }
    // Limite de dispositivos (11/12/2026): por DISPOSITIVO
    // (fingerprint), nunca por IP. Sem vaga, o login e recusado e a
    // tela mostra a janela "Limite de acessos" com o texto exato — sem
    // criar sessao e sem revelar o limite em numeros.
    const deviceGate = await checkAndRegisterDevice(
      sub,
      String(b.deviceId ?? ""),
      req.headers.get("user-agent") ?? "",
      String(b.deviceTipo ?? ""),
    );
    if (!deviceGate.allowed) {
      return json(
        {
          ...loginResult(false, "limite_dispositivos", LIMITE_ACESSOS_MSG),
          deviceLimit: true,
          tipo: deviceGate.tipo,
          dispositivos: deviceGate.dispositivos,
          upgradePrecoMensal: UPGRADE_PRECO_MENSAL,
        },
        403,
      );
    }
    const deviceHash = String(b.deviceId ?? "")
      ? hashDeviceId(String(b.deviceId))
      : "";
    // Cancelada mas ainda dentro do periodo pago: entra, avisando ate quando.
    if (sub.status === "cancelada" && sub.accessUntil) {
      const { token, expiresAt } = await createSession(sub, deviceHash);
      return json(
        loginResult(true, "cancelada", `Assinatura cancelada, mas o acesso continua até ${sub.accessUntil.toLocaleDateString("pt-BR")} (fim do período já pago).`),
        200,
        { "Set-Cookie": sessionCookieHeader(token, expiresAt) },
      );
    }
    const { token, expiresAt } = await createSession(sub, deviceHash);
    return json(loginResult(true, "ativa", "Assinatura ativa. Bem-vindo(a)!"), 200, {
      "Set-Cookie": sessionCookieHeader(token, expiresAt),
    });
  }

  // --- Login com 2FA: confirma o codigo enviado ao e-mail ------------------
  if (path === "/api/login/verify-2fa" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = resolveLoginEmail(String(b.email ?? ""));
    const code = String(b.code ?? "").trim();
    const emailKey = loginAttemptKeyEmail(email);
    const lock = await checkLoginAllowed(emailKey);
    if (!lock.allowed) {
      return json(loginResult(false, "bloqueado_temporariamente", lockMessage(lock.retryAfterSeconds)), 429);
    }
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub || !sub.twoFactorEnabled) {
      return json(loginResult(false, "senha_incorreta", "Código inválido. Entre com o e-mail e a senha de novo."), 400);
    }
    if (!isAccessActive(sub)) {
      return json(loginResult(false, sub.status, BLOCKED_MESSAGES[sub.status] ?? "Sua assinatura não está ativa no momento."), 403);
    }
    const verified = await verifyTwoFactorCode(sub.id, "login", code);
    if (!verified.ok) {
      const status = await recordLoginFailure(emailKey);
      if (verified.reason === "tentativas") {
        return json(loginResult(false, "bloqueado_temporariamente", "Muitos códigos incorretos. O código foi invalidado — entre com o e-mail e a senha de novo para receber um código novo."), 429);
      }
      if (!status.allowed) {
        return json(loginResult(false, "bloqueado_temporariamente", lockMessage(status.retryAfterSeconds)), 429);
      }
      return json(
        loginResult(false, "codigo_invalido", verified.reason === "expirado" ? "O código expirou (vale 10 minutos). Entre com o e-mail e a senha de novo para receber um código novo." : "Código incorreto. Confira o código do e-mail e tente de novo."),
        400,
      );
    }
    await clearLoginAttempts(emailKey);
    // Limite de dispositivos (11/12/2026): conferido aqui, depois do
    // codigo 2FA, antes de nascer a sessao — mesmo bloqueio do login
    // sem 2FA (texto exato da janela "Limite de acessos").
    const deviceGate2fa = await checkAndRegisterDevice(
      sub,
      String(b.deviceId ?? ""),
      req.headers.get("user-agent") ?? "",
      String(b.deviceTipo ?? ""),
    );
    if (!deviceGate2fa.allowed) {
      return json(
        {
          ...loginResult(false, "limite_dispositivos", LIMITE_ACESSOS_MSG),
          deviceLimit: true,
          tipo: deviceGate2fa.tipo,
          dispositivos: deviceGate2fa.dispositivos,
          upgradePrecoMensal: UPGRADE_PRECO_MENSAL,
        },
        403,
      );
    }
    const deviceHash2fa = String(b.deviceId ?? "")
      ? hashDeviceId(String(b.deviceId))
      : "";
    if (sub.status === "cancelada" && sub.accessUntil) {
      const { token, expiresAt } = await createSession(sub, deviceHash2fa);
      return json(
        loginResult(true, "cancelada", `Assinatura cancelada, mas o acesso continua até ${sub.accessUntil.toLocaleDateString("pt-BR")} (fim do período já pago).`),
        200,
        { "Set-Cookie": sessionCookieHeader(token, expiresAt) },
      );
    }
    const { token, expiresAt } = await createSession(sub, deviceHash2fa);
    return json(loginResult(true, "ativa", "Assinatura ativa. Bem-vindo(a)!"), 200, {
      "Set-Cookie": sessionCookieHeader(token, expiresAt),
    });
  }

  // --- Login com 2FA: reenvia o codigo (so apos senha certa) ---------------
  if (path === "/api/login/resend-2fa" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = resolveLoginEmail(String(b.email ?? ""));
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub || !sub.twoFactorEnabled) {
      return json({ ok: false, message: "Não há um código pendente para este e-mail." }, 400);
    }
    const code = await createTwoFactorCode(sub.id, sub.email, "login");
    const sent = await sendTwoFactorCodeEmail(sub.email, code, "login");
    if (!sent.ok) console.error(`[2fa] reenvio FALHOU para ${sub.email}: ${sent.detail}`);
    return json({ ok: true, message: "Enviamos um código novo para o seu e-mail. Ele vale por 10 minutos." });
  }

  if (path === "/api/logout" && req.method === "POST") {
    await destroySession(req);
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookieHeader() });
  }

  // --- Primeiro acesso ------------------------------------------------------
  if (path === "/api/request-first-access" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    // Nao revelar se o e-mail existe: resposta generica nos dois casos.
    if (!sub || (sub.status !== "aguardando_primeiro_acesso" && sub.status !== "ativa")) {
      return json({ ok: true, message: "Se houver uma assinatura ativa com este e-mail, o link de primeiro acesso foi enviado." });
    }
    if (sub.senhaHash) {
      return json({ ok: true, message: "Você já criou a sua senha. É só entrar com o e-mail e a senha." });
    }
    const token = randomToken(24);
    await db.update(schema.subscribers).set({
      accessToken: token,
      accessTokenExpiresAt: new Date(Date.now() + FIRST_ACCESS_TTL_MS),
      updatedAt: new Date(),
    }).where(eq(schema.subscribers.id, sub.id));
    const sent = await sendFirstAccessEmail(email, token);
    if (!sent.ok) console.error(`[primeiro-acesso] e-mail FALHOU para ${email}: ${sent.detail}`);
    return json({ ok: true, message: "Se houver uma assinatura ativa com este e-mail, o link de primeiro acesso foi enviado." });
  }

  if (path === "/api/set-password" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const token = String(b.token ?? "");
    const password = String(b.password ?? "");
    if (password.length < 8) return json({ ok: false, message: "A senha precisa ter pelo menos 8 caracteres." }, 400);
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub || !sub.accessToken || sub.accessToken !== token) {
      return json({ ok: false, message: "Link inválido ou expirado. Peça um novo link de primeiro acesso." }, 400);
    }
    if (sub.accessTokenExpiresAt && sub.accessTokenExpiresAt < new Date()) {
      return json({ ok: false, message: "Link expirado. Peça um novo link de primeiro acesso." }, 400);
    }
    await db.update(schema.subscribers).set({
      senhaHash: await hashPassword(password),
      accessToken: "",
      accessTokenExpiresAt: null,
      status: "ativa",
      updatedAt: new Date(),
    }).where(eq(schema.subscribers.id, sub.id));
    return json({ ok: true, message: "Senha criada. Agora é só entrar." });
  }

  // --- Ativacao manual ------------------------------------------------------
  if (path === "/api/request-manual-activation" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const message = String(b.message ?? "").slice(0, 1000);
    if (!email.includes("@")) return json({ ok: false, message: "Informe um e-mail válido." }, 400);
    const db = getDb();
    await db.insert(schema.manualActivations).values({ email, message });
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    if (rows[0]) {
      await db.update(schema.subscribers).set({ status: "pendente_manual", updatedAt: new Date() }).where(eq(schema.subscribers.id, rows[0].id));
    } else {
      await db.insert(schema.subscribers).values({ email, status: "pendente_manual" });
    }
    return json({ ok: true, message: "Pedido registrado. A equipe confere a assinatura na Kiwify e libera o seu acesso." });
  }

  if (path === "/api/admin/activate" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub) return json({ ok: false, message: "Assinante não encontrado." }, 404);
    const token = randomToken(24);
    await db.update(schema.subscribers).set({
      status: "aguardando_primeiro_acesso",
      accessToken: token,
      accessTokenExpiresAt: new Date(Date.now() + FIRST_ACCESS_TTL_MS),
      updatedAt: new Date(),
    }).where(eq(schema.subscribers.id, sub.id));
    const sent = await sendFirstAccessEmail(email, token);
    return json({ ok: true, email, status: "aguardando_primeiro_acesso", emailSent: sent.ok, detail: sent.detail });
  }

  // --- Guia do Armeiro: anexar manual para revisão (pedido do Felipe,
  // 11/12/2026) ---------------------------------------------------------
  // O assinante anexa o PDF do manual de uma arma que ainda não está na
  // guia; o arquivo vai para revisão e NÃO publica nada direto — a arma
  // só entra na lista depois de conferida (lista completa peça por peça,
  // sem lacuna). O PDF fica salvo em uploads/armeiro-manuais, o pedido é
  // registrado em pendentes.jsonl e o suporte é avisado por e-mail.
  if (path === "/api/armeiro/manual" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const form = await req.formData();
    const file = form.get("manual");
    if (!(file instanceof File)) return json({ ok: false, message: "Anexe o manual em PDF." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > 30 * 1024 * 1024) return json({ ok: false, message: "O manual pode ter no máximo 30 MB." }, 400);
    if (!isPdf(bytes)) return json({ ok: false, message: "O arquivo precisa ser um PDF." }, 400);
    const nomeArma = String(form.get("nomeArma") ?? "").trim().slice(0, 120);
    const rel = saveUpload("armeiro-manuais", bytes, "pdf");
    const registro = { data: new Date().toISOString(), email: auth.email, arquivo: rel, nomeOriginal: file.name.slice(0, 200), nomeArma };
    const dir = join(dataDir(), "uploads", "armeiro-manuais");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "pendentes.jsonl"), JSON.stringify(registro) + "\n");
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    try {
      await sendEmail("suporte@tirofacil.com.br", "Manual para revisar — Guia do Armeiro",
        `<p>Manual anexado na guia do Armeiro para revisão.</p><p>De: ${esc(auth.email)}</p><p>Arma: ${esc(nomeArma || "(não informada)")}</p><p>Arquivo: ${esc(file.name)}</p><p>Salvo em: ${esc(rel)}</p><p>Não publicar direto — conferir a lista de peças antes.</p>`);
    } catch { /* o anexo já foi salvo; o e-mail é só o aviso */ }
    return json({ ok: true, message: "Manual enviado para revisão. Assim que conferido, a arma entra na lista." });
  }

  // --- Ajuda flutuante: falar com o SAC (pedido do Felipe, 11/12/2026)
  // O assinante informa um bug, uma correção de informação ou uma
  // sugestão de melhoria; a mensagem é registrada em
  // uploads/ajuda-sac/pendentes.jsonl e avisada por e-mail ao suporte
  // (suporte@tirofacil.com.br). O registro já foi salvo mesmo que o
  // e-mail falhe — nada se perde.
  if (path === "/api/ajuda/sac" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    let body: any = {};
    try { body = await req.json(); } catch { return json({ ok: false, message: "Não foi possível ler a mensagem." }, 400); }
    const tipo = String(body?.tipo ?? "");
    if (!["bug", "correcao", "sugestao"].includes(tipo)) return json({ ok: false, message: "Escolha o tipo: bug, correção de informação ou sugestão de melhoria." }, 400);
    const mensagem = String(body?.mensagem ?? "").trim();
    if (mensagem.length < 10) return json({ ok: false, message: "Escreva um pouco mais: pelo menos 10 caracteres, para a gente entender o que aconteceu." }, 400);
    if (mensagem.length > 2000) return json({ ok: false, message: "A mensagem pode ter no máximo 2000 caracteres." }, 400);
    const contato = String(body?.contato ?? "").trim().slice(0, 120);
    // O SAC só responde por e-mail (pedido do Felipe, 11/12/2026): se o
    // assinante informar um contato, precisa ser um e-mail válido.
    if (contato && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contato)) return json({ ok: false, message: "Informe um e-mail válido para o SAC responder — o SAC só responde por e-mail." }, 400);
    const registro = { data: new Date().toISOString(), email: auth.email, tipo, mensagem, contato };
    const dir = join(dataDir(), "uploads", "ajuda-sac");
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, "pendentes.jsonl"), JSON.stringify(registro) + "\n");
    const rotulo = tipo === "bug" ? "Bug" : tipo === "correcao" ? "Correção de informação" : "Sugestão de melhoria";
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    try {
      await sendEmail("suporte@tirofacil.com.br", `[SAC] ${rotulo} — Secretaria Pista Quente`,
        `<p>Mensagem enviada pelo botão Ajuda da Secretaria.</p><p>Tipo: ${esc(rotulo)}</p><p>De: ${esc(auth.email)}</p><p>E-mail para resposta: ${esc(contato || "(não informado)")}</p><p>Mensagem:</p><p>${esc(mensagem).replace(/\n/g, "<br>")}</p>`);
    } catch { /* a mensagem já foi registrada; o e-mail é só o aviso */ }
    return json({ ok: true, message: "Mensagem enviada ao SAC. Obrigado! Assim que a equipe responder, você recebe a resposta no seu e-mail." });
  }

  // --- Assinatura (quem sou eu) ----------------------------------------------
  if (path === "/api/me" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json({
      ok: true,
      email: auth.email,
      // Conta do Felipe criada por ativação manual, sem nome salvo:
      // mostra "Felipe Cruz" até ele salvar outro nome em Configurações.
      nome: auth.nome || (auth.email === FELIPE_EMAIL ? "Felipe Cruz" : ""),
      status: auth.status,
      plano: auth.plano,
      accessUntil: auth.accessUntil?.toISOString() ?? null,
      twoFactorEnabled: !!auth.twoFactorEnabled,
      securityCardDismissed: !!auth.securityCardDismissed,
    });
  }

  // --- Admin: lista e contagem de assinantes (so o dono, 11/12/2026) --------
  // Telinha pedida pelo Felipe em Configuracoes para conferir quantos
  // assinantes existem e quem sao. Acesso restrito ao e-mail dele
  // (FELIPE_EMAIL, mesmo padrao da pagina premium) OU ao x-admin-token
  // do servidor (mesmo padrao das outras rotas /api/admin/*).
  // NUNCA devolve senha, hash, token de acesso ou id de pedido/
  // assinatura da Kiwify — so os campos da tela: e-mail, nome, status,
  // plano, data de criacao e se ja criou senha. "Gratis" = sem
  // assinatura na Kiwify (ativacao manual); "pago" = com assinatura.
  if (path === "/api/admin/subscribers" && req.method === "GET") {
    const tokenOk = isAdminToken(req.headers.get("x-admin-token"));
    let auth: SubscriberRow | null = null;
    if (!tokenOk) {
      const a = await requireAuth(req);
      if (a instanceof Response) return a;
      if (a.email !== FELIPE_EMAIL) return json({ ok: false, message: "Só o dono da Secretaria vê essa lista." }, 403);
      auth = a;
    }
    void auth;
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).orderBy(asc(schema.subscribers.createdAt));
    const list = rows.map((r) => ({
      id: r.id,
      email: r.email,
      nome: r.nome || "",
      status: r.status,
      plano: r.plano || "",
      temSenha: r.senhaHash.length > 0,
      criadoEm: r.createdAt.toISOString(),
      acessoAte: r.accessUntil?.toISOString() ?? null,
      origem: r.kiwifySubscriptionId ? "kiwify" : "gratis",
    }));
    const counts = {
      total: rows.length,
      gratis: rows.filter((r) => !r.kiwifySubscriptionId).length,
      pagos: rows.filter((r) => !!r.kiwifySubscriptionId).length,
      aguardandoPrimeiroAcesso: rows.filter((r) => r.status === "aguardando_primeiro_acesso").length,
    };
    return json({ ok: true, counts, subscribers: list });
  }

  // --- Admin: verificação diária das fontes oficiais (11/12/2026) --------
  // Só o dono (FELIPE_EMAIL ou x-admin-token), mesmo padrão de
  // /api/admin/subscribers. GET lista as 5 fontes vigiadas (listas de
  // credenciados, editais, normas) com o status da última verificação:
  // "ok" = sem mudança, "changed" = a página oficial mudou e precisa de
  // revisão humana antes de qualquer atualização, "erro" = não foi
  // possível verificar. Nada aqui publica dado — o aviso só diz que a
  // fonte mudou. POST /run força a rodada agora; POST /:key/acknowledge
  // ("Já revisei") marca a versão atual como conferida e limpa o aviso.
  async function requireAdmin(req: Request): Promise<true | Response> {
    if (isAdminToken(req.headers.get("x-admin-token"))) return true;
    const a = await requireAuth(req);
    if (a instanceof Response) return a;
    if (a.email !== FELIPE_EMAIL) return json({ ok: false, message: "Só o dono da Secretaria vê isso." }, 403);
    return true;
  }

  if (path === "/api/admin/update-checks" && req.method === "GET") {
    const admin = await requireAdmin(req);
    if (admin !== true) return admin;
    const db = getDb();
    const checks = await listUpdateChecks(db);
    return json({ ok: true, checks });
  }

  if (path === "/api/admin/update-checks/run" && req.method === "POST") {
    const admin = await requireAdmin(req);
    if (admin !== true) return admin;
    const db = getDb();
    const summary = await runDailyUpdates(db);
    return json({ ok: true, cacAdded: summary.cacAdded, cacError: summary.cacError, checks: summary.checks });
  }

  const ackMatch = path.match(/^\/api\/admin\/update-checks\/([a-z0-9-]+)\/acknowledge$/);
  if (ackMatch && req.method === "POST") {
    const admin = await requireAdmin(req);
    if (admin !== true) return admin;
    const db = getDb();
    const found = await acknowledgeUpdateCheck(db, ackMatch[1]);
    if (!found) return json({ ok: false, message: "Fonte não encontrada." }, 404);
    const checks = await listUpdateChecks(db);
    return json({ ok: true, checks });
  }

  // --- Configuracoes do perfil -------------------------------------------
  // Dispensar o cartao de seguranca/2FA do topo (X): guardado por
  // assinante, nao volta a aparecer; a 2FA continua em Configuracoes.
  if (path === "/api/me/dismiss-security-card" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    await db.update(schema.subscribers).set({ securityCardDismissed: 1, updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    return json({ ok: true, message: "Aviso de segurança dispensado. A verificação em duas etapas continua em Configurações." });
  }

  // Mostrar o aviso de seguranca de novo (a partir de Configuracoes).
  if (path === "/api/me/show-security-card" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    await db.update(schema.subscribers).set({ securityCardDismissed: 0, updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    return json({ ok: true, message: "O aviso de segurança volta a aparecer no topo." });
  }

  // Trocar a senha (logado): confirma a senha atual, grava só o hash da nova.
  if (path === "/api/me/change-password" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const currentPassword = String(b.currentPassword ?? "");
    const newPassword = String(b.newPassword ?? "");
    if (!(await checkPassword(currentPassword, auth.senhaHash))) {
      return json({ ok: false, message: "Senha atual incorreta. Confira a senha e tente de novo." }, 400);
    }
    if (newPassword.length < 8) {
      return json({ ok: false, message: "A senha nova precisa ter pelo menos 8 caracteres." }, 400);
    }
    if (newPassword === currentPassword) {
      return json({ ok: false, message: "A senha nova precisa ser diferente da atual." }, 400);
    }
    const db = getDb();
    await db.update(schema.subscribers).set({ senhaHash: await hashPassword(newPassword), updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    return json({ ok: true, message: "Senha trocada. No próximo login, use a senha nova." });
  }

  // Trocar o nome do perfil (logado): fica guardado no cadastro de
  // assinante e passa a aparecer em Configurações e como nome do
  // instrutor embaixo da assinatura no termo.
  if (path === "/api/me/nome" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const nome = String(b.nome ?? "").trim().slice(0, 120);
    if (nome.length < 3) {
      return json({ ok: false, message: "Informe o seu nome completo." }, 400);
    }
    const db = getDb();
    await db.update(schema.subscribers).set({ nome, updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    return json({ ok: true, nome, message: "Nome salvo." });
  }

  // --- Dispositivos conectados (limite por assinante, 11/12/2026) ------
  // Lista, renomeia e desconecta os aparelhos do assinante; o upgrade
  // pago (R$ 10,77/mes por dispositivo) vai pelo Asaas — ver
  // server/src/asaas.ts (chave de API ainda nao gerada).
  if (path === "/api/devices" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const deviceId = url.searchParams.get("deviceId") ?? "";
    const tipoHint = url.searchParams.get("deviceTipo") ?? "";
    const currentHash = deviceId ? hashDeviceId(deviceId) : null;
    // Aparelho ja logado mas ainda sem registro (sessoes de antes desta
    // regra): tenta registrar agora, se houver vaga. Sem vaga, so lista
    // — a sessao que ja existe nao e derrubada no meio do uso.
    let esteAparelhoRegistrado = true;
    if (deviceId) {
      const gate = await checkAndRegisterDevice(
        auth,
        deviceId,
        req.headers.get("user-agent") ?? "",
        tipoHint,
      );
      esteAparelhoRegistrado = gate.allowed;
    }
    const summary = await deviceSummary(auth.id, currentHash);
    return json({
      ok: true,
      ...summary,
      esteAparelhoRegistrado,
      upgradePrecoMensal: UPGRADE_PRECO_MENSAL,
      asaasConfigured: asaasConfigured(),
    });
  }


  // Administração interna de vagas extras (somente token do servidor):
  // consultar a conta e liberar uma vaga manual por ordem do dono,
  // sem cobrança e sem expor limite em tela do assinante.
  if (path === "/api/admin/devices" && req.method === "GET") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const email = normalizeEmail(url.searchParams.get("email") ?? "");
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Assinante não encontrado." }, 404);
    return json({ ok: true, ...(await adminDeviceStatus(rows[0])) });
  }
  if (path === "/api/admin/devices/extra" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const tipo = String(b.tipo ?? "");
    if (tipo !== "celular" && tipo !== "computador") {
      return json({ ok: false, message: "Tipo de aparelho inválido." }, 400);
    }
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Assinante não encontrado." }, 404);
    const res = await grantManualExtraSlot(rows[0], tipo, String(b.referencia ?? ""));
    return json(
      { ok: res.ok, created: res.created, message: res.message, ...(res.ok ? await adminDeviceStatus(rows[0]) : {}) },
      res.ok ? 200 : 400,
    );
  }

  // Renomear um aparelho ("PC do escritorio", "Celular pessoal").
  if (path.startsWith("/api/devices/") && path.endsWith("/renomear") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/devices/".length, -"/renomear".length));
    if (!Number.isFinite(id)) return json({ ok: false, message: "Aparelho inválido." }, 400);
    const b = await bodyJson(req);
    const res = await renameDevice(auth.id, id, String(b.nome ?? ""));
    return json(res, res.ok ? 200 : 400);
  }

  // Desconectar um aparelho (libera a vaga na hora).
  if (path.startsWith("/api/devices/") && path.endsWith("/desconectar") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/devices/".length, -"/desconectar".length));
    if (!Number.isFinite(id)) return json({ ok: false, message: "Aparelho inválido." }, 400);
    const res = await revokeDevice(auth.id, id);
    return json(res, res.ok ? 200 : 400);
  }

  // Upgrade pago: 1 dispositivo extra do tipo dado, R$ 10,77/mes, via
  // Asaas (venda direta). PONTO DE INTEGRACAO ASAAS — sem a chave de
  // API (caso atual), devolve configured:false e avisa; nada e cobrado.
  if (path === "/api/devices/upgrade" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const tipo = String(b.tipo ?? "") === "celular" ? "celular" : "computador";
    const res = await createDeviceUpgradeCheckout({
      subscriberId: auth.id,
      email: auth.email,
      nome: auth.nome || auth.email,
      tipo: tipo as "computador" | "celular",
    });
    return json({ ok: res.ok, configured: res.configured, checkoutUrl: res.checkoutUrl, message: res.message }, res.ok ? 200 : 200);
  }

  // Liberar uma vaga SEM estar logado (tela "Limite de acessos"): o
  // assinante travado no login desconecta um aparelho informando o
  // e-mail e a senha dele — a mesma senha do login. Sem a senha certa,
  // nada e desconectado. Depois e so tocar em Entrar de novo.
  if (path === "/api/login/liberar-vaga" && req.method === "POST") {
    const b = await bodyJson(req);
    const email = resolveLoginEmail(String(b.email ?? ""));
    const password = String(b.password ?? "");
    const deviceRowId = Number(b.deviceId);
    if (!Number.isFinite(deviceRowId)) {
      return json({ ok: false, message: "Aparelho inválido." }, 400);
    }
    const db = getDb();
    const rows = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const sub = rows[0];
    if (!sub || !(await checkPassword(password, sub.senhaHash ?? ""))) {
      await recordLoginFailure(loginAttemptKeyEmail(email));
      return json({ ok: false, message: "Senha incorreta. Confira a senha e tente de novo." }, 400);
    }
    const res = await revokeDevice(sub.id, deviceRowId);
    return json(res, res.ok ? 200 : 400);
  }

  // --- Acesso ao simulado com codigo por compra (publico, sem login) -----
  // O aluno digita o e-mail da compra + o codigo que chegou no e-mail
  // dele e ve so os produtos que comprou. Quem nao pagou recebe a
  // mensagem generica de compra nao encontrada.
  if (path === "/api/simulado/acesso" && req.method === "POST") {
    const b = await bodyJson(req);
    const res = await checkSimuladoAccess(String(b.email ?? ""), String(b.codigo ?? ""));
    return json(res, res.ok ? 200 : 404);
  }


  // Video "No Dia da Prova": so com o token temporario gerado apos
  // validar e-mail + codigo, e com a compra ainda aprovada (reembolso
  // corta). Suporte a Range para tocar progressivamente no celular.
  if (path === "/api/simulado/video" && req.method === "GET") {
    const email = emailFromVideoToken(url.searchParams.get("t") ?? "");
    if (!email || !(await hasApprovedVideoPurchase(email))) {
      return json(
        { ok: false, message: "Acesso ao vídeo expirado. Volte à página de acesso e entre de novo com seu e-mail e código." },
        403,
      );
    }
    const file = join(import.meta.dir, "../../simulado-page/no-dia-da-prova.mp4");
    if (!existsSync(file)) return json({ ok: false, message: "Vídeo indisponível no momento." }, 404);
    const data = readFileSync(file);
    const headers: Record<string, string> = {
      "Content-Type": "video/mp4",
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
    };
    const range = req.headers.get("range");
    const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (m) {
      const start = m[1] ? Number(m[1]) : 0;
      const end = m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1;
      if (start < data.length && start <= end) {
        headers["Content-Range"] = `bytes ${start}-${end}/${data.length}`;
        headers["Content-Length"] = String(end - start + 1);
        return new Response(data.subarray(start, end + 1), { status: 206, headers });
      }
    }
    headers["Content-Length"] = String(data.length);
    return new Response(data, { headers });
  }

  // Simulado pago (Essencial/Avancado): HTML fica no servidor e so
  // sai com token temporario assinado + compra aprovada conferida de
  // novo. Sem link publico (vazamento de 22/12/2026).
  if (path === "/api/simulado/produto" && req.method === "GET") {
    const key = url.searchParams.get("k") ?? "";
    const email = emailFromVideoToken(url.searchParams.get("t") ?? "");
    if (
      (key !== "essencial" && key !== "avancado") ||
      !email ||
      !(await hasApprovedSimuladoPurchase(email, key))
    ) {
      return json(
        { ok: false, message: "Acesso ao simulado expirado. Volte à página de acesso e entre de novo com seu e-mail e código." },
        403,
      );
    }
    const file = join(import.meta.dir, `../../simulado-page/${key}.html`);
    if (!existsSync(file)) return json({ ok: false, message: "Simulado indisponível no momento." }, 404);
    return new Response(readFileSync(file), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  if (path === "/api/simulado/reenviar-codigo" && req.method === "POST") {
    const b = await bodyJson(req);
    const res = await resendSimuladoCode(String(b.email ?? ""));
    return json(res);
  }

  // Cadastrar uma compra de simulado de antes deste sistema (admin):
  // ex.: Edgard, 08/12/2026. O aluno recebe o e-mail com o codigo.
  if (path === "/api/admin/simulado/compra" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const key = identifyKiwifyProduct(String(b.produto ?? b.productName ?? ""));
    const orderId = String(b.orderId ?? b.order_id ?? "").trim();
    const email = normalizeEmail(String(b.email ?? ""));
    if (!key || key === "assinatura" || !orderId || !email) {
      return json({ ok: false, message: "Informe e-mail, produto (Essencial, Avançado, vídeo ou Combo) e ID do pedido." }, 400);
    }
    const rec = await recordSimuladoPurchase({
      email,
      nome: String(b.nome ?? ""),
      productKey: key,
      productName: String(b.produto ?? b.productName ?? ""),
      orderId,
      orderRef: String(b.orderRef ?? b.order_ref ?? ""),
    });
    return json({ ok: true, created: rec.created, emailSent: rec.emailSent, message: rec.created ? "Compra registrada e e-mail com o código enviado." : "Compra já estava registrada." });
  }

  // Consulta admin das compras de simulado: codigo enviado e
  // primeiro/ultimo acesso de cada aluno (?email= filtra).
  if (path === "/api/admin/simulado/compras" && req.method === "GET") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const email = new URL(req.url).searchParams.get("email") ?? "";
    return json({ ok: true, compras: await listSimuladoPurchases(email) });
  }

  // Cancelar acesso ao simulado de um e-mail (admin): acesso criado
  // manualmente sem pagamento nao libera mais nenhum produto.
  if (path === "/api/admin/simulado/revogar" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    if (!email) return json({ ok: false, message: "Informe o e-mail do acesso." }, 400);
    const revogadas = await cancelSimuladoAccessByEmail(email);
    return json({ ok: revogadas > 0, revogadas, message: revogadas > 0 ? "Acesso ao simulado cancelado." : "Nenhum acesso aprovado encontrado para esse e-mail." }, revogadas > 0 ? 200 : 404);
  }

  // E-mail de parabens pela compra do simulado (admin).
  if (path === "/api/admin/simulado/parabens" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const email = normalizeEmail(String(b.email ?? ""));
    const nome = String(b.nome ?? "").trim() || "aluno";
    if (!email) return json({ ok: false, message: "Informe o e-mail." }, 400);
    const html = `<p>Olá, ${nome}!</p><p>Parabéns pela compra do <strong>Combo Completo</strong> da <strong>Tiro Fácil</strong> — Simulado Essencial, Simulado Avançado e o vídeo “No Dia da Prova”.</p><p>Seu código de acesso chega em outro e-mail nosso. Para entrar, abra <a href="https://tirofacil.com.br/acesso-simulado">tirofacil.com.br/acesso-simulado</a> e digite o e-mail da compra + o código.</p><p>Boa sorte na prova! Estude com calma, refaça os blocos em que errar e revise as explicações.</p><p>Qualquer dúvida, fale com o nosso SAC: <a href="mailto:suporte@tirofacil.com.br">suporte@tirofacil.com.br</a>.</p><p>Equipe Tiro Fácil</p>`;
    const sent = await sendEmail(email, "Parabéns pela compra do Combo — Tiro Fácil", html);
    return json({ ok: sent.ok, provider: sent.provider, detail: sent.detail }, sent.ok ? 200 : 502);
  }

  // --- Verificacao em duas etapas (2FA por codigo no e-mail, opt-in) -------
  // Ativar: confirma a senha, recebe o codigo no e-mail, confirma o codigo.
  if (path === "/api/2fa/enable" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const password = String(b.password ?? "");
    if (!(await checkPassword(password, auth.senhaHash))) {
      return json({ ok: false, message: "Senha incorreta. Confira a senha e tente de novo." }, 400);
    }
    if (auth.twoFactorEnabled) {
      return json({ ok: true, message: "A verificação em duas etapas já está ativa nesta conta." });
    }
    const code = await createTwoFactorCode(auth.id, auth.email, "enable");
    const sent = await sendTwoFactorCodeEmail(auth.email, code, "enable");
    if (!sent.ok) console.error(`[2fa] e-mail de ativacao FALHOU para ${auth.email}: ${sent.detail}`);
    return json({ ok: true, message: "Enviamos um código de 6 dígitos para o seu e-mail. Digite o código para ativar a verificação em duas etapas." });
  }

  if (path === "/api/2fa/confirm" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const code = String(b.code ?? "").trim();
    const verified = await verifyTwoFactorCode(auth.id, "enable", code);
    if (!verified.ok) {
      return json(
        { ok: false, message: verified.reason === "expirado" ? "O código expirou (vale 10 minutos). Peça um código novo." : verified.reason === "tentativas" ? "Muitos códigos incorretos. O código foi invalidado — peça um código novo." : "Código incorreto. Confira o código do e-mail e tente de novo." },
        400,
      );
    }
    const db = getDb();
    await db.update(schema.subscribers).set({ twoFactorEnabled: 1, updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    return json({ ok: true, message: "Verificação em duas etapas ativada. No próximo login, você vai receber um código no e-mail." });
  }

  if (path === "/api/2fa/disable" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const password = String(b.password ?? "");
    if (!(await checkPassword(password, auth.senhaHash))) {
      return json({ ok: false, message: "Senha incorreta. Confira a senha e tente de novo." }, 400);
    }
    const db = getDb();
    await db.update(schema.subscribers).set({ twoFactorEnabled: 0, updatedAt: new Date() }).where(eq(schema.subscribers.id, auth.id));
    await invalidateTwoFactorCodes(auth.id);
    return json({ ok: true, message: "Verificação em duas etapas desativada. O login volta a pedir só o e-mail e a senha." });
  }

  // --- Backup do banco (so admin, com token) --------------------------------
  if (path === "/api/admin/backup" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const r = runBackup();
    return json({ ok: r.ok, file: r.file, sizeBytes: r.sizeBytes, detail: r.detail }, r.ok ? 200 : 500);
  }

  if (path === "/api/admin/backups" && req.method === "GET") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    return json({ ok: true, backups: listBackups() });
  }

  // --- Circulares -------------------------------------------------------------
  if (path === "/api/circulars" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.circulars);
    return json({ ok: true, circulars: rows.map((r) => ({ id: r.id, filename: r.filename, sizeBytes: r.sizeBytes, status: r.status, createdAt: r.createdAt.toISOString() })) });
  }

  if (path === "/api/circulars" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie um PDF." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isPdf(bytes)) return json({ ok: false, message: "O arquivo precisa ser um PDF." }, 400);
    if (bytes.length > 10 * 1024 * 1024) return json({ ok: false, message: "O PDF pode ter no máximo 10 MB." }, 400);
    const rel = saveUpload("circulares", bytes, "pdf");
    const db = getDb();
    await db.insert(schema.circulars).values({ filename: file.name.slice(0, 200), sizeBytes: bytes.length, filePath: rel });
    return json({ ok: true, message: "Circular enviada para revisão. Ela só entra na base depois de aprovada pela equipe." });
  }

  // --- Documentos do instrutor (pedido do Felipe, 13/12/2026) --------------
  // CRAF, guias de trânsito, certificado e portaria anexados pelo
  // assinante. Arquivo NUNCA público: fica em uploads/documentos/ (o
  // index.ts bloqueia a pasta) e só sai por aqui, para o dono logado.
  if (path === "/api/documentos" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json({
      ok: true,
      tipos: DOCUMENTO_TIPOS.map(({ id, label }) => ({ id, label })),
      documentos: await listDocumentos(auth.id),
    });
  }

  if (path === "/api/documentos" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const tipo = b.tipo;
    if (!isDocumentoTipo(tipo))
      return json({ ok: false, message: "Escolha o tipo do documento." }, 400);
    const titulo = String(b.titulo ?? "").trim().slice(0, 120);
    const validade = String(b.validade ?? "").trim();
    if (validade && !/^\d{4}-\d{2}-\d{2}$/.test(validade))
      return json({ ok: false, message: "Informe a validade no formato dia/mês/ano." }, 400);
    if (tipo === "guia_transito" && !validade)
      return json(
        { ok: false, message: "Informe a validade da guia de trânsito para o aviso de vencimento funcionar." },
        400,
      );
    const b64 = String(b.dataBase64 ?? "");
    if (b64.length < 100)
      return json({ ok: false, message: "Anexe o arquivo do documento (PDF ou foto)." }, 400);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.length > 10 * 1024 * 1024)
      return json({ ok: false, message: "O arquivo pode ter no máximo 10 MB." }, 400);
    const img = detectImage(bytes);
    const pdf = isPdf(bytes);
    if (!img && !pdf)
      return json({ ok: false, message: "Envie o documento em PDF, JPG, PNG ou WebP." }, 400);
    const ext = pdf ? "pdf" : img!.ext;
    const contentType = pdf ? "application/pdf" : img!.contentType;
    const rel = saveUpload("documentos", bytes, ext);
    const db = getDb();
    await db.insert(schema.subscriberDocuments).values({
      subscriberId: auth.id,
      email: auth.email,
      tipo,
      titulo: titulo || (DOCUMENTO_TIPOS.find((t) => t.id === tipo)?.label ?? "Documento"),
      arquivoPath: rel,
      arquivoNome: String(b.arquivoNome ?? "").slice(0, 160),
      contentType,
      validade,
      criadoEm: new Date(),
    });
    return json({ ok: true, documentos: await listDocumentos(auth.id) });
  }

  const docArquivo = path.match(/^\/api\/documentos\/(\d+)\/arquivo$/);
  if (docArquivo && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.subscriberDocuments)
      .where(eq(schema.subscriberDocuments.id, Number(docArquivo[1])))
      .limit(1);
    const doc = rows[0];
    if (!doc || doc.subscriberId !== auth.id)
      return json({ ok: false, message: "Documento não encontrado." }, 404);
    const full = uploadPath(doc.arquivoPath);
    if (!existsSync(full))
      return json({ ok: false, message: "Arquivo não encontrado." }, 404);
    return new Response(readFileSync(full), {
      headers: {
        "Content-Type": doc.contentType,
        "Content-Disposition": disposicaoInline(doc.arquivoNome || "documento"),
        "Cache-Control": "private, no-store",
      },
    });
  }

  const docExcluir = path.match(/^\/api\/documentos\/(\d+)$/);
  if (docExcluir && req.method === "DELETE") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.subscriberDocuments)
      .where(eq(schema.subscriberDocuments.id, Number(docExcluir[1])))
      .limit(1);
    const doc = rows[0];
    if (!doc || doc.subscriberId !== auth.id)
      return json({ ok: false, message: "Documento não encontrado." }, 404);
    await db
      .delete(schema.subscriberDocuments)
      .where(eq(schema.subscriberDocuments.id, doc.id));
    try {
      unlinkSync(uploadPath(doc.arquivoPath));
    } catch {
      // arquivo já não estava lá; o registro saiu mesmo assim
    }
    return json({ ok: true, documentos: await listDocumentos(auth.id) });
  }

  // --- CAC News (pedido do Felipe, 11/12/2026) -------------------------------
  // GET devolve as notícias do banco; se a última busca tem mais de 24h,
  // a busca nova roda em segundo plano (listCacNews). POST força a busca
  // agora — no máximo 1 vez a cada 10 minutos por assinante.
  if (path === "/api/cac-news" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const data = await listCacNews(db);
    return json({ ok: true, ...data });
  }

  // Interesses de notícias do assinante (13/12/2026): temas que ele
  // seleciona na guia; guardados na conta dele.
  if (path === "/api/cac-news/interests" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json({
      ok: true,
      catalogo: NEWS_INTERESTS.map(({ id, label, keywords }) => ({ id, label, keywords: [...keywords] })),
      selecionados: sanitizeInterests(auth.newsInterests ?? ""),
      livres: sanitizeCustomInterests(auth.newsCustomInterests ?? "[]"),
    });
  }

  if (path === "/api/cac-news/interests" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const selecionados = sanitizeInterests(b.selecionados);
    const livres = sanitizeCustomInterests(b.livres);
    const anteriores = sanitizeCustomInterests(auth.newsCustomInterests ?? "[]");
    const db = getDb();
    await db
      .update(schema.subscribers)
      .set({
        newsInterests: selecionados.join(","),
        newsCustomInterests: JSON.stringify(livres),
      })
      .where(eq(schema.subscribers.id, auth.id));
    // Tema livre novo: busca na hora, sem esperar a atualizacao diaria.
    const novos = livres.filter(
      (t) => !anteriores.some((a) => a.toLowerCase() === t.toLowerCase()),
    );
    let added = 0;
    if (novos.length > 0)
      added = await buscarInteressesLivres(db, novos).catch(() => 0);
    return json({ ok: true, selecionados, livres, added });
  }

  if (path === "/api/cac-news/refresh" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    try {
      const { added } = await refreshCacNews(db);
      const data = await listCacNews(db);
      return json({ ok: true, added, ...data });
    } catch {
      return json({ ok: false, message: "Não foi possível buscar as notícias agora. Tente de novo mais tarde." }, 502);
    }
  }

  // --- Guia "Processos" — acompanhamento dos processos dos clientes
  // na Policia Federal (pedido do Felipe, 10/12/2026; desenho
  // corrigido por ele em 10/12/2026 às 08:38). CPF e senha gov.br
  // ficam CIFRADOS no banco (AES-256-GCM, chave do SESSION_SECRET —
  // ver processos.ts) e so sao decifrados na resposta para o
  // despachante dono da conta, logado. A senha so e gravada com o
  // consentimento do cliente registrado. O botao "Consultar" abre o
  // portal oficial em nova aba e devolve as credenciais para o
  // despachante usar no login manual — sem preenchimento automatico e
  // sem tentar burlar CAPTCHA, bloqueio ou verificacao do gov.br.
  // O temporizador e global (um navegador, uma conta gov.br por vez):
  // a ultima consulta de QUALQUER cliente vale para todos. Ele e so
  // INFORMATIVO — desde 10/12/2026 (correcao do Felipe) o botao
  // "Consultar" nunca trava: um clique so abre o portal e nao garante
  // que o processo foi consultado. A "Ultima consulta" de cada cliente
  // e a data/hora da ultima vez que o despachante clicou em "Consultar"
  // para ele (pedido do Felipe, 10/12/2026 as 11:12): ela e registrada
  // AUTOMATICAMENTE no clique (rota "consultar"), sem o despachante
  // digitar nada — e o resultado da consulta ou o salvar status/
  // observacao nao a sobrescrevem. O tempo para a proxima consulta
  // ("Proxima consulta em MM:SS") fica SOMENTE no cartao do topo da
  // guia, nunca ao lado do nome do cliente.
  function processoJson(r: typeof schema.processosClientes.$inferSelect) {
    // CPF decifrado so para o dono da conta; a senha NUNCA vem na
    // lista — so na rota de credenciais e na resposta do "Consultar".
    const cpf = r.cpfEnc
      ? decifrarCredencialSeguro(r.cpfEnc)
      : (r.cpf ?? "");
    return {
      id: r.id,
      nome: r.nome,
      cpf,
      temSenha: Boolean(r.senhaEnc),
      consentimento: r.consentimento,
      consentimentoEm: r.consentimentoEm ? r.consentimentoEm.toISOString() : null,
      tipo: r.tipo,
      tipoLabel: PROCESSOS_TIPOS[r.tipo as keyof typeof PROCESSOS_TIPOS]?.label ?? PROCESSOS_TIPOS.cac.label,
      numeroProcesso: r.numeroProcesso,
      whatsapp: r.whatsapp ?? "",
      status: r.status,
      observacao: r.observacao,
      ultimaConsultaEm: r.ultimaConsultaEm ? r.ultimaConsultaEm.toISOString() : null,
      // Selo "Verificação em duas etapas": só true quando a extensão
      // JÁ VIU a tela do código numa consulta (pedido do Felipe,
      // 10/12/2026 às 12:47). Nunca visto = false, sem afirmar que não tem.
      temVerificacaoDuasEtapas: Boolean(r.temVerificacaoDuasEtapas),
      verificacaoDetectadaEm: r.verificacaoDetectadaEm ? r.verificacaoDetectadaEm.toISOString() : null,
      portalUrl: portalUrlForTipo(r.tipo),
    };
  }

  async function processosEstado(db: ReturnType<typeof getDb>, email: string) {
    const cfg = await db.select().from(schema.processosConfig).where(eq(schema.processosConfig.subscriberEmail, email)).limit(1);
    const esperaMinutos = cfg[0] ? clampEsperaMinutos(cfg[0].esperaMinutos) : PROCESSOS_ESPERA_PADRAO_MINUTOS;
    const rows = await db.select().from(schema.processosClientes).where(eq(schema.processosClientes.subscriberEmail, email)).orderBy(asc(schema.processosClientes.nome));
    const ultimaMs = rows.reduce<number | null>((acc, r) => {
      const ms = r.ultimaConsultaEm ? r.ultimaConsultaEm.getTime() : null;
      return ms && (!acc || ms > acc) ? ms : acc;
    }, null);
    const proxima = proximaConsultaEm(ultimaMs, esperaMinutos);
    return {
      esperaMinutos,
      faltaSegundos: faltaSegundosParaProximaConsulta(ultimaMs, esperaMinutos),
      proximaConsultaEm: proxima ? proxima.toISOString() : null,
      clientes: rows.map(processoJson),
    };
  }

  if (path === "/api/processos" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    return json({ ok: true, hubUrl: PROCESSOS_HUB_URL, tipos: PROCESSOS_TIPOS, ...(await processosEstado(db, auth.email)) });
  }

  if (path === "/api/processos" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const v = validateProcessoInput(b, { exigirNome: true });
    if (!v.ok) return json({ ok: false, message: v.message }, 400);
    const db = getDb();
    // CPF e senha so entram cifrados; a senha so entra com o
    // consentimento do cliente registrado (validado acima).
    const agora = new Date();
    const [row] = await db.insert(schema.processosClientes).values({
      subscriberEmail: auth.email, nome: v.data.nome, cpf: "",
      cpfEnc: v.data.cpf ? cifrarCredencial(v.data.cpf) : "",
      senhaEnc: v.data.senhaGov ? cifrarCredencial(v.data.senhaGov) : "",
      consentimento: v.data.consentimento,
      consentimentoEm: v.data.consentimento ? agora : null,
      tipo: v.data.tipo, numeroProcesso: v.data.numeroProcesso,
      whatsapp: v.data.whatsapp,
      status: v.data.status, observacao: v.data.observacao,
    }).returning();
    return json({ ok: true, id: row?.id ?? null, message: "Cliente adicionado à guia Processos." });
  }

  if (path === "/api/processos/config" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const esperaMinutos = clampEsperaMinutos(b.esperaMinutos);
    const db = getDb();
    const existing = await db.select().from(schema.processosConfig).where(eq(schema.processosConfig.subscriberEmail, auth.email)).limit(1);
    if (existing[0]) {
      await db.update(schema.processosConfig).set({ esperaMinutos, updatedAt: new Date() }).where(eq(schema.processosConfig.id, existing[0].id));
    } else {
      await db.insert(schema.processosConfig).values({ subscriberEmail: auth.email, esperaMinutos });
    }
    return json({ ok: true, esperaMinutos, message: `Tempo de espera entre consultas ajustado para ${esperaMinutos} minutos.` });
  }

  if (path.startsWith("/api/processos/") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const resto = path.slice("/api/processos/".length);
    const [idRaw, acao] = resto.split("/");
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Cliente não encontrado." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.processosClientes).where(and(eq(schema.processosClientes.id, id), eq(schema.processosClientes.subscriberEmail, auth.email))).limit(1);
    const alvo = rows[0];
    if (!alvo) return json({ ok: false, message: "Cliente não encontrado." }, 404);
    const b = await bodyJson(req);

    if (acao === "remover") {
      await db.delete(schema.processosClientes).where(eq(schema.processosClientes.id, id));
      return json({ ok: true, message: "Cliente removido da guia Processos." });
    }

    // Credenciais do cliente, so para o despachante dono da conta e
    // logado: CPF e senha decifrados na hora, para usar no login
    // manual do portal. A senha nunca vem na lista — so aqui, por
    // pedido explicito, e na resposta do "Consultar".
    if (acao === "credenciais") {
      const cpf = alvo.cpfEnc ? decifrarCredencialSeguro(alvo.cpfEnc) : (alvo.cpf ?? "");
      const senhaGov = alvo.senhaEnc ? decifrarCredencialSeguro(alvo.senhaEnc) : "";
      if (!cpf && !senhaGov) {
        return json({ ok: false, message: "Este cliente não tem credenciais salvas. Edite o cliente e salve o CPF e a senha gov.br dele, com a autorização registrada." }, 404);
      }
      return json({ ok: true, nome: alvo.nome, cpf, senhaGov, temSenha: Boolean(alvo.senhaEnc), consentimento: alvo.consentimento });
    }

    if (acao === "consultar") {
      // Correção do Felipe (10/12/2026 às 10:39): o botão NÃO trava.
      // Um clique só abre o portal numa nova aba para logar — não
      // garante que o processo foi consultado, e o despachante pode
      // precisar clicar de novo. Por isso não há 429 aqui. E correção
      // do Felipe (10/12/2026 às 11:12): o clique REGISTRA a "Última
      // consulta" deste cliente (data/hora de agora), automaticamente,
      // sem o despachante digitar — é o campo "Última consulta: DD/MM
      // às HH:MM" ao lado do status, na lista. O resultado da consulta
      // (rota "resultado") e o salvar status/observação NÃO sobrescrevem
      // essa hora. O tempo de espera continua existindo, mas só como
      // INFORMAÇÃO no cartão do topo da guia ("Próxima consulta em
      // MM:SS"), sem travar o botão.
      const agora = new Date();
      await db.update(schema.processosClientes).set({ ultimaConsultaEm: agora, updatedAt: agora }).where(eq(schema.processosClientes.id, id));
      const cpf = alvo.cpfEnc ? decifrarCredencialSeguro(alvo.cpfEnc) : (alvo.cpf ?? "");
      const senhaGov = alvo.senhaEnc ? decifrarCredencialSeguro(alvo.senhaEnc) : "";
      return json({
        ok: true,
        url: portalUrlForTipo(alvo.tipo),
        tipoLabel: PROCESSOS_TIPOS[alvo.tipo as keyof typeof PROCESSOS_TIPOS]?.label ?? PROCESSOS_TIPOS.cac.label,
        cpf, senhaGov, temSenha: Boolean(alvo.senhaEnc),
        message: senhaGov
          ? "O portal da PF abriu em uma nova aba — faça o login manual com o CPF e a senha abaixo. Se o gov.br pedir o código de duas etapas, peça ao cliente e digite, marcando \"salvar navegador\". Depois de ver o resultado no portal, anote o status na observação do cliente."
          : "O portal da PF abriu em uma nova aba — faça o login com a conta gov.br do cliente. Este cliente não tem senha salva: edite o cliente e salve a senha dele, com a autorização registrada.",
      });
    }

    // Verificação em duas etapas detectada pela extensão (pedido do
    // Felipe, 10/12/2026 às 12:47): quando a extensão encontra a tela
    // do código de 2FA do gov.br numa consulta, ela chama esta rota e
    // marca o cliente — sem o despachante digitar nada. Idempotente:
    // chamar de novo só atualiza a data da detecção. O resultado da
    // consulta e o salvar status/observação NUNCA limpam o selo.
    if (acao === "verificacao") {
      const agora = new Date();
      await db.update(schema.processosClientes).set({
        temVerificacaoDuasEtapas: 1,
        verificacaoDetectadaEm: agora,
        updatedAt: agora,
      }).where(eq(schema.processosClientes.id, id));
      return json({ ok: true, temVerificacaoDuasEtapas: true, message: "Verificação em duas etapas detectada para este cliente." });
    }

    // Resultado lido no portal pela extensão do Chrome ("Tiro Fácil —
    // Consulta de Processos"): salva o status e a observação do
    // cliente. Só o despachante dono da conta, logado, pode gravar — a
    // extensão chama com o cookie da sessão dele. Não recebe credencial
    // nenhuma. NÃO toca em ultimaConsultaEm: a "Última consulta" é a
    // hora do clique em "Consultar" (rota "consultar", 10/12/2026 às
    // 11:12) e não é sobrescrita pelo resultado.
    if (acao === "resultado") {
      const status = String(b.status ?? "").trim().slice(0, 120);
      const observacao = String(b.observacao ?? "").trim().slice(0, 2000);
      if (!status && !observacao) {
        return json({ ok: false, message: "A extensão não trouxe nenhum status do portal." }, 400);
      }
      const agora = new Date();
      await db.update(schema.processosClientes).set({
        ...(status ? { status } : {}),
        ...(observacao ? { observacao } : {}),
        updatedAt: agora,
      }).where(eq(schema.processosClientes.id, id));
      return json({ ok: true, message: "Resultado da consulta salvo na guia Processos." });
    }

    // Atualizar (sem acao): nome, CPF, sistema, numero, status,
    // observacao, senha e consentimento. Senha em branco mantem a
    // senha ja salva; senha nova exige consentimento (o digitado agora
    // ou o ja registrado para este cliente).
    const v = validateProcessoInput(b, { exigirNome: false, consentimentoExistente: alvo.consentimento });
    if (!v.ok) return json({ ok: false, message: v.message }, 400);
    const nome = v.data.nome || alvo.nome;
    const consentimento = v.data.consentimento || alvo.consentimento;
    // Correção do Felipe (10/12/2026 às 11:12): a "Última consulta" é a
    // hora do clique em "Consultar" — salvar status/observação NÃO a
    // sobrescreve (antes marcava aqui; agora só a rota "consultar"
    // registra a hora, automaticamente no clique).
    // Atualizar: o WhatsApp só muda quando vem no corpo — se o corpo
    // não trouxer o campo, mantém o salvo (clientes antigos e chamadas
    // da extensão que só mandam status/observação não apagam o número).
    await db.update(schema.processosClientes).set({
      nome,
      cpf: "",
      cpfEnc: v.data.cpf ? cifrarCredencial(v.data.cpf) : alvo.cpfEnc,
      ...(v.data.senhaGov ? { senhaEnc: cifrarCredencial(v.data.senhaGov) } : {}),
      consentimento,
      ...(v.data.consentimento ? { consentimentoEm: new Date() } : {}),
      tipo: v.data.tipo, numeroProcesso: v.data.numeroProcesso,
      ...("whatsapp" in b ? { whatsapp: v.data.whatsapp } : {}),
      status: v.data.status, observacao: v.data.observacao, updatedAt: new Date(),
    }).where(eq(schema.processosClientes.id, id));
    return json({ ok: true, message: "Dados do cliente atualizados." });
  }

  // --- Minha pagina -----------------------------------------------------------
  if (path === "/api/page" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    const p = rows[0];
    // Felipe: a premium ja esta no ar — devolve a pagina como pronta
    // mesmo sem cadastro salvo (e mesmo que um cadastro antigo esteja
    // "em preparacao"): ele nao precisa concluir nada de novo.
    if (!p && auth.email === FELIPE_EMAIL) {
      return json({ ok: true, page: felipeExistingPage() });
    }
    if (p && auth.email === FELIPE_EMAIL && p.slug === FELIPE_SLUG) {
      const armas = parseArmas(p.armas);
      return json({
        ok: true,
        page: {
          nome: p.nome, slug: p.slug, whatsapp: p.whatsapp, instagram: p.instagram,
          portaria: p.portaria, cidade: p.cidade, uf: p.uf,
          clubes: JSON.parse(p.clubes || "[]"),
          armas: armas.map((a) => ({ nome: a.nome, fotoBlobKey: a.fotoBlobKey, fotoUrl: a.fotoBlobKey ? uploadUrl(a.fotoBlobKey) : null })),
          linkAfiliado: p.linkAfiliado,
          affiliateLinks: JSON.parse(p.linksAfiliados || "{}"),
          fotoPerfilBlobKey: p.fotoPerfilPath, fotoCapaBlobKey: p.fotoCapaPath,
          fotoPerfilUrl: uploadUrl(p.fotoPerfilPath), fotoCapaUrl: uploadUrl(p.fotoCapaPath),
          status: "publicada", link: FELIPE_PAGE_URL,
          creationStatus: "pronta", creationNote: FELIPE_PAGE_NOTE,
          createdPageUrl: FELIPE_PAGE_URL, updatedAt: p.updatedAt.toISOString(),
          cadastroConcluidoEm: p.cadastroConcluidoEm ? p.cadastroConcluidoEm.toISOString() : null,
          notificacaoCadastroEnviadaEm: p.notificacaoCadastroEnviadaEm ? p.notificacaoCadastroEnviadaEm.toISOString() : null,
          paginaExistente: true,
        },
      });
    }
    if (!p) return json({ ok: true, page: null });
    const armas = parseArmas(p.armas);
    return json({
      ok: true,
      page: {
        nome: p.nome, slug: p.slug, whatsapp: p.whatsapp, instagram: p.instagram,
        portaria: p.portaria, cidade: p.cidade, uf: p.uf,
        clubes: JSON.parse(p.clubes || "[]"),
        armas: armas.map((a) => ({ nome: a.nome, fotoBlobKey: a.fotoBlobKey, fotoUrl: a.fotoBlobKey ? uploadUrl(a.fotoBlobKey) : null })),
        linkAfiliado: p.linkAfiliado,
        affiliateLinks: JSON.parse(p.linksAfiliados || "{}"),
        fotoPerfilBlobKey: p.fotoPerfilPath, fotoCapaBlobKey: p.fotoCapaPath,
        fotoPerfilUrl: uploadUrl(p.fotoPerfilPath), fotoCapaUrl: uploadUrl(p.fotoCapaPath),
        status: p.status, link: p.slug ? `https://tirofacil.com.br/${p.slug}` : "",
        creationStatus: p.creationStatus, creationNote: p.creationNote,
        createdPageUrl: p.createdPageUrl, updatedAt: p.updatedAt.toISOString(),
        cadastroConcluidoEm: p.cadastroConcluidoEm ? p.cadastroConcluidoEm.toISOString() : null,
        notificacaoCadastroEnviadaEm: p.notificacaoCadastroEnviadaEm ? p.notificacaoCadastroEnviadaEm.toISOString() : null,
      },
    });
  }

  // --- Cadastros de pagina pendentes (so admin, com token) -----------------
  // Lista os cadastros concluidos e ainda em preparacao, para a Lume ver
  // o que falta criar sem depender so do e-mail de notificacao.
  if (path === "/api/admin/page-requests" && req.method === "GET") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const db = getDb();
    // ?email= devolve o cadastro daquele assinante em qualquer status
    // (inclusive ja publicado), para conferir dados e fotos depois da
    // montagem sem depender da lista de pendentes.
    const emailParam = normalizeEmail(url.searchParams.get("email") ?? "");
    const rows = emailParam
      ? await db.select().from(schema.instructorPages)
          .where(eq(schema.instructorPages.subscriberEmail, emailParam)).limit(1)
      : await db.select().from(schema.instructorPages)
          .where(eq(schema.instructorPages.status, "em_preparacao"))
          .orderBy(desc(schema.instructorPages.cadastroConcluidoEm)).limit(100);
    return json({
      ok: true,
      requests: rows.map((p) => ({
        email: p.subscriberEmail, nome: p.nome, slug: p.slug,
        link: p.slug ? `https://tirofacil.com.br/${p.slug}` : "",
        whatsapp: p.whatsapp, instagram: p.instagram, portaria: p.portaria,
        cidade: p.cidade, uf: p.uf, clubes: JSON.parse(p.clubes || "[]"),
        armas: parseArmas(p.armas).map((a) => a.nome),
        // Fotos do cadastro (perfil/capa e por arma), para a Lume
        // montar a pagina sem pedir os arquivos ao instrutor: o
        // e-mail de cadastro promete os dados completos e as fotos
        // neste endpoint, mas a listagem nao as incluia.
        fotoPerfilUrl: uploadUrl(p.fotoPerfilPath) || null,
        fotoCapaUrl: uploadUrl(p.fotoCapaPath) || null,
        armasFotos: parseArmas(p.armas).map((a) => ({ nome: a.nome, fotoUrl: a.fotoBlobKey ? uploadUrl(a.fotoBlobKey) : null })),
        status: p.status, creationStatus: p.creationStatus,
        cadastroConcluidoEm: p.cadastroConcluidoEm ? p.cadastroConcluidoEm.toISOString() : null,
        notificacaoCadastroEnviadaEm: p.notificacaoCadastroEnviadaEm ? p.notificacaoCadastroEnviadaEm.toISOString() : null,
        createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
      })),
    });
  }

  // Marcar um cadastro de pagina como publicado, depois de montar a
  // pagina manualmente no modelo oficial (fora do gerador de template):
  // tira o cadastro da lista de pendentes e registra a URL final.
  // Só admin (token); o e-mail identifica o cadastro, um por assinante.
  if (path === "/api/admin/page-requests/mark-published" && req.method === "POST") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const email = String(b.email ?? "").trim().toLowerCase();
    const createdPageUrl = String(b.createdPageUrl ?? "").trim().slice(0, 300);
    if (!email || !createdPageUrl) return json({ ok: false, message: "Informe o e-mail do cadastro e a URL da página publicada." }, 400);
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, email)).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Cadastro não encontrado para este e-mail." }, 404);
    await db.update(schema.instructorPages).set({
      status: "publicada", creationStatus: "pronta", createdPageUrl, updatedAt: new Date(),
    }).where(eq(schema.instructorPages.id, rows[0].id));
    return json({ ok: true, email, slug: rows[0].slug, createdPageUrl });
  }

  // --- Minha pagina de despachante ---------------------------------------
  // Mesmos campos do formulario de cadastro de despachante do Google
  // Forms (sem depender dele): nome, nome para o link, WhatsApp,
  // Instagram opcional, cidade/UF, servicos, link de afiliado do Combo
  // opcional, observacoes opcional e fotos de perfil e capa
  // obrigatorias. Um cadastro por assinante; concluir marca
  // "em_preparacao" e dispara a mesma notificacao instantanea por
  // e-mail para a Lume (deduplicada por hash, como a do instrutor).
  if (path === "/api/dispatcher-page" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.subscriberEmail, auth.email)).limit(1);
    const d = rows[0];
    if (!d) return json({ ok: true, page: null });
    return json({
      ok: true,
      page: {
        nome: d.nome, slug: d.slug, whatsapp: d.whatsapp, instagram: d.instagram,
        cidade: d.cidade, uf: d.uf, servicos: d.servicos,
        linkAfiliado: d.linkAfiliado, observacoes: d.observacoes,
        fotoPerfilBlobKey: d.fotoPerfilPath, fotoCapaBlobKey: d.fotoCapaPath,
        fotoPerfilUrl: uploadUrl(d.fotoPerfilPath), fotoCapaUrl: uploadUrl(d.fotoCapaPath),
        status: d.status, link: d.slug ? `https://tirofacil.com.br/${d.slug}` : "",
        creationStatus: d.creationStatus, creationNote: d.creationNote,
        createdPageUrl: d.createdPageUrl, updatedAt: d.updatedAt.toISOString(),
        cadastroConcluidoEm: d.cadastroConcluidoEm ? d.cadastroConcluidoEm.toISOString() : null,
        notificacaoCadastroEnviadaEm: d.notificacaoCadastroEnviadaEm ? d.notificacaoCadastroEnviadaEm.toISOString() : null,
      },
    });
  }

  if (path === "/api/admin/dispatcher-page-requests" && req.method === "GET") {
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherPages)
      .where(eq(schema.dispatcherPages.status, "em_preparacao"))
      .orderBy(desc(schema.dispatcherPages.cadastroConcluidoEm)).limit(100);
    return json({
      ok: true,
      requests: rows.map((d) => ({
        tipo: "despachante",
        email: d.subscriberEmail, nome: d.nome, slug: d.slug,
        link: d.slug ? `https://tirofacil.com.br/${d.slug}` : "",
        whatsapp: d.whatsapp, instagram: d.instagram,
        cidade: d.cidade, uf: d.uf, servicos: d.servicos,
        linkAfiliado: d.linkAfiliado, observacoes: d.observacoes,
        status: d.status, creationStatus: d.creationStatus,
        cadastroConcluidoEm: d.cadastroConcluidoEm ? d.cadastroConcluidoEm.toISOString() : null,
        notificacaoCadastroEnviadaEm: d.notificacaoCadastroEnviadaEm ? d.notificacaoCadastroEnviadaEm.toISOString() : null,
        createdAt: d.createdAt.toISOString(), updatedAt: d.updatedAt.toISOString(),
      })),
    });
  }

  if (path === "/api/dispatcher-page" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const slug = normalizeSlug(String(b.slug ?? b.nome ?? ""));
    if (!slug || RESERVED_SLUGS.has(slug)) return json({ ok: false, message: "Escolha outro nome para o link da sua página." }, 400);
    const nome = String(b.nome ?? "").slice(0, 120).trim();
    const whatsapp = String(b.whatsapp ?? "").slice(0, 40);
    const cidade = String(b.cidade ?? "").slice(0, 120).trim();
    const uf = String(b.uf ?? "").slice(0, 10).trim().toUpperCase();
    const servicos = String(b.servicos ?? "").slice(0, 2000).trim();
    const fotoPerfilPath = String(b.fotoPerfilBlobKey ?? b.fotoPerfilPath ?? "").slice(0, 300);
    const fotoCapaPath = String(b.fotoCapaBlobKey ?? b.fotoCapaPath ?? "").slice(0, 300);
    if (nome.length < 3) return json({ ok: false, message: "Preencha o seu nome completo." }, 400);
    if (slug.length < 3) return json({ ok: false, message: "Escolha o nome para o link da sua página (mínimo de 3 letras)." }, 400);
    if (whatsapp.replace(/\D/g, "").length < 10) return json({ ok: false, message: "Preencha o seu WhatsApp com DDD." }, 400);
    if (cidade.length < 2) return json({ ok: false, message: "Preencha a sua cidade." }, 400);
    if (uf.length !== 2) return json({ ok: false, message: "Preencha a UF com 2 letras (ex.: RJ)." }, 400);
    if (servicos.length < 3) return json({ ok: false, message: "Informe os serviços que você atende." }, 400);
    if (!fotoPerfilPath) return json({ ok: false, message: "Envie a sua foto de perfil (obrigatória)." }, 400);
    if (!fotoCapaPath) return json({ ok: false, message: "Envie a sua foto de capa (obrigatória)." }, 400);
    const db = getDb();
    const existing = await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.subscriberEmail, auth.email)).limit(1);
    const values = {
      nome, slug, whatsapp,
      instagram: String(b.instagram ?? "").slice(0, 120),
      cidade, uf, servicos,
      linkAfiliado: String(b.linkAfiliado ?? "").slice(0, 300),
      observacoes: String(b.observacoes ?? "").slice(0, 2000),
      fotoPerfilPath, fotoCapaPath,
      status: "em_preparacao" as const,
      // Concluir o cadastro = pedido pendente: se a página já estava
      // pronta, a versão nova fica pendente até a Lume recriar (o arquivo
      // da versão antiga continua servido até lá), como no instrutor.
      creationStatus: existing[0]?.creationStatus === "pronta" ? "" : existing[0]?.creationStatus ?? "",
      updatedAt: new Date(),
    };
    if (existing[0]) {
      await db.update(schema.dispatcherPages).set(values).where(eq(schema.dispatcherPages.id, existing[0].id));
    } else {
      await db.insert(schema.dispatcherPages).values({ ...values, subscriberEmail: auth.email });
    }
    const saved = (await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.subscriberEmail, auth.email)).limit(1))[0];
    const concluidoEm = new Date();
    if (saved) {
      const hash = createHash("sha256")
        .update(JSON.stringify({
          nome, slug, whatsapp, instagram: values.instagram,
          cidade, uf, servicos, linkAfiliado: values.linkAfiliado,
          observacoes: values.observacoes,
          fotoPerfilPath, fotoCapaPath,
        }))
        .digest("hex");
      const notify: Record<string, unknown> = { cadastroConcluidoEm: concluidoEm, updatedAt: concluidoEm };
      if (saved.notificacaoCadastroHash !== hash) {
        const data: DispatcherPageRegistrationData = {
          nome, email: auth.email, slug, whatsapp,
          instagram: values.instagram, cidade, uf, servicos,
          linkAfiliado: values.linkAfiliado, observacoes: values.observacoes,
          concluidoEm,
        };
        const sent = await sendDispatcherPageRegistrationEmail(data);
        if (sent.ok) {
          notify.notificacaoCadastroEnviadaEm = concluidoEm;
          notify.notificacaoCadastroHash = hash;
        } else {
          console.error(`[cadastro-pagina-despachante] notificacao FALHOU para ${auth.email}: ${sent.detail}`);
        }
      }
      await db.update(schema.dispatcherPages).set(notify).where(eq(schema.dispatcherPages.id, saved.id));
    }
    return json({ ok: true, message: "Cadastro salvo. Sua página ficará pronta em até 24 horas.", link: `https://tirofacil.com.br/${slug}`, status: "em_preparacao" });
  }

  // --- Google Drive do despachante ---------------------------------------
  // O despachante conecta o Drive DELE em um toque (OAuth do Google,
  // escopo minimo drive.file — o app so ve o que ele mesmo criou).
  // Status: GET /api/drive/status — devolve configured (credenciais do
  // app Tiro Facil no Google Cloud) e connected (este assinante).
  // Conectar: GET /api/drive/connect — redireciona para o Google.
  // Callback: GET /api/drive/callback?code&state — troca o codigo pelos
  // tokens, cria a pasta raiz "Tiro Facil" no Drive dele e grava a
  // conexao (refresh token cifrado). Desconectar: POST /api/drive/disconnect.
  // Upload do cliente (publico, sem login): POST
  // /api/public/despachante/:slug/anexo — o slug identifica o
  // despachante; sem conexao dele, devolve driveConnected:false e o
  // cliente mantem a previa local + WhatsApp, como hoje.
  if (path === "/api/drive/status" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.subscriberEmail, auth.email)).limit(1);
    const c = rows[0];
    return json({
      ok: true,
      configured: driveConfigured(),
      connected: Boolean(c),
      googleEmail: c?.googleEmail ?? "",
      connectedAt: c?.connectedAt ? c.connectedAt.toISOString() : null,
    });
  }

  if (path === "/api/drive/connect" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    if (!driveConfigured()) {
      return json({ ok: false, message: "A conexão com o Google Drive ainda não foi configurada no servidor (faltam as credenciais do Google Cloud). Fale com o suporte: suporte@tirofacil.com.br." }, 503);
    }
    return Response.redirect(driveAuthUrl(auth.email), 302);
  }

  if (path === "/api/drive/callback" && req.method === "GET") {
    const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
    const fail = (msg: string) => Response.redirect(`${base}/?drive=erro&msg=${encodeURIComponent(msg)}`, 302);
    const code = url.searchParams.get("code") ?? "";
    const state = url.searchParams.get("state") ?? "";
    const email = verifyDriveState(state);
    if (!code || !email) return fail("Não foi possível confirmar a conexão. Tente de novo.");
    if (!driveConfigured()) return fail("A conexão com o Google Drive não está configurada no servidor.");
    try {
      const { accessToken, refreshToken } = await exchangeDriveCode(code);
      const googleEmail = await driveAccountEmail(accessToken);
      const rootFolderId = await ensureDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME, null);
      const db = getDb();
      const existing = await db.select().from(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.subscriberEmail, email)).limit(1);
      const values = {
        googleEmail,
        refreshTokenEnc: encryptRefreshToken(refreshToken),
        rootFolderId,
        connectedAt: new Date(),
        updatedAt: new Date(),
      };
      if (existing[0]) {
        await db.update(schema.dispatcherDriveConnections).set(values).where(eq(schema.dispatcherDriveConnections.id, existing[0].id));
      } else {
        await db.insert(schema.dispatcherDriveConnections).values({ ...values, subscriberEmail: email });
      }
      return Response.redirect(`${base}/?drive=conectado`, 302);
    } catch (e) {
      console.error("[drive] callback falhou:", e instanceof Error ? e.message : e);
      return fail("O Google não concluiu a conexão. Tente de novo.");
    }
  }

  if (path === "/api/drive/disconnect" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.subscriberEmail, auth.email)).limit(1);
    const c = rows[0];
    if (c) {
      try {
        const refreshToken = decryptRefreshToken(c.refreshTokenEnc);
        await revokeDriveToken(refreshToken);
      } catch {
        // Mesmo sem revogar no Google, a conexao e apagada aqui.
      }
      await db.delete(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.id, c.id));
    }
    return json({ ok: true, message: "Google Drive desconectado. Os documentos que já estavam no seu Drive continuam lá; os próximos anexos voltam a ficar só na prévia e no WhatsApp." });
  }

  // --- Página pública do cliente do despachante -------------------------
  // Hospedada aqui (ex.: tirofacil.com.br/despachante/<slug>), com o
  // mesmo fluxo em 4 etapas da demonstração — serviço, checklist com
  // anexos, dados/endereço, revisão com ficha para o WhatsApp — e com
  // os anexos subindo para o Google Drive do despachante conectado
  // (POST /api/public/despachante/:slug/anexo). Sem conexão, o cliente
  // mantém a prévia local + WhatsApp, sem quebrar.
  // O slug "ricardo-almeida" é a demonstração aprovada pelo Felipe
  // (despachante fictício da página demo): não há cadastro dele no
  // banco, então os dados vêm fixos daqui e o anexo cai no fallback
  // local (driveConnected:false), como a demo sempre fez.
  if (path.startsWith("/api/public/despachante/") && req.method === "GET") {
    const slug = normalizeSlug(decodeURIComponent(path.slice("/api/public/despachante/".length).split("/")[0] ?? ""));
    const db = getDb();
    if (slug === "ricardo-almeida") {
      return json({
        ok: true,
        demo: true,
        driveConnected: false,
        page: {
          nome: "Ricardo Almeida",
          slug: "ricardo-almeida",
          whatsapp: "5511999999999",
          whatsappExibido: "(11) 99999-9999",
          instagram: "",
          cidade: "São Pedro da Aldeia",
          uf: "RJ",
          servicos: "CR, renovação de CRAF, posse de arma, CRAF, guia de tráfego e alteração de nível (CAC)",
          observacoes: "Despachante documentalista — armas e CAC. Atendimento pelo WhatsApp.",
          fotoPerfilUrl: null,
          fotoCapaUrl: null,
        },
      });
    }
    const pages = await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.slug, slug)).limit(1);
    const page = pages[0];
    if (!page) return json({ ok: false, message: "Página do despachante não encontrada." }, 404);
    const conns = await db.select().from(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.subscriberEmail, page.subscriberEmail)).limit(1);
    const digits = page.whatsapp.replace(/\D/g, "");
    return json({
      ok: true,
      demo: false,
      driveConnected: Boolean(conns[0]),
      page: {
        nome: page.nome,
        slug: page.slug,
        whatsapp: digits.startsWith("55") ? digits : `55${digits}`,
        whatsappExibido: page.whatsapp,
        instagram: page.instagram,
        cidade: page.cidade,
        uf: page.uf,
        servicos: page.servicos,
        observacoes: page.observacoes,
        fotoPerfilUrl: uploadUrl(page.fotoPerfilPath),
        fotoCapaUrl: uploadUrl(page.fotoCapaPath),
      },
    });
  }

  const anexoMatch = path.match(/^\/api\/public\/despachante\/([^/]+)\/anexo$/);
  if (anexoMatch && req.method === "POST") {
    const slug = normalizeSlug(decodeURIComponent(anexoMatch[1]));
    const b = await bodyJson(req);
    const cliente = String(b.cliente ?? "").trim().slice(0, 120);
    const servico = String(b.servico ?? "").trim().slice(0, 120);
    const item = String(b.item ?? "").trim().slice(0, 120);
    const filename = String(b.filename ?? "").slice(0, 200);
    const mimeType = String(b.mimeType ?? "");
    const dataBase64 = String(b.dataBase64 ?? "");
    if (cliente.length < 2 || servico.length < 2 || item.length < 2) {
      return json({ ok: false, message: "Informe o nome do cliente, o serviço e o documento." }, 400);
    }
    const allowedMime = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
    if (!allowedMime.has(mimeType)) {
      return json({ ok: false, message: "Só dá para anexar foto (JPG/PNG) ou PDF." }, 400);
    }
    let bytes: Uint8Array;
    try {
      bytes = Buffer.from(dataBase64, "base64");
    } catch {
      return json({ ok: false, message: "Arquivo inválido." }, 400);
    }
    if (bytes.length === 0 || bytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O arquivo está vazio ou tem mais de 10 MB." }, 400);
    }
    const db = getDb();
    const pages = await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.slug, slug)).limit(1);
    const page = pages[0];
    if (!page) {
      // Demonstração (ricardo-almeida, despachante fictício, sem
      // cadastro e sem Drive): o anexo fica só na prévia local e segue
      // pelo WhatsApp, como a demo sempre fez — não é erro 404.
      if (slug === "ricardo-almeida") {
        return json({ ok: true, driveConnected: false, message: "Demonstração: o despachante ainda não conectou o Google Drive. O documento fica só na prévia e segue pelo WhatsApp." });
      }
      return json({ ok: false, message: "Página do despachante não encontrada." }, 404);
    }
    const conns = await db.select().from(schema.dispatcherDriveConnections).where(eq(schema.dispatcherDriveConnections.subscriberEmail, page.subscriberEmail)).limit(1);
    const conn = conns[0];
    if (!conn) {
      // Sem conexao: nada quebra — o cliente mantem a previa local e a
      // ficha vai pelo WhatsApp, como hoje.
      return json({ ok: true, driveConnected: false, message: "O despachante ainda não conectou o Google Drive. O documento fica só na prévia e segue pelo WhatsApp." });
    }
    try {
      const refreshToken = decryptRefreshToken(conn.refreshTokenEnc);
      const accessToken = await refreshDriveAccessToken(refreshToken);
      const uploaded = await uploadClientDocument(accessToken, { cliente, servico, item, filename, mimeType, bytes });
      return json({ ok: true, driveConnected: true, fileName: uploaded.fileName, folderName: uploaded.folderName, webViewLink: uploaded.webViewLink, message: `Salvo no seu Google Drive, na pasta “Tiro Fácil / ${uploaded.folderName}”.` });
    } catch (e) {
      console.error("[drive] upload do anexo falhou:", e instanceof Error ? e.message : e);
      return json({ ok: false, driveConnected: false, message: "Não foi possível salvar no Google Drive agora. O documento continua na prévia e segue pelo WhatsApp." }, 502);
    }
  }

  if (path === "/api/page" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const slug = normalizeSlug(String(b.slug ?? b.nome ?? ""));
    // "instrutorfelipecruz" e reservado para ninguem mais pegar — mas
    // e o slug do proprio Felipe; so ele pode usa-lo.
    if (!slug || (RESERVED_SLUGS.has(slug) && !(auth.email === FELIPE_EMAIL && slug === FELIPE_SLUG))) return json({ ok: false, message: "Escolha outro nome para o link da sua página." }, 400);
    if (!b.termoAceito && !b.termo) return json({ ok: false, message: "É preciso aceitar o termo de uso da página personalizada." }, 400);
    const db = getDb();
    const clubes = Array.isArray(b.clubes) ? b.clubes.map(String) : [];
    const armas = parseArmas(b.armas);
    const existing = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    // Fotos de perfil/capa: o cliente sobe pela rota photo-raw e manda
    // as chaves aqui (fotoPerfilBlobKey/fotoCapaBlobKey). Sem gravar as
    // chaves, a foto anexada no cadastro se perdia (foi o que aconteceu
    // com o Clube de Tiro IAT em 11/12/2026). Chave vazia nao apaga a
    // foto ja salva.
    const fotoPerfilPath = String(b.fotoPerfilBlobKey ?? b.fotoPerfilPath ?? "").slice(0, 300) || existing[0]?.fotoPerfilPath || "";
    const fotoCapaPath = String(b.fotoCapaBlobKey ?? b.fotoCapaPath ?? "").slice(0, 300) || existing[0]?.fotoCapaPath || "";
    const values = {
      nome: String(b.nome ?? "").slice(0, 120),
      slug, whatsapp: String(b.whatsapp ?? "").slice(0, 40),
      instagram: String(b.instagram ?? "").slice(0, 120),
      portaria: String(b.portaria ?? "").slice(0, 120),
      cidade: String(b.cidade ?? "").slice(0, 120),
      uf: String(b.uf ?? "").slice(0, 10),
      fotoPerfilPath, fotoCapaPath,
      clubes: JSON.stringify(clubes),
      armas: JSON.stringify(armas.map((a) => ({ nome: a.nome, fotoBlobKey: a.fotoBlobKey }))),
      linkAfiliado: String(b.linkAfiliado ?? "").slice(0, 300),
      linksAfiliados: JSON.stringify(b.affiliateLinks ?? b.linksAfiliados ?? {}),
      termoAceito: 1, updatedAt: new Date(),
    };
    // Concluir o cadastro = pedido de criacao pendente: status volta para
    // "em_preparacao" (se a pagina ja estava pronta, a versao nova fica
    // pendente ate a Lume recriar; o arquivo da versao antiga continua
    // servido em /paginas/<slug>/ ate la).
    // Excecao — Felipe: a premium dele ja esta publicada. Salvar o
    // cadastro (por exemplo, atualizar um dado) NAO volta a pagina
    // para "em preparacao": ela continua pronta no ar, e a Lume e
    // avisada pela notificacao abaixo para atualizar a premium.
    const isFelipeExisting =
      auth.email === FELIPE_EMAIL && slug === FELIPE_SLUG;
    const pendingValues = isFelipeExisting
      ? {
          ...values,
          status: "publicada" as const,
          creationStatus: "pronta",
          createdPageUrl: FELIPE_PAGE_URL,
          creationNote: FELIPE_PAGE_NOTE,
        }
      : {
          ...values,
          status: "em_preparacao" as const,
          creationStatus: existing[0]?.creationStatus === "pronta" ? "" : existing[0]?.creationStatus ?? "",
        };
    if (existing[0]) {
      await db.update(schema.instructorPages).set(pendingValues).where(eq(schema.instructorPages.id, existing[0].id));
    } else {
      await db.insert(schema.instructorPages).values({ ...pendingValues, subscriberEmail: auth.email });
    }
    // --- Notificacao instantanea para a Lume (so na conclusao) -----------
    // O cadastro fica registrado com a data/hora da conclusao. O e-mail
    // so vai se os dados mudaram desde a ultima notificacao: reenviar o
    // mesmo cadastro sem mudanca nao gera outro e-mail (fotos e links de
    // afiliado usam outras rotas e nem passam por aqui). Se o e-mail
    // falhar, o cadastro continua salvo — o erro so fica no log e o
    // pendente continua listado em /api/admin/page-requests.
    const saved = (await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1))[0];
    const concluidoEm = new Date();
    if (saved) {
      const hash = createHash("sha256")
        .update(JSON.stringify({
          nome: values.nome, slug, whatsapp: values.whatsapp, instagram: values.instagram,
          portaria: values.portaria, cidade: values.cidade, uf: values.uf,
          clubes, armas: armas.map((a) => a.nome),
        }))
        .digest("hex");
      const notify: Record<string, unknown> = { cadastroConcluidoEm: concluidoEm, updatedAt: concluidoEm };
      if (saved.notificacaoCadastroHash !== hash) {
        const data: PageRegistrationData = {
          nome: values.nome, email: auth.email, slug, whatsapp: values.whatsapp,
          instagram: values.instagram, portaria: values.portaria,
          cidade: values.cidade, uf: values.uf, clubes,
          armas: armas.map((a) => a.nome), concluidoEm,
        };
        const sent = await sendPageRegistrationEmail(data);
        if (sent.ok) {
          notify.notificacaoCadastroEnviadaEm = concluidoEm;
          notify.notificacaoCadastroHash = hash;
        } else {
          console.error(`[cadastro-pagina] notificacao FALHOU para ${auth.email}: ${sent.detail}`);
        }
      }
      await db.update(schema.instructorPages).set(notify).where(eq(schema.instructorPages.id, saved.id));
    }
    return json({ ok: true, message: isFelipeExisting ? "Cadastro salvo. Sua página premium continua no ar no mesmo link." : "Cadastro salvo. Sua página ficará pronta em até 24 horas.", link: `https://tirofacil.com.br/${slug}`, status: isFelipeExisting ? "publicada" : "em_preparacao" });
  }

  // Upload de foto do cadastro (perfil/capa/arma) no formato do prototipo:
  // recebe {dataBase64}, guarda o arquivo e devolve a chave; o cadastro
  // liga a chave ao salvar (nao toca no cadastro aqui).
  if (path === "/api/page/photo-raw" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const b64 = String(b.dataBase64 ?? "");
    if (b64.length < 100) return json({ ok: false, message: "Envie uma imagem." }, 400);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "Envie uma imagem JPG, PNG ou WebP." }, 400);
    if (bytes.length > 10 * 1024 * 1024) return json({ ok: false, message: "A imagem pode ter no máximo 10 MB." }, 400);
    const rel = saveUpload("fotos", bytes, detected.ext);
    return json({ ok: true, blobKey: rel, fotoUrl: uploadUrl(rel) });
  }

  if (path === "/api/page/photo" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const form = await req.formData();
    const file = form.get("file");
    const kind = String(form.get("kind") ?? "perfil"); // perfil | capa | arma
    const armaNome = String(form.get("armaNome") ?? "");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie uma imagem." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "Envie uma imagem JPG, PNG ou WebP." }, 400);
    if (bytes.length > 10 * 1024 * 1024) return json({ ok: false, message: "A imagem pode ter no máximo 10 MB." }, 400);
    const rel = saveUpload("fotos", bytes, detected.ext);
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    const p = rows[0];
    if (!p) return json({ ok: false, message: "Salve o cadastro da página antes de enviar a foto." }, 400);
    if (kind === "capa") {
      await db.update(schema.instructorPages).set({ fotoCapaPath: rel, updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
    } else if (kind === "arma") {
      const armas = parseArmas(p.armas);
      const idx = armas.findIndex((a) => a.nome === armaNome);
      if (idx >= 0) armas[idx].fotoBlobKey = rel;
      await db.update(schema.instructorPages).set({ armas: JSON.stringify(armas), updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
    } else {
      await db.update(schema.instructorPages).set({ fotoPerfilPath: rel, updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
    }
    return json({ ok: true, fotoBlobKey: rel, fotoUrl: uploadUrl(rel) });
  }

  if (path === "/api/page/affiliate-link" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Salve o cadastro da página primeiro." }, 400);
    await db.update(schema.instructorPages).set({ linkAfiliado: String(b.linkAfiliado ?? "").slice(0, 300), updatedAt: new Date() }).where(eq(schema.instructorPages.id, rows[0].id));
    return json({ ok: true });
  }

  if (path === "/api/page/product-affiliate-link" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Salve o cadastro da página primeiro." }, 400);
    const links = JSON.parse(rows[0].linksAfiliados || "{}");
    links[String(b.product ?? "")] = String(b.link ?? "").slice(0, 300);
    await db.update(schema.instructorPages).set({ linksAfiliados: JSON.stringify(links), updatedAt: new Date() }).where(eq(schema.instructorPages.id, rows[0].id));
    return json({ ok: true });
  }

  // --- Criacao da pagina (gerador de template, sem agente) -------------------
  if (path === "/api/page/request-creation" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, auth.email)).limit(1);
    const p = rows[0];
    if (!p || !p.slug) {
      // Felipe sem cadastro salvo: a premium ja esta no ar — nao ha
      // nada para gerar; so confirma o link que ja existe.
      if (auth.email === FELIPE_EMAIL) {
        return json({ ok: true, creationStatus: "pronta", createdPageUrl: FELIPE_PAGE_URL, message: FELIPE_PAGE_NOTE });
      }
      return json({ ok: false, message: "Salve o cadastro da página primeiro." }, 400);
    }
    // Felipe: a premium ja esta publicada — o gerador de template nao
    // pode sobrescrever o link dela com uma pagina simples.
    if (auth.email === FELIPE_EMAIL && p.slug === FELIPE_SLUG) {
      await db.update(schema.instructorPages).set({ creationStatus: "pronta", createdPageUrl: FELIPE_PAGE_URL, status: "publicada", creationNote: FELIPE_PAGE_NOTE, updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
      return json({ ok: true, creationStatus: "pronta", createdPageUrl: FELIPE_PAGE_URL, message: FELIPE_PAGE_NOTE });
    }
    await db.update(schema.instructorPages).set({ creationStatus: "criando", creationNote: "Gerando a página a partir do modelo oficial…", updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
    try {
      const data: PageData = {
        nome: p.nome, slug: p.slug, whatsapp: p.whatsapp, instagram: p.instagram,
        portaria: p.portaria, cidade: p.cidade, uf: p.uf,
        clubes: JSON.parse(p.clubes || "[]"),
        armas: parseArmas(p.armas).map((a) => ({ nome: a.nome, fotoUrl: a.fotoBlobKey ? uploadUrl(a.fotoBlobKey) : null })),
        fotoPerfilUrl: uploadUrl(p.fotoPerfilPath), fotoCapaUrl: uploadUrl(p.fotoCapaPath),
        linkAfiliado: p.linkAfiliado, affiliateLinks: JSON.parse(p.linksAfiliados || "{}"),
      };
      const { url } = generateInstructorPage(data);
      await db.update(schema.instructorPages).set({
        creationStatus: "pronta", createdPageUrl: url, status: "publicada",
        creationNote: "Página gerada a partir do modelo oficial da premium. Confira as seções antes de divulgar.",
        updatedAt: new Date(),
      }).where(eq(schema.instructorPages.id, p.id));
      return json({ ok: true, creationStatus: "pronta", createdPageUrl: url });
    } catch (e) {
      await db.update(schema.instructorPages).set({ creationStatus: "nao_concluida", creationNote: String(e), updatedAt: new Date() }).where(eq(schema.instructorPages.id, p.id));
      return json({ ok: false, message: "Não foi possível gerar a página. Tente de novo." }, 500);
    }
  }

  if (path === "/api/page/report-creation" && req.method === "POST") {
    // Compatibilidade com o cliente original (reportPageCreationOutcome).
    // Na hospedagem a criacao e sincrona (gerador de template), entao este
    // endpoint so registra um desfecho vindo de fora, com token de admin.
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const db = getDb();
    const rows = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, normalizeEmail(String(b.email ?? "")))).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Página não encontrada." }, 404);
    await db.update(schema.instructorPages).set({
      creationStatus: String(b.creationStatus ?? "pronta"),
      creationNote: String(b.creationNote ?? "").slice(0, 1000),
      createdPageUrl: String(b.createdPageUrl ?? "").slice(0, 300),
      status: b.creationStatus === "pronta" ? "publicada" : "em_preparacao",
      updatedAt: new Date(),
    }).where(eq(schema.instructorPages.id, rows[0].id));
    return json({ ok: true });
  }

  if (path === "/api/dispatcher-page/report-creation" && req.method === "POST") {
    // Registra o desfecho da criacao da pagina de despachante (criada a
    // mao, fora do servidor), com token de admin. Mesmo formato do
    // /api/page/report-creation do instrutor: sem ele, o cliente nunca
    // veria a pagina de despachante como pronta.
    if (!isAdminToken(req.headers.get("x-admin-token"))) return json({ ok: false, message: "Não autorizado." }, 401);
    const b = await bodyJson(req);
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherPages).where(eq(schema.dispatcherPages.subscriberEmail, normalizeEmail(String(b.email ?? "")))).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Página não encontrada." }, 404);
    await db.update(schema.dispatcherPages).set({
      creationStatus: String(b.creationStatus ?? "pronta"),
      creationNote: String(b.creationNote ?? "").slice(0, 1000),
      createdPageUrl: String(b.createdPageUrl ?? "").slice(0, 300),
      status: b.creationStatus === "pronta" ? "publicada" : "em_preparacao",
      updatedAt: new Date(),
    }).where(eq(schema.dispatcherPages.id, rows[0].id));
    return json({ ok: true });
  }

  // --- Clube de Tiro — Termo de Curso de Fundamentos Praticos -----------
  // O clube informa so o WhatsApp do cliente e cria o termo: nasce um
  // token unico de 48 caracteres (link de uso unico, valido por 72h).
  // A Secretaria abre o wa.me do cliente com a mensagem pronta. O
  // cliente abre o link, preenche nome e CPF, anexa o documento com
  // foto, assina com o dedo na tela e envia: o termo fica "preenchido"
  // no painel do clube, ja com a assinatura do aluno, pronto para
  // imprimir, e o link e consumido (expira).
  // Dados do clube no termo: nome, CNPJ, CR, logo e assinaturas
  // cadastradas (até 5 instrutores + 1 do clube). A assinatura única
  // antiga (club_settings.assinatura_instrutor_path) é migrada para a
  // tabela club_signatures na primeira leitura (abaixo) e continua
  // sincronizada com o 1º instrutor, para compatibilidade.
  type ClubSignatureRow = typeof schema.clubSignatures.$inferSelect;

  // Nome real do instrutor logado, para usar embaixo da assinatura
  // dele no termo: primeiro o nome do perfil em Configurações (é o
  // que a tela promete — "Esse nome aparece embaixo da sua assinatura
  // no termo do curso"), depois o nome da página dele (Minha página);
  // para o Felipe, a premium já publicada (ver felipeExistingPage)
  // tem o nome dele mesmo sem cadastro salvo na Secretaria. Sem nome
  // conhecido, devolve "" e quem chama mantém "Instrutor responsável"
  // como fallback. Devolve também os nomes que NÃO são de instrutor
  // (nome da página e nome do clube fixado): assinatura cadastrada
  // com um desses nomes foi pré-preenchida automaticamente e deve ser
  // substituída pelo nome do perfil na leitura (12/12/2026: na conta
  // do Clube de Tiro IAT o termo saía com o nome do clube embaixo da
  // assinatura do instrutor, ignorando o nome do perfil).
  async function nomeInstrutorPadrao(db: ReturnType<typeof getDb>, email: string): Promise<{ padrao: string; substituiveis: string[] }> {
    const pagina = await db.select().from(schema.instructorPages).where(eq(schema.instructorPages.subscriberEmail, email)).limit(1);
    const nomePagina = pagina[0]?.nome?.trim() || "";
    const assinante = await db.select().from(schema.subscribers).where(eq(schema.subscribers.email, email)).limit(1);
    const nomePerfil = assinante[0]?.nome?.trim() || "";
    const padrao = nomePerfil || nomePagina || (email === FELIPE_EMAIL ? "Felipe Cruz" : "");
    return { padrao, substituiveis: nomePagina ? [nomePagina] : [] };
  }

  async function listarAssinaturasClube(db: ReturnType<typeof getDb>, email: string) {
    const settingsRows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, email)).limit(1);
    const settings = settingsRows[0];
    const { padrao, substituiveis } = await nomeInstrutorPadrao(db, email);
    if (settings?.clubeNome?.trim()) substituiveis.push(settings.clubeNome.trim());
    let rows = await db.select().from(schema.clubSignatures).where(eq(schema.clubSignatures.subscriberEmail, email)).orderBy(asc(schema.clubSignatures.id));
    if (rows.length === 0 && settings?.assinaturaInstrutorPath) {
      const inserted = await db.insert(schema.clubSignatures).values({
        subscriberEmail: email, kind: "instrutor", nome: padrao || "Instrutor responsável", path: settings.assinaturaInstrutorPath,
      }).returning();
      rows = inserted;
    }
    return { settings, rows, nomeInstrutorPadrao: padrao, nomesSubstituiveis: substituiveis };
  }

  function assinaturasClubeJson(rows: ClubSignatureRow[], nomePadrao = "", nomesSubstituiveis: string[] = []) {
    const instrutores = rows
      .filter((r) => r.kind === "instrutor")
      // Sem nome cadastrado, só o genérico da migração antiga, ou nome
      // pré-preenchido com o nome da página/do clube: usa o nome do
      // perfil — é ele que aparece embaixo da assinatura no termo,
      // igual ao nome do aluno embaixo da dele.
      .map((r) => {
        const gravado = r.nome?.trim() || "";
        const substituir = !gravado || gravado === "Instrutor responsável"
          || (nomePadrao && gravado !== nomePadrao && nomesSubstituiveis.includes(gravado));
        return { id: r.id, nome: substituir ? (nomePadrao || "Instrutor responsável") : gravado, url: uploadUrl(r.path) };
      });
    const clubeRow = rows.find((r) => r.kind === "clube");
    return {
      assinaturasInstrutores: instrutores,
      assinaturaClube: clubeRow
        ? { id: clubeRow.id, rotulo: clubeRow.nome || "Assinatura do clube", url: uploadUrl(clubeRow.path) }
        : null,
      // Compatibilidade: a assinatura única antiga = o 1º instrutor.
      assinaturaInstrutorUrl: instrutores[0]?.url ?? null,
    };
  }

  // Mantém club_settings.assinatura_instrutor_path igual ao 1º
  // instrutor cadastrado (ou vazio, sem instrutor), para qualquer
  // leitura antiga continuar funcionando.
  async function sincronizarAssinaturaLegada(db: ReturnType<typeof getDb>, email: string) {
    const rows = await db.select().from(schema.clubSignatures).where(eq(schema.clubSignatures.subscriberEmail, email)).orderBy(asc(schema.clubSignatures.id));
    const primeiro = rows.find((r) => r.kind === "instrutor");
    const path = primeiro?.path ?? "";
    const settingsRows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, email)).limit(1);
    if (settingsRows[0]) {
      await db.update(schema.clubSettings).set({ assinaturaInstrutorPath: path, updatedAt: new Date() }).where(eq(schema.clubSettings.id, settingsRows[0].id));
    } else if (path) {
      await db.insert(schema.clubSettings).values({ subscriberEmail: email, assinaturaInstrutorPath: path });
    }
  }

  async function clubSettingsResponse(email: string) {
    const db = getDb();
    const { settings: s, rows, nomeInstrutorPadrao: padrao, nomesSubstituiveis } = await listarAssinaturasClube(db, email);
    return {
      ok: true,
      clube: s?.clubeNome ?? "",
      cnpj: s?.clubeCnpj ?? "",
      cr: s?.clubeCr ?? "",
      logoUrl: s?.clubeLogoPath ? uploadUrl(s.clubeLogoPath) : null,
      ...assinaturasClubeJson(rows, padrao, nomesSubstituiveis),
    };
  }

  if (path === "/api/club/settings" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json(await clubSettingsResponse(auth.email));
  }

  if (path === "/api/club/settings" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const clube = String(b.clube ?? "").trim();
    if (clube.length < 2 || clube.length > 120) {
      return json({ ok: false, message: "Informe o nome do clube de tiro para fixar no termo." }, 400);
    }
    const cnpj = String(b.cnpj ?? "").trim().slice(0, 30);
    const cr = String(b.cr ?? "").trim().slice(0, 60);
    const db = getDb();
    const existing = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, auth.email)).limit(1);
    if (existing[0]) {
      await db.update(schema.clubSettings).set({ clubeNome: clube, clubeCnpj: cnpj, clubeCr: cr, updatedAt: new Date() }).where(eq(schema.clubSettings.id, existing[0].id));
    } else {
      await db.insert(schema.clubSettings).values({ subscriberEmail: auth.email, clubeNome: clube, clubeCnpj: cnpj, clubeCr: cr });
    }
    // Termos ainda pendentes passam a sair com os dados novos; os ja
    // preenchidos guardam os dados da epoca do envio.
    await db.update(schema.courseTerms).set({ clube, clubeCnpj: cnpj, clubeCr: cr })
      .where(and(eq(schema.courseTerms.subscriberEmail, auth.email), eq(schema.courseTerms.status, "pendente")));
    return json({ ok: true, clube, cnpj, cr });
  }

  // Logo do clube (multipart, imagem JPG/PNG/WebP ate 2 MB): fica salva
  // por assinante e aparece no termo do cliente e no termo impresso.
  // Com remover=1, apaga a logo cadastrada.
  if (path === "/api/club/settings/logo" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const form = await req.formData();
    if (String(form.get("remover") ?? "") === "1") {
      await db.update(schema.clubSettings).set({ clubeLogoPath: "", updatedAt: new Date() })
        .where(eq(schema.clubSettings.subscriberEmail, auth.email));
      return json({ ok: true, logoUrl: null });
    }
    const file = form.get("logo");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie a imagem da logo do clube." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A logo pode ter no máximo 2 MB." }, 400);
    }
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "A logo precisa ser uma imagem JPG, PNG ou WebP." }, 400);
    const rel = saveUpload("clube", bytes, detected.ext);
    const existing = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, auth.email)).limit(1);
    if (existing[0]) {
      await db.update(schema.clubSettings).set({ clubeLogoPath: rel, updatedAt: new Date() }).where(eq(schema.clubSettings.id, existing[0].id));
    } else {
      await db.insert(schema.clubSettings).values({ subscriberEmail: auth.email, clubeLogoPath: rel });
    }
    return json({ ok: true, logoUrl: uploadUrl(rel) });
  }

  // Assinatura cadastrada do Clube/Instrutor (JSON {dataBase64} com o
  // PNG do SignaturePad, ate 2 MB): compatibilidade com a assinatura
  // unica antiga — hoje ela e o 1o instrutor da lista de assinaturas
  // (tabela club_signatures; ver a rota /assinaturas abaixo). Salvar
  // sem {nome} atualiza (ou cria) o instrutor "Instrutor responsavel";
  // com {nome}, atualiza (ou cria) o instrutor com esse nome. Com
  // {remover:true}, apaga o 1o instrutor (o "Instrutor responsavel",
  // se existir). Nenhuma assinatura e obrigatoria para o termo sair.
  if (path === "/api/club/settings/assinatura" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const db = getDb();
    const { rows, nomeInstrutorPadrao: padrao } = await listarAssinaturasClube(db, auth.email);
    const instrutores = rows.filter((r) => r.kind === "instrutor");
    if (b.remover === true) {
      const alvo = instrutores.find((r) => r.nome === "Instrutor responsável") ?? instrutores[0];
      if (alvo) await db.delete(schema.clubSignatures).where(eq(schema.clubSignatures.id, alvo.id));
      await sincronizarAssinaturaLegada(db, auth.email);
      const apos = await listarAssinaturasClube(db, auth.email);
      return json({ ok: true, ...assinaturasClubeJson(apos.rows, apos.nomeInstrutorPadrao, apos.nomesSubstituiveis) });
    }
    const b64 = String(b.dataBase64 ?? "");
    if (b64.length < 100) return json({ ok: false, message: "Assine na caixa para salvar a assinatura do clube/instrutor." }, 400);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A assinatura ficou grande demais. Toque em Limpar e assine de novo." }, 400);
    }
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "A assinatura não foi reconhecida. Assine de novo na caixa." }, 400);
    const rel = saveUpload("clube", bytes, detected.ext);
    // Sem nome digitado, usa o nome real do instrutor logado (não o
    // genérico): é ele que aparece embaixo da assinatura no termo.
    // A linha antiga migrada tem o nome genérico gravado, então sem
    // nome digitado o alvo é o 1º instrutor, não uma 2ª assinatura.
    const nomeDigitado = String(b.nome ?? "").trim().slice(0, 80);
    const nome = nomeDigitado || padrao || "Instrutor responsável";
    const alvo = instrutores.find((r) => r.nome === nome) ?? (nomeDigitado ? undefined : instrutores[0]);
    if (alvo) {
      await db.update(schema.clubSignatures).set({ nome, path: rel }).where(eq(schema.clubSignatures.id, alvo.id));
    } else if (instrutores.length < 5) {
      await db.insert(schema.clubSignatures).values({ subscriberEmail: auth.email, kind: "instrutor", nome, path: rel });
    } else {
      return json({ ok: false, message: "Já há 5 assinaturas de instrutores cadastradas. Remova uma para adicionar outra." }, 400);
    }
    await sincronizarAssinaturaLegada(db, auth.email);
    const apos = await listarAssinaturasClube(db, auth.email);
    return json({ ok: true, ...assinaturasClubeJson(apos.rows, apos.nomeInstrutorPadrao, apos.nomesSubstituiveis) });
  }

  // Assinaturas do clube/instrutores (JSON {id?, kind, nome?, rotulo?,
  // dataBase64} com o PNG do SignaturePad, ate 2 MB): cadastra varias
  // assinaturas por assinante — ate 5 de instrutores (kind "instrutor",
  // cada uma com o nome do instrutor) e 1 do clube (kind "clube", com
  // rotulo, ex. "Assinatura do clube"). Com {id}, atualiza a assinatura
  // daquele id (troca a imagem e/ou o nome/rotulo); sem {id}, adiciona
  // uma nova — no clube, se ja houver uma, ela e substituida. O termo
  // funciona com 0, 1 ou varias assinaturas cadastradas.
  if (path === "/api/club/settings/assinaturas" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const db = getDb();
    const kind = String(b.kind ?? "instrutor") === "clube" ? "clube" : "instrutor";
    const nomeDigitado = (kind === "clube"
      ? String(b.rotulo ?? b.nome ?? "").trim()
      : String(b.nome ?? "").trim()).slice(0, 80);
    const id = Number(b.id ?? 0);
    const { rows, nomeInstrutorPadrao: padrao } = await listarAssinaturasClube(db, auth.email);
    let alvo = Number.isInteger(id) && id > 0
      ? rows.find((r) => r.id === id)
      : undefined;
    if (Number.isInteger(id) && id > 0 && !alvo) {
      return json({ ok: false, message: "Assinatura não encontrada." }, 404);
    }
    if (alvo && alvo.kind !== kind) {
      return json({ ok: false, message: "Essa assinatura é de outro tipo." }, 400);
    }
    // Nome que aparece embaixo da assinatura no termo: o digitado; se
    // não houver, mantém o já gravado; para um instrutor novo sem nome,
    // usa o nome real do instrutor logado (não o genérico).
    const nome = nomeDigitado
      || (alvo && alvo.nome && alvo.nome !== "Instrutor responsável" ? alvo.nome : "")
      || (kind === "instrutor" ? (padrao || "Instrutor responsável") : "Assinatura do clube");
    const b64 = String(b.dataBase64 ?? "");
    let rel: string | null = null;
    if (b64) {
      if (b64.length < 100) return json({ ok: false, message: "Assine na caixa para salvar a assinatura." }, 400);
      const bytes = new Uint8Array(Buffer.from(b64, "base64"));
      if (bytes.length > 2 * 1024 * 1024) {
        return json({ ok: false, message: "A assinatura ficou grande demais. Toque em Limpar e assine de novo." }, 400);
      }
      const detected = detectImage(bytes);
      if (!detected) return json({ ok: false, message: "A assinatura não foi reconhecida. Assine de novo na caixa." }, 400);
      rel = saveUpload("clube", bytes, detected.ext);
    }
    if (!alvo && !rel) {
      return json({ ok: false, message: "Assine na caixa para salvar a assinatura." }, 400);
    }
    if (kind === "instrutor") {
      const instrutores = rows.filter((r) => r.kind === "instrutor");
      if (!alvo && instrutores.length >= 5) {
        return json({ ok: false, message: "Já há 5 assinaturas de instrutores cadastradas. Remova uma para adicionar outra." }, 400);
      }
    } else if (!alvo) {
      alvo = rows.find((r) => r.kind === "clube");
    }
    if (alvo) {
      await db.update(schema.clubSignatures).set({ nome, ...(rel ? { path: rel } : {}) }).where(eq(schema.clubSignatures.id, alvo.id));
    } else {
      await db.insert(schema.clubSignatures).values({ subscriberEmail: auth.email, kind, nome, path: rel ?? "" });
    }
    await sincronizarAssinaturaLegada(db, auth.email);
    const apos = await listarAssinaturasClube(db, auth.email);
    return json({ ok: true, ...assinaturasClubeJson(apos.rows, apos.nomeInstrutorPadrao, apos.nomesSubstituiveis) });
  }

  // Remove UMA assinatura cadastrada (JSON {id}): so a do proprio assinante.
  if (path === "/api/club/settings/assinaturas/remover" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const id = Number(b.id ?? 0);
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Assinatura não encontrada." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.clubSignatures)
      .where(and(eq(schema.clubSignatures.id, id), eq(schema.clubSignatures.subscriberEmail, auth.email))).limit(1);
    if (!rows[0]) return json({ ok: false, message: "Assinatura não encontrada." }, 404);
    await db.delete(schema.clubSignatures).where(eq(schema.clubSignatures.id, id));
    await sincronizarAssinaturaLegada(db, auth.email);
    const apos = await listarAssinaturasClube(db, auth.email);
    return json({ ok: true, ...assinaturasClubeJson(apos.rows, apos.nomeInstrutorPadrao, apos.nomesSubstituiveis) });
  }
  if (path === "/api/club/terms" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const digits = String(b.whatsapp ?? "").replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      return json({ ok: false, message: "Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777." }, 400);
    }
    const db = getDb();
    const settings = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, auth.email)).limit(1);
    const clube = settings[0]?.clubeNome ?? "";
    const clubeCnpj = settings[0]?.clubeCnpj ?? "";
    const clubeCr = settings[0]?.clubeCr ?? "";
    const token = randomToken(24); // 24 bytes = 48 caracteres hex
    const expiresAt = new Date(Date.now() + TERM_TTL_MS);
    const inserted = await db.insert(schema.courseTerms).values({
      subscriberEmail: auth.email, token, whatsapp: digits, clube, clubeCnpj, clubeCr, expiresAt,
    }).returning({ id: schema.courseTerms.id });
    if (!inserted[0]) return json({ ok: false, message: "Não foi possível criar o termo. Tente de novo." }, 500);
    return json({ ok: true, id: inserted[0].id, token, whatsapp: digits, clube, expiresAt: expiresAt.toISOString() });
  }

  if (path === "/api/club/terms" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.courseTerms)
      .where(eq(schema.courseTerms.subscriberEmail, auth.email))
      .orderBy(desc(schema.courseTerms.id)).limit(100);
    const now = Date.now();
    return json({
      ok: true,
      terms: rows.map((r) => ({
        id: r.id, whatsapp: r.whatsapp,
        status: r.status === "encerrado" ? "expirado" : r.status === "pendente" && r.expiresAt.getTime() < now ? "expirado" : r.status,
        nomeCliente: r.nome, createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        submittedAt: r.submittedAt ? r.submittedAt.toISOString() : "",
        pdfAssinadoIcp: !!r.pdfAssinadoIcpPath,
      })),
    });
  }

  // PDF do termo com assinatura digital ICP-Brasil (certificado A1).
  // O PDF é gerado e assinado NO NAVEGADOR do instrutor (ver
  // client/src/icpSign.ts): o arquivo .pfx e a senha nunca chegam aqui —
  // só o PDF já assinado sobe, em multipart, com o nome do titular lido
  // do certificado. Aceita só termo preenchido do próprio assinante e só
  // arquivo PDF (até 10 MB). Assinar de novo substitui o PDF anterior.
  if (path.startsWith("/api/club/terms/") && path.endsWith("/pdf-assinado-icp") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/club/terms/".length, -"/pdf-assinado-icp".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Termo não encontrado." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.courseTerms)
      .where(and(eq(schema.courseTerms.id, id), eq(schema.courseTerms.subscriberEmail, auth.email))).limit(1);
    const row = rows[0];
    if (!row) return json({ ok: false, message: "Termo não encontrado." }, 404);
    if (row.status !== "preenchido") {
      return json({ ok: false, message: "Só dá para assinar digitalmente um termo já preenchido pelo cliente." }, 400);
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie o PDF já assinado." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O PDF assinado pode ter no máximo 10 MB." }, 400);
    }
    if (!isPdf(bytes)) return json({ ok: false, message: "O arquivo precisa ser um PDF." }, 400);
    // Checagem mínima de que o PDF traz de fato uma assinatura digital
    // embutida (dicionário /Sig com /ByteRange): um PDF sem assinar não
    // pode ser guardado como "assinado". A validade da cadeia ICP é
    // conferida no leitor de PDF / validador do ITI, não aqui.
    const textoPdf = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 2 * 1024 * 1024)));
    if (!textoPdf.includes("/Type /Sig") || !textoPdf.includes("/ByteRange")) {
      return json({ ok: false, message: "Este PDF não tem assinatura digital embutida. Assine o PDF com o certificado antes de anexar." }, 400);
    }
    const signerName = String(form.get("signerName") ?? "").slice(0, 200);
    const rel = saveUpload("termos", bytes, "pdf");
    await db.update(schema.courseTerms).set({
      pdfAssinadoIcpPath: rel, pdfAssinadoIcpNome: signerName, pdfAssinadoIcpEm: new Date(),
    }).where(eq(schema.courseTerms.id, id));
    return json({ ok: true, pdfAssinadoIcpUrl: uploadUrl(rel), pdfAssinadoIcpNome: signerName });
  }

  if (path.startsWith("/api/club/terms/") && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/club/terms/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Termo não encontrado." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.courseTerms)
      .where(and(eq(schema.courseTerms.id, id), eq(schema.courseTerms.subscriberEmail, auth.email))).limit(1);
    const row = rows[0];
    if (!row) {
      return json({ ok: true, found: false, whatsapp: "", status: "", nomeCliente: "", dados: "{}", documentoUrl: null, documentoNome: "", documentoTipo: "", assinaturaUrl: null, submittedAt: "" });
    }
    // Dados atuais do clube (logo e assinaturas cadastradas sao as de
    // agora; nome/CNPJ/CR sao os gravados no termo, com fallback para
    // a configuracao atual em termos antigos).
    const { settings: s, rows: sigRows, nomeInstrutorPadrao: padrao, nomesSubstituiveis } = await listarAssinaturasClube(db, auth.email);
    const sigJson = assinaturasClubeJson(sigRows, padrao, nomesSubstituiveis);
    return json({
      ok: true, found: true, whatsapp: row.whatsapp,
      status: row.status === "encerrado" ? "expirado" : row.status === "pendente" && row.expiresAt.getTime() < Date.now() ? "expirado" : row.status,
      nomeCliente: row.nome, dados: row.dados,
      clubeCnpj: row.clubeCnpj || s?.clubeCnpj || "",
      clubeCr: row.clubeCr || s?.clubeCr || "",
      clubeLogoUrl: s?.clubeLogoPath ? uploadUrl(s.clubeLogoPath) : null,
      assinaturaInstrutorUrl: sigJson.assinaturaInstrutorUrl,
      assinaturasInstrutores: sigJson.assinaturasInstrutores,
      assinaturaClube: sigJson.assinaturaClube,
      documentoUrl: row.documentoPath ? uploadUrl(row.documentoPath) : null,
      documentoNome: row.documentoNome, documentoTipo: row.documentoTipo,
      documentoVersoUrl: row.documentoVersoPath ? uploadUrl(row.documentoVersoPath) : null,
      documentoVersoNome: row.documentoVersoNome || "", documentoVersoTipo: row.documentoVersoTipo || "",
      assinaturaUrl: row.assinaturaPath ? uploadUrl(row.assinaturaPath) : null,
      pdfAssinadoIcpUrl: row.pdfAssinadoIcpPath ? uploadUrl(row.pdfAssinadoIcpPath) : null,
      pdfAssinadoIcpNome: row.pdfAssinadoIcpNome || "",
      pdfAssinadoIcpEm: row.pdfAssinadoIcpEm ? row.pdfAssinadoIcpEm.toISOString() : "",
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : "",
    });
  }

  // --- Despachante — Termo de autorização gov.br -----------------------
  // MESMO fluxo do Termo de Curso do clube (pedido do Felipe,
  // 10/12/2026 às 12:32): o cliente não consegue assinar pelo
  // computador, então o despachante informa só o WhatsApp do cliente
  // e cria o termo: nasce um token único de 48 caracteres (link de
  // uso único, válido por 72h). A Secretaria abre o wa.me do cliente
  // com a mensagem pronta. O cliente abre o link no celular, confere
  // o nome do(a) despachante (já fixado), preenche nome e CPF, assina
  // com o dedo na tela e envia: o termo fica "preenchido" no painel
  // do despachante, já com a assinatura do cliente, pronto para
  // imprimir, e o link é consumido (expira). Data/hora do envio são
  // o submittedAt automático — o cliente não informa data nem hora.
  // Nome e assinatura do(a) despachante ficam salvos uma vez só em
  // dispatcher_settings e entram em todos os termos — sem assinar de
  // novo a cada termo. As 5 cláusulas são as mesmas de antes
  // (client/src/icpSign.ts, TERMO_AUTORIZACAO_GOV_CLAUSULAS).
  async function govTermSettingsResponse(email: string) {
    const db = getDb();
    const rows = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, email)).limit(1);
    const s = rows[0];
    return {
      ok: true,
      despachante: s?.despachanteNome ?? "",
      assinaturaUrl: s?.assinaturaPath ? uploadUrl(s.assinaturaPath) : null,
      // Logo do(a) despachante / clube de tiro / instrutor e
      // identificação de quem assina (CPF/CNPJ + CR do clube).
      logoUrl: s?.logoPath ? uploadUrl(s.logoPath) : null,
      identTipo: s?.identTipo === "cnpj" ? "cnpj" : "cpf",
      identNumero: s?.identNumero ?? "",
      clubeCr: s?.clubeCr ?? "",
    };
  }

  if (path === "/api/dispatcher/terms/settings" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json(await govTermSettingsResponse(auth.email));
  }

  if (path === "/api/dispatcher/terms/settings" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const despachante = String(b.despachante ?? "").trim();
    if (despachante.length < 2 || despachante.length > 120) {
      return json({ ok: false, message: "Informe o nome do(a) despachante para fixar no termo." }, 400);
    }
    // Identificação de quem assina (CPF ou CNPJ + CR do clube de
    // tiro, opcional): o número, se informado, precisa ter 11
    // dígitos (CPF) ou 14 (CNPJ); o CR é texto livre, até 40
    // caracteres. Nos moldes do Termo de Curso.
    const identTipo = String(b.identTipo ?? "cpf") === "cnpj" ? "cnpj" : "cpf";
    const identNumero = String(b.identNumero ?? "").replace(/\D/g, "").slice(0, 14);
    if (identNumero && identNumero.length !== 11 && identNumero.length !== 14) {
      return json({ ok: false, message: "O CPF precisa ter 11 dígitos e o CNPJ, 14 dígitos." }, 400);
    }
    const clubeCr = String(b.clubeCr ?? "").trim().slice(0, 40);
    const db = getDb();
    const existing = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    const valores = { despachanteNome: despachante, identTipo, identNumero, clubeCr, updatedAt: new Date() };
    if (existing[0]) {
      await db.update(schema.dispatcherSettings).set(valores)
        .where(eq(schema.dispatcherSettings.id, existing[0].id));
    } else {
      await db.insert(schema.dispatcherSettings).values({ subscriberEmail: auth.email, ...valores });
    }
    // Termos ainda pendentes passam a sair com o nome novo; os já
    // preenchidos guardam o nome da época do envio.
    await db.update(schema.govTerms).set({ despachante })
      .where(and(eq(schema.govTerms.subscriberEmail, auth.email), eq(schema.govTerms.status, "pendente")));
    return json({ ok: true, despachante, identTipo, identNumero, clubeCr });
  }

  // Logo do(a) despachante / clube de tiro / instrutor (multipart,
  // imagem JPG/PNG/WebP até 2 MB — mesmo padrão da logo do clube no
  // Termo de Curso): fica salva por assinante e aparece no topo do
  // termo e no PDF. Com remover=1, apaga a logo cadastrada.
  if (path === "/api/dispatcher/terms/settings/logo" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const form = await req.formData();
    if (String(form.get("remover") ?? "") === "1") {
      await db.update(schema.dispatcherSettings).set({ logoPath: "", updatedAt: new Date() })
        .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email));
      return json({ ok: true, logoUrl: null });
    }
    const file = form.get("logo");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie a imagem da logo." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A logo pode ter no máximo 2 MB." }, 400);
    }
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "A logo precisa ser uma imagem JPG, PNG ou WebP." }, 400);
    const rel = saveUpload("despachante", bytes, detected.ext);
    const existing = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    if (existing[0]) {
      await db.update(schema.dispatcherSettings).set({ logoPath: rel, updatedAt: new Date() }).where(eq(schema.dispatcherSettings.id, existing[0].id));
    } else {
      await db.insert(schema.dispatcherSettings).values({ subscriberEmail: auth.email, logoPath: rel });
    }
    return json({ ok: true, logoUrl: uploadUrl(rel) });
  }

  // Assinatura do(a) despachante (JSON {dataBase64} com o PNG do
  // SignaturePad, até 2 MB): salva uma vez só e aparece em todos os
  // termos, na linha do(a) despachante. Com {remover:true}, apaga a
  // assinatura salva — os termos passam a sair com a linha em branco.
  if (path === "/api/dispatcher/terms/settings/assinatura" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const db = getDb();
    const existing = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    if (b.remover === true) {
      if (existing[0]) {
        await db.update(schema.dispatcherSettings).set({ assinaturaPath: "", updatedAt: new Date() })
          .where(eq(schema.dispatcherSettings.id, existing[0].id));
      }
      return json({ ok: true, assinaturaUrl: null });
    }
    const b64 = String(b.dataBase64 ?? "");
    if (b64.length < 100) return json({ ok: false, message: "Assine na caixa para salvar a assinatura do(a) despachante." }, 400);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A assinatura ficou grande demais. Toque em Limpar e assine de novo." }, 400);
    }
    const detected = detectImage(bytes);
    if (!detected) return json({ ok: false, message: "A assinatura não foi reconhecida. Assine de novo na caixa." }, 400);
    const rel = saveUpload("despachante", bytes, detected.ext);
    if (existing[0]) {
      await db.update(schema.dispatcherSettings).set({ assinaturaPath: rel, updatedAt: new Date() })
        .where(eq(schema.dispatcherSettings.id, existing[0].id));
    } else {
      await db.insert(schema.dispatcherSettings).values({ subscriberEmail: auth.email, assinaturaPath: rel });
    }
    return json({ ok: true, assinaturaUrl: uploadUrl(rel) });
  }

  if (path === "/api/dispatcher/terms" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const digits = String(b.whatsapp ?? "").replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      return json({ ok: false, message: "Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777." }, 400);
    }
    const db = getDb();
    const settings = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    const despachante = settings[0]?.despachanteNome ?? "";
    const token = randomToken(24); // 24 bytes = 48 caracteres hex
    const expiresAt = new Date(Date.now() + TERM_TTL_MS);
    const inserted = await db.insert(schema.govTerms).values({
      subscriberEmail: auth.email, token, whatsapp: digits, despachante, expiresAt,
    }).returning({ id: schema.govTerms.id });
    if (!inserted[0]) return json({ ok: false, message: "Não foi possível criar o termo. Tente de novo." }, 500);
    return json({ ok: true, id: inserted[0].id, token, whatsapp: digits, despachante, expiresAt: expiresAt.toISOString() });
  }

  if (path === "/api/dispatcher/terms" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.govTerms)
      .where(eq(schema.govTerms.subscriberEmail, auth.email))
      .orderBy(desc(schema.govTerms.id)).limit(100);
    const now = Date.now();
    return json({
      ok: true,
      terms: rows.map((r) => ({
        id: r.id, whatsapp: r.whatsapp, despachante: r.despachante,
        status: r.status === "encerrado" ? "expirado" : r.status === "pendente" && r.expiresAt.getTime() < now ? "expirado" : r.status,
        nomeCliente: r.nome, createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        submittedAt: r.submittedAt ? r.submittedAt.toISOString() : "",
      })),
    });
  }

  if (path.startsWith("/api/dispatcher/terms/") && path.endsWith("/close") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/dispatcher/terms/".length, -"/close".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Termo não encontrado." }, 404);
    const db = getDb();
    await db.update(schema.govTerms).set({ status: "encerrado" })
      .where(and(eq(schema.govTerms.id, id), eq(schema.govTerms.subscriberEmail, auth.email)));
    return json({ ok: true });
  }

  if (path.startsWith("/api/dispatcher/terms/") && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/dispatcher/terms/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Termo não encontrado." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.govTerms)
      .where(and(eq(schema.govTerms.id, id), eq(schema.govTerms.subscriberEmail, auth.email))).limit(1);
    const row = rows[0];
    if (!row) {
      return json({ ok: true, found: false, whatsapp: "", despachante: "", status: "", nomeCliente: "", dados: "{}", assinaturaUrl: null, submittedAt: "" });
    }
    // Assinatura do(a) despachante é a salva agora (fixa, uma vez só);
    // o nome é o gravado no termo, com fallback para a configuração
    // atual em termos antigos.
    const settings = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    const s = settings[0];
    return json({
      ok: true, found: true, whatsapp: row.whatsapp,
      despachante: row.despachante || s?.despachanteNome || "",
      status: row.status === "encerrado" ? "expirado" : row.status === "pendente" && row.expiresAt.getTime() < Date.now() ? "expirado" : row.status,
      nomeCliente: row.nome, dados: row.dados,
      assinaturaDespachanteUrl: s?.assinaturaPath ? uploadUrl(s.assinaturaPath) : null,
      assinaturaUrl: row.assinaturaPath ? uploadUrl(row.assinaturaPath) : null,
      assinaturaTipo: row.assinaturaTipo || "dedo",
      pdfAssinadoGovUrl: row.pdfAssinadoGovPath ? uploadUrl(row.pdfAssinadoGovPath) : null,
      pdfAssinadoGovEm: row.pdfAssinadoGovEm ? row.pdfAssinadoGovEm.toISOString() : "",
      // Documento com foto anexado pelo cliente (CNH ou identidade),
      // logo e identificação de quem assina (CPF/CNPJ + CR do clube).
      documentoUrl: row.documentoPath ? uploadUrl(row.documentoPath) : null,
      documentoNome: row.documentoNome || "",
      documentoTipo: row.documentoTipo || "",
      logoUrl: s?.logoPath ? uploadUrl(s.logoPath) : null,
      identTipo: s?.identTipo === "cnpj" ? "cnpj" : "cpf",
      identNumero: s?.identNumero ?? "",
      clubeCr: s?.clubeCr ?? "",
      pdfAssinadoIcpUrl: row.pdfAssinadoIcpPath ? uploadUrl(row.pdfAssinadoIcpPath) : null,
      pdfAssinadoIcpNome: row.pdfAssinadoIcpNome || "",
      pdfAssinadoIcpEm: row.pdfAssinadoIcpEm ? row.pdfAssinadoIcpEm.toISOString() : "",
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : "",
    });
  }

  // --- Despachante — Declaração de residência (pedido do Felipe,
  // 10/12/2026): mesmo fluxo do termo de autorização gov.br — o
  // despachante informa só o WhatsApp do cliente e nasce um token
  // único (link de uso único, válido por 72 horas); a declaração
  // preenchida volta para o painel, pronta para imprimir. O nome do
  // despachante é o fixado em dispatcher_settings (o mesmo do termo
  // gov.br); o cliente nunca digita.
  if (path === "/api/dispatcher/residencia-terms" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const digits = String(b.whatsapp ?? "").replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) {
      return json({ ok: false, message: "Informe o WhatsApp do cliente com DDD, ex.: 22 98888-7777." }, 400);
    }
    const db = getDb();
    const settings = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    const despachante = settings[0]?.despachanteNome ?? "";
    const token = randomToken(24);
    const expiresAt = new Date(Date.now() + TERM_TTL_MS);
    const inserted = await db.insert(schema.residenciaTerms).values({
      subscriberEmail: auth.email, token, whatsapp: digits, despachante, expiresAt,
    }).returning({ id: schema.residenciaTerms.id });
    if (!inserted[0]) return json({ ok: false, message: "Não foi possível criar a declaração. Tente de novo." }, 500);
    return json({ ok: true, id: inserted[0].id, token, whatsapp: digits, despachante, expiresAt: expiresAt.toISOString() });
  }

  if (path === "/api/dispatcher/residencia-terms" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const rows = await db.select().from(schema.residenciaTerms)
      .where(eq(schema.residenciaTerms.subscriberEmail, auth.email))
      .orderBy(desc(schema.residenciaTerms.id)).limit(100);
    const now = Date.now();
    return json({
      ok: true,
      terms: rows.map((r) => ({
        id: r.id, whatsapp: r.whatsapp, despachante: r.despachante,
        status: r.status === "encerrado" ? "expirado" : r.status === "pendente" && r.expiresAt.getTime() < now ? "expirado" : r.status,
        declaranteNome: r.declaranteNome, declaradoNome: r.declaradoNome,
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        submittedAt: r.submittedAt ? r.submittedAt.toISOString() : "",
      })),
    });
  }

  if (path.startsWith("/api/dispatcher/residencia-terms/") && path.endsWith("/close") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/dispatcher/residencia-terms/".length, -"/close".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Declaração não encontrada." }, 404);
    const db = getDb();
    await db.update(schema.residenciaTerms).set({ status: "encerrado" })
      .where(and(eq(schema.residenciaTerms.id, id), eq(schema.residenciaTerms.subscriberEmail, auth.email)));
    return json({ ok: true });
  }

  if (path.startsWith("/api/dispatcher/residencia-terms/") && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/dispatcher/residencia-terms/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Declaração não encontrada." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.residenciaTerms)
      .where(and(eq(schema.residenciaTerms.id, id), eq(schema.residenciaTerms.subscriberEmail, auth.email))).limit(1);
    const row = rows[0];
    if (!row) {
      return json({ ok: true, found: false, whatsapp: "", despachante: "", status: "", dados: "{}", assinaturaDeclaranteUrl: null, assinaturaDeclaradoUrl: null, submittedAt: "" });
    }
    const settings = await db.select().from(schema.dispatcherSettings)
      .where(eq(schema.dispatcherSettings.subscriberEmail, auth.email)).limit(1);
    const s = settings[0];
    return json({
      ok: true, found: true, whatsapp: row.whatsapp,
      despachante: row.despachante || s?.despachanteNome || "",
      status: row.status === "encerrado" ? "expirado" : row.status === "pendente" && row.expiresAt.getTime() < Date.now() ? "expirado" : row.status,
      dados: row.dados,
      assinaturaDeclaranteUrl: row.assinaturaDeclarantePath ? uploadUrl(row.assinaturaDeclarantePath) : null,
      assinaturaDeclaradoUrl: row.assinaturaDeclaradoPath ? uploadUrl(row.assinaturaDeclaradoPath) : null,
      assinaturaTipo: row.assinaturaTipo || "dedo",
      pdfAssinadoGovUrl: row.pdfAssinadoGovPath ? uploadUrl(row.pdfAssinadoGovPath) : null,
      pdfAssinadoGovEm: row.pdfAssinadoGovEm ? row.pdfAssinadoGovEm.toISOString() : "",
      documentoUrl: row.documentoPath ? uploadUrl(row.documentoPath) : null,
      documentoNome: row.documentoNome || "",
      documentoTipo: row.documentoTipo || "",
      logoUrl: s?.logoPath ? uploadUrl(s.logoPath) : null,
      identTipo: s?.identTipo === "cnpj" ? "cnpj" : "cpf",
      identNumero: s?.identNumero ?? "",
      clubeCr: s?.clubeCr ?? "",
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : "",
    });
  }

  // --- Prova Interna Chá de Fraldas (guia Clube de Tiro, 26/12/2026)
  // Ranking interno lançado pelo IAT/clube logado; cada conta vê só os
  // próprios lançamentos. Separado da campanha mensal.

  // --- Aplicativo do atleta + Competições do clube (27/12/2026) -------
  // Cadastro é para entrar no aplicativo, não inscrição em competição.
  // Conta global; vínculo e provas isolados por clube/assinante.
  const regrasVideoFile = path.match(/^\/api\/competicoes\/(\d+)\/regras-video$/);
  if (regrasVideoFile && req.method === "GET") {
    const comps = await getDb().select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, Number(regrasVideoFile[1]))).limit(1);
    if (!comps[0]?.regrasVideoPath) return json({ ok: false, message: "Vídeo das regras não encontrado." }, 404);
    if (!(await competicaoAcessivel(req, comps[0]))) return json({ ok: false, message: "Sem acesso a este vídeo." }, 403);
    return arquivoResposta(comps[0].regrasVideoPath, comps[0].regrasVideoTipo, comps[0].regrasVideoNome || "regras.mp4");
  }
  const fotoAlvoFile = path.match(/^\/api\/competicoes\/inscricoes\/(\d+)\/foto-alvo$/);
  if (fotoAlvoFile && req.method === "GET") {
    const db = getDb();
    const regs = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.id, Number(fotoAlvoFile[1]))).limit(1);
    if (!regs[0]?.fotoAlvoPath) return json({ ok: false, message: "Foto do alvo não encontrada." }, 404);
    const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, regs[0].competitionId)).limit(1);
    const athlete = await getAthleteSession(req);
    const own = !!athlete && regs[0].athleteId === athlete.id;
    if (!own && (!comps[0] || !(await competicaoAcessivel(req, comps[0])))) return json({ ok: false, message: "Sem acesso a esta foto." }, 403);
    return arquivoResposta(regs[0].fotoAlvoPath, regs[0].fotoAlvoTipo, regs[0].fotoAlvoNome || "alvo.jpg");
  }

  const comprovanteFile = path.match(/^\/api\/competicoes\/inscricoes\/(\d+)\/comprovante$/);
  if (comprovanteFile && req.method === "GET") {
    // Comprovante é privado: só o próprio atleta ou a Secretaria do
    // clube dono da inscrição abrem. Nunca público.
    const db = getDb();
    const regs = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.id, Number(comprovanteFile[1]))).limit(1);
    if (!regs[0]?.comprovantePath) return json({ ok: false, message: "Comprovante não encontrado." }, 404);
    const athlete = await getAthleteSession(req);
    const own = !!athlete && regs[0].athleteId === athlete.id;
    let clubeDono = false;
    if (!own) { const auth = await requireAuth(req); clubeDono = !(auth instanceof Response) && auth.email === regs[0].subscriberEmail; }
    if (!own && !clubeDono) return json({ ok: false, message: "Sem acesso a este comprovante." }, 403);
    return arquivoResposta(regs[0].comprovantePath, regs[0].comprovanteTipo, regs[0].comprovanteNome || "comprovante");
  }

  if (path.startsWith("/api/public/atleta-clube/") && req.method === "GET") {
    const token = decodeURIComponent(path.slice("/api/public/atleta-clube/".length));
    const club = await clubByInvite(token);
    if (!club) return json({ ok: false, message: "Link do clube não encontrado. Peça o link atualizado ao clube." }, 404);
    // Conta única multi-clubes: quem já está logado e abre o link de
    // outro clube confirma a adição no aplicativo, sem novo cadastro.
    const athlete = await getAthleteSession(req);
    let jaVinculado = false;
    if (athlete) {
      const db = getDb();
      const member = await db.select().from(schema.athleteClubMemberships)
        .where(and(eq(schema.athleteClubMemberships.athleteId, athlete.id), eq(schema.athleteClubMemberships.subscriberEmail, club.subscriberEmail))).limit(1);
      jaVinculado = !!member[0];
    }
    return json({ ok: true, clube: { nome: club.clubeNome || "Clube de Tiro" }, logado: !!athlete, jaVinculado });
  }
  if ((path === "/api/atleta/cadastro" || path === "/api/atleta/login") && req.method === "POST") {
    const b = await bodyJson(req);
    const ehCadastro = path.endsWith("cadastro");
    // Cadastro nasce pelo link de um clube; o login da conta única
    // funciona com ou sem link e encontra a conta e os clubes dela.
    // Entrando pelo link de um clube novo, ele entra para a conta.
    const club = b.inviteToken ? await clubByInvite(String(b.inviteToken)) : null;
    if ((ehCadastro || b.inviteToken) && !club)
      return json({ ok: false, message: "Link do clube inválido. Abra o link enviado pelo clube." }, 404);
    try {
      const athlete = ehCadastro
        ? await registerAthlete({ nome: String(b.nome ?? ""), whatsapp: String(b.whatsapp ?? ""), email: String(b.email ?? ""), password: String(b.password ?? "") })
        : await loginAthlete(String(b.identificador ?? b.email ?? b.whatsapp ?? ""), String(b.password ?? ""));
      if (club) await joinClub(athlete.id, club.subscriberEmail);
      const session = await createAthleteSession(athlete.id, deviceIdValido(b.deviceId));
      const estado = await estadoTravaSessao(session.session);
      return json({ ok: true, athlete: publicAthlete(athlete), clube: club ? { nome: club.clubeNome || "Clube de Tiro" } : null, security: publicSecurity(estado.dev, estado.locked, session.session) }, 200, { "Set-Cookie": atletaCookieHeader(session.token, session.expiresAt) });
    } catch (e) { return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível entrar." }, 400); }
  }
  if (path === "/api/atleta/logout" && req.method === "POST") {
    await destroyAthleteSession(req);
    return json({ ok: true }, 200, { "Set-Cookie": clearAtletaCookieHeader() });
  }
  if (path.startsWith("/api/atleta/")) {
    const ctx = await getAthleteSessionContext(req);
    if (!ctx) return json({ ok: false, message: "Sessão do atleta expirada. Entre de novo." }, 401);
    const { athlete, session: athleteSession } = ctx;
    const seguranca = await handleAtletaSeguranca(req, url, path, athlete, athleteSession);
    if (seguranca) return seguranca;
    // Notificações ficam antes da trava: a ressincronização da
    // assinatura (abertura do aplicativo e pushsubscriptionchange)
    // precisa funcionar mesmo com a trava bloqueada, senão o
    // servidor fica sem a assinatura e a tela dizia "ativado".
    // Sessão autenticada continua obrigatória; nenhum dado sai.
    if (path === "/api/atleta/notificacoes" && req.method === "GET") {
      const estado = await estadoPushAtleta(athlete.id);
      return json({ ok: true, publicKey: await pushPublicKey(), conta: athlete.nome, ...estado });
    }
    if (path === "/api/atleta/notificacoes/ativar" && req.method === "POST") {
      const b = await bodyJson(req);
      const sub = await salvarAssinaturaPush(athlete.id, b.subscription, req.headers.get("user-agent") ?? "", String(b.deviceId ?? ""), String(b.previousEndpoint ?? ""));
      if (!sub) return json({ ok: false, message: "Não foi possível ativar as notificações neste aparelho." }, 400);
      const estado = await estadoPushAtleta(athlete.id);
      console.log("[atleta-push] assinatura salva atleta", athlete.id, "aparelhos", estado.aparelhos, "clubes", estado.clubes.length);
      return json({ ok: true, conta: athlete.nome, ...estado });
    }
    if (path === "/api/atleta/notificacoes/desativar" && req.method === "POST") {
      const b = await bodyJson(req);
      await removerAssinaturaPush(athlete.id, String(b.endpoint ?? ""));
      const estado = await estadoPushAtleta(athlete.id);
      console.log("[atleta-push] assinatura removida atleta", athlete.id, "aparelhos", estado.aparelhos);
      return json({ ok: true, conta: athlete.nome, ...estado });
    }
    const estadoTrava = await estadoTravaSessao(athleteSession);
    if (estadoTrava.locked)
      return json({ ok: false, locked: true, message: "Desbloqueie o aplicativo do atleta primeiro.", security: publicSecurity(estadoTrava.dev, true, athleteSession) }, 423);
    await tocarSessao(athleteSession);
    const db = getDb();
    if (path === "/api/atleta/me" && req.method === "GET") return json({ ok: true, ...(await athleteDashboard(athlete)) });
    // Registro de treino por modelo (30/12/2026): privado do atleta,
    // clube nenhum vê pontuação nem foto do alvo.
    const linhasTreinos = async () => db.select().from(schema.athleteTrainingRecords)
      .where(eq(schema.athleteTrainingRecords.athleteId, athlete.id))
      .orderBy(asc(schema.athleteTrainingRecords.data), asc(schema.athleteTrainingRecords.id));
    const listarTreinos = async () => (await linhasTreinos()).map(publicRegistroTreino);
    const estadoEspaco = async () => {
      const rows = await linhasTreinos();
      const subs = await db.select().from(schema.athleteStorageSubscriptions)
        .where(eq(schema.athleteStorageSubscriptions.athleteId, athlete.id)).limit(1);
      const sub = subs[0];
      return {
        fotos: rows.filter((r) => r.fotoPath).length,
        limite: LIMITE_FOTOS_TREINO,
        extraAtivo: espacoExtraAtivo(sub),
        plano: sub?.plano ?? null, status: sub?.status ?? null,
        pagoAte: sub?.pagoAte?.toISOString() ?? null,
        precos: PRECOS_ESPACO_EXTRA,
      };
    };
    const respostaTreinos = async (extra: any = {}) => ({ ok: true, treinos: await listarTreinos(), espaco: await estadoEspaco(), ...extra });
    // Limite de fotos (30/12/2026): últimas 50 por atleta. Ao passar,
    // nada é apagado sem confirmação: devolve 409 com a foto mais
    // antiga e só apaga (só a foto, o treino fica) se o atleta
    // confirmar. Espaço extra ativo mantém todas.
    const prepararFotoTreino = async (b: any, fotoAtualPath = "") => {
      const bytes = Buffer.from(String(b.dataBase64 ?? ""), "base64");
      if (!bytes.length || bytes.length > TAMANHO_MAX_FOTO_TREINO)
        return { erro: json({ ok: false, message: "A foto do alvo precisa ficar leve, com até 300 KB. Tire de novo ou escolha outra foto." }, 400) };
      const image = detectImage(bytes);
      if (!image) return { erro: json({ ok: false, message: "A foto do alvo precisa ser JPG, PNG ou WebP." }, 400) };
      if (!fotoAtualPath) {
        const espaco = await estadoEspaco();
        if (!espaco.extraAtivo && espaco.fotos >= LIMITE_FOTOS_TREINO) {
          const comFoto = (await linhasTreinos()).filter((r) => r.fotoPath);
          const antiga = comFoto[0];
          if (b.confirmarApagarAntiga !== true)
            return { erro: json({ ok: false, codigo: "limite_fotos",
              message: `Você já guarda ${LIMITE_FOTOS_TREINO} fotos de treino. Para guardar esta, a foto mais antiga (${antiga?.data ?? ""}) será apagada — o treino e a pontuação dela continuam. Ou mantenha todas com o espaço extra.`,
              fotoAntiga: antiga ? { id: antiga.id, modeloId: antiga.modeloId, data: antiga.data } : null,
              espaco }, 409) };
          if (antiga) {
            await db.update(schema.athleteTrainingRecords)
              .set({ fotoPath: "", fotoNome: "", fotoTipo: "", updatedAt: new Date() })
              .where(and(eq(schema.athleteTrainingRecords.id, antiga.id), eq(schema.athleteTrainingRecords.athleteId, athlete.id)));
            try { unlinkSync(uploadPath(antiga.fotoPath)); } catch {}
          }
        }
      }
      return { fotoPath: saveUpload("atleta-treinos", bytes, image.ext),
        fotoNome: String(b.fotoNome ?? `alvo.${image.ext}`).slice(0, 160), fotoTipo: image.contentType };
    };
    if (path === "/api/atleta/treinos" && req.method === "GET")
      return json(await respostaTreinos());
    if (path === "/api/atleta/treinos/espaco-extra" && req.method === "POST") {
      const b = await bodyJson(req);
      const plano = b.plano === "anual" ? "anual" : "mensal";
      try {
        const r = await criarAssinaturaEspacoExtra({ athleteId: athlete.id, nome: athlete.nome, email: athlete.email, plano });
        return json({ ...(await respostaTreinos()), ok: r.ok, configured: r.configured, checkoutUrl: r.checkoutUrl, message: r.message }, r.ok ? 200 : 503);
      } catch (e: any) { return json({ ok: false, message: e?.message || "Não foi possível criar a cobrança agora." }, 502); }
    }
    if (path === "/api/atleta/treinos/espaco-extra/cancelar" && req.method === "POST") {
      try {
        const r = await cancelarAssinaturaEspacoExtra(athlete.id);
        return json({ ...(await respostaTreinos()), ok: r.ok, message: r.message }, r.ok ? 200 : 404);
      } catch (e: any) { return json({ ok: false, message: e?.message || "Não foi possível cancelar agora." }, 502); }
    }
    if (path === "/api/atleta/treinos" && req.method === "POST") {
      const b = await bodyJson(req);
      const v = validarRegistroTreino(b);
      if ("erro" in v) return json({ ok: false, message: v.erro }, 400);
      let fotoPath = "", fotoNome = "", fotoTipo = "";
      if (b.dataBase64) {
        const foto = await prepararFotoTreino(b);
        if ("erro" in foto) return foto.erro;
        fotoPath = foto.fotoPath; fotoNome = foto.fotoNome; fotoTipo = foto.fotoTipo;
      }
      await db.insert(schema.athleteTrainingRecords).values({
        athleteId: athlete.id, modeloId: v.modeloId, data: v.data,
        pontuacao: v.pontuacao, pontuacaoMaxima: v.pontuacaoMaxima,
        observacao: String(b.observacao ?? "").trim().slice(0, 300),
        fotoPath, fotoNome, fotoTipo,
      });
      return json(await respostaTreinos({ message: "Treino registrado." }));
    }
    const treinoFoto = path.match(/^\/api\/atleta\/treinos\/(\d+)\/foto$/);
    if (treinoFoto && req.method === "GET") {
      const rows = await db.select().from(schema.athleteTrainingRecords)
        .where(and(eq(schema.athleteTrainingRecords.id, Number(treinoFoto[1])), eq(schema.athleteTrainingRecords.athleteId, athlete.id))).limit(1);
      if (!rows[0]?.fotoPath) return json({ ok: false, message: "Foto do alvo não encontrada." }, 404);
      const file = uploadPath(rows[0].fotoPath);
      if (!existsSync(file)) return json({ ok: false, message: "Foto do alvo não encontrada." }, 404);
      return new Response(readFileSync(file), { headers: { "Content-Type": rows[0].fotoTipo || "image/jpeg", "Cache-Control": "private, no-store", "Content-Disposition": disposicaoInline(rows[0].fotoNome || "alvo.jpg") } });
    }
    const treinoEditar = path.match(/^\/api\/atleta\/treinos\/(\d+)$/);
    if (treinoEditar && req.method === "PATCH") {
      const b = await bodyJson(req);
      const atuais = await db.select().from(schema.athleteTrainingRecords)
        .where(and(eq(schema.athleteTrainingRecords.id, Number(treinoEditar[1])), eq(schema.athleteTrainingRecords.athleteId, athlete.id))).limit(1);
      const atual = atuais[0];
      if (!atual) return json({ ok: false, message: "Treino não encontrado." }, 404);
      const v = validarRegistroTreino({ modeloId: atual.modeloId, data: b.data ?? atual.data, pontuacao: b.pontuacao ?? atual.pontuacao });
      if ("erro" in v) return json({ ok: false, message: v.erro }, 400);
      let { fotoPath, fotoNome, fotoTipo } = atual;
      if (b.removerFoto === true) { fotoPath = ""; fotoNome = ""; fotoTipo = ""; }
      if (b.dataBase64) {
        const foto = await prepararFotoTreino(b, atual.fotoPath);
        if ("erro" in foto) return foto.erro;
        fotoPath = foto.fotoPath; fotoNome = foto.fotoNome; fotoTipo = foto.fotoTipo;
      }
      await db.update(schema.athleteTrainingRecords).set({
        data: v.data, pontuacao: v.pontuacao, pontuacaoMaxima: v.pontuacaoMaxima,
        observacao: String(b.observacao ?? atual.observacao).trim().slice(0, 300),
        fotoPath, fotoNome, fotoTipo, updatedAt: new Date(),
      }).where(and(eq(schema.athleteTrainingRecords.id, atual.id), eq(schema.athleteTrainingRecords.athleteId, athlete.id)));
      if (atual.fotoPath && atual.fotoPath !== fotoPath) { try { unlinkSync(uploadPath(atual.fotoPath)); } catch {} }
      return json(await respostaTreinos({ message: "Treino atualizado." }));
    }
    if (treinoEditar && req.method === "DELETE") {
      const rows = await db.delete(schema.athleteTrainingRecords)
        .where(and(eq(schema.athleteTrainingRecords.id, Number(treinoEditar[1])), eq(schema.athleteTrainingRecords.athleteId, athlete.id))).returning();
      if (!rows[0]) return json({ ok: false, message: "Treino não encontrado." }, 404);
      if (rows[0].fotoPath) { try { unlinkSync(uploadPath(rows[0].fotoPath)); } catch {} }
      return json(await respostaTreinos({ message: "Treino excluído." }));
    }
    if (path === "/api/atleta/cadastro/pedido" && req.method === "POST") {
      const b = await bodyJson(req);
      try {
        await criarPedidoCadastro(athlete, String(b.subscriberEmail ?? ""), b);
        return json({ ok: true, message: "Pedido enviado para a Secretaria do clube. Seus dados só mudam depois da aprovação.", ...(await athleteDashboard(athlete)) });
      } catch (e: any) { return json({ ok: false, message: e?.message || "Não foi possível enviar o pedido." }, 400); }
    }
    // Teste de notificação: só diz que funcionou se o serviço de
    // push aceitou para pelo menos um aparelho da conta.
    if (path === "/api/atleta/notificacoes/teste" && req.method === "POST") {
      const b = await bodyJson(req).catch(() => ({} as any));
      const r = await notificarTeste(athlete.id, String((b as any)?.endpoint ?? ""));
      console.log("[atleta-push] teste atleta", athlete.id, "aparelhos", r.aparelhos, "enviados", r.enviados, "falhas", r.falhas);
      if (!r.enviados)
        return json({ ok: false, enviados: 0, aparelhos: r.aparelhos, message: "O servidor não conseguiu entregar o teste para este aparelho. Toque em Reativar neste aparelho." });
      return json({ ok: true, enviados: r.enviados, aparelhos: r.aparelhos });
    }
    // Adicionar outro clube à conta única, só depois da confirmação
    // do atleta no aplicativo (link aberto já logado).
    if (path === "/api/atleta/clubes/adicionar" && req.method === "POST") {
      const b = await bodyJson(req);
      const club = await clubByInvite(String(b.inviteToken ?? ""));
      if (!club) return json({ ok: false, message: "Link do clube inválido. Abra o link enviado pelo clube." }, 404);
      await joinClub(athlete.id, club.subscriberEmail);
      return json({ ok: true, clubeAdicionado: { nome: club.clubeNome || "Clube de Tiro", subscriberEmail: club.subscriberEmail }, ...(await athleteDashboard(athlete)) });
    }
    if (path === "/api/atleta/armas" && req.method === "POST") {
      const b = await bodyJson(req);
      const dados = normalizarDadosArmaCraf(b);
      if (!isCategoria(dados.categoria)) return json({ ok: false, message: "Escolha a categoria da arma." }, 400);
      if (dados.especificacao.length < 2) return json({ ok: false, message: "Informe a especificação da arma." }, 400);
      await db.insert(schema.athleteWeapons).values({ athleteId: athlete.id, ...dados });
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    // CRAF é o documento da arma (28/12/2026): a leitura é conferida e
    // editada pelo atleta no aparelho; aqui arma + CRAF nascem juntos,
    // sem cadastro posterior separado. Mesmo nº de série/SIGMA/SINARM
    // atualiza a arma existente em vez de duplicar no mapa.
    if (path === "/api/atleta/craf" && req.method === "POST") {
      const b = await bodyJson(req);
      const dados = normalizarDadosArmaCraf(b.dados ?? b);
      const erroDados = validarDadosArmaCraf(dados);
      if (erroDados) return json({ ok: false, message: erroDados }, 400);
      const bytes = Buffer.from(String(b.dataBase64 ?? ""), "base64");
      if (!bytes.length || bytes.length > 12 * 1024 * 1024) return json({ ok: false, message: "Envie o CRAF em PDF ou foto de até 12 MB." }, 400);
      const image = detectImage(bytes); const pdf = isPdf(bytes);
      if (!image && !pdf) return json({ ok: false, message: "O CRAF precisa ser PDF ou foto JPG/PNG/WebP." }, 400);
      const chave = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const existentes = await db.select().from(schema.athleteWeapons).where(eq(schema.athleteWeapons.athleteId, athlete.id));
      const existente = existentes.find((w) =>
        (dados.numeroSerie && chave(w.numeroSerie) === chave(dados.numeroSerie)) ||
        (dados.numeroSigmaSinarm && chave(w.numeroSigmaSinarm) === chave(dados.numeroSigmaSinarm)));
      let weaponId: number;
      if (existente) {
        weaponId = existente.id;
        await db.update(schema.athleteWeapons).set({ ...dados, updatedAt: new Date() })
          .where(and(eq(schema.athleteWeapons.id, weaponId), eq(schema.athleteWeapons.athleteId, athlete.id)));
      } else {
        const [arma] = await db.insert(schema.athleteWeapons).values({ athleteId: athlete.id, ...dados }).returning();
        weaponId = arma!.id;
      }
      const ext = pdf ? "pdf" : image!.ext; const contentType = pdf ? "application/pdf" : image!.contentType;
      const rel = saveUpload("atleta-documentos", bytes, ext);
      await db.insert(schema.athleteDocuments).values({
        athleteId: athlete.id, weaponId, tipo: "craf",
        titulo: `CRAF ${dados.especificacao}`.trim(), arquivoPath: rel,
        arquivoNome: String(b.arquivoNome ?? `craf.${ext}`).slice(0, 180), contentType,
        validade: dados.validadeCraf,
      });
      return json({ ok: true, weaponId, atualizada: !!existente, ...(await athleteDashboard(athlete)) });
    }
    const armaEditar = path.match(/^\/api\/atleta\/armas\/(\d+)$/);
    if (armaEditar && req.method === "PATCH") {
      const b = await bodyJson(req);
      const dados = normalizarDadosArmaCraf(b.dados ?? b);
      const erroDados = validarDadosArmaCraf(dados);
      if (erroDados) return json({ ok: false, message: erroDados }, 400);
      const rows = await db.update(schema.athleteWeapons).set({ ...dados, updatedAt: new Date() })
        .where(and(eq(schema.athleteWeapons.id, Number(armaEditar[1])), eq(schema.athleteWeapons.athleteId, athlete.id))).returning();
      if (!rows[0]) return json({ ok: false, message: "Arma não encontrada no seu cadastro." }, 404);
      // Mantém validade/alerta do CRAF mais recente alinhados à edição.
      const docs = await db.select().from(schema.athleteDocuments)
        .where(and(eq(schema.athleteDocuments.athleteId, athlete.id), eq(schema.athleteDocuments.weaponId, rows[0].id), eq(schema.athleteDocuments.tipo, "craf")));
      const recente = docs.sort((a, b2) => b2.createdAt.getTime() - a.createdAt.getTime())[0];
      if (recente) await db.update(schema.athleteDocuments)
        .set({ validade: dados.validadeCraf, titulo: `CRAF ${dados.especificacao}`.trim() })
        .where(eq(schema.athleteDocuments.id, recente.id));
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    const armaExcluir = path.match(/^\/api\/atleta\/armas\/(\d+)$/);
    if (armaExcluir && req.method === "DELETE") {
      const weaponId = Number(armaExcluir[1]);
      const docs = await db.select().from(schema.athleteDocuments)
        .where(and(eq(schema.athleteDocuments.athleteId, athlete.id), eq(schema.athleteDocuments.weaponId, weaponId)));
      await db.delete(schema.athleteDocuments)
        .where(and(eq(schema.athleteDocuments.athleteId, athlete.id), eq(schema.athleteDocuments.weaponId, weaponId)));
      await db.delete(schema.athleteWeapons).where(and(eq(schema.athleteWeapons.id, weaponId), eq(schema.athleteWeapons.athleteId, athlete.id)));
      for (const d of docs) { try { unlinkSync(uploadPath(d.arquivoPath)); } catch {} }
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    if (path === "/api/atleta/documentos" && req.method === "POST") {
      const b = await bodyJson(req);
      const tipo = String(b.tipo ?? "");
      if (!["cr", "craf", "guia_transito"].includes(tipo)) return json({ ok: false, message: "Escolha CR, CRAF ou guia de trânsito." }, 400);
      const weaponId = b.weaponId ? Number(b.weaponId) : null;
      if (tipo !== "cr") {
        if (!weaponId) return json({ ok: false, message: "Selecione a arma deste documento." }, 400);
        const weapon = await db.select().from(schema.athleteWeapons).where(and(eq(schema.athleteWeapons.id, weaponId), eq(schema.athleteWeapons.athleteId, athlete.id))).limit(1);
        if (!weapon[0]) return json({ ok: false, message: "Arma não encontrada no seu cadastro." }, 404);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.validade ?? ""))) return json({ ok: false, message: "Informe a validade do documento." }, 400);
      const bytes = Buffer.from(String(b.dataBase64 ?? ""), "base64");
      if (!bytes.length || bytes.length > 12 * 1024 * 1024) return json({ ok: false, message: "Envie foto ou PDF de até 12 MB." }, 400);
      const image = detectImage(bytes); const pdf = isPdf(bytes);
      if (!image && !pdf) return json({ ok: false, message: "O documento precisa ser foto JPG/PNG/WebP ou PDF." }, 400);
      const ext = pdf ? "pdf" : image!.ext; const contentType = pdf ? "application/pdf" : image!.contentType;
      const rel = saveUpload("atleta-documentos", bytes, ext);
      await db.insert(schema.athleteDocuments).values({ athleteId: athlete.id, weaponId: tipo === "cr" ? null : weaponId, tipo: tipo as any, titulo: String(b.titulo ?? "").trim(), arquivoPath: rel, arquivoNome: String(b.arquivoNome ?? `documento.${ext}`), contentType, validade: String(b.validade), dadosJson: JSON.stringify(sanitizarDadosDocumento(b.dados)) });
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    const docProtocolar = path.match(/^\/api\/atleta\/documentos\/(\d+)\/protocolar$/);
    if (docProtocolar && req.method === "POST") {
      const b = await bodyJson(req);
      const protocolado = b.protocolado !== false;
      if (protocolado) {
        // Só protocola documento no prazo de vencimento (Felipe,
        // 30/12/2026): CR/CRAF <= 60 dias, GT <= 37 dias, ou vencido.
        // Desfazer (protocolado=false) é sempre aceito.
        const atual = await db.select().from(schema.athleteDocuments)
          .where(and(eq(schema.athleteDocuments.id, Number(docProtocolar[1])), eq(schema.athleteDocuments.athleteId, athlete.id))).limit(1);
        if (!atual[0]) return json({ ok: false, message: "Documento não encontrado." }, 404);
        if (!podeProtocolarDocumento(atual[0].tipo, atual[0].validade))
          return json({ ok: false, message: "O botão Já protocolei só aparece quando o documento entra no prazo de vencimento: CR e CRAF faltando 60 dias ou menos, GT faltando 37 dias ou menos, ou já vencido." }, 400);
      }
      const rows = await db.update(schema.athleteDocuments)
        .set({ protocoladoAt: protocolado ? new Date() : null })
        .where(and(eq(schema.athleteDocuments.id, Number(docProtocolar[1])), eq(schema.athleteDocuments.athleteId, athlete.id))).returning();
      if (!rows[0]) return json({ ok: false, message: "Documento não encontrado." }, 404);
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    const docArquivo = path.match(/^\/api\/atleta\/documentos\/(\d+)\/arquivo$/);
    if (docArquivo && req.method === "GET") {
      const rows = await db.select().from(schema.athleteDocuments).where(and(eq(schema.athleteDocuments.id, Number(docArquivo[1])), eq(schema.athleteDocuments.athleteId, athlete.id))).limit(1);
      if (!rows[0]) return json({ ok: false, message: "Documento não encontrado." }, 404);
      const file = uploadPath(rows[0].arquivoPath);
      if (!existsSync(file)) return json({ ok: false, message: "Arquivo não encontrado." }, 404);
      return new Response(readFileSync(file), { headers: { "Content-Type": rows[0].contentType, "Cache-Control": "private, no-store", "Content-Disposition": disposicaoInline(rows[0].arquivoNome) } });
    }
    const docExcluir = path.match(/^\/api\/atleta\/documentos\/(\d+)$/);
    if (docExcluir && req.method === "DELETE") {
      const rows = await db.delete(schema.athleteDocuments).where(and(eq(schema.athleteDocuments.id, Number(docExcluir[1])), eq(schema.athleteDocuments.athleteId, athlete.id))).returning();
      if (rows[0]) { try { unlinkSync(uploadPath(rows[0].arquivoPath)); } catch {} }
      return json({ ok: true, ...(await athleteDashboard(athlete)) });
    }
    const inscricao = path.match(/^\/api\/atleta\/competicoes\/(\d+)\/inscrever$/);
    if (inscricao && req.method === "POST") {
      const b = await bodyJson(req); const competitionId = Number(inscricao[1]);
      await expirarReservasPagamento().catch(() => 0);
      const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, competitionId)).limit(1);
      const comp = comps[0];
      if (!comp || comp.status !== "publicada") return json({ ok: false, message: "Competição não está aberta para inscrição." }, 404);
      const member = await db.select().from(schema.athleteClubMemberships).where(and(eq(schema.athleteClubMemberships.athleteId, athlete.id), eq(schema.athleteClubMemberships.subscriberEmail, comp.subscriberEmail))).limit(1);
      if (!member[0]) return json({ ok: false, message: "Você ainda não está vinculado a este clube." }, 403);
      const origemArma = b.origemArma === "propria" ? "propria" : "clube";
      let categoria = String(b.categoria ?? ""); let weaponId: number | null = null; let especificacao = "";
      let { armaModelo, armaCalibre } = normalizarArmaInscricao(b.armaModelo, b.armaCalibre);
      if (origemArma === "propria") {
        weaponId = Number(b.weaponId);
        const weapons = await db.select().from(schema.athleteWeapons).where(and(eq(schema.athleteWeapons.id, weaponId), eq(schema.athleteWeapons.athleteId, athlete.id))).limit(1);
        if (!weapons[0]) return json({ ok: false, message: "Selecione uma arma cadastrada sua." }, 400);
        categoria = weapons[0].categoria;
        // Congela modelo e calibre da arma cadastrada na inscrição:
        // ranking/PDF não dependem de edição futura no cadastro.
        armaModelo = [weapons[0].marca, weapons[0].modelo].filter(Boolean).join(" ").trim() || weapons[0].especificacao;
        armaCalibre = weapons[0].calibre ?? "";
        especificacao = descricaoArmaInscricao({ armaModelo, armaCalibre, origemArma });
      } else {
        const erroArma = erroArmaCedidaSemModeloCalibre(origemArma, armaModelo, armaCalibre);
        if (erroArma) return json({ ok: false, message: erroArma }, 400);
        especificacao = descricaoArmaInscricao({ armaModelo, armaCalibre, origemArma });
      }
      if (!isCategoria(categoria) || !parseCategorias(comp.categorias).includes(categoria)) return json({ ok: false, message: "Categoria não disponível nesta competição." }, 400);
      // Inscrições múltiplas (30/12/2026): pode inscrever várias
      // vezes na mesma prova, mesma arma/categoria ou outras, desde
      // que pague cada uma. Só uma reserva Pix pendente por vez:
      // enquanto não enviar o comprovante, não abre outra inscrição.
      const pendentes = await db.select().from(schema.clubCompetitionRegistrations).where(and(eq(schema.clubCompetitionRegistrations.competitionId, competitionId), eq(schema.clubCompetitionRegistrations.athleteId, athlete.id), eq(schema.clubCompetitionRegistrations.pagamentoStatus, "aguardando_pagamento")));
      const pendente = pendentes.find((r) => r.status !== "cancelado");
      if (pendente) return json({ ok: false, inscricaoPendenteId: pendente.id, message: "Você tem uma inscrição aguardando o Pix. Pague e envie o comprovante para liberar a próxima inscrição." }, 409);
      if (comp.vagas > 0) {
        const all = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.competitionId, competitionId));
        if (all.filter((r) => r.status !== "cancelado").length >= comp.vagas) return json({ ok: false, message: "As vagas desta competição acabaram." }, 409);
      }
      await expirarReservasPagamento().catch(() => 0);
      const valor = comp.valorCentavos;
      let creditoUsado = 0; let valorPix = valor; let pagamentoStatus = "confirmado";
      if (valor > 0) {
        const saldo = await saldoCreditoAtleta(athlete.id, comp.subscriberEmail);
        creditoUsado = Math.min(saldo, valor); valorPix = valor - creditoUsado;
        if (valorPix > 0) {
          const club = await ensureClubInvite(comp.subscriberEmail);
          if (!(club as any).pixChave)
            return json({ ok: false, message: "Este clube ainda não cadastrou a chave Pix na Secretaria. Peça ao clube para cadastrar antes de se inscrever nesta prova paga." }, 409);
          pagamentoStatus = "aguardando_pagamento";
        }
      }
      const [inscricaoCriada] = await db.insert(schema.clubCompetitionRegistrations).values({
        competitionId, subscriberEmail: comp.subscriberEmail, athleteId: athlete.id, nome: athlete.nome,
        whatsapp: athlete.whatsapp, categoria, origemArma, weaponId, armaEspecificacao: especificacao,
        armaModelo, armaCalibre, pagamentoStatus, valorCentavos: valor,
        creditoUsadoCentavos: creditoUsado, valorPixCentavos: valorPix,
        pagamentoPrazoAt: pagamentoStatus === "aguardando_pagamento" ? new Date(Date.now() + PRAZO_PAGAMENTO_MS) : null,
      }).returning();
      if (creditoUsado > 0)
        await lancarCredito({ athleteId: athlete.id, subscriberEmail: comp.subscriberEmail, registrationId: inscricaoCriada!.id, tipo: "uso", valorCentavos: -creditoUsado, descricao: `Crédito usado na inscrição: ${comp.nome}` });
      if (pagamentoStatus === "confirmado") {
        const divisao = divisaoInscricaoCompeticao(valor)!;
        await registrarFinanceiroInscricao({ subscriberEmail: comp.subscriberEmail, competitionId, registrationId: inscricaoCriada!.id, athleteId: athlete.id, nome: athlete.nome, categoria, valorCentavos: valor, parteTiroFacilCentavos: parteTiroFacilComCredito(valor, divisao.parteTiroFacilCentavos, creditoUsado) });
      }
      const message = valor === 0 ? "Inscrição feita. No dia, apresente seu nome ou QR Code para check-in."
        : pagamentoStatus === "confirmado" ? "Inscrição confirmada com seu crédito neste clube."
        : creditoUsado > 0 ? "Seu crédito abateu parte do valor: pague a diferença no Pix e envie o comprovante para concluir esta inscrição e liberar a próxima."
        : "Pague no Pix e envie o comprovante para concluir esta inscrição e liberar a próxima.";
      return json({ ok: true, message, inscricaoId: inscricaoCriada!.id, pagamentoStatus, ...(await athleteDashboard(athlete)) });
    }
    const comprovante = path.match(/^\/api\/atleta\/competicoes\/inscricoes\/(\d+)\/comprovante$/);
    if (comprovante && req.method === "POST") {
      const b = await bodyJson(req); const id = Number(comprovante[1]);
      await expirarReservasPagamento().catch(() => 0);
      const regs = await db.select().from(schema.clubCompetitionRegistrations)
        .where(and(eq(schema.clubCompetitionRegistrations.id, id), eq(schema.clubCompetitionRegistrations.athleteId, athlete.id))).limit(1);
      const reg = regs[0];
      if (!reg || reg.status === "cancelado") return json({ ok: false, message: "Inscrição não encontrada ou reserva expirada. Inscreva-se de novo." }, 404);
      if (!["aguardando_pagamento", "aguardando_confirmacao"].includes(reg.pagamentoStatus))
        return json({ ok: false, message: "Esta inscrição não está aguardando comprovante." }, 409);
      const bytes = Buffer.from(String(b.dataBase64 ?? ""), "base64");
      if (!bytes.length || bytes.length > 12 * 1024 * 1024) return json({ ok: false, message: "Envie o comprovante em foto ou PDF com até 12 MB." }, 400);
      const img = detectImage(bytes); const pdf = isPdf(bytes);
      if (!img && !pdf) return json({ ok: false, message: "O comprovante precisa ser foto (JPG, PNG ou WebP) ou PDF." }, 400);
      const ext = pdf ? "pdf" : img!.ext;
      const rel = saveUpload("competicoes-comprovantes", bytes, ext);
      await db.update(schema.clubCompetitionRegistrations).set({
        comprovantePath: rel, comprovanteNome: String(b.nome ?? `comprovante.${ext}`).slice(0, 160),
        comprovanteTipo: pdf ? "application/pdf" : img!.contentType,
        pagamentoStatus: "aguardando_confirmacao", updatedAt: new Date(),
      }).where(eq(schema.clubCompetitionRegistrations.id, id));
      if (reg.comprovantePath && reg.comprovantePath !== rel) { try { unlinkSync(uploadPath(reg.comprovantePath)); } catch {} }
      return json({ ok: true, message: "Comprovante enviado. Inscrição liberada aguardando o clube confirmar — você já pode fazer outra inscrição.", ...(await athleteDashboard(athlete)) });
    }
    const cancelarReserva = path.match(/^\/api\/atleta\/competicoes\/inscricoes\/(\d+)\/cancelar-reserva$/);
    if (cancelarReserva && req.method === "POST") {
      const id = Number(cancelarReserva[1]);
      const regs = await db.select().from(schema.clubCompetitionRegistrations)
        .where(and(eq(schema.clubCompetitionRegistrations.id, id), eq(schema.clubCompetitionRegistrations.athleteId, athlete.id))).limit(1);
      const reg = regs[0];
      if (!reg || reg.status === "cancelado" || reg.pagamentoStatus !== "aguardando_pagamento")
        return json({ ok: false, message: "Só dá para desistir de uma reserva que ainda aguarda o Pix." }, 409);
      await db.update(schema.clubCompetitionRegistrations).set({ status: "cancelado", pagamentoStatus: "cancelado", updatedAt: new Date() }).where(eq(schema.clubCompetitionRegistrations.id, id));
      if (reg.creditoUsadoCentavos > 0)
        await lancarCredito({ athleteId: athlete.id, subscriberEmail: reg.subscriberEmail, registrationId: id, tipo: "estorno", valorCentavos: reg.creditoUsadoCentavos, descricao: "Crédito devolvido: reserva cancelada antes do Pix" });
      return json({ ok: true, message: "Reserva cancelada e vaga liberada.", ...(await athleteDashboard(athlete)) });
    }
    const avisoFalta = path.match(/^\/api\/atleta\/competicoes\/inscricoes\/(\d+)\/avisar-falta$/);
    if (avisoFalta && req.method === "POST") {
      const id = Number(avisoFalta[1]);
      const regs = await db.select().from(schema.clubCompetitionRegistrations)
        .where(and(eq(schema.clubCompetitionRegistrations.id, id), eq(schema.clubCompetitionRegistrations.athleteId, athlete.id))).limit(1);
      const reg = regs[0];
      if (!reg || reg.status === "cancelado" || reg.checkinAt) return json({ ok: false, message: "Não dá para avisar falta nesta inscrição." }, 409);
      const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, reg.competitionId)).limit(1);
      const comp = comps[0];
      if (!comp || comp.status === "encerrada") return json({ ok: false, message: "Esta competição já foi encerrada." }, 409);
      if (comp.data && new Date(`${comp.data}T${comp.hora || "23:59"}:00`) < new Date())
        return json({ ok: false, message: "A prova já começou: falta sem aviso anterior perde o valor." }, 409);
      await db.update(schema.clubCompetitionRegistrations).set({ avisoFaltaAt: new Date(), updatedAt: new Date() }).where(eq(schema.clubCompetitionRegistrations.id, id));
      return json({ ok: true, message: "Falta avisada ao clube. Se o clube aprovar, o valor pago vira crédito para a próxima competição neste clube.", ...(await athleteDashboard(athlete)) });
    }
    const ranking = path.match(/^\/api\/atleta\/competicoes\/(\d+)\/ranking$/);
    if (ranking && req.method === "GET") {
      const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, Number(ranking[1]))).limit(1);
      const comp = comps[0]; if (!comp) return json({ ok: false, message: "Competição não encontrada." }, 404);
      const member = await db.select().from(schema.athleteClubMemberships).where(and(eq(schema.athleteClubMemberships.athleteId, athlete.id), eq(schema.athleteClubMemberships.subscriberEmail, comp.subscriberEmail))).limit(1);
      if (!member[0]) return json({ ok: false, message: "Sem acesso a esta competição." }, 403);
      let compIds = [comp.id];
      if (comp.escopo === "interclubes" && comp.grupoInterclube) {
        const group = await db.select().from(schema.clubCompetitions).where(and(eq(schema.clubCompetitions.grupoInterclube, comp.grupoInterclube), inArray(schema.clubCompetitions.status, ["publicada", "encerrada"])));
        compIds = group.map((c) => c.id);
      }
      const regs = await db.select().from(schema.clubCompetitionRegistrations).where(inArray(schema.clubCompetitionRegistrations.competitionId, compIds));
      return json({ ok: true, competition: publicCompetition(comp, "", true), ranking: ordenarResultados(regs.filter((r) => r.status !== "cancelado").map(publicRegistration), comp.escopo === "interclubes") });
    }
    return json({ ok: false, message: "Rota do atleta não encontrada." }, 404);
  }

  if (path.startsWith("/api/clube/atletas") || path.startsWith("/api/clube/competicoes")) {
    const auth = await requireAuth(req); if (auth instanceof Response) return auth;
    const db = getDb();
    if (path === "/api/clube/atletas/link" && req.method === "GET") {
      const club = await ensureClubInvite(auth.email, auth.nome);
      return json({ ok: true, clubeNome: club.clubeNome || auth.nome || "Clube de Tiro", inviteToken: club.atletaInviteToken, path: `/atleta?atleta=${club.atletaInviteToken}` });
    }
    if (path === "/api/clube/atletas" && req.method === "GET") {
      const members = await db.select().from(schema.athleteClubMemberships).where(eq(schema.athleteClubMemberships.subscriberEmail, auth.email));
      const ids = members.map((m) => m.athleteId);
      const athletes = ids.length ? await db.select().from(schema.athletes).where(inArray(schema.athletes.id, ids)) : [];
      // O clube não vê documentos privados do atleta: só nome e
      // WhatsApp, o necessário para selecionar/inscrever na prova.
      return json({ ok: true, atletas: athletes.map((a) => ({ id: a.id, nome: a.nome, whatsapp: a.whatsapp })) });
    }
    if (path === "/api/clube/atletas/pedidos-cadastro" && req.method === "GET") {
      const pedidos = await db.select().from(schema.athleteProfileChangeRequests)
        .where(eq(schema.athleteProfileChangeRequests.subscriberEmail, auth.email))
        .orderBy(desc(schema.athleteProfileChangeRequests.createdAt)).limit(50);
      return json({ ok: true, pedidos: pedidos.map((x) => publicPedido(x)) });
    }
    const pedidoAcao = path.match(/^\/api\/clube\/atletas\/pedidos-cadastro\/(\d+)\/(aprovar|negar)$/);
    if (pedidoAcao && req.method === "POST") {
      try {
        const row = await decidirPedidoCadastro(Number(pedidoAcao[1]), auth.email, pedidoAcao[2] === "aprovar");
        const aprovado = row.status === "aprovado";
        await notificarAtletas(`cadastro-pedido-${row.id}-${row.status}`, new Map([[row.athleteId, {
          title: aprovado ? "✅ Cadastro atualizado" : "Cadastro mantido",
          body: aprovado ? "A Secretaria aprovou a alteração dos seus dados." : "A Secretaria não aprovou a alteração. Seus dados continuam como estavam.",
          url: "/atleta", tag: `cadastro-pedido-${row.id}`,
        }]])).catch(() => {});
        return json({ ok: true, pedido: publicPedido(row), message: aprovado ? "Alteração aprovada e aplicada no cadastro do atleta." : "Pedido negado. Os dados do atleta foram mantidos." });
      } catch (e: any) { return json({ ok: false, message: e?.message || "Não foi possível responder o pedido." }, 400); }
    }
    if (path === "/api/clube/competicoes/pix" && req.method === "GET") {
      const club: any = await ensureClubInvite(auth.email, auth.nome);
      return json({ ok: true, pix: { chave: club.pixChave ?? "", nome: club.pixNome ?? "", cidade: club.pixCidade ?? "", salvo: !!club.pixChave, atualizadoEm: club.pixAtualizadoEm?.toISOString() ?? null } });
    }
    if (path === "/api/clube/competicoes/pix" && req.method === "POST") {
      const b = await bodyJson(req);
      const erroPix = validarPixClube(b.chave, b.nome);
      if (erroPix) return json({ ok: false, message: erroPix }, 400);
      const club = await ensureClubInvite(auth.email, auth.nome);
      const agoraPix = new Date();
      const pixSalvo = { chave: String(b.chave).trim(), nome: String(b.nome).trim().slice(0, 80), cidade: String(b.cidade ?? "").trim().slice(0, 60) };
      await db.update(schema.clubSettings).set({
        pixChave: pixSalvo.chave, pixNome: pixSalvo.nome,
        pixCidade: pixSalvo.cidade, pixAtualizadoEm: agoraPix, updatedAt: agoraPix,
      } as any).where(eq(schema.clubSettings.id, club.id));
      return json({ ok: true, pix: { ...pixSalvo, salvo: true, atualizadoEm: agoraPix.toISOString() }, message: "✓ Pix salvo. O atleta já vê a chave, o QR Code e o valor exato ao se inscrever em prova paga." });
    }
    if (path === "/api/clube/competicoes" && req.method === "GET") {
      await expirarReservasPagamento().catch(() => 0);
      const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.subscriberEmail, auth.email)).orderBy(desc(schema.clubCompetitions.data), desc(schema.clubCompetitions.createdAt));
      const regs = comps.length ? await db.select().from(schema.clubCompetitionRegistrations).where(inArray(schema.clubCompetitionRegistrations.competitionId, comps.map((c) => c.id))) : [];
      const notificacoes = await contagemPushClube(auth.email);
      const financeiros = await db.select().from(schema.clubCompetitionFinancialEntries)
        .where(eq(schema.clubCompetitionFinancialEntries.subscriberEmail, auth.email))
        .orderBy(desc(schema.clubCompetitionFinancialEntries.createdAt), desc(schema.clubCompetitionFinancialEntries.id)).limit(200);
      const financeiro = resumoFinanceiroCompeticoes(financeiros.map((r) => publicFinancialEntry(r, comps.find((c) => c.id === r.competitionId)?.nome ?? "Competição")));
      const clubPix: any = await ensureClubInvite(auth.email, auth.nome);
      const creditosRows = await db.select().from(schema.athleteClubCredits)
        .where(eq(schema.athleteClubCredits.subscriberEmail, auth.email))
        .orderBy(desc(schema.athleteClubCredits.createdAt)).limit(100);
      const nomesAtletas = new Map<number, string>();
      for (const r of regs) if (r.athleteId) nomesAtletas.set(r.athleteId, r.nome);
      const creditos = creditosRows.map((r) => ({ id: r.id, athleteId: r.athleteId, nome: nomesAtletas.get(r.athleteId) ?? "Atleta", tipo: r.tipo, valorCentavos: r.valorCentavos, descricao: r.descricao, createdAt: r.createdAt?.toISOString() ?? null }));
      const pagamentosPendentes = regs.filter((r) => r.pagamentoStatus === "aguardando_confirmacao").length;
      return json({ ok: true, notificacoes, financeiro, pix: { chave: clubPix.pixChave ?? "", nome: clubPix.pixNome ?? "", cidade: clubPix.pixCidade ?? "", salvo: !!clubPix.pixChave, atualizadoEm: clubPix.pixAtualizadoEm?.toISOString() ?? null }, creditos, pagamentosPendentes, competicoes: comps.map((c) => ({ ...publicCompetition(c, "", true), inscricoes: regs.filter((r) => r.competitionId === c.id).map(publicRegistration), ranking: ordenarResultados(regs.filter((r) => r.competitionId === c.id && r.status !== "cancelado").map(publicRegistration), c.escopo === "interclubes") })) });
    }
    if (path === "/api/clube/competicoes" && req.method === "POST") {
      const b = await bodyJson(req);
      const categorias = Array.isArray(b.categorias) ? b.categorias.filter(isCategoria) : [];
      if (String(b.nome ?? "").trim().length < 3) return json({ ok: false, message: "Informe o nome da competição." }, 400);
      if (!categorias.length) return json({ ok: false, message: "Escolha pelo menos uma categoria." }, 400);
      const escopo = b.escopo === "interclubes" ? "interclubes" : "clube";
      const divisao = divisaoInscricaoCompeticao(b.valorCentavos ?? 0);
      if (!divisao) return json({ ok: false, message: "Escolha inscrição gratuita ou um valor da tabela: R$ 30, R$ 40, R$ 50, R$ 60, R$ 70, R$ 80, R$ 90 ou R$ 100." }, 400);
      let regrasVideoPath = "", regrasVideoNome = "", regrasVideoTipo = "";
      if (b.regrasVideoDataBase64) {
        const bytes = Buffer.from(String(b.regrasVideoDataBase64), "base64");
        if (!bytes.length || bytes.length > 100 * 1024 * 1024) return json({ ok: false, message: "Envie o vídeo das regras com até 100 MB ou cole o link." }, 400);
        const video = detectVideo(bytes);
        if (!video) return json({ ok: false, message: "O vídeo das regras precisa ser MP4, MOV ou WebM." }, 400);
        regrasVideoPath = saveUpload("competicoes-regras-video", bytes, video.ext);
        regrasVideoNome = String(b.regrasVideoNome ?? `regras.${video.ext}`);
        regrasVideoTipo = video.contentType;
      }
      const inter = {
        grupoInterclube: String(b.grupoInterclube ?? "").trim().toLowerCase(),
        regrasVideoUrl: String(b.regrasVideoUrl ?? "").trim(), temRegrasVideoUpload: !!regrasVideoPath,
        iatResponsavelNome: String(b.iatResponsavelNome ?? "").trim(),
        iatResponsavelPortaria: String(b.iatResponsavelPortaria ?? "").trim(),
      };
      if (escopo === "interclubes") {
        const erro = validarInterclubes(inter);
        if (erro) { if (regrasVideoPath) { try { unlinkSync(uploadPath(regrasVideoPath)); } catch {} } return json({ ok: false, message: erro }, 400); }
      }
      const [row] = await db.insert(schema.clubCompetitions).values({
        subscriberEmail: auth.email, nome: String(b.nome).trim(), data: String(b.data ?? ""), hora: String(b.hora ?? ""),
        local: String(b.local ?? "").trim(), descricao: String(b.descricao ?? "").trim(), categorias: JSON.stringify(categorias),
        status: b.publicar ? "publicada" : "rascunho", escopo,
        grupoInterclube: escopo === "interclubes" ? inter.grupoInterclube : "",
        regrasVideoUrl: inter.regrasVideoUrl, regrasVideoPath, regrasVideoNome, regrasVideoTipo,
        iatResponsavelNome: inter.iatResponsavelNome, iatResponsavelPortaria: inter.iatResponsavelPortaria,
        valorCentavos: divisao.valorCentavos, vagas: Math.max(0, Math.round(Number(b.vagas ?? 0))),
      }).returning();
      const aviso = row!.status === "publicada" ? await notificarNovaCompeticao(row!) : null;
      return json({ ok: true, competicao: publicCompetition(row!, "", true), aviso });
    }
    const compInter = path.match(/^\/api\/clube\/competicoes\/(\d+)\/interclubes$/);
    if (compInter && req.method === "POST") {
      const id = Number(compInter[1]); const b = await bodyJson(req);
      const comps = await db.select().from(schema.clubCompetitions).where(and(eq(schema.clubCompetitions.id, id), eq(schema.clubCompetitions.subscriberEmail, auth.email))).limit(1);
      const comp = comps[0]; if (!comp) return json({ ok: false, message: "Competição não encontrada neste clube." }, 404);
      let regrasVideoPath = comp.regrasVideoPath, regrasVideoNome = comp.regrasVideoNome, regrasVideoTipo = comp.regrasVideoTipo;
      let novoVideoPath = "";
      if (b.regrasVideoDataBase64) {
        const bytes = Buffer.from(String(b.regrasVideoDataBase64), "base64");
        if (!bytes.length || bytes.length > 100 * 1024 * 1024) return json({ ok: false, message: "Envie o vídeo das regras com até 100 MB ou cole o link." }, 400);
        const video = detectVideo(bytes);
        if (!video) return json({ ok: false, message: "O vídeo das regras precisa ser MP4, MOV ou WebM." }, 400);
        novoVideoPath = saveUpload("competicoes-regras-video", bytes, video.ext);
        regrasVideoPath = novoVideoPath; regrasVideoNome = String(b.regrasVideoNome ?? `regras.${video.ext}`); regrasVideoTipo = video.contentType;
      }
      const inter = {
        grupoInterclube: String(b.grupoInterclube ?? comp.grupoInterclube).trim().toLowerCase(),
        regrasVideoUrl: String(b.regrasVideoUrl ?? comp.regrasVideoUrl).trim(), temRegrasVideoUpload: !!regrasVideoPath,
        iatResponsavelNome: String(b.iatResponsavelNome ?? comp.iatResponsavelNome).trim(),
        iatResponsavelPortaria: String(b.iatResponsavelPortaria ?? comp.iatResponsavelPortaria).trim(),
      };
      const erro = validarInterclubes(inter);
      if (erro) { if (novoVideoPath) { try { unlinkSync(uploadPath(novoVideoPath)); } catch {} } return json({ ok: false, message: erro }, 400); }
      await db.update(schema.clubCompetitions).set({
        escopo: "interclubes", grupoInterclube: inter.grupoInterclube, regrasVideoUrl: inter.regrasVideoUrl,
        regrasVideoPath, regrasVideoNome, regrasVideoTipo,
        iatResponsavelNome: inter.iatResponsavelNome, iatResponsavelPortaria: inter.iatResponsavelPortaria,
        updatedAt: new Date(),
      }).where(eq(schema.clubCompetitions.id, id));
      if (novoVideoPath && comp.regrasVideoPath && comp.regrasVideoPath !== novoVideoPath) { try { unlinkSync(uploadPath(comp.regrasVideoPath)); } catch {} }
      return json({ ok: true });
    }
    const compAction = path.match(/^\/api\/clube\/competicoes\/(\d+)\/(publicar|encerrar|avisar-atletas|avisar-encerrada|inscrever-na-hora)$/);
    if (compAction && req.method === "POST") {
      const id = Number(compAction[1]); const action = compAction[2];
      const comps = await db.select().from(schema.clubCompetitions).where(and(eq(schema.clubCompetitions.id, id), eq(schema.clubCompetitions.subscriberEmail, auth.email))).limit(1);
      const comp = comps[0]; if (!comp) return json({ ok: false, message: "Competição não encontrada neste clube." }, 404);
      if (action !== "inscrever-na-hora") {
        if (action === "publicar" && comp.escopo === "interclubes") {
          const erro = validarInterclubes({ ...comp, temRegrasVideoUpload: !!comp.regrasVideoPath });
          if (erro) return json({ ok: false, message: erro }, 400);
        }
        if (action === "avisar-atletas") {
          if (comp.status !== "publicada") return json({ ok: false, message: "Publique a competição antes de avisar os atletas." }, 409);
          const aviso = await notificarNovaCompeticao(comp, true);
          return json({ ok: true, aviso });
        }
        if (action === "avisar-encerrada") {
          if (comp.status !== "encerrada") return json({ ok: false, message: "Encerre a prova antes de avisar que ela encerrou." }, 409);
          const aviso = await notificarRankingPublicado(comp, true);
          if (!aviso.atletasComResultado) return json({ ok: false, message: "Nenhum inscrito com resultado lançado para avisar. Lance os resultados antes de enviar a notificação de prova encerrada." }, 409);
          return json({ ok: true, aviso });
        }
        await db.update(schema.clubCompetitions).set({ status: action === "publicar" ? "publicada" : "encerrada", updatedAt: new Date() }).where(eq(schema.clubCompetitions.id, id));
        // Push do atleta: publicar avisa competição nova; encerrar
        // publica o ranking (pódio com posição). Chave única no
        // servidor evita duplicar se tocar de novo.
        const aviso = action === "publicar" && comp.status !== "publicada"
          ? await notificarNovaCompeticao({ ...comp, status: "publicada" }) : null;
        if (action === "encerrar") void notificarRankingPublicado({ ...comp, status: "encerrada" });
        return json({ ok: true, aviso });
      }
      const b = await bodyJson(req);
      const athleteId = b.athleteId ? Number(b.athleteId) : null;
      let nome = String(b.nome ?? "").trim(); let whatsapp = String(b.whatsapp ?? "").replace(/\D/g, "");
      if (athleteId) {
        const member = await db.select().from(schema.athleteClubMemberships).where(and(eq(schema.athleteClubMemberships.athleteId, athleteId), eq(schema.athleteClubMemberships.subscriberEmail, auth.email))).limit(1);
        const athletes = await db.select().from(schema.athletes).where(eq(schema.athletes.id, athleteId)).limit(1);
        if (!member[0] || !athletes[0]) return json({ ok: false, message: "Atleta não vinculado a este clube." }, 404);
        nome = athletes[0].nome; whatsapp = athletes[0].whatsapp;
      }
      if (comp.status === "encerrada") return json({ ok: false, message: "Esta competição já foi encerrada." }, 409);
      if (nome.length < 2 || !isCategoria(b.categoria) || !parseCategorias(comp.categorias).includes(b.categoria)) return json({ ok: false, message: "Informe nome e categoria disponível." }, 400);
      const origemArma = b.origemArma === "propria" ? "propria" : "clube";
      const { armaModelo, armaCalibre } = normalizarArmaInscricao(b.armaModelo, b.armaCalibre);
      const erroArma = erroArmaCedidaSemModeloCalibre(origemArma, armaModelo, armaCalibre);
      if (erroArma) return json({ ok: false, message: erroArma }, 400);
      if (origemArma === "propria" && armaModelo.length < 2) return json({ ok: false, message: "Informe o modelo da arma própria." }, 400);
      if (origemArma === "propria" && !armaCalibre) return json({ ok: false, message: "Informe o calibre da arma própria." }, 400);
      const armaEspecificacao = descricaoArmaInscricao({ armaModelo, armaCalibre, origemArma });
      const existentes = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.competitionId, id));
      const ativos = existentes.filter((r) => r.status !== "cancelado");
      if (comp.vagas > 0 && ativos.length >= comp.vagas) return json({ ok: false, message: "As vagas desta competição acabaram." }, 409);
      // Inscrições múltiplas também na hora: cada uma é uma linha
      // separada, com check-in, resultado e taxa próprios.
      const [inscricaoCriada] = await db.insert(schema.clubCompetitionRegistrations).values({ competitionId: id, subscriberEmail: auth.email, athleteId, nome, whatsapp, categoria: b.categoria, origemArma, armaEspecificacao, armaModelo, armaCalibre, status: "checkin", checkinAt: new Date(), pagamentoStatus: "confirmado", valorCentavos: comp.valorCentavos, valorPixCentavos: comp.valorCentavos }).returning();
      await registrarFinanceiroInscricao({ subscriberEmail: auth.email, competitionId: id, registrationId: inscricaoCriada!.id, athleteId, nome, categoria: b.categoria, valorCentavos: comp.valorCentavos });
      return json({ ok: true });
    }
    const regAction = path.match(/^\/api\/clube\/competicoes\/inscricoes\/(\d+)\/(checkin|resultado|cancelar|aprovar-pagamento|negar-pagamento|conceder-credito|registrar-falta)$/);
    if (regAction && req.method === "POST") {
      const id = Number(regAction[1]); const action = regAction[2]; const b = await bodyJson(req);
      const regs = await db.select().from(schema.clubCompetitionRegistrations).where(and(eq(schema.clubCompetitionRegistrations.id, id), eq(schema.clubCompetitionRegistrations.subscriberEmail, auth.email))).limit(1);
      if (!regs[0]) return json({ ok: false, message: "Inscrição não encontrada neste clube." }, 404);
      if (regs[0].status === "cancelado" && action !== "cancelar") return json({ ok: false, message: "Inscrição cancelada não recebe check-in nem resultado. Inscreva o competidor de novo." }, 409);
      const reg0: any = regs[0];
      if (["aprovar-pagamento", "negar-pagamento"].includes(action)) {
        if (reg0.pagamentoStatus !== "aguardando_confirmacao")
          return json({ ok: false, message: "Esta inscrição não está aguardando confirmação de pagamento." }, 409);
        const aprovado = action === "aprovar-pagamento";
        await db.update(schema.clubCompetitionRegistrations).set({
          status: aprovado ? reg0.status : "cancelado",
          pagamentoStatus: aprovado ? "confirmado" : "negado",
          pagamentoDecididoAt: new Date(), updatedAt: new Date(),
        }).where(eq(schema.clubCompetitionRegistrations.id, id));
        if (aprovado) {
          const divisao = divisaoInscricaoCompeticao(reg0.valorCentavos);
          if (divisao) await registrarFinanceiroInscricao({ subscriberEmail: auth.email, competitionId: reg0.competitionId, registrationId: id, athleteId: reg0.athleteId, nome: reg0.nome, categoria: reg0.categoria, valorCentavos: reg0.valorCentavos, parteTiroFacilCentavos: parteTiroFacilComCredito(reg0.valorCentavos, divisao.parteTiroFacilCentavos, reg0.creditoUsadoCentavos) });
        } else if (reg0.athleteId && reg0.creditoUsadoCentavos > 0) {
          await lancarCredito({ athleteId: reg0.athleteId, subscriberEmail: auth.email, registrationId: id, tipo: "estorno", valorCentavos: reg0.creditoUsadoCentavos, descricao: "Crédito devolvido: pagamento não confirmado pelo clube" });
        }
        if (reg0.athleteId) await notificarAtletas(`pagamento-inscricao-${id}-${aprovado ? "aprovado" : "negado"}`, new Map([[reg0.athleteId, {
          title: aprovado ? "✅ Inscrição confirmada" : "Pagamento não confirmado",
          body: aprovado ? "O clube confirmou seu Pix. Sua inscrição está garantida." : "O clube não confirmou o comprovante e a vaga foi liberada. Fale com o clube ou inscreva-se de novo.",
          url: "/atleta?guia=competicoes", tag: `pagamento-inscricao-${id}`,
        }]])).catch(() => {});
        return json({ ok: true, message: aprovado ? "Pagamento confirmado e inscrição garantida." : "Pagamento negado e vaga liberada." });
      }
      if (action === "conceder-credito" || action === "registrar-falta") {
        if (!reg0.athleteId) return json({ ok: false, message: "Crédito só vale para atleta cadastrado no aplicativo." }, 400);
        if (reg0.pagamentoStatus !== "confirmado" || reg0.valorCentavos <= 0)
          return json({ ok: false, message: "Só inscrição paga e confirmada pode virar crédito ou falta." }, 409);
        if (reg0.checkinAt || reg0.pontuacao !== null) return json({ ok: false, message: "Quem fez check-in ou tem resultado não vira crédito." }, 409);
        const comCredito = action === "conceder-credito";
        if (comCredito && !reg0.avisoFaltaAt)
          return json({ ok: false, message: "O atleta não avisou a falta pelo aplicativo. Falta sem aviso perde o valor; use Registrar falta." }, 409);
        await db.update(schema.clubCompetitionRegistrations).set({
          status: "cancelado", pagamentoStatus: comCredito ? "credito" : "falta", pagamentoDecididoAt: new Date(), updatedAt: new Date(),
        }).where(eq(schema.clubCompetitionRegistrations.id, id));
        if (comCredito) {
          await lancarCredito({ athleteId: reg0.athleteId, subscriberEmail: auth.email, registrationId: id, tipo: "credito", valorCentavos: reg0.valorCentavos, descricao: "Crédito por falta avisada antes da prova" });
          await estornarFinanceiroInscricao(id);
        }
        await notificarAtletas(`falta-inscricao-${id}-${comCredito ? "credito" : "perdeu"}`, new Map([[reg0.athleteId, {
          title: comCredito ? "💳 Crédito liberado" : "Falta registrada",
          body: comCredito ? "O clube aprovou sua falta avisada: o valor virou crédito para a próxima competição neste clube." : "Sua falta foi registrada sem crédito, conforme a regra da prova.",
          url: "/atleta?guia=competicoes", tag: `falta-inscricao-${id}`,
        }]])).catch(() => {});
        return json({ ok: true, message: comCredito ? "Crédito liberado para o atleta usar na próxima competição neste clube." : "Falta registrada sem crédito." });
      }
      if ((action === "checkin" || action === "resultado") && reg0.pagamentoStatus !== "confirmado")
        return json({ ok: false, message: "Pagamento ainda não confirmado pelo clube: confira o comprovante e aprove antes do check-in." }, 409);
      // Inscrição antiga com arma cedida sem modelo/calibre: completa
      // no check-in (ou ao lançar resultado) antes de fechar.
      const armaInformada = normalizarArmaInscricao(b.armaModelo, b.armaCalibre);
      const armaModeloFinal = armaInformada.armaModelo || regs[0].armaModelo || "";
      const armaCalibreFinal = armaInformada.armaCalibre || regs[0].armaCalibre || "";
      if (action !== "cancelar") {
        const erroArma = erroArmaCedidaSemModeloCalibre(regs[0].origemArma, armaModeloFinal, armaCalibreFinal);
        if (erroArma) return json({ ok: false, message: `${erroArma} Complete no cartão do inscrito para fazer o check-in.` }, 400);
      }
      const armaPatch = (armaInformada.armaModelo || armaInformada.armaCalibre)
        ? { armaModelo: armaModeloFinal, armaCalibre: armaCalibreFinal, armaEspecificacao: descricaoArmaInscricao({ armaModelo: armaModeloFinal, armaCalibre: armaCalibreFinal, origemArma: regs[0].origemArma }) }
        : {};
      if (action === "checkin") await db.update(schema.clubCompetitionRegistrations).set({ ...armaPatch, status: regs[0].status === "finalizado" ? "finalizado" : "checkin", checkinAt: regs[0].checkinAt ?? new Date(), updatedAt: new Date() }).where(eq(schema.clubCompetitionRegistrations.id, id));
      else if (action === "cancelar") {
        await db.update(schema.clubCompetitionRegistrations).set({ status: "cancelado", updatedAt: new Date() }).where(eq(schema.clubCompetitionRegistrations.id, id));
        await estornarFinanceiroInscricao(id);
        if (reg0.athleteId && reg0.creditoUsadoCentavos > 0 && reg0.pagamentoStatus !== "confirmado")
          await lancarCredito({ athleteId: reg0.athleteId, subscriberEmail: auth.email, registrationId: id, tipo: "estorno", valorCentavos: reg0.creditoUsadoCentavos, descricao: "Crédito devolvido: inscrição cancelada antes da confirmação" });
      }
      else {
        const tempoMs = parseTempoMs(String(b.tempo ?? "")); const pontuacao = parseNumero(b.pontuacao); const penalidade = parseNumero(b.penalidade ?? 0);
        if (tempoMs === null || tempoMs <= 0 || pontuacao === null || pontuacao < 0 || penalidade === null || penalidade < 0) return json({ ok: false, message: "Confira tempo, pontuação e penalidade." }, 400);
        const comps = await db.select().from(schema.clubCompetitions).where(eq(schema.clubCompetitions.id, regs[0].competitionId)).limit(1);
        const comp = comps[0];
        let fotoAlvoPath = regs[0].fotoAlvoPath, fotoAlvoNome = regs[0].fotoAlvoNome, fotoAlvoTipo = regs[0].fotoAlvoTipo;
        let novaFotoPath = "";
        if (b.fotoAlvoDataBase64) {
          const bytes = Buffer.from(String(b.fotoAlvoDataBase64), "base64");
          if (!bytes.length || bytes.length > 12 * 1024 * 1024) return json({ ok: false, message: "Envie a foto do alvo com até 12 MB." }, 400);
          const image = detectImage(bytes);
          if (!image) return json({ ok: false, message: "A foto do alvo precisa ser JPG, PNG ou WebP." }, 400);
          novaFotoPath = saveUpload("competicoes-foto-alvo", bytes, image.ext);
          fotoAlvoPath = novaFotoPath; fotoAlvoNome = String(b.fotoAlvoNome ?? `alvo.${image.ext}`); fotoAlvoTipo = image.contentType;
        }
        const interclubes = comp?.escopo === "interclubes";
        if (interclubes) {
          const erroComp = validarInterclubes({ ...comp, temRegrasVideoUpload: !!comp.regrasVideoPath });
          const erroFoto = resultadoInterclubeFinalizavel({ temFotoAlvo: !!fotoAlvoPath });
          if (erroComp || erroFoto) {
            if (novaFotoPath) { try { unlinkSync(uploadPath(novaFotoPath)); } catch {} }
            return json({ ok: false, message: erroComp || erroFoto }, 400);
          }
        }
        await db.update(schema.clubCompetitionRegistrations).set({
          ...armaPatch,
          status: interclubes ? "finalizado" : "checkin", checkinAt: regs[0].checkinAt ?? new Date(),
          tempoMs, pontuacao, penalidade, resultadoAt: new Date(), fotoAlvoPath, fotoAlvoNome, fotoAlvoTipo,
          resultadoFinalizadoAt: interclubes ? new Date() : regs[0].resultadoFinalizadoAt, updatedAt: new Date(),
        }).where(eq(schema.clubCompetitionRegistrations.id, id));
        if (novaFotoPath && regs[0].fotoAlvoPath && regs[0].fotoAlvoPath !== novaFotoPath) { try { unlinkSync(uploadPath(regs[0].fotoAlvoPath)); } catch {} }
      }
      return json({ ok: true });
    }
    const interclube = path.match(/^\/api\/clube\/competicoes\/interclubes\/(.+)\/ranking$/);
    if (interclube && req.method === "GET") {
      const grupo = decodeURIComponent(interclube[1]).toLowerCase();
      const own = await db.select().from(schema.clubCompetitions).where(and(eq(schema.clubCompetitions.subscriberEmail, auth.email), eq(schema.clubCompetitions.grupoInterclube, grupo))).limit(1);
      if (!own[0]) return json({ ok: false, message: "Este clube não participa deste grupo entre clubes." }, 403);
      const comps = await db.select().from(schema.clubCompetitions).where(and(eq(schema.clubCompetitions.grupoInterclube, grupo), inArray(schema.clubCompetitions.status, ["publicada", "encerrada"])));
      const regs = comps.length ? await db.select().from(schema.clubCompetitionRegistrations).where(inArray(schema.clubCompetitionRegistrations.competitionId, comps.map((c) => c.id))) : [];
      return json({ ok: true, grupo, ranking: ordenarResultados(regs.filter((r) => r.status !== "cancelado").map(publicRegistration), true) });
    }
    return json({ ok: false, message: "Rota de competições não encontrada." }, 404);
  }

  if (path === "/api/clube/prova-cha-fraldas" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json({ ok: true, lancamentos: await listarChaFraldas(getDb(), auth.email) });
  }
  if (path === "/api/clube/prova-cha-fraldas" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    try {
      const lancamento = await criarChaFraldas(getDb(), auth.email, {
        nome: String(b.nome ?? ""), categoria: String(b.categoria ?? ""), tempo: String(b.tempo ?? ""), pontuacao: String(b.pontuacao ?? ""), penalidade: String(b.penalidade ?? "0"),
      });
      return json({ ok: true, lancamento });
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível adicionar ao ranking." }, 400);
    }
  }
  if (path === "/api/clube/prova-cha-fraldas/limpar" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    return json({ ok: true, removidos: await limparChaFraldas(getDb(), auth.email) });
  }
  if (path.startsWith("/api/clube/prova-cha-fraldas/") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/clube/prova-cha-fraldas/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
    const b = await bodyJson(req);
    try {
      const lancamento = await editarChaFraldas(getDb(), auth.email, id, {
        nome: String(b.nome ?? ""), categoria: String(b.categoria ?? ""), tempo: String(b.tempo ?? ""), pontuacao: String(b.pontuacao ?? ""), penalidade: String(b.penalidade ?? "0"),
      });
      if (!lancamento) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
      return json({ ok: true, lancamento });
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível salvar a edição." }, 400);
    }
  }
  if (path.startsWith("/api/clube/prova-cha-fraldas/") && req.method === "DELETE") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/clube/prova-cha-fraldas/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
    const ok = await excluirChaFraldas(getDb(), auth.email, id);
    if (!ok) return json({ ok: false, message: "Lançamento não encontrado." }, 404);
    return json({ ok: true });
  }

  // --- Campanha mensal de competição (guia Clube de Tiro > Competições)
  // O instrutor cria a campanha (nome, mês, 4 provas — uma por semana),
  // compartilha o link público no WhatsApp e aprova ou rejeita cada
  // envio no painel. Só a pontuação aprovada entra no ranking.
  if (path === "/api/clube/campanhas" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const input: NovaCampanhaInput = {
      nome: String(b.nome ?? ""),
      mes: String(b.mes ?? ""),
      clube: String(b.clube ?? ""),
      semanas: Array.isArray(b.semanas)
        ? b.semanas.map((s: Record<string, unknown>, i: number) => ({
            numero: i + 1,
            nome: String(s?.nome ?? ""),
            modalidade: String(s?.modalidade ?? ""),
            data: String(s?.data ?? ""),
            encerramento: String(s?.encerramento ?? ""),
          }))
        : [],
    };
    const erro = validarNovaCampanha(input);
    if (erro) return json({ ok: false, message: erro }, 400);
    const db = getDb();
    try {
      const { id, token } = await criarCampanha(db, auth.email, input);
      return json({ ok: true, id, token });
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível criar a campanha." }, 400);
    }
  }

  if (path === "/api/clube/campanhas" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const campanhas = await listarCampanhas(db, auth.email);
    return json({ ok: true, campanhas });
  }

  if (path.startsWith("/api/clube/campanhas/") && path.endsWith("/decidir") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const resto = path.slice("/api/clube/campanhas/".length, -"/decidir".length);
    const [campanhaIdStr, , inscricaoIdStr] = resto.split("/");
    const campanhaId = Number(campanhaIdStr);
    const inscricaoId = Number(inscricaoIdStr);
    if (!Number.isInteger(campanhaId) || campanhaId <= 0 || !Number.isInteger(inscricaoId) || inscricaoId <= 0) {
      return json({ ok: false, message: "Inscrição não encontrada." }, 404);
    }
    const b = await bodyJson(req);
    const status = String(b.status ?? "");
    if (status !== "aprovada" && status !== "rejeitada" && status !== "pendente") {
      return json({ ok: false, message: "Decisão inválida." }, 400);
    }
    const db = getDb();
    try {
      const ok = await decidirInscricao(db, auth.email, campanhaId, inscricaoId, status);
      if (!ok) return json({ ok: false, message: "Inscrição não encontrada." }, 404);
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível decidir." }, 400);
    }
    return json({ ok: true });
  }

  // --- Tabela de calibres da campanha (ajustes do instrutor) --------
  // Antes do detalhe "/api/clube/campanhas/:id", senão "calibres"
  // seria lido como id da campanha.
  if (path === "/api/clube/campanhas/calibres" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const db = getDb();
    const calibres = await listarAjustesCalibres(db, auth.email);
    return json({ ok: true, calibres });
  }

  if (path === "/api/clube/campanhas/calibres" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const input = {
      calibre: String(b.calibre ?? ""),
      contexto: String(b.contexto ?? ""),
      classe: String(b.classe ?? ""),
    };
    const erro = validarAjusteCalibre(input);
    if (erro) return json({ ok: false, message: erro }, 400);
    const db = getDb();
    try {
      const salvo = await salvarAjusteCalibre(db, auth.email, {
        calibre: input.calibre,
        contexto: input.contexto as "curta" | "longa_repeticao" | "espingarda",
        classe: input.classe as "permitido" | "restrito",
      });
      return json({ ok: true, calibre: salvo });
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível salvar o ajuste." }, 400);
    }
  }

  if (path.startsWith("/api/clube/campanhas/calibres/") && req.method === "DELETE") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/clube/campanhas/calibres/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Ajuste não encontrado." }, 404);
    const db = getDb();
    const ok = await removerAjusteCalibre(db, auth.email, id);
    if (!ok) return json({ ok: false, message: "Ajuste não encontrado." }, 404);
    return json({ ok: true });
  }

  if (path.startsWith("/api/clube/campanhas/") && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/clube/campanhas/".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Campanha não encontrada." }, 404);
    const db = getDb();
    const detalhe = await detalheCampanha(db, auth.email, id);
    if (!detalhe) return json({ ok: false, message: "Campanha não encontrada." }, 404);
    return json({ ok: true, ...detalhe });
  }

  // PDF do termo gov.br com assinatura digital ICP-Brasil do clube de
  // tiro (certificado A1) — mesmo fluxo do Termo de Curso: o PDF é
  // gerado e assinado NO NAVEGADOR do despachante (o .pfx e a senha
  // nunca chegam aqui — só o PDF já assinado sobe, em multipart, com
  // o nome do titular lido do certificado). Aceita só termo
  // preenchido do próprio assinante e só arquivo PDF (até 10 MB).
  // Assinar de novo substitui o PDF anterior.
  if (path.startsWith("/api/dispatcher/terms/") && path.endsWith("/pdf-assinado-icp") && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const id = Number(path.slice("/api/dispatcher/terms/".length, -"/pdf-assinado-icp".length));
    if (!Number.isInteger(id) || id <= 0) return json({ ok: false, message: "Termo não encontrado." }, 404);
    const db = getDb();
    const rows = await db.select().from(schema.govTerms)
      .where(and(eq(schema.govTerms.id, id), eq(schema.govTerms.subscriberEmail, auth.email))).limit(1);
    const row = rows[0];
    if (!row) return json({ ok: false, message: "Termo não encontrado." }, 404);
    if (row.status !== "preenchido") {
      return json({ ok: false, message: "Só dá para assinar digitalmente um termo já preenchido pelo cliente." }, 400);
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return json({ ok: false, message: "Envie o PDF já assinado." }, 400);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O PDF assinado pode ter no máximo 10 MB." }, 400);
    }
    if (!isPdf(bytes)) return json({ ok: false, message: "O arquivo precisa ser um PDF." }, 400);
    const textoPdf = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 2 * 1024 * 1024)));
    if (!textoPdf.includes("/Type /Sig") || !textoPdf.includes("/ByteRange")) {
      return json({ ok: false, message: "Este PDF não tem assinatura digital embutida. Assine o PDF com o certificado antes de anexar." }, 400);
    }
    const signerName = String(form.get("signerName") ?? "").slice(0, 200);
    const rel = saveUpload("termos", bytes, "pdf");
    await db.update(schema.govTerms).set({
      pdfAssinadoIcpPath: rel, pdfAssinadoIcpNome: signerName, pdfAssinadoIcpEm: new Date(),
    }).where(eq(schema.govTerms.id, id));
    return json({ ok: true, pdfAssinadoIcpUrl: uploadUrl(rel), pdfAssinadoIcpNome: signerName });
  }

  // --- Gerenciador Tiro Fácil WhatsApp (guia "Clube de Tiro") ---------
  // Atendimento por setor no WhatsApp do clube (Cloud API da Meta).
  // Sem número conectado, tudo fica em modo configuração, sem erro:
  // a tela mostra "conecte o número para começar". O token nunca
  // volta ao cliente — só "conectado / não conectado".
  if (path === "/api/whatsapp/config" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    await ensureDefaultSectors(auth.email);
    return json({ ok: true, ...publicConfig(await getWhatsAppConfig(auth.email)) });
  }

  if (path === "/api/whatsapp/config" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const v = validateConfigInput(b);
    if (!v.ok) return json({ ok: false, message: v.message }, 400);
    const cfg = await saveWhatsAppConfig(auth.email, v.input);
    return json({ ok: true, message: "Número conectado. Agora configure o webhook na Meta apontando para /webhooks/whatsapp.", ...cfg });
  }

  // --- Embedded Signup da Meta (conexão em 1 clique) -------------------
  // GET /api/whatsapp/signup/config: o cliente busca appId + configId
  // para abrir o popup da Meta. Sem as variáveis no servidor, devolve
  // configured:false e o botão avisa que ainda está sendo configurado.
  if (path === "/api/whatsapp/signup/config" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const cfg = metaSignupConfig();
    if (!cfg.configured)
      return json({ ok: false, configured: false, message: "A conexão com a Meta ainda não foi configurada no servidor. Fale com o suporte: suporte@tirofacil.com.br." });
    return json({ ok: true, ...cfg });
  }

  // POST /api/whatsapp/signup/exchange: o cliente manda o código do
  // popup (válido por ~30 segundos) + waba_id e phone_number_id. O
  // servidor troca o código pelo token, assina o app, registra o
  // número e cadastra o webhook — tudo cifrado, sem o cliente digitar
  // nada. O token nunca volta na resposta.
  if (path === "/api/whatsapp/signup/exchange" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    try {
      const result = await completeEmbeddedSignup(auth.email, {
        code: String(b.code ?? ""),
        wabaId: String(b.wabaId ?? ""),
        phoneNumberId: String(b.phoneNumberId ?? ""),
      });
      if (!result.ok) return json({ ok: false, message: result.message }, 400);
      return json({
        ok: true,
        message: result.message,
        webhookUrl: whatsappWebhookUrl(),
        webhookOk: result.webhookOk,
        subscribedOk: result.subscribedOk,
        tokenExpiresAt: result.tokenExpiresAt,
        verifyToken: result.verifyToken,
        ...result.config,
      });
    } catch (e) {
      console.error("[whatsapp] erro no Embedded Signup:", e);
      return json({ ok: false, message: "Não foi possível concluir a conexão com a Meta agora. Toque em “Conectar com a Meta” de novo." }, 500);
    }
  }

  if (path === "/api/whatsapp/disconnect" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    await disconnectWhatsApp(auth.email);
    return json({ ok: true, message: "Número desconectado. Setores e conversas ficam guardados." });
  }

  if (path === "/api/whatsapp/sectors" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const sectors = await ensureDefaultSectors(auth.email);
    return json({ ok: true, sectors: sectors.map((s) => ({ id: s.id, nome: s.nome, ordem: s.ordem, atendente: s.atendente })) });
  }

  if (path === "/api/whatsapp/sectors" && req.method === "POST") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const b = await bodyJson(req);
    const items = Array.isArray(b.sectors) ? b.sectors : [];
    try {
      const sectors = await saveSectors(auth.email, items);
      return json({ ok: true, message: "Setores salvos.", sectors: sectors.map((s) => ({ id: s.id, nome: s.nome, ordem: s.ordem, atendente: s.atendente })) });
    } catch (e) {
      return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível salvar os setores." }, 400);
    }
  }

  if (path === "/api/whatsapp/conversations" && req.method === "GET") {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const sectorParam = url.searchParams.get("sector") ?? "todos";
    const sectorFilter =
      sectorParam === "sem-setor"
        ? "sem-setor" as const
        : sectorParam === "todos"
          ? "todos" as const
          : Number(sectorParam);
    if (typeof sectorFilter === "number" && (!Number.isFinite(sectorFilter) || sectorFilter <= 0))
      return json({ ok: false, message: "Setor inválido." }, 400);
    const list = await listConversations(auth.email, sectorFilter);
    return json({ ok: true, conversations: list });
  }

  const waConvMatch = /^\/api\/whatsapp\/conversations\/(\d+)(?:\/(reply|template|transfer|menu))?$/.exec(path);
  if (waConvMatch) {
    const auth = await requireAuth(req);
    if (auth instanceof Response) return auth;
    const convId = Number(waConvMatch[1]);
    const action = waConvMatch[2] ?? "";
    if (req.method === "GET" && action === "") {
      const detail = await getConversationDetail(auth.email, convId);
      if (!detail) return json({ ok: false, message: "Conversa não encontrada." }, 404);
      return json({ ok: true, ...detail, windowRemainingText: formatRemainingMs(detail.windowRemainingMs) });
    }
    if (req.method === "POST" && action === "reply") {
      const b = await bodyJson(req);
      const r = await sendTextReply(auth.email, convId, String(b.text ?? ""));
      return json(r, r.ok ? 200 : 400);
    }
    if (req.method === "POST" && action === "template") {
      const b = await bodyJson(req);
      const r = await sendTemplateReply(auth.email, convId, String(b.template ?? ""), String(b.language ?? "pt_BR"));
      return json(r, r.ok ? 200 : 400);
    }
    if (req.method === "POST" && action === "transfer") {
      const b = await bodyJson(req);
      const toRaw = b.sectorId;
      const toSectorId = toRaw === null || toRaw === "sem-setor" ? null : Number(toRaw);
      if (toSectorId !== null && (!Number.isFinite(toSectorId) || toSectorId <= 0))
        return json({ ok: false, message: "Setor de destino inválido." }, 400);
      const r = await transferConversation(auth.email, convId, toSectorId, auth.email);
      return json(r, r.ok ? 200 : 400);
    }
    if (req.method === "POST" && action === "menu") {
      const config = await getWhatsAppConfig(auth.email);
      if (!config) return json({ ok: false, message: "Número não conectado." }, 400);
      const detail = await getConversationDetail(auth.email, convId);
      if (!detail) return json({ ok: false, message: "Conversa não encontrada." }, 404);
      const db = getDb();
      const rows = await db.select().from(schema.whatsappConversations).where(eq(schema.whatsappConversations.id, convId)).limit(1);
      if (!rows[0]) return json({ ok: false, message: "Conversa não encontrada." }, 404);
      const sent = await sendMenu(config, rows[0]);
      return json(sent.ok ? { ok: true, message: "Menu reenviado." } : { ok: false, message: `A Meta recusou o envio: ${sent.error}` }, sent.ok ? 200 : 400);
    }
  }

  return null;

  return null; // nao e rota de API conhecida
}

const TERM_TTL_MS = 72 * 60 * 60 * 1000; // 72 horas

function termPublicStatus(row: { status: string; expiresAt: Date | null }): string {
  if (row.status === "preenchido") return "preenchido";
  if (row.status === "encerrado") return "expirado";
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return "expirado";
  return "pendente";
}

// --- Pagina publica do termo (link unico do cliente, sem login) ----------
// Montada em server/src/index.ts, antes das rotas autenticadas.
export async function handlePublicTerm(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const m = path.match(/^\/api\/public\/term\/([^/]+)(\/submit)?$/);
  if (!m) return null;
  const token = decodeURIComponent(m[1]);
  const db = getDb();
  const rows = await db.select().from(schema.courseTerms).where(eq(schema.courseTerms.token, token)).limit(1);
  const row = rows[0];

  if (req.method === "GET" && !m[2]) {
    if (!row) return json({ status: "invalido", whatsapp: "", clube: "" });
    // Logo/CNPJ/CR do clube para o cliente ver no formulario (nome,
    // CNPJ e CR sao os gravados no termo; a logo e a atual do clube).
    const settings = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, row.subscriberEmail)).limit(1);
    const s = settings[0];
    return json({
      status: termPublicStatus(row), whatsapp: row.whatsapp, clube: row.clube,
      clubeCnpj: row.clubeCnpj || s?.clubeCnpj || "",
      clubeCr: row.clubeCr || s?.clubeCr || "",
      clubeLogoUrl: s?.clubeLogoPath ? uploadUrl(s.clubeLogoPath) : null,
    });
  }

  if (req.method === "POST" && m[2] === "/submit") {
    if (!row) {
      return json({ ok: false, message: "Este link de termo não é válido. Peça um link novo ao clube." }, 400);
    }
    if (row.status === "preenchido") {
      return json({ ok: false, message: "Este termo já foi preenchido e enviado. O link era de uso único e já expirou." }, 400);
    }
    if (row.status === "encerrado" || (row.expiresAt && row.expiresAt.getTime() < Date.now())) {
      return json({ ok: false, message: "Este link de termo expirou. Peça um link novo ao clube." }, 400);
    }
    let nome = "";
    let cpf = "";
    let aceite = false;
    let file: File | null = null;
    let fileVerso: File | null = null;
    let assinatura: File | null = null;
    try {
      const form = await req.formData();
      nome = String(form.get("nome") ?? "").trim();
      cpf = String(form.get("cpf") ?? "").trim();
      const aceiteRaw = String(form.get("aceite") ?? "");
      aceite = aceiteRaw === "true" || aceiteRaw === "1" || aceiteRaw === "on";
      const f = form.get("documento");
      if (f instanceof File) file = f;
      const fv = form.get("documentoVerso");
      if (fv instanceof File) fileVerso = fv;
      const a = form.get("assinatura");
      if (a instanceof File) assinatura = a;
    } catch {
      return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
    }
    if (nome.length < 3 || nome.length > 120) {
      return json({ ok: false, message: "Informe o seu nome completo." }, 400);
    }
    if (cpf.replace(/\D/g, "").length < 11) {
      return json({ ok: false, message: "Informe o seu CPF completo." }, 400);
    }
    if (!aceite) {
      return json({ ok: false, message: "Marque o aceite do termo para enviar." }, 400);
    }
    if (!file) {
      return json({ ok: false, message: "Anexe a FRENTE do seu documento (foto ou PDF) para enviar." }, 400);
    }
    if (!fileVerso) {
      return json({ ok: false, message: "Anexe também o VERSO do seu documento (foto ou PDF) para enviar." }, 400);
    }
    if (!assinatura) {
      return json({ ok: false, message: "Assine com o dedo na caixa de assinatura para enviar o termo." }, 400);
    }
    const assinaturaBytes = new Uint8Array(await assinatura.arrayBuffer());
    if (assinaturaBytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A assinatura ficou grande demais. Toque em Limpar e assine de novo." }, 400);
    }
    const assinaturaImage = detectImage(assinaturaBytes);
    if (!assinaturaImage) {
      return json({ ok: false, message: "A assinatura não foi reconhecida. Toque em Limpar e assine de novo com o dedo." }, 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O documento pode ter no máximo 10 MB." }, 400);
    }
    const image = detectImage(bytes);
    const pdf = isPdf(bytes);
    if (!image && !pdf) {
      return json({ ok: false, message: "O documento anexado precisa ser uma foto (JPG, PNG ou WebP) ou um PDF do documento." }, 400);
    }
    const ext = image ? image.ext : "pdf";
    const contentType = image ? image.contentType : "application/pdf";
    const bytesVerso = new Uint8Array(await fileVerso.arrayBuffer());
    if (bytesVerso.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O verso do documento pode ter no máximo 10 MB." }, 400);
    }
    const imageVerso = detectImage(bytesVerso);
    const pdfVerso = isPdf(bytesVerso);
    if (!imageVerso && !pdfVerso) {
      return json({ ok: false, message: "O verso anexado precisa ser uma foto (JPG, PNG ou WebP) ou um PDF do documento." }, 400);
    }
    const docPath = saveUpload("termos", bytes, ext);
    const docVersoPath = saveUpload("termos", bytesVerso, imageVerso ? imageVerso.ext : "pdf");
    const assinaturaPath = saveUpload("termos", assinaturaBytes, assinaturaImage.ext);
    // Clube fixado pelo assinante: o que foi gravado no termo na
    // criacao (ou a configuracao atual, para termos antigos sem a
    // coluna preenchida). O cliente nunca informa o clube.
    let clubeFixo = row.clube;
    let clubeCnpj = row.clubeCnpj;
    let clubeCr = row.clubeCr;
    if (!clubeFixo || !clubeCnpj || !clubeCr) {
      const settings = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, row.subscriberEmail)).limit(1);
      if (!clubeFixo) clubeFixo = settings[0]?.clubeNome ?? "";
      if (!clubeCnpj) clubeCnpj = settings[0]?.clubeCnpj ?? "";
      if (!clubeCr) clubeCr = settings[0]?.clubeCr ?? "";
    }
    const dados = { nome, cpf, clube: clubeFixo, aceite: true, assinatura: true };
    await db.update(schema.courseTerms).set({
      status: "preenchido", clube: clubeFixo, clubeCnpj, clubeCr, dados: JSON.stringify(dados),
      nome, cpf, documentoPath: docPath,
      documentoNome: file.name.slice(0, 200), documentoTipo: contentType,
      documentoVersoPath: docVersoPath,
      documentoVersoNome: fileVerso.name.slice(0, 200),
      documentoVersoTipo: imageVerso ? imageVerso.contentType : "application/pdf",
      assinaturaPath,
      submittedAt: new Date(),
    }).where(eq(schema.courseTerms.id, row.id));
    return json({
      ok: true,
      message: "Termo enviado! O clube já recebeu o seu termo preenchido e assinado. É só comparecer ao curso — o termo já vai com a sua assinatura, o clube só imprime.",
    });
  }

  return null;
}

// --- Pagina publica do termo de autorizacao gov.br (link unico do
// cliente, sem login) — mesmo fluxo do termo do curso: o cliente abre
// o link no celular, confere o nome do(a) despachante (já fixado),
// preenche nome e CPF, assina com o dedo e envia. Sem anexo de
// documento: o termo gov.br só precisa de nome, CPF e assinatura.
// Montada em server/src/index.ts, antes das rotas autenticadas.
export async function handlePublicGovTerm(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const m = path.match(/^\/api\/public\/gov-term\/([^/]+)(\/submit|\/submit-govbr)?$/);
  if (!m) return null;
  const token = decodeURIComponent(m[1]);
  const db = getDb();
  const rows = await db.select().from(schema.govTerms).where(eq(schema.govTerms.token, token)).limit(1);
  const row = rows[0];

  if (req.method === "GET" && !m[2]) {
    if (!row) return json({ status: "invalido", whatsapp: "", despachante: "" });
    // Nome do(a) despachante: o gravado no termo, com fallback para
    // a configuração atual (termos antigos sem a coluna preenchida).
    let despachante = row.despachante;
    const settings = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, row.subscriberEmail)).limit(1);
    if (!despachante) {
      despachante = settings[0]?.despachanteNome ?? "";
    }
    const s = settings[0];
    return json({
      status: termPublicStatus(row), whatsapp: row.whatsapp, despachante,
      // Logo e identificação de quem assina (CPF/CNPJ + CR do clube),
      // para o cliente ver no formulário — nos moldes do Termo de Curso.
      logoUrl: s?.logoPath ? uploadUrl(s.logoPath) : null,
      identTipo: s?.identTipo === "cnpj" ? "cnpj" : "cpf",
      identNumero: s?.identNumero ?? "",
      clubeCr: s?.clubeCr ?? "",
    });
  }

  if (req.method === "POST" && m[2] === "/submit") {
    if (!row) {
      return json({ ok: false, message: "Este link de termo não é válido. Peça um link novo ao despachante." }, 400);
    }
    if (row.status === "preenchido") {
      return json({ ok: false, message: "Este termo já foi preenchido e enviado. O link era de uso único e já expirou." }, 400);
    }
    if (row.status === "encerrado" || (row.expiresAt && row.expiresAt.getTime() < Date.now())) {
      return json({ ok: false, message: "Este link de termo expirou. Peça um link novo ao despachante." }, 400);
    }
    let nome = "";
    let cpf = "";
    let aceite = false;
    let assinatura: File | null = null;
    let documento: File | null = null;
    try {
      const form = await req.formData();
      nome = String(form.get("nome") ?? "").trim();
      cpf = String(form.get("cpf") ?? "").trim();
      const aceiteRaw = String(form.get("aceite") ?? "");
      aceite = aceiteRaw === "true" || aceiteRaw === "1" || aceiteRaw === "on";
      const a = form.get("assinatura");
      if (a instanceof File) assinatura = a;
      const d = form.get("documento");
      if (d instanceof File) documento = d;
    } catch {
      return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
    }
    if (nome.length < 3 || nome.length > 120) {
      return json({ ok: false, message: "Informe o seu nome completo." }, 400);
    }
    if (cpf.replace(/\D/g, "").length < 11) {
      return json({ ok: false, message: "Informe o seu CPF completo." }, 400);
    }
    if (!aceite) {
      return json({ ok: false, message: "Marque o aceite do termo para enviar." }, 400);
    }
    if (!assinatura) {
      return json({ ok: false, message: "Assine com o dedo na caixa de assinatura para enviar o termo." }, 400);
    }
    // Documento com foto (CNH ou identidade) — obrigatório, igual ao
    // Termo de Curso: foto (JPG, PNG ou WebP) ou PDF, até 10 MB.
    if (!documento) {
      return json({ ok: false, message: "Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar." }, 400);
    }
    const docBytes = new Uint8Array(await documento.arrayBuffer());
    if (docBytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O documento pode ter no máximo 10 MB." }, 400);
    }
    const docImage = detectImage(docBytes);
    const docPdf = isPdf(docBytes);
    if (!docImage && !docPdf) {
      return json({ ok: false, message: "O documento anexado precisa ser uma foto (JPG, PNG ou WebP) ou um PDF do documento." }, 400);
    }
    const docPath = saveUpload("termos", docBytes, docImage ? docImage.ext : "pdf");
    const assinaturaBytes = new Uint8Array(await assinatura.arrayBuffer());
    if (assinaturaBytes.length > 2 * 1024 * 1024) {
      return json({ ok: false, message: "A assinatura ficou grande demais. Toque em Limpar e assine de novo." }, 400);
    }
    const assinaturaImage = detectImage(assinaturaBytes);
    if (!assinaturaImage) {
      return json({ ok: false, message: "A assinatura não foi reconhecida. Toque em Limpar e assine de novo com o dedo." }, 400);
    }
    const assinaturaPath = saveUpload("termos", assinaturaBytes, assinaturaImage.ext);
    // Despachante fixado: o gravado no termo na criação (ou a
    // configuração atual, para termos antigos sem a coluna). O
    // cliente nunca informa o despachante.
    let despachanteFixo = row.despachante;
    if (!despachanteFixo) {
      const settings = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, row.subscriberEmail)).limit(1);
      despachanteFixo = settings[0]?.despachanteNome ?? "";
    }
    const dados = { nome, cpf, despachante: despachanteFixo, aceite: true, assinatura: true };
    await db.update(schema.govTerms).set({
      status: "preenchido", despachante: despachanteFixo, dados: JSON.stringify(dados),
      nome, cpf, assinaturaPath, assinaturaTipo: "dedo",
      documentoPath: docPath, documentoNome: documento.name.slice(0, 200),
      documentoTipo: docImage ? docImage.contentType : "application/pdf",
      submittedAt: new Date(),
    }).where(eq(schema.govTerms.id, row.id));
    return json({
      ok: true,
      message: "Termo enviado! O despachante já recebeu o seu termo preenchido e assinado. O termo já vai com a sua assinatura — o despachante só imprime e arquiva.",
    });
  }

  // --- Envio do PDF assinado no Assinador oficial do gov.br -----------
  // Integração direta com a API de assinatura do gov.br NÃO é possível
  // para empresa privada: a API só atende órgãos da administração
  // pública (federal, estadual, municipal), com Login Único e
  // credenciais liberadas pela SGD (roteiro em
  // manual-integracao-assinatura-eletronica.servicos.gov.br). Por isso
  // o cliente assina no portal oficial (assinador.iti.br, conta gov.br
  // Prata ou Ouro) e devolve aqui o PDF já assinado. O PDF é aceito
  // só se trouxer assinatura digital embutida (/Type /Sig com
  // /ByteRange, mesma checagem do PDF assinado ICP do termo do clube);
  // a validade da cadeia é conferida no validador do ITI
  // (validar.iti.gov.br), não aqui. Uso único, igual ao envio com o
  // dedo: depois de preenchido o link expira.
  if (req.method === "POST" && m[2] === "/submit-govbr") {
    if (!row) {
      return json({ ok: false, message: "Este link de termo não é válido. Peça um link novo ao despachante." }, 400);
    }
    if (row.status === "preenchido") {
      return json({ ok: false, message: "Este termo já foi preenchido e enviado. O link era de uso único e já expirou." }, 400);
    }
    if (row.status === "encerrado" || (row.expiresAt && row.expiresAt.getTime() < Date.now())) {
      return json({ ok: false, message: "Este link de termo expirou. Peça um link novo ao despachante." }, 400);
    }
    let nome = "";
    let cpf = "";
    let aceite = false;
    let arquivo: File | null = null;
    let documento: File | null = null;
    try {
      const form = await req.formData();
      nome = String(form.get("nome") ?? "").trim();
      cpf = String(form.get("cpf") ?? "").trim();
      const aceiteRaw = String(form.get("aceite") ?? "");
      aceite = aceiteRaw === "true" || aceiteRaw === "1" || aceiteRaw === "on";
      const a = form.get("arquivo");
      if (a instanceof File) arquivo = a;
      const d = form.get("documento");
      if (d instanceof File) documento = d;
    } catch {
      return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
    }
    if (nome.length < 3 || nome.length > 120) {
      return json({ ok: false, message: "Informe o seu nome completo." }, 400);
    }
    if (cpf.replace(/\D/g, "").length < 11) {
      return json({ ok: false, message: "Informe o seu CPF completo." }, 400);
    }
    if (!aceite) {
      return json({ ok: false, message: "Marque o aceite do termo para enviar." }, 400);
    }
    if (!arquivo) {
      return json({ ok: false, message: "Anexe o PDF que você baixou já assinado no Assinador gov.br." }, 400);
    }
    // Documento com foto (CNH ou identidade) — obrigatório também
    // quando o cliente assina pelo gov.br, igual ao Termo de Curso.
    if (!documento) {
      return json({ ok: false, message: "Anexe uma foto do seu documento com foto (CNH ou identidade) para enviar." }, 400);
    }
    const docBytes = new Uint8Array(await documento.arrayBuffer());
    if (docBytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O documento pode ter no máximo 10 MB." }, 400);
    }
    const docImage = detectImage(docBytes);
    const docPdf = isPdf(docBytes);
    if (!docImage && !docPdf) {
      return json({ ok: false, message: "O documento anexado precisa ser uma foto (JPG, PNG ou WebP) ou um PDF do documento." }, 400);
    }
    const docPath = saveUpload("termos", docBytes, docImage ? docImage.ext : "pdf");
    const pdfBytes = new Uint8Array(await arquivo.arrayBuffer());
    if (pdfBytes.length === 0 || pdfBytes.length > 10 * 1024 * 1024) {
      return json({ ok: false, message: "O PDF assinado pode ter no máximo 10 MB." }, 400);
    }
    if (!isPdf(pdfBytes)) {
      return json({ ok: false, message: "O arquivo precisa ser um PDF." }, 400);
    }
    const textoPdf = new TextDecoder("latin1").decode(pdfBytes);
    if (!textoPdf.includes("/Type /Sig") || !textoPdf.includes("/ByteRange")) {
      return json({ ok: false, message: "Este PDF não tem assinatura digital embutida. Assine o PDF no Assinador gov.br (assinador.iti.br) e envie o arquivo que você baixou de lá — não use Imprimir/Salvar em PDF, que tira a assinatura." }, 400);
    }
    const pdfPath = saveUpload("termos", pdfBytes, "pdf");
    let despachanteFixo = row.despachante;
    if (!despachanteFixo) {
      const settings = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, row.subscriberEmail)).limit(1);
      despachanteFixo = settings[0]?.despachanteNome ?? "";
    }
    const dados = { nome, cpf, despachante: despachanteFixo, aceite: true, assinatura: "govbr" };
    await db.update(schema.govTerms).set({
      status: "preenchido", despachante: despachanteFixo, dados: JSON.stringify(dados),
      nome, cpf, assinaturaTipo: "govbr", pdfAssinadoGovPath: pdfPath, pdfAssinadoGovEm: new Date(),
      documentoPath: docPath, documentoNome: documento.name.slice(0, 200),
      documentoTipo: docImage ? docImage.contentType : "application/pdf",
      submittedAt: new Date(),
    }).where(eq(schema.govTerms.id, row.id));
    return json({
      ok: true,
      message: "Termo enviado! O despachante já recebeu o seu termo assinado pelo gov.br. O termo já vai com a sua assinatura digital — o despachante só imprime e arquiva.",
    });
  }

  return null;
}

// --- Validação dos campos da Declaração de residência (usada nos
// dois envios públicos: com o dedo e pelo gov.br). Devolve a
// mensagem de erro em português, ou "" quando está tudo certo.
function validarDeclaracaoResidencia(c: {
  declaranteNome: string; declaranteCpf: string; declaranteRg: string;
  declaranteCondicao: string; declaradoNome: string; declaradoCpf: string;
  declaradoRg: string; logradouro: string; numero: string; bairro: string;
  cidade: string; uf: string; cep: string; vinculo: string; resideDesde: string;
  aceite: boolean;
}): string {
  if (c.declaranteNome.length < 3 || c.declaranteNome.length > 120) return "Informe o nome completo de quem está declarando.";
  if (c.declaranteCpf.replace(/\D/g, "").length < 11) return "Informe o CPF completo de quem está declarando.";
  if (c.declaranteRg.length < 4) return "Informe o RG de quem está declarando.";
  // Quem declara é SEMPRE o proprietário do imóvel (regra do Felipe,
  // 11/12/2026) — não há opção de inquilino para o declarante.
  if (c.declaranteCondicao !== "proprietario") return "Quem está declarando é sempre o proprietário do imóvel.";
  if (c.declaradoNome.length < 3 || c.declaradoNome.length > 120) return "Informe o nome completo de quem é declarado.";
  if (c.declaradoCpf.replace(/\D/g, "").length < 11) return "Informe o CPF completo de quem é declarado.";
  if (c.declaradoRg.length < 4) return "Informe o RG de quem é declarado.";
  if (c.logradouro.length < 3) return "Informe a rua/avenida do endereço.";
  if (c.numero.length < 1) return "Informe o número do endereço.";
  if (c.bairro.length < 2) return "Informe o bairro.";
  if (c.cidade.length < 2) return "Informe a cidade.";
  if (c.uf.replace(/[^A-Za-z]/g, "").length !== 2) return "Informe a UF com 2 letras, ex.: RJ.";
  if (c.cep.replace(/\D/g, "").length < 8) return "Informe o CEP completo.";
  if (c.vinculo.length < 2) return "Informe o vínculo entre quem declara e quem é declarado (grau de parentesco ou a relação, ex.: inquilino, hóspede).";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.resideDesde) || Number.isNaN(new Date(`${c.resideDesde}T00:00:00`).getTime())) return "Informe desde quando a pessoa mora no endereço.";
  if (!c.aceite) return "Marque o aceite da declaração para enviar.";
  return "";
}

function lerCamposDeclaracaoResidencia(form: { get: (k: string) => unknown }): {
  declaranteNome: string; declaranteCpf: string; declaranteRg: string;
  declaranteCondicao: string; declaradoNome: string; declaradoCpf: string;
  declaradoRg: string; logradouro: string; numero: string; complemento: string;
  bairro: string; cidade: string; uf: string; cep: string; vinculo: string;
  resideDesde: string; aceite: boolean;
} {
  const str = (k: string) => String(form.get(k) ?? "").trim();
  const aceiteRaw = String(form.get("aceite") ?? "");
  return {
    declaranteNome: str("declaranteNome"), declaranteCpf: str("declaranteCpf"),
    declaranteRg: str("declaranteRg"),
    // Quem declara é SEMPRE o proprietário do imóvel (regra do Felipe,
    // 11/12/2026) — qualquer valor que chegue aqui vira "proprietario".
    declaranteCondicao: "proprietario",
    declaradoNome: str("declaradoNome"), declaradoCpf: str("declaradoCpf"),
    declaradoRg: str("declaradoRg"), logradouro: str("logradouro"),
    numero: str("numero"), complemento: str("complemento").slice(0, 60),
    bairro: str("bairro"), cidade: str("cidade"),
    uf: str("uf").toUpperCase().slice(0, 2), cep: str("cep"),
    vinculo: str("vinculo").slice(0, 80), resideDesde: str("resideDesde"),
    aceite: aceiteRaw === "true" || aceiteRaw === "1" || aceiteRaw === "on",
  };
}

// Salva o documento do declarante (CNH digital ou RG digital, foto
// ou PDF, até 10 MB) e devolve o caminho, ou a mensagem de erro.
async function salvarDocumentoDeclarante(documento: File | null): Promise<{ path?: string; nome?: string; tipo?: string; erro?: string }> {
  if (!documento) return { erro: "Anexe uma foto do documento do declarante (CNH digital ou RG digital) para enviar." };
  const docBytes = new Uint8Array(await documento.arrayBuffer());
  if (docBytes.length > 10 * 1024 * 1024) return { erro: "O documento pode ter no máximo 10 MB." };
  const docImage = detectImage(docBytes);
  const docPdf = isPdf(docBytes);
  if (!docImage && !docPdf) return { erro: "O documento anexado precisa ser uma foto (JPG, PNG ou WebP) ou um PDF do documento." };
  const path = saveUpload("termos", docBytes, docImage ? docImage.ext : "pdf");
  return { path, nome: documento.name.slice(0, 200), tipo: docImage ? docImage.contentType : "application/pdf" };
}

// --- Página pública da Declaração de residência (link único do
// cliente, sem login) — mudança de plano do Felipe, 11/12/2026: o
// cliente abre o link no celular, preenche declarante (sempre o
// proprietário do imóvel), declarado, endereço, vínculo e desde
// quando mora lá, anexa o documento DO DECLARANTE (CNH digital ou
// RG digital) e envia, SEM assinar no formulário. O despachante
// baixa o PDF — com os quadrados "[ assinatura gov aqui ]" — e envia
// para declarante e declarado assinarem pelo gov.br, fora daqui.
// (/Type /Sig com /ByteRange); a validade da cadeia é conferida no
// validador do ITI (validar.iti.gov.br), não aqui. Uso único, igual
// ao envio com o dedo: depois de preenchido o link expira.
export async function handlePublicResidenciaTerm(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const m = path.match(/^\/api\/public\/residencia-term\/([^/]+)(\/submit)?$/);
  if (!m) return null;
  const token = decodeURIComponent(m[1]);
  const db = getDb();
  const rows = await db.select().from(schema.residenciaTerms).where(eq(schema.residenciaTerms.token, token)).limit(1);
  const row = rows[0];

  if (req.method === "GET" && !m[2]) {
    if (!row) return json({ status: "invalido", whatsapp: "", despachante: "" });
    let despachante = row.despachante;
    const settings = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, row.subscriberEmail)).limit(1);
    if (!despachante) despachante = settings[0]?.despachanteNome ?? "";
    const s = settings[0];
    return json({
      status: termPublicStatus(row), whatsapp: row.whatsapp, despachante,
      logoUrl: s?.logoPath ? uploadUrl(s.logoPath) : null,
      identTipo: s?.identTipo === "cnpj" ? "cnpj" : "cpf",
      identNumero: s?.identNumero ?? "",
      clubeCr: s?.clubeCr ?? "",
    });
  }

  // Link inválido / já usado / expirado — igual nos dois envios.
  const erroLink = (): Response | null => {
    if (!row) return json({ ok: false, message: "Este link de declaração não é válido. Peça um link novo ao despachante." }, 400);
    if (row.status === "preenchido") return json({ ok: false, message: "Esta declaração já foi preenchida e enviada. O link era de uso único e já expirou." }, 400);
    if (row.status === "encerrado" || (row.expiresAt && row.expiresAt.getTime() < Date.now())) return json({ ok: false, message: "Este link de declaração expirou. Peça um link novo ao despachante." }, 400);
    return null;
  };

  if (req.method === "POST" && m[2] === "/submit") {
    const e = erroLink();
    if (e) return e;
    let campos;
    let documento: File | null = null;
    try {
      const form = await req.formData();
      campos = lerCamposDeclaracaoResidencia(form);
      const d = form.get("documento");
      if (d instanceof File) documento = d;
    } catch {
      return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
    }
    const erroCampos = validarDeclaracaoResidencia(campos);
    if (erroCampos) return json({ ok: false, message: erroCampos }, 400);
    const doc = await salvarDocumentoDeclarante(documento);
    if (doc.erro || !doc.path) return json({ ok: false, message: doc.erro ?? "Anexe o documento do declarante." }, 400);
    let despachanteFixo = row.despachante;
    if (!despachanteFixo) {
      const settings = await db.select().from(schema.dispatcherSettings).where(eq(schema.dispatcherSettings.subscriberEmail, row.subscriberEmail)).limit(1);
      despachanteFixo = settings[0]?.despachanteNome ?? "";
    }
    // Sem assinatura no formulário (mudança de plano do Felipe,
    // 11/12/2026): o cliente só preenche e envia. O despachante baixa
    // o PDF — com os quadrados "[ assinatura gov aqui ]" — e envia
    // para declarante e declarado assinarem pelo gov.br, fora daqui.
    const dados = { ...campos, despachante: despachanteFixo, aceite: true, assinatura: "pendente" };
    await db.update(schema.residenciaTerms).set({
      status: "preenchido", despachante: despachanteFixo, dados: JSON.stringify(dados),
      declaranteNome: campos.declaranteNome, declaranteCpf: campos.declaranteCpf,
      declaranteRg: campos.declaranteRg, declaranteCondicao: campos.declaranteCondicao,
      declaradoNome: campos.declaradoNome, declaradoCpf: campos.declaradoCpf,
      declaradoRg: campos.declaradoRg, enderecoLogradouro: campos.logradouro,
      enderecoNumero: campos.numero, enderecoComplemento: campos.complemento,
      enderecoBairro: campos.bairro, enderecoCidade: campos.cidade,
      enderecoUf: campos.uf, enderecoCep: campos.cep,
      vinculo: campos.vinculo, resideDesde: campos.resideDesde,
      assinaturaDeclarantePath: "", assinaturaDeclaradoPath: "",
      assinaturaTipo: "pendente",
      documentoPath: doc.path, documentoNome: doc.nome ?? "", documentoTipo: doc.tipo ?? "",
      submittedAt: new Date(),
    }).where(eq(schema.residenciaTerms.id, row.id));
    return json({
      ok: true,
      message: "Declaração enviada! O despachante já recebeu a sua declaração de residência preenchida. Depois ele envia a declaração para você e para quem é declarado assinarem pelo gov.br.",
    });
  }

  return null;
}

// --- Página pública da campanha mensal de competição (link multiuso) --
// Quem abre o endereço com ?campanha=<token> vê SÓ o formulário de
// inscrição — sem login, sem as guias. O link vale até o fim do mês da
// campanha e pode ser usado por todos os atiradores. A inscrição é em
// dois passos (11/12/2026): primeiro o atirador se inscreve de casa,
// antes da prova, com nome, CR, modelo da arma e calibre — SEM CPF —
// e recebe o link pessoal /?resultado=<token>; depois da prova, abre
// o link pessoal e envia a foto do alvo (obrigatória) com a pontuação.
// A foto chega comprimida do celular (máx. 1600px, JPEG 0,82, igual
// ao Termo), para não cair no 4G; aqui só é aceita foto (JPG, PNG ou
// WebP). Quem perdeu o link pessoal digita a semana e o CR no link da
// campanha e recebe o link de volta (buscar-inscricao).
export async function handlePublicCampanha(req: Request, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const db = getDb();

  // Passo 2 — link pessoal do resultado. ANTES do match genérico:
  // "resultado" seria lido como token da campanha.
  const mr = path.match(/^\/api\/public\/campanha\/resultado\/([^/]+)$/);
  if (mr) {
    const token = decodeURIComponent(mr[1]);
    if (req.method === "GET") {
      return json(await buscarResultadoPublico(db, token));
    }
    if (req.method === "POST") {
      let pontos = "";
      let foto: File | null = null;
      try {
        const form = await req.formData();
        pontos = String(form.get("pontos") ?? "").trim();
        const f = form.get("foto");
        if (f instanceof File) foto = f;
      } catch {
        return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
      }
      if (!foto) {
        return json({ ok: false, message: "Tire uma foto do seu alvo e anexe para enviar a pontuação." }, 400);
      }
      const fotoBytes = new Uint8Array(await foto.arrayBuffer());
      if (fotoBytes.length === 0 || fotoBytes.length > 10 * 1024 * 1024) {
        return json({ ok: false, message: "A foto do alvo pode ter no máximo 10 MB." }, 400);
      }
      const fotoImage = detectImage(fotoBytes);
      if (!fotoImage) {
        return json({ ok: false, message: "A foto do alvo precisa ser uma imagem (JPG, PNG ou WebP)." }, 400);
      }
      try {
        const fotoPath = saveUpload("campanhas", fotoBytes, fotoImage.ext);
        await gravarResultadoPublico(db, token, pontos, fotoPath);
      } catch (e) {
        return json({ ok: false, message: e instanceof Error ? e.message : "Não foi possível enviar o resultado." }, 400);
      }
      return json({
        ok: true,
        message: "Resultado enviado! O instrutor confere a foto do seu alvo e aprova a sua pontuação para entrar no ranking.",
      });
    }
    return null;
  }

  // Buscar o link pessoal pelo CR (quem perdeu o link).
  const mb = path.match(/^\/api\/public\/campanha\/([^/]+)\/buscar-inscricao$/);
  if (mb && req.method === "POST") {
    const token = decodeURIComponent(mb[1]);
    const b = await bodyJson(req);
    const semanaId = Number(b.semanaId ?? 0);
    const cr = String(b.cr ?? "").trim();
    const r = await buscarInscricaoPorCr(db, token, semanaId, cr);
    if (!r.ok) return json({ ok: false, message: r.message }, 400);
    return json({ ok: true, resultadoToken: r.resultadoToken, nome: r.nome, semanaNome: r.semanaNome });
  }

  const m = path.match(/^\/api\/public\/campanha\/([^/]+)(\/inscrever)?$/);
  if (!m) return null;
  const token = decodeURIComponent(m[1]);

  if (req.method === "GET" && !m[2]) {
    const pub = await buscarCampanhaPublica(db, token);
    return json(pub);
  }

  if (req.method === "POST" && m[2] === "/inscrever") {
    let semanaId = 0;
    let nome = "";
    let cr = "";
    let armaModelo = "";
    let calibre = "";
    let tipoArma = "";
    let acaoArma = "";
    try {
      const form = await req.formData();
      semanaId = Number(form.get("semanaId") ?? 0);
      nome = String(form.get("nome") ?? "").trim();
      cr = String(form.get("cr") ?? "").trim();
      armaModelo = String(form.get("armaModelo") ?? "").trim();
      calibre = String(form.get("calibre") ?? "").trim();
      tipoArma = String(form.get("tipoArma") ?? "").trim();
      acaoArma = String(form.get("acaoArma") ?? "").trim();
    } catch {
      return json({ ok: false, message: "Não foi possível ler o formulário. Tente de novo." }, 400);
    }
    const input = { semanaId, nome, cr, armaModelo, calibre, tipoArma, acaoArma };
    const { erro, campanhaId, semanaId: semanaOk } = await validarInscricaoPublica(db, token, input);
    if (erro) return json({ ok: false, message: erro }, 400);
    const { resultadoToken } = await gravarInscricaoPublica(db, campanhaId, semanaOk, input);
    return json({
      ok: true,
      resultadoToken,
      message: "Inscrição feita! Depois da prova, abra o seu link pessoal e envie a pontuação com a foto do alvo.",
    });
  }

  return null;
}
