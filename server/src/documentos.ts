// ---------------------------------------------------------------------------
// Documentos do instrutor (pedido do Felipe, 13/12/2026): guia Documentos
// no grupo Instrutor, onde o assinante anexa o CRAF das armas, as guias
// de trânsito, o certificado de instrutor e a portaria de publicação —
// tudo guardado na conta dele, acessível a qualquer momento.
//
// Aviso de vencimento: a guia de trânsito avisa com 37 dias de
// antecedência (número do Felipe). O aviso aparece na guia Documentos e
// como selo na barra de guias; documento vencido avisa também.
// ---------------------------------------------------------------------------
import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import * as schema from "./schema";

// O instrutor não precisa ser credenciado (Felipe, 13/12/2026): pode
// ser civil com armas de CAC, militar com armas do acervo militar ou
// instrutor com armas do acervo SINARM — os tipos reconhecem todos os
// CRAFs, além de porte instrucional e porte de defesa pessoal.
export const DOCUMENTO_TIPOS = [
  { id: "craf", label: "CRAF da arma (CAC)" },
  { id: "craf_sinarm", label: "CRAF da arma (SINARM)" },
  { id: "acervo_militar", label: "Documento da arma (acervo militar)" },
  { id: "guia_transito", label: "Guia de trânsito" },
  { id: "porte_instrucional", label: "Porte instrucional" },
  { id: "porte_defesa", label: "Porte de defesa pessoal" },
  { id: "certificado_instrutor", label: "Certificado de instrutor" },
  { id: "portaria", label: "Portaria de publicação" },
  { id: "outro", label: "Outro documento" },
] as const;

export type DocumentoTipo = (typeof DOCUMENTO_TIPOS)[number]["id"];

// Antecedência do aviso de vencimento da guia de trânsito (Felipe,
// 13/12/2026): 37 dias.
export const AVISO_VENCIMENTO_DIAS = 37;

export function isDocumentoTipo(v: unknown): v is DocumentoTipo {
  return DOCUMENTO_TIPOS.some((t) => t.id === v);
}

/** Dias até a validade (negativo = vencido); null sem validade válida. */
export function diasParaVencer(
  validade: string,
  hoje: Date = new Date(),
): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((validade ?? "").trim());
  if (!m) return null;
  const alvo = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  if (Number.isNaN(alvo)) return null;
  return Math.round((alvo - base) / 86_400_000);
}

export type DocumentoPublic = {
  id: number;
  tipo: DocumentoTipo;
  tipoLabel: string;
  titulo: string;
  arquivoNome: string;
  contentType: string;
  validade: string;
  diasParaVencer: number | null;
  /** "vencido" | "vencendo" (<= 37 dias) | null */
  alerta: "vencido" | "vencendo" | null;
  criadoEm: string;
};

type DocumentoRow = typeof schema.subscriberDocuments.$inferSelect;

export function toPublicDocumento(
  row: DocumentoRow,
  hoje: Date = new Date(),
): DocumentoPublic {
  const dias = diasParaVencer(row.validade, hoje);
  return {
    id: row.id,
    tipo: row.tipo,
    tipoLabel:
      DOCUMENTO_TIPOS.find((t) => t.id === row.tipo)?.label ?? "Documento",
    titulo: row.titulo,
    arquivoNome: row.arquivoNome,
    contentType: row.contentType,
    validade: row.validade,
    diasParaVencer: dias,
    alerta: dias === null ? null : dias < 0 ? "vencido" : dias <= AVISO_VENCIMENTO_DIAS ? "vencendo" : null,
    criadoEm: row.criadoEm.toISOString(),
  };
}

export async function listDocumentos(
  subscriberId: number,
): Promise<DocumentoPublic[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(schema.subscriberDocuments)
    .where(eq(schema.subscriberDocuments.subscriberId, subscriberId))
    .orderBy(desc(schema.subscriberDocuments.criadoEm));
  return rows.map((r) => toPublicDocumento(r));
}
