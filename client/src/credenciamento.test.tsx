// Teste dos cartões de estado de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciamentoView } from "./App";

describe("cartões de estado de credenciamento", () => {
  test("só a sigla da UF no cartão: azul-marinho compacto, círculo laranja, sem título, datas ou status no cartão", () => {
    // Pedido do Felipe (2026-12-11): deixar menor ainda — o cartão
    // mostra SÓ a sigla da UF, no mesmo padrão (azul-marinho, círculo
    // laranja). Título, datas e status só aparecem quando clica e abre
    // o detalhe.
    const html = renderToString(<CredenciamentoView />);
    // O React insere <!-- --> entre as expressões JSX; tira para comparar
    // o texto corrido.
    const texto = html.replaceAll("<!-- -->", "");
    // Grade compacta: 3 colunas, sem a nuvem de pílulas.
    expect(html).toContain("grid grid-cols-3 gap-2.5");
    expect(html).not.toContain("flex flex-wrap gap-2");
    // Padrão anterior: cartão azul-marinho cheio, círculo laranja.
    expect(html).toContain("bg-[#0b2239]");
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
