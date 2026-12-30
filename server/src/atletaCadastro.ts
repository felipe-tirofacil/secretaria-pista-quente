import { and, desc, eq, ne, or } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";
import { normalizarEmailAtleta, normalizarWhatsappAtleta } from "./atletaIdentidade";

export type DadosCadastro = { nome: string; whatsapp: string; email: string };
export function normalizarCadastro(b: any): DadosCadastro {
  return { nome: String(b?.nome ?? "").trim().replace(/\s+/g, " "), whatsapp: normalizarWhatsappAtleta(b?.whatsapp), email: normalizarEmailAtleta(b?.email) };
}
export function validarCadastro(d: DadosCadastro): string | null {
  if (d.nome.length < 3) return "Informe seu nome completo.";
  if (d.whatsapp.length < 10 || d.whatsapp.length > 13) return "Informe seu WhatsApp com DDD.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return "Informe um e-mail válido.";
  return null;
}
export function mudouCadastro(a: DadosCadastro, b: DadosCadastro) {
  return a.nome !== b.nome || normalizarWhatsappAtleta(a.whatsapp) !== b.whatsapp || normalizarEmailAtleta(a.email) !== b.email;
}
export function publicPedido(p: typeof schema.athleteProfileChangeRequests.$inferSelect, clubeNome = "") {
  const antes = JSON.parse(p.antesJson || "{}"); const depois = JSON.parse(p.depoisJson || "{}");
  return { id: p.id, athleteId: p.athleteId, subscriberEmail: p.subscriberEmail, clubeNome, antes, depois,
    status: p.status, createdAt: p.createdAt?.toISOString() ?? null, decidedAt: p.decidedAt?.toISOString() ?? null };
}
export async function pedidosDoAtleta(athleteId: number) {
  const rows = await getDb().select().from(schema.athleteProfileChangeRequests)
    .where(eq(schema.athleteProfileChangeRequests.athleteId, athleteId))
    .orderBy(desc(schema.athleteProfileChangeRequests.createdAt)).limit(5);
  const out = [];
  for (const p of rows) {
    const s = await getDb().select().from(schema.clubSettings).where(eq(schema.clubSettings.subscriberEmail, p.subscriberEmail)).limit(1);
    out.push(publicPedido(p, s[0]?.clubeNome || "Clube de Tiro"));
  }
  return out;
}
export async function criarPedidoCadastro(athlete: any, subscriberEmail: string, raw: any) {
  const db = getDb();
  const member = await db.select().from(schema.athleteClubMemberships)
    .where(and(eq(schema.athleteClubMemberships.athleteId, athlete.id), eq(schema.athleteClubMemberships.subscriberEmail, subscriberEmail))).limit(1);
  if (!member[0]) throw new Error("Escolha um clube vinculado para autorizar a alteração.");
  const depois = normalizarCadastro(raw); const erro = validarCadastro(depois);
  if (erro) throw new Error(erro);
  const antes: DadosCadastro = { nome: athlete.nome, whatsapp: normalizarWhatsappAtleta(athlete.whatsapp), email: normalizarEmailAtleta(athlete.email) };
  if (!mudouCadastro(antes, depois)) throw new Error("Nenhum dado foi alterado.");
  const pendente = await db.select().from(schema.athleteProfileChangeRequests)
    .where(and(eq(schema.athleteProfileChangeRequests.athleteId, athlete.id), eq(schema.athleteProfileChangeRequests.status, "pendente"))).limit(1);
  if (pendente[0]) throw new Error("Você já tem um pedido aguardando a Secretaria. Aguarde a resposta antes de pedir outra alteração.");
  const conflito = await db.select().from(schema.athletes).where(and(ne(schema.athletes.id, athlete.id),
    or(eq(schema.athletes.email, depois.email), eq(schema.athletes.whatsapp, depois.whatsapp)))).limit(1);
  if (conflito[0]) throw new Error("Esse e-mail ou WhatsApp já pertence a outra conta. Confira os dados.");
  const [row] = await db.insert(schema.athleteProfileChangeRequests).values({
    athleteId: athlete.id, subscriberEmail, antesJson: JSON.stringify(antes), depoisJson: JSON.stringify(depois), status: "pendente",
  }).returning();
  return row;
}
export async function decidirPedidoCadastro(id: number, subscriberEmail: string, aprovar: boolean) {
  const db = getDb();
  const rows = await db.select().from(schema.athleteProfileChangeRequests)
    .where(and(eq(schema.athleteProfileChangeRequests.id, id), eq(schema.athleteProfileChangeRequests.subscriberEmail, subscriberEmail))).limit(1);
  const p = rows[0]; if (!p) throw new Error("Pedido não encontrado neste clube.");
  if (p.status !== "pendente") throw new Error("Este pedido já foi respondido.");
  if (aprovar) {
    const depois = normalizarCadastro(JSON.parse(p.depoisJson || "{}")); const erro = validarCadastro(depois);
    if (erro) throw new Error(erro);
    const conflito = await db.select().from(schema.athletes).where(and(ne(schema.athletes.id, p.athleteId),
      or(eq(schema.athletes.email, depois.email), eq(schema.athletes.whatsapp, depois.whatsapp)))).limit(1);
    if (conflito[0]) throw new Error("Não foi possível aprovar: esse e-mail ou WhatsApp passou a pertencer a outra conta.");
    await db.update(schema.athletes).set({ ...depois, updatedAt: new Date() }).where(eq(schema.athletes.id, p.athleteId));
  }
  const [row] = await db.update(schema.athleteProfileChangeRequests)
    .set({ status: aprovar ? "aprovado" : "negado", decidedAt: new Date(), decidedBy: subscriberEmail })
    .where(eq(schema.athleteProfileChangeRequests.id, id)).returning();
  return row;
}
