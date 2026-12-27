import { describe, expect, test } from "bun:test";
import { alertaDocumento, isCategoria, ordenarResultados, parseTempoMs, resultadoInterclubeFinalizavel, validarInterclubes } from "./atletas";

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
  test("entre clubes exige grupo, vídeo das regras, IAT e Portaria", () => {
    expect(validarInterclubes({ grupoInterclube: "estadual-1", regrasVideoUrl: "https://youtube.com/watch?v=x", iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "164/2026" })).toBeNull();
    expect(validarInterclubes({ grupoInterclube: "estadual-1", temRegrasVideoUpload: true, iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "" })).toContain("Portaria");
    expect(validarInterclubes({ grupoInterclube: "estadual-1", iatResponsavelNome: "Felipe Cruz", iatResponsavelPortaria: "164/2026" })).toContain("vídeo das regras");
    expect(validarInterclubes({ grupoInterclube: "estadual-1", regrasVideoUrl: "https://x.test/v", iatResponsavelNome: "", iatResponsavelPortaria: "164/2026" })).toContain("IAT");
  });
  test("ranking conjunto só finalizados com foto do alvo", () => {
    expect(resultadoInterclubeFinalizavel({ temFotoAlvo: false })).toContain("foto do alvo");
    expect(resultadoInterclubeFinalizavel({ temFotoAlvo: true })).toBeNull();
    const rows = ordenarResultados([
      { nome: "Sem foto", pontuacaoFinal: 100, tempoMs: 1, finalizado: false },
      { nome: "Finalizado", pontuacaoFinal: 90, tempoMs: 2, finalizado: true },
    ], true);
    expect(rows.map((r) => r.nome)).toEqual(["Finalizado"]);
  });
});
