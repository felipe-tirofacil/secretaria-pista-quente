import { describe, expect, test } from "bun:test";
process.env.SESSION_SECRET = "segredo-de-teste-simulado";
import {
  SIMULADO_PRODUCTS,
  accessCodeFor,
  emailFromVideoToken,
  hashCode,
  identifyKiwifyProduct,
  videoAccessUrl,
} from "./simulado";

describe("acesso ao simulado — identificacao do produto no webhook", () => {
  test("nomes oficiais da Kiwify mapeiam para o produto certo", () => {
    expect(identifyKiwifyProduct("Simulado Essencial — 250 Questões")).toBe("essencial");
    expect(identifyKiwifyProduct("Simulado Avançado — 250 Questões Difíceis")).toBe("avancado");
    expect(identifyKiwifyProduct("Passo a passo do que fazer no dia da prova - Vídeo didático")).toBe("video");
    expect(identifyKiwifyProduct("Combo Tiro Fácil — Simulado Completo + Vídeo")).toBe("combo");
    expect(identifyKiwifyProduct("Página de Agendamentos Tiro Fácil")).toBe("assinatura");
  });
  test("nome desconhecido ou vazio nao vira simulado nem assinatura", () => {
    expect(identifyKiwifyProduct("Produto qualquer")).toBeNull();
    expect(identifyKiwifyProduct("")).toBeNull();
  });
  test("Combo libera os 3 produtos; avulso libera so o dele", () => {
    expect(SIMULADO_PRODUCTS.combo.grants).toEqual(["essencial", "avancado", "video"]);
    expect(SIMULADO_PRODUCTS.essencial.grants).toEqual(["essencial"]);
    expect(SIMULADO_PRODUCTS.video.url).toBeNull();
    expect(SIMULADO_PRODUCTS.essencial.url).toContain("muse.ai");
    expect(SIMULADO_PRODUCTS.avancado.url).toContain("muse.ai");
  });
});

describe("acesso ao simulado — codigo por compra", () => {
  test("order_ref curto vira o codigo; sem ele, deriva do order_id", () => {
    expect(accessCodeFor("ord-123", "UOcHGBY")).toBe("UOCHGBY");
    const derived = accessCodeFor("a1b2c3d4-0000-4000-8000-1234567890ab", "");
    expect(derived).toHaveLength(8);
    expect(accessCodeFor("a1b2c3d4-0000-4000-8000-1234567890ab", "")).toBe(derived);
  });
  test("token do video valida o e-mail, expira e rejeita adulteracao", () => {
    const now = Date.now();
    const url = videoAccessUrl("Aluno@Exemplo.com", now);
    expect(url).toStartWith("/api/simulado/video?t=");
    const token = url!.split("t=")[1]!;
    expect(emailFromVideoToken(token, now)).toBe("aluno@exemplo.com");
    expect(emailFromVideoToken(token, now + 3 * 60 * 60 * 1000)).toBeNull();
    expect(emailFromVideoToken(token + "x", now)).toBeNull();
    expect(emailFromVideoToken("", now)).toBeNull();
  });
  test("hash do codigo e estavel e nao e o codigo em si", () => {
    const h = hashCode("UOCHGBY");
    expect(h).toBe(hashCode("UOCHGBY"));
    expect(h).not.toContain("UOCHGBY");
    expect(h).toHaveLength(64);
  });
});
