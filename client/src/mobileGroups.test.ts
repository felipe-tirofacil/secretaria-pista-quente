// Teste da navegação mobile em 3 grupos (prévia aprovada, 2026-12-11).
// Garante que nenhuma guia some do celular e que o mapeamento de grupos
// segue o aprovado: Instrutor com as guias do instrutor, Clube de Tiro e
// Despachante com só a sua guia + News. Circulares NÃO volta (foi para o
// rodapé da Guia do instrutor). News (CAC News) fica nos 3 grupos
// (pedido do Felipe, 2026-12-11 13:51): é a mesma guia nos 3 grupos, por
// isso o grupo ativo é lembrado à parte em "iat-group".
import { describe, expect, test } from "bun:test";
import {
  ALL_TABS,
  MOBILE_GROUPS,
  effectiveGroup,
  groupOfTab,
  resolveInitialGroup,
  type Tab,
} from "./App";

describe("navegação mobile em 4 grupos", () => {
  test("são 4 grupos: Instrutor, Clube de Tiro, Despachante e Policial", () => {
    expect(MOBILE_GROUPS.map((g) => g.key)).toEqual([
      "instrutor",
      "clube",
      "despachante",
      "policial",
    ]);
    expect(MOBILE_GROUPS.map((g) => g.label)).toEqual([
      "Instrutor",
      "Clube de Tiro",
      "Despachante",
      "Policial",
    ]);
  });

  test("toda guia aparece em pelo menos um grupo (nenhuma some); News, Docs e Armeiro repetem no Policial", () => {
    const emGrupos = MOBILE_GROUPS.flatMap((g) => g.tabs);
    const todas = ALL_TABS.map(([key]) => key);
    for (const tab of todas) {
      expect(emGrupos).toContain(tab);
    }
    const repetidas = emGrupos.filter(
      (tab, i) => emGrupos.indexOf(tab) !== i,
    );
    expect([...new Set(repetidas)].sort()).toEqual(["armeiro", "cacnews", "documentos"]);
  });

  test("Instrutor tem as guias do instrutor, na ordem da prévia (+ News, Armeiro e Documentos)", () => {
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
      "documentos",
    ]);
  });

  test("Clube de Tiro e Despachante são os próprios + News", () => {
    expect(MOBILE_GROUPS[1].tabs).toEqual(["clube", "cacnews"]);
    expect(MOBILE_GROUPS[2].tabs).toEqual(["processos", "cacnews"]);
  });

  test("Circulares não é sub-guia de nenhum grupo", () => {
    expect(MOBILE_GROUPS.flatMap((g) => g.tabs)).not.toContain("circulares");
  });

  test("groupOfTab resolve cada guia para o seu grupo (News cai no Instrutor sem grupo lembrado)", () => {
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

  test("resolveInitialGroup: grupo lembrado vale mais que a guia", () => {
    expect(resolveInitialGroup("clube", "cacnews")).toBe("clube");
    expect(resolveInitialGroup("despachante", "cacnews")).toBe("despachante");
    expect(resolveInitialGroup("instrutor", "cacnews")).toBe("instrutor");
    expect(resolveInitialGroup("clube", "guia")).toBe("clube");
  });

  test("resolveInitialGroup: sem grupo lembrado, deriva da guia", () => {
    expect(resolveInitialGroup(null, "cacnews")).toBe("instrutor");
    expect(resolveInitialGroup(null, "clube")).toBe("clube");
    expect(resolveInitialGroup(null, "processos")).toBe("despachante");
    expect(resolveInitialGroup("grupo-invalido", "clube")).toBe("clube");
    expect(resolveInitialGroup("", "processos")).toBe("despachante");
  });

  test("effectiveGroup: News aberta no Clube fica no Clube, no Despachante fica no Despachante", () => {
    expect(effectiveGroup("clube", "cacnews")).toBe("clube");
    expect(effectiveGroup("despachante", "cacnews")).toBe("despachante");
    expect(effectiveGroup("instrutor", "cacnews")).toBe("instrutor");
  });

  test("effectiveGroup: guia fora do grupo lembrado deriva da guia (ex.: troca na barra do PC)", () => {
    expect(effectiveGroup("clube", "guia")).toBe("instrutor");
    expect(effectiveGroup("despachante", "clube")).toBe("clube");
    expect(effectiveGroup("instrutor", "processos")).toBe("despachante");
  });
});
