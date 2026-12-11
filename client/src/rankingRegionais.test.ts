import { describe, expect, test } from "bun:test";
import {
  fmtPontos,
  normalizarCr,
  parsePontos,
  rankingMensalCampanha,
  rankingSemanalCampanha,
  textoRankingMensalCampanha,
  textoRankingSemanalCampanha,
  type InscricaoCampanha,
} from "./rankingRegionais";

function inscricao(
  over: Partial<InscricaoCampanha> & { id: number },
): InscricaoCampanha {
  return {
    semanaId: 1,
    nome: "Ana",
    cr: "111",
    armaModelo: "Pistola IWI Masada",
    calibre: "9mm",
    tipoArma: "pistola",
    acaoArma: "",
    categoria: "Pistola — Calibre Restrito",
    pontos: "90",
    status: "aprovada",
    fotoUrl: "",
    criadaEm: "",
    ...over,
  };
}

describe("parsePontos", () => {
  test("aceita vírgula decimal", () => {
    expect(parsePontos("87,5")).toBe(87.5);
  });
  test("aceita ponto decimal e inteiro", () => {
    expect(parsePontos("92.5")).toBe(92.5);
    expect(parsePontos("100")).toBe(100);
  });
  test("inválido vale 0", () => {
    expect(parsePontos("")).toBe(0);
    expect(parsePontos("abc")).toBe(0);
  });
  test("fmtPontos usa pt-BR", () => {
    expect(fmtPontos("87,5")).toBe("87,5");
    expect(fmtPontos("100")).toBe("100");
  });
});

describe("normalizarCr", () => {
  test("tira formatação e maiúsculas", () => {
    expect(normalizarCr("123.456")).toBe("123456");
    expect(normalizarCr(" ab-123 ")).toBe("AB123");
  });
});

describe("rankingSemanalCampanha", () => {
  test("só aprovados da semana, do maior para o menor, por categoria", () => {
    const r = rankingSemanalCampanha(
      [
        inscricao({ id: 1, nome: "Ana", pontos: "80" }),
        inscricao({ id: 2, nome: "Bruno", pontos: "100", status: "pendente" }),
        inscricao({ id: 3, nome: "Carlos", pontos: "87,5", semanaId: 2 }),
        inscricao({ id: 4, nome: "Duda", pontos: "95" }),
      ],
      1,
    );
    expect(r).toEqual([
      {
        categoria: "Pistola — Calibre Restrito",
        linhas: [
          { nome: "Duda", pontos: 95 },
          { nome: "Ana", pontos: 80 },
        ],
      },
    ]);
  });
  test("categorias diferentes não se misturam na mesma prova", () => {
    const r = rankingSemanalCampanha(
      [
        inscricao({ id: 1, nome: "Ana", pontos: "80", categoria: "Revólver — Calibre Restrito" }),
        inscricao({ id: 2, nome: "Duda", pontos: "95", categoria: "Pistola — Calibre Restrito" }),
        inscricao({ id: 3, nome: "Eva", pontos: "70", categoria: ".22" }),
      ],
      1,
    );
    expect(r.map((g) => g.categoria)).toEqual([
      "Pistola — Calibre Restrito",
      "Revólver — Calibre Restrito",
      ".22",
    ]);
    expect(r[0]!.linhas).toEqual([{ nome: "Duda", pontos: 95 }]);
    expect(r[1]!.linhas).toEqual([{ nome: "Ana", pontos: 80 }]);
    expect(r[2]!.linhas).toEqual([{ nome: "Eva", pontos: 70 }]);
  });
});

describe("rankingMensalCampanha", () => {
  test("soma as semanas por CR e conta provas, dentro da categoria", () => {
    const r = rankingMensalCampanha([
      inscricao({ id: 1, nome: "Ana", cr: "111", pontos: "90", semanaId: 1 }),
      inscricao({ id: 2, nome: "ana", cr: "111", pontos: "85", semanaId: 2 }),
      inscricao({ id: 3, nome: "Bruno", cr: "222", pontos: "95", semanaId: 1 }),
      inscricao({ id: 4, nome: "Carlos", cr: "333", pontos: "100", status: "pendente", semanaId: 1 }),
    ]);
    expect(r).toEqual([
      {
        categoria: "Pistola — Calibre Restrito",
        linhas: [
          { nome: "Ana", total: 175, provas: 2 },
          { nome: "Bruno", total: 95, provas: 1 },
        ],
      },
    ]);
  });
  test("quem falta uma prova fica com menos pontos", () => {
    const r = rankingMensalCampanha([
      inscricao({ id: 1, nome: "Ana", cr: "111", pontos: "90", semanaId: 1 }),
      inscricao({ id: 2, nome: "Bruno", cr: "222", pontos: "95", semanaId: 1 }),
      inscricao({ id: 3, nome: "Bruno", cr: "222", pontos: "95", semanaId: 2 }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]!.linhas[0]?.nome).toBe("Bruno");
    expect(r[0]!.linhas[1]).toEqual({ nome: "Ana", total: 90, provas: 1 });
  });
  test("o mesmo CR em duas categorias soma separado em cada uma", () => {
    const r = rankingMensalCampanha([
      inscricao({ id: 1, nome: "Ana", cr: "111", pontos: "90", semanaId: 1, categoria: "Pistola — Calibre Restrito" }),
      inscricao({ id: 2, nome: "Ana", cr: "111", pontos: "80", semanaId: 2, categoria: ".22" }),
    ]);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({
      categoria: "Pistola — Calibre Restrito",
      linhas: [{ nome: "Ana", total: 90, provas: 1 }],
    });
    expect(r[1]).toEqual({
      categoria: ".22",
      linhas: [{ nome: "Ana", total: 80, provas: 1 }],
    });
  });
  test("envio antigo sem categoria cai no grupo Sem categoria", () => {
    const r = rankingMensalCampanha([
      inscricao({ id: 1, nome: "Ana", cr: "111", pontos: "90", semanaId: 1, categoria: "" }),
    ]);
    expect(r).toEqual([
      {
        categoria: "Sem categoria",
        linhas: [{ nome: "Ana", total: 90, provas: 1 }],
      },
    ]);
  });
});

describe("textos do ranking", () => {
  test("semanal traz nome, pontos e rodapé, sem CR", () => {
    const texto = textoRankingSemanalCampanha({
      campanhaNome: "Campanha de dezembro",
      semanaNome: "Semana 1",
      data: "2026-12-05",
      clube: "Clube de Tiro 7.62",
      linhas: [{ nome: "Ana", pontos: 95 }],
    });
    expect(texto).toContain("Ana — 95 pts");
    expect(texto).toContain("05/12/2026");
    expect(texto).toContain("— Mensagem emitida por tirofacil.com.br");
    expect(texto).not.toContain("111");
  });
  test("semanal com categoria traz a categoria no título", () => {
    const texto = textoRankingSemanalCampanha({
      campanhaNome: "Campanha de dezembro",
      semanaNome: "Semana 1",
      data: "2026-12-05",
      clube: "Clube de Tiro 7.62",
      categoria: "Revólver — Calibre Restrito",
      linhas: [{ nome: "Ana", pontos: 95 }],
    });
    expect(texto).toContain("REVÓLVER — CALIBRE RESTRITO");
  });
  test("mensal traz total e número de provas", () => {
    const texto = textoRankingMensalCampanha({
      campanhaNome: "Campanha de dezembro",
      mes: "2026-12",
      clube: "Clube de Tiro 7.62",
      linhas: [{ nome: "Ana", total: 175, provas: 2 }],
    });
    expect(texto).toContain("Ana — 175 pts (2 provas)");
    expect(texto).toContain("RANKING DO MÊS");
  });
});
