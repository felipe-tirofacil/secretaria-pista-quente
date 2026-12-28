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
  test("rótulo sem o º (N SERIE) também lê o número de série", () => {
    const r = interpretarTextoCraf("TIPO\nPISTOLA\nMARCA\nTAURUS\nMODELO\nPT92\nCALIBRE\n9MM\nN SERIE\nABC12345\nVALIDADE\n08/10/2031", "pdf");
    expect(r.dados.numeroSerie).toBe("ABC12345");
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

describe("GT validade e endereço completo", () => {
  test("período: validade é o fim, não a expedição; endereço por seção", () => {
    const celulas = [
      cel("GUIA DE TRÁFEGO ESPECIAL", 40, 760),
      cel("Nº DA GUIA", 40, 730), cel("GTE-123", 220, 730),
      cel("DATA DE EMISSÃO", 40, 705), cel("02/12/2026", 220, 705),
      cel("PERÍODO DE VALIDADE", 40, 680), cel("02/12/2026 a 31/05/2027", 220, 680),
      cel("ENDEREÇO DE ORIGEM", 40, 640),
      cel("CEP:", 40, 618), cel("28900-000", 110, 618), cel("Tipo:", 220, 618), cel("Rua", 280, 618),
      cel("Logradouro:", 40, 596), cel("das Palmeiras", 140, 596), cel("Nº:", 320, 596), cel("123", 360, 596),
      cel("Complemento:", 40, 574), cel("Casa 2", 140, 574), cel("Bairro:", 320, 574), cel("Centro", 380, 574),
      cel("UF:", 40, 552), cel("RJ", 90, 552), cel("Município:", 220, 552), cel("Cabo Frio", 320, 552),
      cel("ENDEREÇO DE DESTINO", 40, 515),
      cel("CEP:", 40, 493), cel("28940-000", 110, 493), cel("Tipo:", 220, 493), cel("Estrada", 280, 493),
      cel("Logradouro:", 40, 471), cel("do Clube", 140, 471), cel("Nº:", 320, 471), cel("762", 360, 471),
      cel("Bairro:", 40, 449), cel("Balneário", 110, 449),
      cel("UF:", 40, 427), cel("RJ", 90, 427), cel("Município:", 220, 427), cel("São Pedro da Aldeia", 320, 427),
      cel("FINALIDADE", 40, 395), cel("TREINAMENTO DE TIRO DESPORTIVO", 40, 375),
    ];
    const r = interpretarCelulasDocumento(celulas, "guia_transito", "pdf");
    expect(r.dados.dataExpedicao).toBe("2026-12-02");
    expect(r.dados.validade).toBe("2027-05-31");
    expect(r.dados.origemLogradouro).toBe("Rua das Palmeiras");
    expect(r.dados.origemNumero).toBe("123");
    expect(r.dados.origemComplemento).toBe("Casa 2");
    expect(r.dados.origemBairro).toBe("Centro");
    expect(r.dados.origemCidade).toBe("Cabo Frio");
    expect(r.dados.origemUf).toBe("RJ");
    expect(r.dados.origemCep).toBe("28900-000");
    expect(r.dados.origem).toContain("CEP 28900-000");
    expect(r.dados.destinoLogradouro).toBe("Estrada do Clube");
    expect(r.dados.destinoNumero).toBe("762");
    expect(r.dados.destinoBairro).toBe("Balneário");
    expect(r.dados.destinoCidade).toBe("São Pedro da Aldeia");
    expect(r.dados.destinoCep).toBe("28940-000");
    expect(r.dados.finalidade).toBe("TREINAMENTO DE TIRO DESPORTIVO");
    expect(r.incertos).not.toContain("validade");
  });
  test("validade em dias a partir da expedição", () => {
    const celulas = [
      cel("DATA DE EXPEDIÇÃO", 40, 700), cel("10/01/2027", 240, 700),
      cel("VALIDADE", 40, 670), cel("180 dias", 240, 670),
      cel("ENDEREÇO DE DESTINO", 40, 630),
      cel("Rua do Clube, 10 - Centro - Cabo Frio/RJ - CEP 28900-000", 40, 608),
    ];
    const r = interpretarCelulasDocumento(celulas, "guia_transito", "pdf");
    expect(r.dados.validade).toBe("2027-07-09");
    expect(r.dados.destinoCep).toBe("28900-000");
    expect(r.dados.destinoCidade).toBe("Cabo Frio");
  });
  test("foto/OCR: validade e endereço marcados Confira", () => {
    const celulas = [
      cel("VALIDADE", 40, 700), cel("20/01/2027", 220, 700),
      cel("ENDERECO DE DESTINO", 40, 660),
      cel("CEP: 28940-000 Logradouro: Estrada do Clube Nº: 762 Bairro: Balneário UF: RJ Município: São Pedro da Aldeia", 40, 638),
    ];
    const r = interpretarCelulasDocumento(celulas, "guia_transito", "ocr");
    expect(r.dados.validade).toBe("2027-01-20");
    expect(r.dados.destinoLogradouro).toContain("Estrada do Clube");
    expect(r.dados.destinoCep).toBe("28940-000");
    expect(r.incertos).toContain("validade");
    expect(r.incertos).toContain("destino");
  });
});

describe("GT layout real numerado (fotos do Felipe)", () => {
  test("validade, endereços das seções 2/3 e série da tabela da seção 5", () => {
    const celulas = [
      cel("GUIA DE TRÁFEGO ESPECIAL", 40, 780),
      cel("GTE Nº: 123456789 RM: Cmdo 1ª RM de 02/01/2026 Validade: 02/01/2026 à 01/01/2027", 40, 758),
      cel("1. IDENTIFICAÇÃO DO PROPRIETÁRIO", 40, 728),
      cel("CR: 000.000.000-00 Nome: ATLETA TESTE Telefone: (22) 90000-0000", 40, 708),
      cel("2. LOCAL DE ORIGEM", 40, 678),
      cel("Endereço e CEP: Rua das Palmeiras, 123, Centro, Cabo Frio - RJ, 28900-000", 40, 658),
      cel("País / Cidade / UF / Aeroporto-Porto: XXX / XXX / XXX / XXX", 40, 638),
      cel("3. LOCAL DE DESTINO", 40, 608),
      cel("Nome / Razão Social: CLUBE DE TIRO TESTE", 40, 588),
      cel("Endereço e CEP: Estrada do Clube, 762, Balneário, São Pedro da Aldeia - RJ, 28940-000", 40, 568),
      cel("País / Cidade / UF / Aeroporto-Porto: BRASIL / São Pedro da Aldeia / RJ / XXX", 40, 548),
      cel("4. FINALIDADE", 40, 518),
      cel("TIRO DESPORTIVO", 40, 498),
      cel("5. PRODUTOS CONTROLADOS A SEREM TRANSPORTADOS", 40, 468),
      cel("Cód. PCE Espécie Marca Modelo Calibre Nº Serie *Quantidade", 40, 448),
      cel("110020 CARABINA FUZIL ROSSI PUMA 38 Special ABC1234567 1", 40, 428),
      cel("510140 Munição VARIAS VARIOS 38 Special VARIOS 5000", 40, 408),
    ];
    const r = interpretarCelulasDocumento(celulas, "guia_transito", "pdf");
    expect(r.dados.validade).toBe("2027-01-01");
    expect(r.dados.origem).toBe("Rua das Palmeiras, 123, Centro, Cabo Frio - RJ, 28900-000");
    expect(r.dados.destino).toBe("CLUBE DE TIRO TESTE — Estrada do Clube, 762, Balneário, São Pedro da Aldeia - RJ, 28940-000");
    expect(r.dados.origem).not.toContain("PRODUTOS");
    expect(r.dados.destino).not.toContain("Quantidade");
    expect(r.dados.numeroSerie).toBe("ABC1234567");
    expect(r.dados.armaDescricao).toContain("ROSSI PUMA");
    expect(r.dados.finalidade).toBe("TIRO DESPORTIVO");
    expect(r.incertos).toEqual([]);
  });
});

describe("CR antigo escaneado (foto/OCR)", () => {
  test("Nº e validade nas caixas, nome e expedição por extenso no rodapé", () => {
    const celulas = [
      cel("Certificado", 300, 760), cel("de", 430, 760), cel("Registro", 460, 760),
      cel("Nº:", 90, 700), cel("123456", 140, 700),
      cel("VALIDADE:", 620, 700), cel("27/05/2030", 730, 700),
      cel("NOME:", 90, 650), cel("FULANO", 170, 650), cel("DE", 270, 650), cel("TAL", 310, 650),
      cel("CPF:", 90, 600), cel("000.000.000-00", 160, 600),
      cel("AMPARO:", 90, 300), cel("art.46", 190, 300), cel("da", 260, 300), cel("portaria", 290, 300),
      cel("nº", 390, 300), cel("56", 420, 300), cel("de", 450, 300), cel("5", 480, 300),
      cel("de", 500, 300), cel("Junho", 530, 300), cel("de", 610, 300), cel("2017", 640, 300),
      cel("Rio", 620, 180), cel("de", 670, 180), cel("Janeiro", 700, 180), cel("-", 800, 180),
      cel("RJ,", 820, 180), cel("01", 870, 180), cel("de", 900, 180), cel("junho", 930, 180),
      cel("de", 1010, 180), cel("2020", 1040, 180),
    ];
    const r = interpretarCelulasDocumento(celulas, "cr", "ocr");
    expect(r.dados.numero).toBe("123456");
    expect(r.dados.titular).toContain("FULANO");
    expect(r.dados.validade).toBe("2030-05-27");
    expect(r.dados.dataExpedicao).toBe("2020-06-01");
    expect(r.incertos).toContain("numero");
    expect(r.incertos).toContain("titular");
    expect(r.incertos).toContain("validade");
    expect(r.incertos).toContain("dataExpedicao");
  });
});
