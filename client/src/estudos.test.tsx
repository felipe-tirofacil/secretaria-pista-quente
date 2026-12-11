// Teste dos cartões da guia Estudos (2026-12-11): todos iniciam fechados —
// "O caminho completo" nascia aberto porque o estado inicial era "caminho".
// Nenhum cartão pode vir aberto por padrão; abrem só ao tocar.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EstudosView } from "./App";

describe("cartões da guia Estudos", () => {
  test("todos os cartões iniciam fechados — nenhum aberto por padrão", () => {
    const html = renderToString(<EstudosView />);
    // Os 5 cartões presentes, nenhum com aria-expanded="true".
    for (const titulo of [
      "O caminho completo",
      "As quatro verificações da CONAT",
      "Conteúdo programático da prova escrita",
      "Plano de 8 semanas",
      "Materiais oficiais para estudar",
    ]) {
      expect(html).toContain(titulo);
    }
    expect(html).not.toContain('aria-expanded="true"');
    expect(html).not.toContain("grid-rows-[1fr]");
    expect(html).toContain("grid-rows-[0fr]");
  });
});
