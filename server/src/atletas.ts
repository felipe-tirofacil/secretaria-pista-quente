// Aplicativo do atleta + Competições do clube (aprovado 27/12/2026).
// Conta única do atleta multi-clubes (28/12/2026): identidade uma só
// por e-mail/WhatsApp normalizados, documentos e armas da conta
// valendo para todos os clubes dela; vínculo, competições, inscrições
// e histórico isolados por clube (subscriber_email). Arquivos de
// documentos nunca são públicos e só o próprio atleta abre; o clube
// não vê documentos privados, só os dados necessários da inscrição.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "./db";
import { pedidosDoAtleta } from "./atletaCadastro";
import * as schema from "./schema";
import { checkPassword, hashPassword, randomToken } from "./auth";
import { diasParaVencer } from "./documentos";
import { TOLERANCIA_TRAVA_MS, estadoTravaSessao } from "./atletaSeguranca";
import { normalizarEmailAtleta, normalizarWhatsappAtleta } from "./atletaIdentidade";
import { payloadPixInscricao } from "./pixInscricao";

export const ATLETA_COOKIE = "spq_atleta";
export const CATEGORIAS_ATLETA = ["pistola", "revolver", "carabina-fuzil", "espingarda"] as const;
export type CategoriaAtleta = (typeof CATEGORIAS_ATLETA)[number];
export const ROTULO_CATEGORIA: Record<string, string> = {
  pistola: "Pistola", revolver: "Revólver", "carabina-fuzil": "Carabina/Fuzil", espingarda: "Espingarda",
};
export function isCategoria(v: unknown): v is CategoriaAtleta {
  return typeof v === "string" && (CATEGORIAS_ATLETA as readonly string[]).includes(v);
}
function hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export function atletaCookieHeader(token: string, expiresAt: Date) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${ATLETA_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Expires=${expiresAt.toUTCString()}${secure}`;
}
export function clearAtletaCookieHeader() {
  return `${ATLETA_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
export type AthleteRow = typeof schema.athletes.$inferSelect;

export async function ensureClubInvite(subscriberEmail: string, subscriberNome = "") {
  const db = getDb();
  let rows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, subscriberEmail)).limit(1);
  if (!rows[0]) {
    await db.insert(schema.clubSettings).values({ subscriberEmail, clubeNome: subscriberNome, atletaInviteToken: randomToken(18) });
    rows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, subscriberEmail)).limit(1);
  } else if (!rows[0].atletaInviteToken) {
    await db.update(schema.clubSettings).set({ atletaInviteToken: randomToken(18), updatedAt: new Date() }).where(eq(schema.clubSettings.id, rows[0].id));
    rows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, subscriberEmail)).limit(1);
  }
  return rows[0]!;
}
export async function clubByInvite(token: string) {
  if (!token || token.length < 20) return null;
  const db = getDb();
  const rows = await db.select().from(schema.clubSettings).where(eq(schema.clubSettings.atletaInviteToken, token)).limit(1);
  return rows[0] ?? null;
}
export async function createAthleteSession(athleteId: number, deviceId = "") {
  const token = randomToken(32);
  const agora = new Date();
  const expiresAt = new Date(agora.getTime() + 30 * 24 * 60 * 60 * 1000);
  const [session] = await getDb().insert(schema.athleteSessions).values({
    tokenHash: hashToken(token), athleteId, expiresAt, deviceId,
    securityLocked: 0, lastSeenAt: agora,
    unlockedUntil: new Date(agora.getTime() + TOLERANCIA_TRAVA_MS),
  }).returning();
  return { token, expiresAt, session: session! };
}
export async function getAthleteSessionContext(req: Request) {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${ATLETA_COOKIE}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(ATLETA_COOKIE.length + 1));
  if (!token) return null;
  const db = getDb();
  const sessions = await db.select().from(schema.athleteSessions).where(eq(schema.athleteSessions.tokenHash, hashToken(token))).limit(1);
  const session = sessions[0];
  if (!session || session.expiresAt < new Date()) return null;
  const rows = await db.select().from(schema.athletes).where(eq(schema.athletes.id, session.athleteId)).limit(1);
  if (!rows[0]) return null;
  return { athlete: rows[0], session };
}
// Sessão utilizável para dados: se a trava deste aparelho bloqueou
// (manual ou tolerância de 15 minutos vencida), não entrega o atleta.
export async function getAthleteSession(req: Request): Promise<AthleteRow | null> {
  const ctx = await getAthleteSessionContext(req);
  if (!ctx) return null;
  const { locked } = await estadoTravaSessao(ctx.session);
  return locked ? null : ctx.athlete;
}
export async function destroyAthleteSession(req: Request) {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${ATLETA_COOKIE}=`));
  if (!match) return;
  const token = decodeURIComponent(match.slice(ATLETA_COOKIE.length + 1));
  if (token) await getDb().delete(schema.athleteSessions).where(eq(schema.athleteSessions.tokenHash, hashToken(token)));
}
export async function joinClub(athleteId: number, subscriberEmail: string) {
  await getDb().insert(schema.athleteClubMemberships).values({ athleteId, subscriberEmail }).onConflictDoNothing();
}
async function contaPorIdentidade(email: string, whatsapp: string) {
  const todos = await getDb().select().from(schema.athletes);
  return todos.find((a) =>
    (email && normalizarEmailAtleta(a.email) === email) ||
    (whatsapp && normalizarWhatsappAtleta(a.whatsapp) === whatsapp)) ?? null;
}
export async function registerAthlete(input: { nome: string; whatsapp: string; email: string; password: string }) {
  const nome = input.nome.trim(); const whatsapp = normalizarWhatsappAtleta(input.whatsapp); const email = normalizarEmailAtleta(input.email);
  if (nome.length < 3) throw new Error("Informe seu nome completo.");
  if (whatsapp.length < 10) throw new Error("Informe seu WhatsApp com DDD.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
  if (input.password.length < 6) throw new Error("Crie uma senha com pelo menos 6 caracteres.");
  const existing = await contaPorIdentidade(email, whatsapp);
  if (existing) throw new Error("Você já tem conta única de atleta com este e-mail ou WhatsApp. Toque em Já tenho cadastro e entre com seu e-mail ou WhatsApp e sua senha: seus documentos, armas e clubes estão todos nela.");
  const [row] = await getDb().insert(schema.athletes).values({ nome, whatsapp, email, senhaHash: await hashPassword(input.password) }).returning();
  return row!;
}
// Login da conta única: e-mail ou WhatsApp (com ou sem +55) + senha.
export async function loginAthlete(identificador: string, password: string) {
  const bruto = String(identificador ?? "").trim();
  const athlete = bruto.includes("@")
    ? await contaPorIdentidade(normalizarEmailAtleta(bruto), "")
    : await contaPorIdentidade("", normalizarWhatsappAtleta(bruto));
  if (!athlete || !(await checkPassword(password, athlete.senhaHash)))
    throw new Error("E-mail/WhatsApp ou senha incorretos.");
  return athlete;
}
export function publicAthlete(a: AthleteRow) { return { id: a.id, nome: a.nome, whatsapp: a.whatsapp, email: a.email }; }

export function alertaDocumento(validade: string, hoje = new Date()) {
  const dias = diasParaVencer(validade, hoje);
  if (dias === null) return { dias, nivel: null as null | "vencido" | "7" | "15" | "30" };
  if (dias < 0) return { dias, nivel: "vencido" as const };
  if (dias <= 7) return { dias, nivel: "7" as const };
  if (dias <= 15) return { dias, nivel: "15" as const };
  if (dias <= 30) return { dias, nivel: "30" as const };
  return { dias, nivel: null };
}
export async function saldoCreditoAtleta(athleteId: number, subscriberEmail: string) {
  const rows = await getDb().select().from(schema.athleteClubCredits)
    .where(and(eq(schema.athleteClubCredits.athleteId, athleteId), eq(schema.athleteClubCredits.subscriberEmail, subscriberEmail)));
  return Math.max(0, rows.reduce((a, r) => a + r.valorCentavos, 0));
}
export async function lancarCredito(input: { athleteId: number; subscriberEmail: string; registrationId?: number | null; tipo: string; valorCentavos: number; descricao: string }) {
  if (!input.valorCentavos) return null;
  const [row] = await getDb().insert(schema.athleteClubCredits).values({
    athleteId: input.athleteId, subscriberEmail: input.subscriberEmail,
    registrationId: input.registrationId ?? null, tipo: input.tipo,
    valorCentavos: input.valorCentavos, descricao: input.descricao,
  }).returning();
  return row ?? null;
}
// Reserva sem pagamento/comprovante dentro do prazo expira e libera a
// vaga; crédito reservado volta para o saldo do atleta.
export async function expirarReservasPagamento(agora = new Date()) {
  const db = getDb();
  const regs = await db.select().from(schema.clubCompetitionRegistrations)
    .where(eq(schema.clubCompetitionRegistrations.pagamentoStatus, "aguardando_pagamento"));
  let expiradas = 0;
  for (const r of regs) {
    if (!r.pagamentoPrazoAt || r.pagamentoPrazoAt > agora || r.status === "cancelado") continue;
    await db.update(schema.clubCompetitionRegistrations)
      .set({ status: "cancelado", pagamentoStatus: "expirado", pagamentoDecididoAt: agora, updatedAt: agora })
      .where(eq(schema.clubCompetitionRegistrations.id, r.id));
    if (r.athleteId && r.creditoUsadoCentavos > 0)
      await lancarCredito({ athleteId: r.athleteId, subscriberEmail: r.subscriberEmail, registrationId: r.id, tipo: "estorno", valorCentavos: r.creditoUsadoCentavos, descricao: "Crédito devolvido: reserva expirada sem pagamento" });
    expiradas++;
  }
  return expiradas;
}
export async function athleteDashboard(athlete: AthleteRow) {
  await expirarReservasPagamento().catch(() => 0);
  const db = getDb();
  const memberships = await db.select().from(schema.athleteClubMemberships).where(eq(schema.athleteClubMemberships.athleteId, athlete.id)).orderBy(asc(schema.athleteClubMemberships.createdAt), asc(schema.athleteClubMemberships.id));
  const emails = memberships.map((m) => m.subscriberEmail);
  const settings = emails.length ? await db.select().from(schema.clubSettings).where(inArray(schema.clubSettings.subscriberEmail, emails)) : [];
  const creditRows = await db.select().from(schema.athleteClubCredits).where(eq(schema.athleteClubCredits.athleteId, athlete.id)).orderBy(desc(schema.athleteClubCredits.createdAt));
  const clubs = emails.map((email) => ({
    subscriberEmail: email,
    nome: settings.find((s) => s.subscriberEmail === email)?.clubeNome || "Clube de Tiro",
    creditoCentavos: Math.max(0, creditRows.filter((r) => r.subscriberEmail === email).reduce((a, r) => a + r.valorCentavos, 0)),
    pixConfigurado: !!(settings.find((s) => s.subscriberEmail === email) as any)?.pixChave,
  }));
  const creditos = creditRows.map((r) => ({ id: r.id, subscriberEmail: r.subscriberEmail, clubeNome: clubs.find((c) => c.subscriberEmail === r.subscriberEmail)?.nome ?? "", tipo: r.tipo, valorCentavos: r.valorCentavos, descricao: r.descricao, createdAt: r.createdAt?.toISOString() ?? null }));
  const weapons = await db.select().from(schema.athleteWeapons).where(eq(schema.athleteWeapons.athleteId, athlete.id)).orderBy(desc(schema.athleteWeapons.createdAt));
  const documents = await db.select().from(schema.athleteDocuments).where(eq(schema.athleteDocuments.athleteId, athlete.id)).orderBy(desc(schema.athleteDocuments.createdAt));
  const competitions = emails.length ? await db.select().from(schema.clubCompetitions).where(and(inArray(schema.clubCompetitions.subscriberEmail, emails), inArray(schema.clubCompetitions.status, ["publicada", "encerrada"]))).orderBy(asc(schema.clubCompetitions.data), asc(schema.clubCompetitions.hora)) : [];
  const registrations = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.athleteId, athlete.id)).orderBy(desc(schema.clubCompetitionRegistrations.createdAt));
  // Colocação no Histórico (29/12/2026): posição dentro da categoria
  // daquela prova, calculada com a mesma ordenação do ranking
  // (pontos finais, depois menor tempo). Sem resultado, sem posição.
  const compIds = [...new Set(registrations.map((r) => r.competitionId))];
  const todasInscricoes = compIds.length ? await db.select().from(schema.clubCompetitionRegistrations).where(inArray(schema.clubCompetitionRegistrations.competitionId, compIds)) : [];
  const colocacaoPorInscricao = new Map<number, { colocacao: number; totalCategoria: number }>();
  for (const compId of compIds) {
    const comp = competitions.find((c) => c.id === compId);
    const ranking = ordenarResultados(todasInscricoes.filter((r) => r.competitionId === compId && r.status !== "cancelado").map(publicRegistration), comp?.escopo === "interclubes");
    const porCategoria = new Map<string, typeof ranking>();
    for (const r of ranking) porCategoria.set(r.categoria, [...(porCategoria.get(r.categoria) ?? []), r]);
    for (const rows of porCategoria.values()) rows.forEach((r, i) => colocacaoPorInscricao.set(r.id, { colocacao: i + 1, totalCategoria: rows.length }));
  }
  return {
    athlete: publicAthlete(athlete), clubs, creditos, cadastroPedidos: await pedidosDoAtleta(athlete.id),
    weapons: weapons.map(publicWeapon),
    documents: documents.map(publicDocument),
    alerts: documents.map(publicDocument).filter((d) => d.alerta.nivel),
    competitions: competitions.map((c) => publicCompetition(c, clubs.find((x) => x.subscriberEmail === c.subscriberEmail)?.nome)),
    registrations: registrations.map((r) => { const c = competitions.find((x) => x.id === r.competitionId); const st: any = settings.find((x) => x.subscriberEmail === r.subscriberEmail); const pix = (r as any).valorPixCentavos > 0 && st?.pixChave ? { chave: st.pixChave, nome: st.pixNome, cidade: st.pixCidade, payload: payloadPixInscricao({ chave: st.pixChave, nome: st.pixNome, cidade: st.pixCidade, valorCentavos: (r as any).valorPixCentavos, txid: `TF${r.id}` }) } : null; return { ...publicRegistration(r), pix, colocacao: colocacaoPorInscricao.get(r.id)?.colocacao ?? null, totalCategoria: colocacaoPorInscricao.get(r.id)?.totalCategoria ?? null, clubeNome: clubs.find((x) => x.subscriberEmail === r.subscriberEmail)?.nome ?? "", competicaoNome: c?.nome ?? "Competição", competicaoData: c?.data ?? "", competicaoHora: c?.hora ?? "" }; }),
  };
}
export function publicWeapon(w: typeof schema.athleteWeapons.$inferSelect) {
  return {
    id: w.id, categoria: w.categoria, categoriaLabel: ROTULO_CATEGORIA[w.categoria] ?? w.categoria,
    especificacao: w.especificacao, calibre: w.calibre, tipoArma: w.tipoArma, marca: w.marca,
    modelo: w.modelo, numeroSerie: w.numeroSerie, numeroSigmaSinarm: w.numeroSigmaSinarm,
    numeroRegistro: w.numeroRegistro, sistemaRegistro: w.sistemaRegistro, amparoLegal: w.amparoLegal,
    dataExpedicaoCraf: w.dataExpedicaoCraf, validadeCraf: w.validadeCraf,
  };
}
export type DadosArmaCraf = {
  categoria: string; especificacao?: string; calibre?: string; tipoArma?: string; marca?: string;
  modelo?: string; numeroSerie?: string; numeroSigmaSinarm?: string; numeroRegistro?: string;
  sistemaRegistro?: string; amparoLegal?: string; dataExpedicaoCraf?: string; validadeCraf?: string;
};
export function normalizarDadosArmaCraf(input: Record<string, unknown>): DadosArmaCraf & { especificacao: string } {
  const texto = (v: unknown, max = 180) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const marca = texto(input.marca); const modelo = texto(input.modelo); const tipoArma = texto(input.tipoArma);
  const especificacao = texto(input.especificacao) || [marca, modelo].filter(Boolean).join(" ") || tipoArma;
  return {
    categoria: texto(input.categoria, 40), especificacao, calibre: texto(input.calibre, 60), tipoArma,
    marca, modelo, numeroSerie: texto(input.numeroSerie, 80), numeroSigmaSinarm: texto(input.numeroSigmaSinarm, 80),
    numeroRegistro: texto(input.numeroRegistro, 180), sistemaRegistro: texto(input.sistemaRegistro, 80),
    amparoLegal: texto(input.amparoLegal, 220), dataExpedicaoCraf: texto(input.dataExpedicaoCraf, 10),
    validadeCraf: texto(input.validadeCraf, 10),
  };
}
export function validarDadosArmaCraf(d: DadosArmaCraf & { especificacao: string }): string | null {
  if (!isCategoria(d.categoria)) return "Confira a categoria da arma lida do CRAF.";
  if (d.especificacao.trim().length < 2) return "Confira a marca/modelo da arma lida do CRAF.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.validadeCraf ?? "")) return "Confira a validade do CRAF.";
  if (d.dataExpedicaoCraf && !/^\d{4}-\d{2}-\d{2}$/.test(d.dataExpedicaoCraf)) return "Confira a data de expedição do CRAF.";
  return null;
}
export function sanitizarDadosDocumento(input: any): Record<string, string> {
  const campos = ["numero", "titular", "dataExpedicao", "validade", "armaDescricao", "numeroSerie", "origem", "destino", "origemLogradouro", "origemNumero", "origemComplemento", "origemBairro", "origemCidade", "origemUf", "origemCep", "destinoLogradouro", "destinoNumero", "destinoComplemento", "destinoBairro", "destinoCidade", "destinoUf", "destinoCep", "finalidade"];
  const saida: Record<string, string> = {};
  for (const campo of campos) {
    const v = String(input?.[campo] ?? "").trim().slice(0, campo === "origem" || campo === "destino" ? 500 : 220);
    if (v) saida[campo] = v;
  }
  return saida;
}
// Botão "Já protocolei" (ordem do Felipe, 30/12/2026): só para documento
// que entrou no prazo de vencimento — CR/CRAF faltando 60 dias ou menos,
// GT faltando 37 dias ou menos, ou já vencido (dias negativos). Fora do
// prazo o botão some do cartão e do detalhe; quem já protocolou mantém
// o desfazer (a tela mostra pelo protocolado, a rota aceita desfazer).
export function podeProtocolarDocumento(tipo: string, validade: string, hoje = new Date()): boolean {
  const dias = diasParaVencer(validade, hoje);
  if (dias === null) return false;
  return dias <= (tipo === "guia_transito" ? 37 : 60);
}
export function publicDocument(d: typeof schema.athleteDocuments.$inferSelect) {
  let dados: Record<string, string> = {};
  try { dados = sanitizarDadosDocumento(JSON.parse(d.dadosJson || "{}")); } catch { dados = {}; }
  return { id: d.id, weaponId: d.weaponId, tipo: d.tipo, titulo: d.titulo, arquivoNome: d.arquivoNome, contentType: d.contentType, validade: d.validade, dados, protocolado: Boolean((d as any).protocoladoAt), podeProtocolar: podeProtocolarDocumento(d.tipo, d.validade), alerta: (d as any).protocoladoAt ? { dias: diasParaVencer(d.validade), nivel: null } : alertaDocumento(d.validade), arquivoUrl: `/api/atleta/documentos/${d.id}/arquivo` };
}
export function parseCategorias(raw: string): string[] {
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter(isCategoria) : []; } catch { return []; }
}
// Tabela fixa aprovada por Felipe em 30/12/2026: valor da
// inscrição -> parte da Tiro Fácil. O restante é do clube.
export const TABELA_INSCRICAO_COMPETICAO = [
  { valorCentavos: 0, parteTiroFacilCentavos: 1000 },
  { valorCentavos: 3000, parteTiroFacilCentavos: 1000 },
  { valorCentavos: 4000, parteTiroFacilCentavos: 1300 },
  { valorCentavos: 5000, parteTiroFacilCentavos: 1500 },
  { valorCentavos: 6000, parteTiroFacilCentavos: 1700 },
  { valorCentavos: 7000, parteTiroFacilCentavos: 2000 },
  { valorCentavos: 8000, parteTiroFacilCentavos: 2300 },
  { valorCentavos: 9000, parteTiroFacilCentavos: 2500 },
  { valorCentavos: 10000, parteTiroFacilCentavos: 2500 },
] as const;
export function divisaoInscricaoCompeticao(valorCentavos: unknown) {
  const valor = Math.round(Number(valorCentavos));
  const faixa = TABELA_INSCRICAO_COMPETICAO.find((x) => x.valorCentavos === valor);
  if (!faixa) return null;
  return { valorCentavos: faixa.valorCentavos, parteTiroFacilCentavos: faixa.parteTiroFacilCentavos, parteClubeCentavos: Math.max(0, faixa.valorCentavos - faixa.parteTiroFacilCentavos) };
}
export function competenciaFinanceira(data = new Date()) {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}
export async function registrarFinanceiroInscricao(input: {
  subscriberEmail: string; competitionId: number; registrationId: number; athleteId?: number | null;
  nome: string; categoria: string; valorCentavos: number; parteTiroFacilCentavos?: number;
}) {
  const base = divisaoInscricaoCompeticao(input.valorCentavos);
  if (!base) return null;
  const parteTiroFacilCentavos = input.parteTiroFacilCentavos ?? base.parteTiroFacilCentavos;
  const divisao = { valorCentavos: base.valorCentavos, parteTiroFacilCentavos, parteClubeCentavos: Math.max(0, base.valorCentavos - parteTiroFacilCentavos) };
  const [row] = await getDb().insert(schema.clubCompetitionFinancialEntries).values({
    subscriberEmail: input.subscriberEmail, competitionId: input.competitionId,
    registrationId: input.registrationId, athleteId: input.athleteId ?? null,
    nome: input.nome, categoria: input.categoria, ...divisao,
    status: "pendente", competencia: competenciaFinanceira(),
  }).onConflictDoNothing().returning();
  return row ?? null;
}
export async function estornarFinanceiroInscricao(registrationId: number) {
  await getDb().update(schema.clubCompetitionFinancialEntries)
    .set({ status: "estornado", cancelledAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.clubCompetitionFinancialEntries.registrationId, registrationId), eq(schema.clubCompetitionFinancialEntries.status, "pendente")));
}
export function publicFinancialEntry(r: typeof schema.clubCompetitionFinancialEntries.$inferSelect, competicaoNome = "") {
  return {
    id: r.id, competitionId: r.competitionId, competicaoNome, registrationId: r.registrationId,
    athleteId: r.athleteId, nome: r.nome, categoria: r.categoria,
    categoriaLabel: ROTULO_CATEGORIA[r.categoria] ?? r.categoria,
    valorCentavos: r.valorCentavos, parteClubeCentavos: r.parteClubeCentavos,
    parteTiroFacilCentavos: r.parteTiroFacilCentavos, status: r.status,
    competencia: r.competencia, createdAt: r.createdAt?.toISOString() ?? null,
    settledAt: r.settledAt?.toISOString() ?? null, cancelledAt: r.cancelledAt?.toISOString() ?? null,
  };
}
export function resumoFinanceiroCompeticoes(rows: ReturnType<typeof publicFinancialEntry>[]) {
  const validos = rows.filter((r) => r.status !== "estornado");
  const pendentes = rows.filter((r) => r.status === "pendente");
  return {
    saldoDevidoCentavos: pendentes.reduce((a, r) => a + r.parteTiroFacilCentavos, 0),
    totalParteClubeCentavos: validos.reduce((a, r) => a + r.parteClubeCentavos, 0),
    totalParteTiroFacilCentavos: validos.reduce((a, r) => a + r.parteTiroFacilCentavos, 0),
    inscricoesPagas: validos.length, lancamentosPendentes: pendentes.length,
    lancamentos: rows,
  };
}
export function publicCompetition(c: typeof schema.clubCompetitions.$inferSelect, clubeNome = "", incluirDivisao = false) {
  return {
    id: c.id, subscriberEmail: c.subscriberEmail, clubeNome, nome: c.nome, data: c.data, hora: c.hora,
    local: c.local, descricao: c.descricao, categorias: parseCategorias(c.categorias), status: c.status,
    escopo: c.escopo, grupoInterclube: c.grupoInterclube,
    regrasVideoUrl: c.regrasVideoUrl || (c.regrasVideoPath ? `/api/competicoes/${c.id}/regras-video` : ""),
    regrasVideoNome: c.regrasVideoNome, temRegrasVideoUpload: !!c.regrasVideoPath,
    iatResponsavelNome: c.iatResponsavelNome, iatResponsavelPortaria: c.iatResponsavelPortaria,
    valorCentavos: c.valorCentavos,
    ...(incluirDivisao ? {
      parteTiroFacilCentavos: divisaoInscricaoCompeticao(c.valorCentavos)?.parteTiroFacilCentavos ?? null,
      parteClubeCentavos: divisaoInscricaoCompeticao(c.valorCentavos)?.parteClubeCentavos ?? null,
    } : {}),
    vagas: c.vagas,
  };
}
// Entre clubes (27/12/2026): prova só vale com código do grupo, vídeo
// das regras (link ou upload), IAT e Portaria obrigatórios.
export function validarInterclubes(input: {
  grupoInterclube?: unknown; regrasVideoUrl?: unknown; temRegrasVideoUpload?: boolean;
  iatResponsavelNome?: unknown; iatResponsavelPortaria?: unknown;
}): string | null {
  if (String(input.grupoInterclube ?? "").trim().length < 3)
    return "Informe o código do grupo entre clubes.";
  const url = String(input.regrasVideoUrl ?? "").trim();
  if (url && !/^https?:\/\/[^\s]+$/i.test(url))
    return "O link do vídeo das regras precisa começar com http:// ou https://.";
  if (!url && !input.temRegrasVideoUpload)
    return "Adicione o vídeo das regras da prova: cole o link ou envie o arquivo.";
  if (String(input.iatResponsavelNome ?? "").trim().length < 3)
    return "Informe o IAT.";
  if (String(input.iatResponsavelPortaria ?? "").trim().length < 3)
    return "Informe a Portaria.";
  return null;
}
export function resultadoInterclubeFinalizavel(input: { temFotoAlvo: boolean }): string | null {
  return input.temFotoAlvo ? null : "Envie a foto do alvo para finalizar o resultado entre clubes.";
}
export function fmtTempoMs(ms: number | null) {
  if (ms === null) return "";
  const totalCent = Math.round(ms / 10); const cent = totalCent % 100; const sec = Math.floor(totalCent / 100) % 60; const min = Math.floor(totalCent / 6000);
  return min ? `${min}:${String(sec).padStart(2, "0")},${String(cent).padStart(2, "0")}` : `${sec},${String(cent).padStart(2, "0")}`;
}
// Modelo + calibre da arma da inscrição (29/12/2026, pedido do
// Felipe): aparecem pequenos e organizados no ranking do aplicativo
// e no PDF. Arma cedida pelo clube exige os dois — sem eles a
// inscrição/check-in não fecha, para a informação não se perder.
// O calibre NÃO altera a categoria da prova.
export function normalizarArmaInscricao(modeloRaw: unknown, calibreRaw: unknown) {
  const limpar = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  return { armaModelo: limpar(modeloRaw, 100), armaCalibre: limpar(calibreRaw, 40) };
}
export function erroArmaCedidaSemModeloCalibre(origemArma: string, armaModelo: string, armaCalibre: string): string | null {
  if (origemArma !== "clube") return null;
  if (armaModelo.trim().length < 2) return "Informe o modelo da arma cedida pelo clube.";
  if (!armaCalibre.trim()) return "Informe o calibre da arma cedida pelo clube.";
  return null;
}
export function descricaoArmaInscricao(r: { armaModelo?: string | null; armaCalibre?: string | null; armaEspecificacao?: string | null; origemArma?: string | null }): string {
  const modelo = String(r.armaModelo ?? "").trim();
  const calibre = String(r.armaCalibre ?? "").trim();
  if (modelo || calibre) return [modelo, calibre].filter(Boolean).join(" · ");
  const legada = String(r.armaEspecificacao ?? "").trim();
  if (legada && legada !== "Arma cedida pelo clube") return legada;
  return r.origemArma === "clube" ? "Arma cedida pelo clube" : legada;
}
export function publicRegistration(r: typeof schema.clubCompetitionRegistrations.$inferSelect) {
  const final = r.pontuacao === null ? null : r.pontuacao - r.penalidade;
  const armaDescricao = descricaoArmaInscricao(r);
  return { id: r.id, competitionId: r.competitionId, subscriberEmail: r.subscriberEmail, athleteId: r.athleteId, nome: r.nome, whatsapp: r.whatsapp, categoria: r.categoria, categoriaLabel: ROTULO_CATEGORIA[r.categoria] ?? r.categoria, origemArma: r.origemArma, weaponId: r.weaponId, armaEspecificacao: armaDescricao, armaModelo: r.armaModelo ?? "", armaCalibre: r.armaCalibre ?? "", armaDescricao, status: r.status, tempoMs: r.tempoMs, tempo: fmtTempoMs(r.tempoMs), pontuacao: r.pontuacao, penalidade: r.penalidade, pontuacaoFinal: final, resultadoAt: r.resultadoAt?.toISOString() ?? null, finalizado: r.status === "finalizado", fotoAlvoUrl: r.fotoAlvoPath ? `/api/competicoes/inscricoes/${r.id}/foto-alvo` : "", fotoAlvoNome: r.fotoAlvoNome, resultadoFinalizadoAt: r.resultadoFinalizadoAt?.toISOString() ?? null,
    pagamentoStatus: (r as any).pagamentoStatus ?? "confirmado", valorCentavos: (r as any).valorCentavos ?? 0,
    creditoUsadoCentavos: (r as any).creditoUsadoCentavos ?? 0, valorPixCentavos: (r as any).valorPixCentavos ?? 0,
    comprovanteUrl: (r as any).comprovantePath ? `/api/competicoes/inscricoes/${r.id}/comprovante` : "",
    comprovanteNome: (r as any).comprovanteNome ?? "",
    pagamentoPrazoAt: (r as any).pagamentoPrazoAt?.toISOString() ?? null,
    avisoFaltaAt: (r as any).avisoFaltaAt?.toISOString() ?? null,
    createdAt: r.createdAt?.toISOString() ?? null, checkinAt: r.checkinAt?.toISOString() ?? null, updatedAt: r.updatedAt?.toISOString() ?? null };
}
export function ordenarResultados<T extends { pontuacaoFinal: number | null; tempoMs: number | null; nome: string; finalizado?: boolean }>(rows: T[], somenteFinalizados = false) {
  return [...rows].filter((r) => r.pontuacaoFinal !== null && (!somenteFinalizados || r.finalizado)).sort((a, b) => (b.pontuacaoFinal! - a.pontuacaoFinal!) || ((a.tempoMs ?? Infinity) - (b.tempoMs ?? Infinity)) || a.nome.localeCompare(b.nome, "pt-BR"));
}
export function parseTempoMs(raw: string): number | null {
  const s = raw.trim().replace(",", "."); if (!s) return null;
  const parts = s.split(":"); let sec = 0;
  if (parts.length === 2) sec = Number(parts[0]) * 60 + Number(parts[1]); else if (parts.length === 1) sec = Number(parts[0]); else return null;
  return Number.isFinite(sec) && sec >= 0 ? Math.round(sec * 1000) : null;
}
export function parseNumero(raw: unknown): number | null {
  const texto = String(raw ?? "").trim().replace(",", ".");
  if (!texto) return null;
  const n = Number(texto); return Number.isFinite(n) ? n : null;
}
