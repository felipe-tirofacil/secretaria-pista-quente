// Teste das listas de credenciados da PF (guia Instrutor, 2026-12-11).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { CredenciadosBotoes, CredenciadosView } from "./CredenciadosView";
import { CREDENCIADOS_IAT } from "./credenciadosIat";
import { CREDENCIADOS_PSI } from "./credenciadosPsi";
import { CREDENCIADOS_ARMEIROS } from "./credenciadosArmeiros";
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

  test("botões renderizam os três nomes", () => {
    const html = renderToString(<CredenciadosBotoes onAbrir={() => {}} />);
    expect(html).toContain("Instrutores credenciados");
    expect(html).toContain("Psicólogos credenciados");
    expect(html).toContain("Armeiros licenciados");
  });

  test("botões limpos: só título e ícone, sem texto explicativo", () => {
    // Pedido do Felipe (2026-12-11): padrão limpo dos demais cartões.
    const html = renderToString(<CredenciadosBotoes onAbrir={() => {}} />);
    expect(html).not.toContain("IATs credenciados pela PF, por estado");
    expect(html).not.toContain("Psicólogos credenciados pela PF, por estado");
  });

  test("Guia do instrutor: sem as pílulas de contagem e sem descrição nas categorias", () => {
    // Pedido do Felipe (2026-12-11): apagar "8 categorias" e
    // "70 perguntas e respostas" do layout; os cartões das categorias
    // mostram só título e ícone, sem descrição nem contagem.
    const src = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    const inicio = src.indexOf("function GuideView()");
    expect(inicio).toBeGreaterThan(-1);
    // Fim do corpo: a próxima função — pode ser `function` ou
    // `export function` (CredenciamentoView é exportado desde 2026-12-11
    // para o teste dos cartões de estado).
    const candidatos = [src.indexOf("\nfunction ", inicio + 1), src.indexOf("\nexport function ", inicio + 1)].filter((i) => i !== -1);
    const fim = candidatos.length > 0 ? Math.min(...candidatos) : -1;
    const corpo = src.slice(inicio, fim === -1 ? undefined : fim);
    expect(corpo).not.toContain("categorias");
    expect(corpo).not.toContain("perguntas e respostas");
    expect(corpo).not.toContain("{meta.desc}");
    // A pílula de contagem por categoria ("N perguntas") também saiu.
    expect(corpo).not.toContain("? \"pergunta\" : \"perguntas\"");
  });

  test("botões lado a lado no topo, inclusive no celular, com visual próprio", () => {
    // Pedido do Felipe (2026-12-11): Instrutores e Psicólogos lado a lado
    // no topo, um ao lado do outro, com botão diferente dos demais. O 3º
    // botão, Armeiros, entrou no mesmo padrão em 2026-12-11.
    const html = renderToString(<CredenciadosBotoes onAbrir={() => {}} />);
    // 3 colunas sempre — sem "sm:" (antes era só a partir de 640 px e no
    // celular ficava um embaixo do outro).
    expect(html).toContain("grid grid-cols-3");
    expect(html).not.toContain("sm:grid-cols-3");
    expect(html).not.toContain("grid grid-cols-2");
    // Visual próprio: cartão azul-marinho cheio, diferente dos cartões
    // brancos horizontais dos demais itens da Guia.
    expect(html).toContain("bg-[#0b2239]");
    // Ícone em círculo laranja em cima, título centralizado.
    expect(html).toContain("bg-[var(--brand-orange)]");
    expect(html).toContain("text-center");
  });

  test("vista de IAT renderiza mapa e botões dos estados", () => {
    const html = renderToString(<CredenciadosView tipo="iat" onVoltar={() => {}} />).replace(
      /<!-- -->/g,
      "",
    );
    expect(html).toContain("Instrutores credenciados");
    expect(html).toContain("Mapa do Brasil");
    expect(html).toContain("RJ · 89/101/28");
    expect(html).toContain("SP · 168/875/100");
    expect(html).toContain("89/101/28");
    expect(html).toContain(
      "Número em cada estado: instrutores / psicólogos / armeiros",
    );
    expect(html).toContain("1.559 instrutores");
    expect(html).toContain("2.812 psicólogos");
    expect(html).toContain("636 armeiros");
    expect(html).toContain("Fonte: Polícia Federal");
  });

  test("vista de psicólogos renderiza o título certo", () => {
    const html = renderToString(<CredenciadosView tipo="psi" onVoltar={() => {}} />);
    expect(html).toContain("Psicólogos credenciados");
    expect(html).toContain("Mapa do Brasil");
  });

  test("armeiros: 27 estados, 636 registros, RJ com 28 (arquivo -2)", () => {
    expect(CREDENCIADOS_ARMEIROS.estados.length).toBe(27);
    const total = CREDENCIADOS_ARMEIROS.estados.reduce(
      (n, e) => n + e.registros.length,
      0,
    );
    expect(total).toBe(636);
    for (const e of CREDENCIADOS_ARMEIROS.estados) {
      for (const r of e.registros) expect(r.nome.trim().length).toBeGreaterThan(0);
    }
    const rj = CREDENCIADOS_ARMEIROS.estados.find((e) => e.uf === "RJ")!;
    expect(rj.registros.length).toBe(28);
    expect(rj.fonte).toContain("gov.br/pf/pt-br/assuntos/armas/armeiros");
    const rs = CREDENCIADOS_ARMEIROS.estados.find((e) => e.uf === "RS")!;
    expect(rs.registros.length).toBe(107);
    const sp = CREDENCIADOS_ARMEIROS.estados.find((e) => e.uf === "SP")!;
    expect(sp.registros.length).toBe(100);
  });

  test("armeiros: nenhum CPF republicado em nenhum registro", () => {
    // O arquivo do RS traz coluna de CPF; ela foi descartada na extração.
    const bruto = JSON.stringify(CREDENCIADOS_ARMEIROS);
    expect(bruto).not.toMatch(/\d{3}\.\d{3}\.\d{3}-\d{2}/);
    expect(bruto.toLowerCase()).not.toContain('"cpf"');
  });

  test("vista de armeiros renderiza mapa, contagem e um cartão", () => {
    const html = renderToString(<CredenciadosView tipo="arm" onVoltar={() => {}} />).replace(
      /<!-- -->/g,
      "",
    );
    expect(html).toContain("Armeiros licenciados");
    expect(html).toContain("Mapa do Brasil");
    expect(html).toContain("SP · 168/875/100");
    expect(html).toContain("636 armeiros");
  });

  test("GuideView: nenhum hook depois do retorno condicional de credenciados", () => {
    // Regressão de 2026-12-11: o `if (credenciados) return ...` ficava
    // entre dois useState em GuideView; ao tocar no botão o React
    // chamava menos hooks que no render anterior e desmontava o app
    // inteiro (tela vazia, sem error boundary). Todos os hooks de
    // GuideView têm de vir antes desse retorno.
    const src = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    const inicio = src.indexOf("function GuideView()");
    expect(inicio).toBeGreaterThan(-1);
    // Fim do corpo: a próxima função — pode ser `function` ou
    // `export function` (CredenciamentoView é exportado desde 2026-12-11
    // para o teste dos cartões de estado).
    const candidatos = [src.indexOf("\nfunction ", inicio + 1), src.indexOf("\nexport function ", inicio + 1)].filter((i) => i !== -1);
    const fim = candidatos.length > 0 ? Math.min(...candidatos) : -1;
    const corpo = src.slice(inicio, fim === -1 ? undefined : fim);
    const retorno = corpo.indexOf("\n  if (credenciados) {");
    expect(retorno).toBeGreaterThan(-1);
    const depois = corpo.slice(retorno);
    expect(depois).not.toMatch(/use(?:State|Memo|Effect|Ref|Callback)\b/);
  });
});
