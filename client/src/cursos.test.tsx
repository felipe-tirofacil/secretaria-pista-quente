// Teste da ordem dos cartões da guia Cursos e turmas (2026-12-11):
// o "Plano de treino" fica no topo, antes de "Agenda e Turmas" e de
// "Modelos prontos".
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { CursosView } from "./App";

describe("ordem dos cartões da guia Cursos e turmas", () => {
  test("Plano de treino vem primeiro, antes de Agenda e Turmas e Modelos prontos", () => {
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <CursosView />
      </QueryClientProvider>,
    );
    const treino = html.indexOf("Plano de treino");
    const turmas = html.indexOf("Agenda e Turmas");
    const modelos = html.indexOf("Modelos prontos");
    expect(treino).toBeGreaterThan(-1);
    expect(turmas).toBeGreaterThan(-1);
    expect(modelos).toBeGreaterThan(-1);
    expect(treino).toBeLessThan(turmas);
    expect(treino).toBeLessThan(modelos);
  });
});
