import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-cha-fraldas-test-"));
const { getDb } = await import("./db");
const {
  criarChaFraldas,
  editarChaFraldas,
  excluirChaFraldas,
  formatarTempoMs,
  limparChaFraldas,
  listarChaFraldas,
  ordenarRanking,
  parseTempoMs,
} = await import("./provaChaFraldas");

describe("Prova Interna Chá de Fraldas", () => {
  test("aceita tempo em minutos:segundos e só segundos", () => {
    expect(parseTempoMs("1:23,45")).toBe(83450);
    expect(parseTempoMs("83,45")).toBe(83450);
    expect(parseTempoMs("0:09")).toBe(9000);
    expect(parseTempoMs("1:75")).toBeNull();
    expect(parseTempoMs("abc")).toBeNull();
    expect(formatarTempoMs(83450)).toBe("1:23,45");
  });

  test("ranking: maior pontuação final e, no empate, menor tempo", () => {
    const r = ordenarRanking([
      { nome: "B", pontuacao: 95, penalidade: 0, tempoMs: 90000 },
      { nome: "A", pontuacao: 95, penalidade: 0, tempoMs: 80000 },
      { nome: "C", pontuacao: 100, penalidade: 10, tempoMs: 120000 },
      { nome: "D", pontuacao: 98, penalidade: 2.5, tempoMs: 130000 },
    ]);
    expect(r.map((x) => x.nome)).toEqual(["D", "A", "B", "C"]);
  });

  test("conta só vê os próprios lançamentos; edita, exclui e limpa", async () => {
    const db = getDb();
    const a = await criarChaFraldas(db, "clube-a@exemplo.com", { nome: "Ana", categoria: "pistola", tempo: "1:10", pontuacao: "90" });
    await criarChaFraldas(db, "clube-b@exemplo.com", { nome: "Beto", categoria: "revolver", tempo: "50", pontuacao: "99" });
    expect((await listarChaFraldas(db, "clube-a@exemplo.com")).map((x) => x.nome)).toEqual(["Ana"]);
    expect(a.penalidade).toBe(0);
    expect(a.pontuacaoFinal).toBe(90);
    const editado = await editarChaFraldas(db, "clube-a@exemplo.com", a.id, { nome: "Ana Maria", categoria: "carabina-fuzil", tempo: "65,5", pontuacao: "91,5", penalidade: "1,5" });
    expect(editado?.nome).toBe("Ana Maria");
    expect(editado?.categoria).toBe("carabina-fuzil");
    expect(editado?.tempo).toBe("1:05,50");
    expect(editado?.penalidade).toBe(1.5);
    expect(editado?.pontuacaoFinal).toBe(90);
    expect(await excluirChaFraldas(db, "clube-b@exemplo.com", a.id)).toBe(false);
    expect(await excluirChaFraldas(db, "clube-a@exemplo.com", a.id)).toBe(true);
    expect(await limparChaFraldas(db, "clube-b@exemplo.com")).toBe(1);
    expect(await listarChaFraldas(db, "clube-b@exemplo.com")).toEqual([]);
  });
});
