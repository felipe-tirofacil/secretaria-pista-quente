// Teste dos cartões da guia Marketing (2026-12-11): todos iniciam fechados —
// "Artes de chamada" nascia aberta porque o estado inicial era "artes".
// Nenhum cartão pode vir aberto por padrão; abrem só ao tocar.
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { MarketingView } from "./App";

describe("cartões da guia Marketing", () => {
  test("todos os cartões iniciam fechados — nenhum aberto por padrão", () => {
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <MarketingView />
      </QueryClientProvider>,
    );
    // Os 3 cartões presentes, nenhum com aria-expanded="true".
    for (const titulo of ["Artes de chamada", "Certificado", "Textos prontos"]) {
      expect(html).toContain(titulo);
    }
    expect(html).not.toContain('aria-expanded="true"');
    // O conteúdo interno (montagem etc.) tem painéis próprios, por isso o
    // teste cobra os 3 painéis das seções, pelo id: todos fechados.
    for (const key of ["artes", "certificado", "textos"]) {
      const m = html.match(
        new RegExp(`id="marketing-secao-${key}" class="[^"]*"`),
      );
      expect(m).not.toBeNull();
      expect(m![0]).toContain("grid-rows-[0fr]");
      expect(m![0]).toContain("opacity-0");
      expect(m![0]).not.toContain("grid-rows-[1fr]");
    }
  });
});
