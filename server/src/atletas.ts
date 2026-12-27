// Aplicativo do atleta + Competições do clube (aprovado 27/12/2026).
// Conta global do atleta; vínculo/competições isolados por clube
// (subscriber_email). Arquivos de documentos nunca são públicos e,
// nesta fase, só o próprio atleta abre o arquivo.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb } from "./db";
import * as schema from "./schema";
import { checkPassword, hashPassword, normalizeEmail, randomToken } from "./auth";
import { diasParaVencer } from "./documentos";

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
export async function createAthleteSession(athleteId: number) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await getDb().insert(schema.athleteSessions).values({ tokenHash: hashToken(token), athleteId, expiresAt });
  return { token, expiresAt };
}
export async function getAthleteSession(req: Request): Promise<AthleteRow | null> {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${ATLETA_COOKIE}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(ATLETA_COOKIE.length + 1));
  if (!token) return null;
  const db = getDb();
  const sessions = await db.select().from(schema.athleteSessions).where(eq(schema.athleteSessions.tokenHash, hashToken(token))).limit(1);
  if (!sessions[0] || sessions[0].expiresAt < new Date()) return null;
  const rows = await db.select().from(schema.athletes).where(eq(schema.athletes.id, sessions[0].athleteId)).limit(1);
  return rows[0] ?? null;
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
export async function registerAthlete(input: { nome: string; whatsapp: string; email: string; password: string }) {
  const nome = input.nome.trim(); const whatsapp = input.whatsapp.replace(/\D/g, ""); const email = normalizeEmail(input.email);
  if (nome.length < 3) throw new Error("Informe seu nome completo.");
  if (whatsapp.length < 10) throw new Error("Informe seu WhatsApp com DDD.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Informe um e-mail válido.");
  if (input.password.length < 6) throw new Error("Crie uma senha com pelo menos 6 caracteres.");
  const db = getDb();
  const existing = await db.select().from(schema.athletes).where(eq(schema.athletes.email, email)).limit(1);
  if (existing[0]) throw new Error("Este e-mail já tem cadastro de atleta. Toque em Já tenho cadastro e entre com sua senha.");
  const [row] = await db.insert(schema.athletes).values({ nome, whatsapp, email, senhaHash: await hashPassword(input.password) }).returning();
  return row!;
}
export async function loginAthlete(emailRaw: string, password: string) {
  const email = normalizeEmail(emailRaw);
  const rows = await getDb().select().from(schema.athletes).where(eq(schema.athletes.email, email)).limit(1);
  const athlete = rows[0];
  if (!athlete || !(await checkPassword(password, athlete.senhaHash))) throw new Error("E-mail ou senha incorretos.");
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
export async function athleteDashboard(athlete: AthleteRow) {
  const db = getDb();
  const memberships = await db.select().from(schema.athleteClubMemberships).where(eq(schema.athleteClubMemberships.athleteId, athlete.id));
  const emails = memberships.map((m) => m.subscriberEmail);
  const settings = emails.length ? await db.select().from(schema.clubSettings).where(inArray(schema.clubSettings.subscriberEmail, emails)) : [];
  const clubs = emails.map((email) => ({ subscriberEmail: email, nome: settings.find((s) => s.subscriberEmail === email)?.clubeNome || "Clube de Tiro" }));
  const weapons = await db.select().from(schema.athleteWeapons).where(eq(schema.athleteWeapons.athleteId, athlete.id)).orderBy(desc(schema.athleteWeapons.createdAt));
  const documents = await db.select().from(schema.athleteDocuments).where(eq(schema.athleteDocuments.athleteId, athlete.id)).orderBy(desc(schema.athleteDocuments.createdAt));
  const competitions = emails.length ? await db.select().from(schema.clubCompetitions).where(and(inArray(schema.clubCompetitions.subscriberEmail, emails), inArray(schema.clubCompetitions.status, ["publicada", "encerrada"]))).orderBy(asc(schema.clubCompetitions.data), asc(schema.clubCompetitions.hora)) : [];
  const registrations = await db.select().from(schema.clubCompetitionRegistrations).where(eq(schema.clubCompetitionRegistrations.athleteId, athlete.id)).orderBy(desc(schema.clubCompetitionRegistrations.createdAt));
  return {
    athlete: publicAthlete(athlete), clubs,
    weapons: weapons.map(publicWeapon),
    documents: documents.map(publicDocument),
    alerts: documents.map(publicDocument).filter((d) => d.alerta.nivel),
    competitions: competitions.map((c) => publicCompetition(c, clubs.find((x) => x.subscriberEmail === c.subscriberEmail)?.nome)),
    registrations: registrations.map(publicRegistration),
  };
}
export function publicWeapon(w: typeof schema.athleteWeapons.$inferSelect) {
  return { id: w.id, categoria: w.categoria, categoriaLabel: ROTULO_CATEGORIA[w.categoria] ?? w.categoria, especificacao: w.especificacao, calibre: w.calibre };
}
export function publicDocument(d: typeof schema.athleteDocuments.$inferSelect) {
  return { id: d.id, weaponId: d.weaponId, tipo: d.tipo, titulo: d.titulo, arquivoNome: d.arquivoNome, contentType: d.contentType, validade: d.validade, alerta: alertaDocumento(d.validade), arquivoUrl: `/api/atleta/documentos/${d.id}/arquivo` };
}
export function parseCategorias(raw: string): string[] {
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter(isCategoria) : []; } catch { return []; }
}
export function publicCompetition(c: typeof schema.clubCompetitions.$inferSelect, clubeNome = "") {
  return {
    id: c.id, subscriberEmail: c.subscriberEmail, clubeNome, nome: c.nome, data: c.data, hora: c.hora,
    local: c.local, descricao: c.descricao, categorias: parseCategorias(c.categorias), status: c.status,
    escopo: c.escopo, grupoInterclube: c.grupoInterclube,
    regrasVideoUrl: c.regrasVideoUrl || (c.regrasVideoPath ? `/api/competicoes/${c.id}/regras-video` : ""),
    regrasVideoNome: c.regrasVideoNome, temRegrasVideoUpload: !!c.regrasVideoPath,
    iatResponsavelNome: c.iatResponsavelNome, iatResponsavelCredencial: c.iatResponsavelCredencial,
    valorCentavos: c.valorCentavos, vagas: c.vagas,
  };
}
// Entre clubes (27/12/2026): prova só vale com código do grupo, vídeo
// das regras (link ou upload) e IAT responsável pela prova nomeado.
// Credencial é registro opcional, sem texto comparativo.
export function validarInterclubes(input: {
  grupoInterclube?: unknown; regrasVideoUrl?: unknown; temRegrasVideoUpload?: boolean;
  iatResponsavelNome?: unknown; iatResponsavelCredencial?: unknown;
}): string | null {
  if (String(input.grupoInterclube ?? "").trim().length < 3)
    return "Informe o código do grupo entre clubes.";
  const url = String(input.regrasVideoUrl ?? "").trim();
  if (url && !/^https?:\/\/[^\s]+$/i.test(url))
    return "O link do vídeo das regras precisa começar com http:// ou https://.";
  if (!url && !input.temRegrasVideoUpload)
    return "Adicione o vídeo das regras da prova: cole o link ou envie o arquivo.";
  if (String(input.iatResponsavelNome ?? "").trim().length < 3)
    return "Informe o nome do IAT responsável pela prova.";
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
export function publicRegistration(r: typeof schema.clubCompetitionRegistrations.$inferSelect) {
  const final = r.pontuacao === null ? null : r.pontuacao - r.penalidade;
  return { id: r.id, competitionId: r.competitionId, athleteId: r.athleteId, nome: r.nome, whatsapp: r.whatsapp, categoria: r.categoria, categoriaLabel: ROTULO_CATEGORIA[r.categoria] ?? r.categoria, origemArma: r.origemArma, weaponId: r.weaponId, armaEspecificacao: r.armaEspecificacao, status: r.status, tempoMs: r.tempoMs, tempo: fmtTempoMs(r.tempoMs), pontuacao: r.pontuacao, penalidade: r.penalidade, pontuacaoFinal: final, resultadoAt: r.resultadoAt?.toISOString() ?? null, finalizado: r.status === "finalizado", fotoAlvoUrl: r.fotoAlvoPath ? `/api/competicoes/inscricoes/${r.id}/foto-alvo` : "", fotoAlvoNome: r.fotoAlvoNome, resultadoFinalizadoAt: r.resultadoFinalizadoAt?.toISOString() ?? null };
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
  const n = Number(String(raw ?? "").trim().replace(",", ".")); return Number.isFinite(n) ? n : null;
}
