// Teste dos cartões dos estados de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciamentoView } from "./App";

describe("cartões dos estados de credenciamento", () => {
  test("cartões no padrão dos botões de credenciados: azul-marinho, UF em círculo laranja, título branco centralizado", () => {
    // Pedido do Felipe (2026-12-11, com foto da tela "Últimos
    // credenciamentos"): os cartões de estado (SP, CE, BA etc.) no mesmo
    // padrão visual dos botões de Instrutores/Psicólogos credenciados da
    // guia Instrutor.
    const html = renderToString(<CredenciamentoView />);
    // O React insere <!-- --> entre as expressões JSX; tira para comparar
    // o texto corrido.
    const texto = html.replaceAll("<!-- -->", "");
    // Cartão azul-marinho cheio, igual ao dos botões de credenciados.
    expect(html).toContain("bg-[#0b2239]");
    // Sigla da UF em círculo laranja em cima.
    expect(html).toContain("bg-[var(--brand-orange)]");
    // Título branco centralizado.
    expect(html).toContain("text-center");
    expect(html).toContain("text-white");
    // Os 7 estados de 2026 continuam na tela.
    for (const nome of [
      "São Paulo — SR/PF/SP",
      "Ceará — SR/PF/CE",
      "Bahia — SR/PF/BA",
      "Maranhão — SR/PF/MA",
      "Paraíba — SR/PF/PB",
      "Piauí — SR/PF/PI",
      "Rio de Janeiro — SR/PF/RJ",
    ]) {
      expect(texto).toContain(nome);
    }
    // O selo antigo da UF (quadrado azul-claro) saiu.
    expect(html).not.toContain("bg-sky-100");
    // Datas e status continuam no cartão.
    expect(texto).toContain("Inscrições: 10 a 28/08/2026");
    expect(html).toContain("PROVAS APLICADAS");
    expect(html).toContain("REALIZADO");
    expect(html).toContain("CANCELADO");
  });
});
