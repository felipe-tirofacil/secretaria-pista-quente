// Teste dos cartões de estado de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CREDENCIAMENTOS_2026, CredenciamentoView } from "./App";

const PF_2026 =
  "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026";
const ABIAT_POST = "https://www.instagram.com/p/DYFNnitkb5L/";

describe("fontes dos credenciamentos de 2026", () => {
  test("cada estado tem fonte da PF; onde o número veio da ABIAT, ela aparece como fonte secundária", () => {
    expect(CREDENCIAMENTOS_2026).toHaveLength(7);
    for (const c of CREDENCIAMENTOS_2026) {
      expect(c.fontes.length).toBeGreaterThanOrEqual(1);
      // Fonte principal sempre da PF (página-índice dos 7 editais, ou a
      // página do RJ no caso do RJ).
      expect(c.fontes[0].url).toContain("www.gov.br/pf/");
      expect(c.fontes[0].rotulo.length).toBeGreaterThan(0);
      for (const f of c.fontes) {
        expect(f.url).toMatch(/^https:\/\//);
        expect(f.rotulo.length).toBeGreaterThan(0);
      }
    }
    // Os números de inscritos/credenciados vieram da arte da ABIAT no
    // Instagram (não da PF) — só nesses 5 estados ela é fonte.
    for (const uf of ["BA", "MA", "PB", "PI", "RJ"]) {
      const c = CREDENCIAMENTOS_2026.find((x) => x.uf === uf)!;
      expect(c.fontes.some((f) => f.url === ABIAT_POST)).toBe(true);
    }
    for (const uf of ["SP", "CE"]) {
      const c = CREDENCIAMENTOS_2026.find((x) => x.uf === uf)!;
      expect(c.fontes.some((f) => f.url === ABIAT_POST)).toBe(false);
      expect(c.fontes[0].url).toBe(PF_2026);
    }
    // RJ: fonte principal é a página do RJ na PF + o PDF do resultado
    // final oficial (184 listados, 68 aptos); ABIAT só como secundária.
    const rj = CREDENCIAMENTOS_2026.find((x) => x.uf === "RJ")!;
    expect(rj.fontes[0].url).toContain("/credenciamento-iat-sr-pf-rj");
    expect(
      rj.fontes.some((f) =>
        f.url.endsWith("resultado-final-credenciamento-sr-pf-rj-2026.pdf"),
      ),
    ).toBe(true);
    expect(rj.fontes.some((f) => f.url === ABIAT_POST)).toBe(true);
  });

  test("RJ: texto corrigido — ABIAT parcial, resultado final oficial 184/68 e total acumulado de 89", () => {
    const rj = CREDENCIAMENTOS_2026.find((x) => x.uf === "RJ")!;
    expect(rj.detalhe).toContain("164 inscritos e 58 credenciados");
    expect(rj.detalhe).toContain("número parcial, anterior ao resultado final");
    expect(rj.detalhe).toContain("184 candidatos listados e 68 aptos");
    expect(rj.detalhe).toContain("89 IATs");
    expect(rj.detalhe).toContain("editais anteriores");
    // O número antigo (164/58) continua citado, mas só como o da ABIAT.
    expect(rj.detalhe).not.toMatch(/58 credenciados, segundo o calendário da ABIAT\.$/);
  });

  test("outros estados com número da ABIAT trazem a ressalva de que não é o resultado oficial da PF", () => {
    for (const uf of ["BA", "PB", "PI", "MA"]) {
      const c = CREDENCIAMENTOS_2026.find((x) => x.uf === uf)!;
      expect(c.detalhe).toContain("ABIAT");
      expect(c.detalhe).toMatch(/não (do resultado oficial )?da PF/);
    }
  });

  test("painel de detalhe do RJ mostra os links 'Ver fonte' (PF, PDF do resultado final e ABIAT)", () => {
    const html = renderToString(<CredenciamentoView ufAbertaInicial="RJ" />);
    expect(html).toContain("Ver fonte");
    expect(html).toContain("target=\"_blank\"");
    expect(html).toContain(
      "https://www.gov.br/pf/pt-br/assuntos/armas/instrutores-de-armamento-e-tiro/editais-de-credenciamento/credenciamentos-2026/credenciamento-iat-sr-pf-rj",
    );
    expect(html).toContain("resultado-final-credenciamento-sr-pf-rj-2026.pdf");
    expect(html).toContain(ABIAT_POST);
    expect(html).toContain("184 candidatos listados e 68 aptos");
    expect(html).toContain("89 IATs");
  });

  test("painel de detalhe da PB mostra 'Ver fonte' da PF e da ABIAT, com a ressalva", () => {
    const html = renderToString(<CredenciamentoView ufAbertaInicial="PB" />);
    expect(html).toContain("Ver fonte");
    expect(html).toContain(PF_2026);
    expect(html).toContain(ABIAT_POST);
    expect(html).toContain("não do resultado oficial da PF");
  });
});

describe("cartões de estado de credenciamento", () => {
  test("só a sigla da UF no cartão: cartão branco da página, círculo laranja, 3 na 1ª linha e 4 na 2ª, sem texto introdutório, título, datas ou status no cartão", () => {
    // Pedido do Felipe (2026-12-11): apagar o texto "Veja os editais..."
    // e refazer a cor dos botões para combinar com a página — cartão
    // branco com borda, como os outros cartões da Secretaria, com a
    // sigla no círculo laranja dourado. Nada de azul acinzentado.
    const html = renderToString(<CredenciamentoView />);
    // O React insere <!-- --> entre as expressões JSX; tira para comparar
    // o texto corrido.
    const texto = html.replaceAll("<!-- -->", "");
    // Texto introdutório apagado.
    expect(texto).not.toContain("Veja os editais de credenciamento");
    // Duas fileiras: 3 na primeira, 4 na segunda — sem a nuvem de pílulas.
    expect(html).toContain("grid grid-cols-3 gap-2.5");
    expect(html).toContain("grid grid-cols-4 gap-2.5");
    expect(html).not.toContain("flex flex-wrap gap-2");
    // Cartão branco da página, sem o azul acinzentado que não combinava.
    expect(html).toContain("bg-[var(--surface)]");
    expect(html).not.toContain("bg-[#54749a]");
    expect(html).not.toContain("bg-[#3f5d7d]");
    expect(html).not.toContain("bg-[#466483]");
    expect(html).not.toContain("bg-[#0b2239]");
    // Padrão: círculo laranja com a sigla.
    expect(html).toContain("bg-[var(--brand-orange)]");
    // As 7 siglas de 2026 estão na tela (dentro do círculo laranja).
    for (const uf of ["SP", "CE", "BA", "MA", "PB", "PI", "RJ"]) {
      expect(html).toContain(`>${uf}<`);
    }
    // Sem estado aberto, título, datas e status NÃO estão na tela —
    // só aparecem no detalhe, depois do clique.
    for (const nome of [
      "São Paulo — SR/PF/SP",
      "Ceará — SR/PF/CE",
      "Bahia — SR/PF/BA",
      "Maranhão — SR/PF/MA",
      "Paraíba — SR/PF/PB",
      "Piauí — SR/PF/PI",
      "Rio de Janeiro — SR/PF/RJ",
    ]) {
      expect(texto).not.toContain(nome);
    }
    expect(texto).not.toContain("Inscrições: 10 a 28/08/2026");
    expect(texto).not.toContain("Provas: 1º, 2 e 3/12/2026");
    expect(html).not.toContain("PROVAS APLICADAS");
    expect(html).not.toContain("REALIZADO");
    expect(html).not.toContain("CANCELADO");
    expect(html).not.toContain("Edital nº 001/2026");
    // O selo antigo da UF (quadrado azul-claro) continua fora.
    expect(html).not.toContain("bg-sky-100");
  });
});
