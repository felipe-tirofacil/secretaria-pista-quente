// Documentos do instrutor: aviso de vencimento da guia de trânsito com
// 37 dias de antecedência (Felipe, 13/12/2026).
import { describe, expect, test } from "bun:test";
import {
  AVISO_VENCIMENTO_DIAS,
  diasParaVencer,
  isDocumentoTipo,
  toPublicDocumento,
} from "./documentos";

const hoje = new Date(2026, 11, 13); // 13/12/2026

describe("dias para vencer", () => {
  test("conta dias corridos a partir de hoje", () => {
    expect(diasParaVencer("2026-12-13", hoje)).toBe(0);
    expect(diasParaVencer("2027-01-19", hoje)).toBe(37);
    expect(diasParaVencer("2026-12-12", hoje)).toBe(-1);
  });

  test("sem validade ou validade inválida devolve null", () => {
    expect(diasParaVencer("", hoje)).toBeNull();
    expect(diasParaVencer("13/12/2026", hoje)).toBeNull();
  });
});

describe("alerta de vencimento (37 dias)", () => {
  const row = (validade: string) =>
    ({
      id: 1,
      subscriberId: 1,
      email: "a@b.com",
      tipo: "guia_transito" as const,
      titulo: "Guia da Masada",
      arquivoPath: "documentos/x.pdf",
      arquivoNome: "guia.pdf",
      contentType: "application/pdf",
      validade,
      criadoEm: hoje,
    });

  test("avisa faltando 37 dias ou menos, e quando já venceu", () => {
    expect(AVISO_VENCIMENTO_DIAS).toBe(37);
    expect(toPublicDocumento(row("2027-01-19"), hoje).alerta).toBe("vencendo");
    expect(toPublicDocumento(row("2027-01-20"), hoje).alerta).toBeNull();
    expect(toPublicDocumento(row("2026-12-01"), hoje).alerta).toBe("vencido");
    expect(toPublicDocumento(row(""), hoje).alerta).toBeNull();
  });

  test("tipos aceitos são os da guia", () => {
    expect(isDocumentoTipo("craf")).toBe(true);
    expect(isDocumentoTipo("guia_transito")).toBe(true);
    expect(isDocumentoTipo("certificado_instrutor")).toBe(true);
    expect(isDocumentoTipo("portaria")).toBe(true);
    expect(isDocumentoTipo("craf_sinarm")).toBe(true);
    expect(isDocumentoTipo("acervo_militar")).toBe(false);
    expect(isDocumentoTipo("porte_instrucional")).toBe(true);
    expect(isDocumentoTipo("porte_defesa")).toBe(true);
    expect(isDocumentoTipo("rg")).toBe(false);
  });
});
