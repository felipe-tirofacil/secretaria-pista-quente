import { describe, expect, test } from "bun:test";
import { validarRegistroTreino } from "./treinosAtleta";

describe("registro de treino do atleta", () => {
  const hoje = new Date(2026, 11, 30);
  test("aceita pontuação dentro do máximo de cada modelo", () => {
    expect(validarRegistroTreino({ modeloId: "precisao-classica", data: "2026-12-30", pontuacao: 87 }, hoje))
      .toEqual({ modeloId: "precisao-classica", data: "2026-12-30", pontuacao: 87, pontuacaoMaxima: 100 });
    expect(validarRegistroTreino({ modeloId: "caca-circulos", data: "2026-12-29", pontuacao: "41,5" }, hoje))
      .toMatchObject({ pontuacao: 41.5, pontuacaoMaxima: 55 });
    expect(validarRegistroTreino({ modeloId: "quatro-cores", data: "2026-12-01", pontuacao: 120 }, hoje))
      .toMatchObject({ pontuacaoMaxima: 120 });
  });
  test("recusa acima do máximo, modelo desconhecido e data futura", () => {
    expect(validarRegistroTreino({ modeloId: "serie-relampago", data: "2026-12-30", pontuacao: 51 }, hoje))
      .toEqual({ erro: "A pontuação deste modelo vai de 0 a 50." });
    expect(validarRegistroTreino({ modeloId: "inventado", data: "2026-12-30", pontuacao: 10 }, hoje))
      .toEqual({ erro: "Modelo de prova não encontrado." });
    expect(validarRegistroTreino({ modeloId: "precisao-classica", data: "2026-12-31", pontuacao: 10 }, hoje))
      .toEqual({ erro: "A data do treino não pode ser no futuro." });
    expect(validarRegistroTreino({ modeloId: "precisao-classica", data: "2026-02-31", pontuacao: 10 }, hoje))
      .toEqual({ erro: "Data do treino inválida." });
    expect(validarRegistroTreino({ modeloId: "precisao-classica", data: "2026-12-30", pontuacao: "" }, hoje))
      .toEqual({ erro: "Informe a pontuação do treino." });
  });
});
