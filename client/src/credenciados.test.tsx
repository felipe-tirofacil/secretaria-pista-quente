// Teste das listas de credenciados da PF (guia Instrutor, 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciadosBotoes, CredenciadosView } from "./CredenciadosView";
import { CREDENCIADOS_IAT } from "./credenciadosIat";
import { CREDENCIADOS_PSI } from "./credenciadosPsi";
import { MAPA_BRASIL } from "./mapaBrasil";

describe("listas de credenciados da PF", () => {
  test("mapa tem os 27 estados", () => {
    expect(MAPA_BRASIL.length).toBe(27);
    expect(new Set(MAPA_BRASIL.map((e) => e.uf)).size).toBe(27);
    for (const e of MAPA_BRASIL) expect(e.d.length).toBeGreaterThan(10);
  });

  test("IAT: 27 estados, registros com nome e fonte", () => {
    expect(CREDENCIADOS_IAT.estados.length).toBe(27);
    const total = CREDENCIADOS_IAT.estados.reduce((n, e) => n + e.registros.length, 0);
    expect(total).toBeGreaterThan(1000);
    for (const e of CREDENCIADOS_IAT.estados) {
      for (const r of e.registros) expect(r.nome.trim().length).toBeGreaterThan(0);
    }
    const rj = CREDENCIADOS_IAT.estados.find((e) => e.uf === "RJ")!;
    expect(rj.fonte).toContain("gov.br");
    expect(rj.registros.some((r) => r.nome.includes("FELIPE GUIMAR"))).toBe(true);
  });

  test("psicólogos: 27 estados, registros com nome e CRP", () => {
    expect(CREDENCIADOS_PSI.estados.length).toBe(27);
    const total = CREDENCIADOS_PSI.estados.reduce((n, e) => n + e.registros.length, 0);
    expect(total).toBeGreaterThan(1000);
    const sp = CREDENCIADOS_PSI.estados.find((e) => e.uf === "SP")!;
    expect(sp.fonte).toContain("gov.br");
    expect(sp.registros.length).toBeGreaterThan(100);
  });

  test("botões renderizam os dois nomes", () => {
    const html = renderToString(<CredenciadosBotoes onAbrir={() => {}} />);
    expect(html).toContain("Instrutores credenciados");
    expect(html).toContain("Psicólogos credenciados");
  });

  test("vista de IAT renderiza mapa e botões dos estados", () => {
    const html = renderToString(<CredenciadosView tipo="iat" onVoltar={() => {}} />).replace(
      /<!-- -->/g,
      "",
    );
    expect(html).toContain("Instrutores credenciados");
    expect(html).toContain("Mapa do Brasil");
    expect(html).toContain("RJ · 89/101");
    expect(html).toContain("SP · 168/875");
    expect(html).toContain("89/101");
    expect(html).toContain("Número em cada estado: instrutores / psicólogos");
    expect(html).toContain("1.559 instrutores");
    expect(html).toContain("2.812 psicólogos");
    expect(html).toContain("Fonte: Polícia Federal");
  });

  test("vista de psicólogos renderiza o título certo", () => {
    const html = renderToString(<CredenciadosView tipo="psi" onVoltar={() => {}} />);
    expect(html).toContain("Psicólogos credenciados");
    expect(html).toContain("Mapa do Brasil");
  });
});
