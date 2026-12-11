// Teste dos botões de estado de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciamentoView } from "./App";

describe("botões de estado de credenciamento", () => {
  test("botõezinhos em formato de nuvem, só com o nome do estado, lado a lado; detalhe só abre ao tocar", () => {
    // Pedido do Felipe (2026-12-11, com foto dos cartões): trocar os
    // cartões grandes azul-marinho por botõezinhos em formato de
    // nuvem/pílula, só com o nome do estado, todos lado a lado.
    const html = renderToString(<CredenciamentoView />);
    // O React insere <!-- --> entre as expressões JSX; tira para comparar
    // o texto corrido.
    const texto = html.replaceAll("<!-- -->", "");
    // Nuvem de botões: flex com quebra de linha, botões redondos.
    expect(html).toContain("flex flex-wrap gap-2");
    expect(html).toContain("rounded-full");
    // Os 7 estados de 2026 continuam na tela, só com o nome.
    for (const nome of [
      "São Paulo",
      "Ceará",
      "Bahia",
      "Maranhão",
      "Paraíba",
      "Piauí",
      "Rio de Janeiro",
    ]) {
      expect(texto).toContain(nome);
    }
    // O botão não traz mais SR/PF/UF, datas nem status junto.
    expect(texto).not.toContain("São Paulo — SR/PF/SP");
    expect(texto).not.toContain("Inscrições: 10 a 28/08/2026");
    expect(html).not.toContain("PROVAS APLICADAS");
    expect(html).not.toContain("REALIZADO");
    expect(html).not.toContain("CANCELADO");
    // Os cartões grandes azul-marinho saíram.
    expect(html).not.toContain("bg-[#0b2239]");
    expect(html).not.toContain("bg-[var(--brand-orange)]");
    // O selo antigo da UF (quadrado azul-claro) continua fora.
    expect(html).not.toContain("bg-sky-100");
  });
});
