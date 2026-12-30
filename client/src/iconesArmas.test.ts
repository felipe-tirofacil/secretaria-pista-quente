// Ícone da arma no cartão da guia Armas (30/12/2026, pedido do
// Felipe): mapeia categoria guardada e texto do tipo lido do CRAF.
import { describe, expect, test } from "bun:test";
import { tipoIconeArma } from "./IconesArmas";

describe("tipoIconeArma", () => {
  test("categoria guardada manda", () => {
    expect(tipoIconeArma("pistola", "")).toBe("pistola");
    expect(tipoIconeArma("revolver", "")).toBe("revolver");
    expect(tipoIconeArma("carabina-fuzil", "")).toBe("carabina-fuzil");
    expect(tipoIconeArma("espingarda", "")).toBe("espingarda");
  });
  test("texto do CRAF quando a categoria não vem", () => {
    expect(tipoIconeArma("", "PISTOLA SEMIAUTOMATICA")).toBe("pistola");
    expect(tipoIconeArma("", "REVÓLVER")).toBe("revolver");
    expect(tipoIconeArma("", "CARABINA FUZIL")).toBe("carabina-fuzil");
    expect(tipoIconeArma("", "FUZIL")).toBe("carabina-fuzil");
    expect(tipoIconeArma("", "ESPINGARDA")).toBe("espingarda");
  });
  test("sem tipo reconhecido volta vazio (reserva é o alvo)", () => {
    expect(tipoIconeArma("", "")).toBe("");
    expect(tipoIconeArma(null, null)).toBe("");
    expect(tipoIconeArma("outra", "ARMA DE FOGO")).toBe("");
  });
});
