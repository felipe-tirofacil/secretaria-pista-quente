import { describe, expect, test } from "bun:test";
import { categoriaDoTipo, interpretarTextoCraf } from "./crafLeitura";

const CRAF_PDF = `REPÚBLICA FEDERATIVA DO BRASIL
CERTIFICADO DE REGISTRO DE ARMA DE FOGO
VALIDADE
08/10/2031
AMPARO LEGAL
art. 3º da Lei 10.826/03
REGISTRO
ADT ELET SISFPC NR 93 DE 08/10/2021
TIPO
PISTOLA
MARCA
TAURUS
MODELO
PT92
CALIBRE
9MM
Nº SÉRIE
ABC12345
Nº SIGMA
987654
DATA DE EXPEDIÇÃO
08/10/2021`;

describe("leitura do CRAF", () => {
  test("PDF digital preenche arma e documento", () => {
    const r = interpretarTextoCraf(CRAF_PDF, "pdf");
    expect(r.dados.categoria).toBe("pistola");
    expect(r.dados.especificacao).toBe("TAURUS PT92");
    expect(r.dados.calibre).toBe("9MM");
    expect(r.dados.numeroSerie).toBe("ABC12345");
    expect(r.dados.numeroSigmaSinarm).toBe("987654");
    expect(r.dados.validadeCraf).toBe("2031-10-08");
    expect(r.dados.dataExpedicaoCraf).toBe("2021-10-08");
    expect(r.dados.sistemaRegistro).toBe("SIGMA");
    expect(r.incertos).toEqual([]);
  });
  test("OCR destaca campos de identificação para conferir", () => {
    const r = interpretarTextoCraf(CRAF_PDF.replace("ABC12345", "ABC1234S"), "ocr");
    expect(r.incertos).toContain("numeroSerie");
    expect(r.incertos).toContain("validadeCraf");
    expect(r.incertos).toContain("calibre");
  });
  test("rótulo e valor na mesma linha", () => {
    const r = interpretarTextoCraf("TIPO: REVÓLVER\nMARCA: TAURUS\nMODELO: RT66\nCALIBRE: .357 MAGNUM\nVALIDADE: 01/02/2029", "pdf");
    expect(r.dados.categoria).toBe("revolver");
    expect(r.dados.especificacao).toBe("TAURUS RT66");
    expect(r.dados.validadeCraf).toBe("2029-02-01");
  });
  test("categoria pelo tipo", () => {
    expect(categoriaDoTipo("Espingarda")).toBe("espingarda");
    expect(categoriaDoTipo("Carabina")).toBe("carabina-fuzil");
    expect(categoriaDoTipo("Fuzil")).toBe("carabina-fuzil");
  });
});
