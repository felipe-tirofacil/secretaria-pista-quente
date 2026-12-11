// Teste dos cartões de estado de credenciamento (guia Credenciamento,
// 2026-12-11).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CredenciamentoView } from "./App";

describe("cartões de estado de credenciamento", () => {
  test("padrão anterior reduzido: cartão azul-marinho compacto, 2 por linha, círculo laranja com a UF, título branco centralizado", () => {
    // Pedido do Felipe (2026-12-11): a nuvem de pílulas ficou feia —
    // manter o padrão do botão/cartão de antes (azul-marinho, círculo
    // laranja em cima, título branco centralizado), porém reduzido.
    const html = renderToString(<CredenciamentoView />);
    // O React insere <!-- --> entre as expressões JSX; tira para comparar
    // o texto corrido.
    const texto = html.replaceAll("<!-- -->", "");
    // Grade compacta: 2 colunas, sem a nuvem de pílulas.
    expect(html).toContain("grid grid-cols-2 gap-2.5");
    expect(html).not.toContain("flex flex-wrap gap-2");
    // Padrão anterior: cartão azul-marinho cheio, círculo laranja.
    expect(html).toContain("bg-[#0b2239]");
    expect(html).toContain("bg-[var(--brand-orange)]");
    // Os 7 estados de 2026 continuam na tela, com o título completo.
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
    // Datas e status continuam no cartão (versão reduzida, não só o nome).
    expect(texto).toContain("Inscrições: 10 a 28/08/2026");
    expect(html).toContain("PROVAS APLICADAS");
    expect(html).toContain("REALIZADO");
    expect(html).toContain("CANCELADO");
    // O detalhe só abre ao tocar: sem estado aberto, o detalhe do edital
    // não está na tela.
    expect(html).not.toContain("Edital nº 001/2026");
    // O selo antigo da UF (quadrado azul-claro) continua fora.
    expect(html).not.toContain("bg-sky-100");
  });
});
