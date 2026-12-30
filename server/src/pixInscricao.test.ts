import { describe, expect, test } from "bun:test";
import { crc16Pix, parteTiroFacilComCredito, payloadPixInscricao, validarPixClube } from "./pixInscricao";

describe("Pix da inscrição", () => {
  test("BR Code leva chave, valor exato, recebedor e CRC válido", () => {
    const p = payloadPixInscricao({ chave: "clube@exemplo.com", nome: "Clube de Tiro São Pedro", cidade: "São Pedro da Aldeia", valorCentavos: 5000, txid: "TF123" });
    expect(p).toContain("BR.GOV.BCB.PIX");
    expect(p).toContain("clube@exemplo.com");
    expect(p).toContain("540550.00");
    expect(p).toContain("CLUBE DE TIRO SAO PEDR");
    expect(p.slice(-4)).toBe(crc16Pix(p.slice(0, -4)));
  });
  test("validação da chave e do recebedor", () => {
    expect(validarPixClube("", "Clube")).toBeTruthy();
    expect(validarPixClube("chave com espaco", "Clube")).toBeTruthy();
    expect(validarPixClube("12345678000199", "")).toBeTruthy();
    expect(validarPixClube("12345678000199", "Clube de Tiro")).toBeNull();
  });
  test("crédito reduz a parte nova da Tiro Fácil na proporção do Pix", () => {
    expect(parteTiroFacilComCredito(5000, 1500, 0)).toBe(1500);
    expect(parteTiroFacilComCredito(5000, 1500, 5000)).toBe(0);
    expect(parteTiroFacilComCredito(7000, 2000, 5000)).toBe(571);
  });
});
