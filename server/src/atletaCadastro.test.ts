import { describe, expect, test } from "bun:test";
import { mudouCadastro, normalizarCadastro, validarCadastro } from "./atletaCadastro";
describe("pedido de alteração de cadastro", () => {
  test("normaliza e valida nome, WhatsApp e e-mail", () => {
    const d = normalizarCadastro({ nome: "  Felipe   Cruz ", whatsapp: "(22) 98838-8160", email: " FELIPE@EXEMPLO.COM " });
    expect(d).toEqual({ nome: "Felipe Cruz", whatsapp: "22988388160", email: "felipe@exemplo.com" });
    expect(validarCadastro(d)).toBeNull();
    expect(validarCadastro({ ...d, email: "errado" })).toContain("e-mail");
    expect(validarCadastro({ ...d, whatsapp: "123" })).toContain("WhatsApp");
  });
  test("detecta mudança real ignorando formatação", () => {
    const a = { nome: "Felipe Cruz", whatsapp: "22988388160", email: "f@e.com" };
    expect(mudouCadastro(a, normalizarCadastro({ nome: "Felipe Cruz", whatsapp: "(22) 98838-8160", email: "F@E.COM" }))).toBe(false);
    expect(mudouCadastro(a, { ...a, nome: "Felipe G. Cruz" })).toBe(true);
  });
});
