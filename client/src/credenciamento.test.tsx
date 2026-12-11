// Teste dos cartões de estado de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciamentoView } from "./App";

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
