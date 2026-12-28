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

import { interpretarCelulasCraf, Celula } from "./crafLeitura";
import { interpretarCelulasDocumento } from "./docLeitura";

// Grade real do cartão CRAF: rótulos em duas colunas, valor abaixo de
// cada rótulo. Juntar em linhas misturava as colunas e vinha em branco.
const cel = (texto: string, x: number, y: number): Celula =>
  ({ texto, x, y, largura: texto.length * 6, altura: 10, pagina: 1 });
const GRADE_CRAF: Celula[] = [
  cel("VALIDADE", 40, 700), cel("12/06/2029", 40, 684),
  cel("AMPARO LEGAL", 300, 700), cel("art. 24 do Decreto 11.615/23", 300, 684),
  cel("TIPO", 40, 640), cel("MARCA", 300, 640),
  cel("CARABINA", 40, 624), cel("CBC", 300, 624),
  cel("MODELO", 40, 600), cel("CALIBRE", 300, 600),
  cel("PUMA", 40, 584), cel(".38 SPL", 300, 584),
  cel("Nº SÉRIE", 40, 560), cel("Nº SIGMA", 300, 560),
  cel("ABC123456", 40, 544), cel("987654321", 300, 544),
  cel("REGISTRO", 40, 520), cel("DATA DE EXPEDIÇÃO", 300, 520),
  cel("ADT 123/2024", 40, 504), cel("12/06/2024", 300, 504),
];

describe("CRAF em grade de colunas (coordenadas)", () => {
  test("preenche marca, modelo, calibre, série e SIGMA", () => {
    const r = interpretarCelulasCraf(GRADE_CRAF, "pdf");
    expect(r.dados.tipoArma).toBe("CARABINA");
    expect(r.dados.categoria).toBe("carabina-fuzil");
    expect(r.dados.marca).toBe("CBC");
    expect(r.dados.modelo).toBe("PUMA");
    expect(r.dados.calibre).toBe(".38 SPL");
    expect(r.dados.numeroSerie).toBe("ABC123456");
    expect(r.dados.numeroSigmaSinarm).toBe("987654321");
    expect(r.dados.validadeCraf).toBe("2029-06-12");
    expect(r.dados.dataExpedicaoCraf).toBe("2024-06-12");
    expect(r.dados.especificacao).toBe("CBC PUMA");
    expect(r.incertos).toEqual([]);
  });
  test("OCR com rótulo trocado (SER1E/CAL1BRE) ainda casa", () => {
    const ocr = GRADE_CRAF.map((c) => ({ ...c, texto: c.texto.replace("SÉRIE", "SER1E").replace("CALIBRE", "CAL1BRE") }));
    const r = interpretarCelulasCraf(ocr, "ocr");
    expect(r.dados.numeroSerie).toBe("ABC123456");
    expect(r.dados.calibre).toBe(".38 SPL");
    expect(r.incertos).toContain("numeroSerie");
  });
  test("texto achatado da grade reparte valores", () => {
    const r = interpretarTextoCraf("TIPO MARCA\nCARABINA CBC\nMODELO CALIBRE\nPUMA .38 SPL\nVALIDADE\n12/06/2029", "pdf");
    expect(r.dados.marca).toBe("CBC");
    expect(r.dados.calibre).toBe(".38 SPL");
  });
});

describe("CR e guia de trânsito (coordenadas)", () => {
  test("CR formulário rótulo à esquerda, valor à direita", () => {
    const celulas = [
      cel("Nº DO CR", 40, 700), cel("123456", 220, 700),
      cel("NOME", 40, 670), cel("FULANO DE TAL", 220, 670),
      cel("DATA DE EXPEDIÇÃO", 40, 640), cel("01/02/2024", 220, 640),
      cel("VALIDADE", 40, 610), cel("01/02/2034", 220, 610),
    ];
    const r = interpretarCelulasDocumento(celulas, "cr", "pdf");
    expect(r.dados.numero).toBe("123456");
    expect(r.dados.titular).toBe("FULANO DE TAL");
    expect(r.dados.validade).toBe("2034-02-01");
    expect(r.incertos).toEqual([]);
  });
  test("GT grade com arma, série, destino e finalidade", () => {
    const celulas = [
      cel("Nº DA GUIA", 40, 700), cel("VALIDADE", 300, 700),
      cel("GT-2026-001", 40, 684), cel("20/01/2027", 300, 684),
      cel("ARMA", 40, 640), cel("Nº SÉRIE", 300, 640),
      cel("CARABINA CBC PUMA", 40, 624), cel("ABC123456", 300, 624),
      cel("ORIGEM", 40, 600), cel("DESTINO", 300, 600),
      cel("CABO FRIO RJ", 40, 584), cel("CLUBE 7.62 SAO PEDRO", 300, 584),
      cel("FINALIDADE", 40, 560), cel("COMPETICAO ESPORTIVA", 40, 544),
    ];
    const r = interpretarCelulasDocumento(celulas, "guia_transito", "pdf");
    expect(r.dados.numero).toBe("GT-2026-001");
    expect(r.dados.numeroSerie).toBe("ABC123456");
    expect(r.dados.destino).toBe("CLUBE 7.62 SAO PEDRO");
    expect(r.dados.finalidade).toBe("COMPETICAO ESPORTIVA");
    expect(r.dados.validade).toBe("2027-01-20");
  });
});
