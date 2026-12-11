// Teste do link de primeiro acesso (bug de 11/12/2026, assessoria):
// o e-mail traz /primeiro-acesso?email=...&token=..., mas ninguém lia
// esses parâmetros — a tela sempre abria no modo login e quem ainda não
// tinha senha não conseguia entrar. O link tem que abrir direto na tela
// de criar senha, com e-mail e código já preenchidos.
import { describe, expect, test } from "bun:test";
import { parseFirstAccessLink } from "./App";

describe("link de primeiro acesso", () => {
  test("link com e-mail e token abre direto criar senha", () => {
    const r = parseFirstAccessLink(
      "?email=assessoriabelicadespachante%40gmail.com&token=abc123def456",
      "/primeiro-acesso",
    );
    expect(r.mode).toBe("criar-senha");
    expect(r.email).toBe("assessoriabelicadespachante@gmail.com");
    expect(r.token).toBe("abc123def456");
  });

  test("/primeiro-acesso sem token abre pedir o link de novo", () => {
    const r = parseFirstAccessLink("?email=a%40b.com", "/primeiro-acesso");
    expect(r.mode).toBe("primeiro-acesso");
    expect(r.email).toBe("a@b.com");
    expect(r.token).toBe("");
  });

  test("página normal sem token não muda nada (login)", () => {
    expect(parseFirstAccessLink("", "/").mode).toBeNull();
    expect(parseFirstAccessLink("?email=a%40b.com", "/").mode).toBeNull();
  });
});
