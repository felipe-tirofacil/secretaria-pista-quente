// Teste da navegação mobile em 3 grupos (prévia aprovada, 2026-12-11).
// Garante que nenhuma guia some do celular e que o mapeamento de grupos
// segue o aprovado: Instrutor com as guias do instrutor, Clube de Tiro e
// Despachante com só a sua guia. Circulares NÃO volta (foi para o rodapé
// da Guia do instrutor).
import { describe, expect, test } from "bun:test";
import { ALL_TABS, MOBILE_GROUPS, groupOfTab, type Tab } from "./App";

describe("navegação mobile em 3 grupos", () => {
  test("são 3 grupos: Instrutor, Clube de Tiro e Despachante", () => {
    expect(MOBILE_GROUPS.map((g) => g.key)).toEqual([
      "instrutor",
      "clube",
      "despachante",
    ]);
    expect(MOBILE_GROUPS.map((g) => g.label)).toEqual([
      "Instrutor",
      "Clube de Tiro",
      "Despachante",
    ]);
  });

  test("toda guia aparece em exatamente um grupo (nenhuma some, nenhuma repete)", () => {
    const emGrupos = MOBILE_GROUPS.flatMap((g) => g.tabs);
    const todas = ALL_TABS.map(([key]) => key);
    expect([...emGrupos].sort()).toEqual([...todas].sort());
    expect(new Set(emGrupos).size).toBe(emGrupos.length);
  });

  test("Instrutor tem as guias do instrutor, na ordem da prévia (+ News e Armeiro)", () => {
    expect(MOBILE_GROUPS[0].tabs).toEqual([
      "guia",
      "credenciamento",
      "estudos",
      "cursos",
      "pagina",
      "simulado",
      "marketing",
      "cacnews",
      "armeiro",
    ]);
  });

  test("Clube de Tiro e Despachante são os próprios", () => {
    expect(MOBILE_GROUPS[1].tabs).toEqual(["clube"]);
    expect(MOBILE_GROUPS[2].tabs).toEqual(["processos"]);
  });

  test("Circulares não é sub-guia de nenhum grupo", () => {
    expect(MOBILE_GROUPS.flatMap((g) => g.tabs)).not.toContain("circulares");
  });

  test("groupOfTab resolve cada guia para o seu grupo", () => {
    const esperado: Record<Tab, string> = {
      guia: "instrutor",
      credenciamento: "instrutor",
      estudos: "instrutor",
      cursos: "instrutor",
      pagina: "instrutor",
      simulado: "instrutor",
      marketing: "instrutor",
      cacnews: "instrutor",
      armeiro: "instrutor",
      clube: "clube",
      processos: "despachante",
    };
    for (const [tab, grupo] of Object.entries(esperado)) {
      expect(groupOfTab(tab as Tab)).toBe(grupo);
    }
  });
});
