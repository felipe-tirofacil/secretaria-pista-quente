// Categorias de armas da campanha — a regra de classificação
// (espelho de server/src/categoriasArmas.ts; o servidor é a
// autoridade). Casos que o Felipe validou em 11/12/2026.
import { describe, expect, test } from "bun:test";
import {
  classificarArma,
  normalizarCalibre,
  type AjusteCalibre,
} from "./categoriasArmas";

describe("normalizarCalibre", () => {
  test("aceita as grafias que o atirador digita", () => {
    expect(normalizarCalibre("9 mm")).toBe("9mm");
    expect(normalizarCalibre("9x19")).toBe("9mm");
    expect(normalizarCalibre(".38 SPL")).toBe(".38 SPL");
    expect(normalizarCalibre("38 special")).toBe(".38 SPL");
    expect(normalizarCalibre("357 mag")).toBe(".357 Magnum");
    expect(normalizarCalibre("cal.12")).toBe("12");
    expect(normalizarCalibre("22lr")).toBe(".22 LR");
  });
  test("desconhecido volta vazio", () => {
    expect(normalizarCalibre("xyz")).toBe("");
    expect(normalizarCalibre("")).toBe("");
  });
});

describe("classificarArma — arma curta", () => {
  test("9mm na pistola é RESTRITA (não caia na regra antiga)", () => {
    expect(classificarArma("pistola", "", "9mm")).toBe("Pistola — Calibre Restrito");
    expect(classificarArma("pistola", "", "9x19")).toBe("Pistola — Calibre Restrito");
  });
  test(".38 TPC na pistola é permitido (até 407 J)", () => {
    expect(classificarArma("pistola", "", ".38 TPC")).toBe("Pistola — Calibre Permitido");
    expect(classificarArma("revolver", "", ".38 SPL")).toBe("Revólver — Calibre Permitido");
    expect(classificarArma("pistola", "", ".380 ACP")).toBe("Pistola — Calibre Permitido");
  });
  test(".357 no revólver é restrito", () => {
    expect(classificarArma("revolver", "", ".357 Magnum")).toBe("Revólver — Calibre Restrito");
  });
});

describe("classificarArma — .22 tem categoria própria", () => {
  test(".22 LR em qualquer arma vai para .22", () => {
    expect(classificarArma("pistola", "", ".22 LR")).toBe(".22");
    expect(classificarArma("revolver", "", "22")).toBe(".22");
    expect(classificarArma("carabina", "semi", ".22 LR")).toBe(".22");
    expect(classificarArma("carabina", "repeticao", ".22 LR")).toBe(".22");
  });
});

describe("classificarArma — arma longa", () => {
  test("carabina semiautomática é restrita, exceto .22 LR", () => {
    expect(classificarArma("carabina", "semi", ".38 SPL")).toBe("Carabina/Fuzil — Calibre Restrito");
    expect(classificarArma("carabina", "semi", "9mm")).toBe("Carabina/Fuzil — Calibre Restrito");
  });
  test(".357 na carabina de repetição é permitido (o mesmo .357 do revólver)", () => {
    expect(classificarArma("carabina", "repeticao", ".357 Magnum")).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
    expect(classificarArma("carabina", "repeticao", "9mm")).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
  });
  test("5.56 na carabina de repetição é restrito (acima de 1.620 J)", () => {
    expect(classificarArma("carabina", "repeticao", "5.56")).toBe(
      "Carabina/Fuzil — Calibre Restrito",
    );
  });
  test("carabina sem ação informada fica sem categoria", () => {
    expect(classificarArma("carabina", "", ".38 SPL")).toBe("Sem categoria");
  });
  test("espingarda de repetição 12 é permitida; semiautomática é restrita", () => {
    expect(classificarArma("espingarda", "repeticao", "12")).toBe(
      "Espingarda — Calibre Permitido",
    );
    expect(classificarArma("espingarda", "semi", "12")).toBe("Espingarda — Calibre Restrito");
  });
  test("calibre fora da tabela fica sem categoria, nunca é chutado", () => {
    expect(classificarArma("carabina", "repeticao", ".44 Magnum")).toBe("Sem categoria");
    expect(classificarArma("pistola", "", ".44-40")).toBe("Sem categoria");
  });
});

describe("classificarArma — ajuste do instrutor vence a tabela", () => {
  const ajustes: AjusteCalibre[] = [
    { calibre: ".44 Magnum", contexto: "longa_repeticao", classe: "permitido" },
    { calibre: "9mm", contexto: "curta", classe: "permitido" },
  ];
  test("ajuste de carabina libera o .44 Magnum", () => {
    expect(classificarArma("carabina", "repeticao", ".44 Magnum", ajustes)).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
  });
  test("ajuste de arma curta não vaza para a carabina", () => {
    expect(classificarArma("pistola", "", "9mm", ajustes)).toBe("Pistola — Calibre Permitido");
    expect(classificarArma("carabina", "repeticao", "9mm", ajustes)).toBe(
      "Carabina/Fuzil — Calibre Permitido",
    );
  });
});
