import { describe, expect, test } from "bun:test";
import { alertaDocumento, isCategoria, ordenarResultados, parseTempoMs } from "./atletas";

describe("aplicativo do atleta", () => {
  test("categorias aprovadas incluem espingarda", () => {
    expect(["pistola", "revolver", "carabina-fuzil", "espingarda"].every(isCategoria)).toBe(true);
    expect(isCategoria("fuzil")).toBe(false);
  });
  test("alertas 30, 15, 7 e vencido", () => {
    const hoje = new Date(2026, 11, 27);
    expect(alertaDocumento("2027-01-26", hoje).nivel).toBe("30");
    expect(alertaDocumento("2027-01-11", hoje).nivel).toBe("15");
    expect(alertaDocumento("2027-01-03", hoje).nivel).toBe("7");
    expect(alertaDocumento("2026-12-26", hoje).nivel).toBe("vencido");
  });
  test("ranking final e tempo", () => {
    expect(parseTempoMs("1:23,45")).toBe(83450);
    const rows = ordenarResultados([
      { nome: "B", pontuacaoFinal: 90, tempoMs: 50000 },
      { nome: "A", pontuacaoFinal: 90, tempoMs: 40000 },
      { nome: "C", pontuacaoFinal: null, tempoMs: 1 },
    ]);
    expect(rows.map((r) => r.nome)).toEqual(["A", "B"]);
  });
});
