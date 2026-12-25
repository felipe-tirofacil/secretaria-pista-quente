import { describe, expect, test } from "bun:test";
import {
  SIMULADO_PRODUCTS,
  accessCodeFor,
  hashCode,
  identifyKiwifyProduct,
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
    // Sem link publico: simulado so sai do servidor com token assinado.
    expect(SIMULADO_PRODUCTS.essencial.url).toBeNull();
    expect(SIMULADO_PRODUCTS.avancado.url).toBeNull();
  });
});

describe("acesso ao simulado — codigo por compra", () => {
  test("order_ref curto vira o codigo; sem ele, deriva do order_id", () => {
    expect(accessCodeFor("ord-123", "UOcHGBY")).toBe("UOCHGBY");
    const derived = accessCodeFor("a1b2c3d4-0000-4000-8000-1234567890ab", "");
    expect(derived).toHaveLength(8);
    expect(accessCodeFor("a1b2c3d4-0000-4000-8000-1234567890ab", "")).toBe(derived);
  });
  test("hash do codigo e estavel e nao e o codigo em si", () => {
    const h = hashCode("UOCHGBY");
    expect(h).toBe(hashCode("UOCHGBY"));
    expect(h).not.toContain("UOCHGBY");
    expect(h).toHaveLength(64);
  });
});

import { emailFromVideoToken, simuladoAccessUrl, videoAccessUrl } from "./simulado";

describe("video No Dia da Prova — link temporario assinado", () => {
  test("token valido devolve o e-mail; adulterado ou expirado nao", () => {
    process.env.SESSION_SECRET = "segredo-de-teste";
    const url = videoAccessUrl("Aluno@Exemplo.com", 1_000_000);
    expect(url).toStartWith("/api/simulado/video?t=");
    const token = url!.split("t=")[1]!;
    expect(emailFromVideoToken(token, 1_000_000)).toBe("aluno@exemplo.com");
    expect(emailFromVideoToken(token + "x", 1_000_000)).toBeNull();
    expect(emailFromVideoToken(token, 1_000_000 + 3 * 60 * 60 * 1000)).toBeNull();
    expect(emailFromVideoToken("", 1_000_000)).toBeNull();
  });
});

describe("simulado pago — link temporario assinado, sem link publico", () => {
  test("url do simulado e rota do servidor com token valido", () => {
    process.env.SESSION_SECRET = "segredo-de-teste";
    const url = simuladoAccessUrl("Aluno@Exemplo.com", "essencial", 1_000_000);
    expect(url).toStartWith("/api/simulado/produto?k=essencial&t=");
    expect(url).not.toContain("muse.ai");
    const token = url!.split("t=")[1]!;
    expect(emailFromVideoToken(token, 1_000_000)).toBe("aluno@exemplo.com");
    expect(emailFromVideoToken(token, 1_000_000 + 3 * 60 * 60 * 1000)).toBeNull();
  });
});

describe("cancelamento de acesso ao simulado por e-mail (admin)", () => {
  test("cancelar corta e-mail+codigo e nao mexe em outro aluno", async () => {
    const { mkdtempSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "spq-simulado-cancel-test-"));
    const { getDb } = await import("./db");
    const schema = await import("./schema");
    const { cancelSimuladoAccessByEmail, checkSimuladoAccess } = await import("./simulado");
    const db = getDb();
    await db.insert(schema.simuladoPurchases).values([
      { email: "sem-pagamento@exemplo.com", nome: "Sem Pagamento", productKey: "combo", orderId: "pedido-cancelar", codeHash: hashCode("CODIGO1"), status: "aprovada" },
      { email: "comprador@exemplo.com", nome: "Comprador", productKey: "combo", orderId: "pedido-comprador", codeHash: hashCode("CODIGO2"), status: "aprovada" },
    ]);
    expect((await checkSimuladoAccess("sem-pagamento@exemplo.com", "CODIGO1")).ok).toBe(true);
    expect(await cancelSimuladoAccessByEmail("Sem-Pagamento@Exemplo.com")).toBe(1);
    expect((await checkSimuladoAccess("sem-pagamento@exemplo.com", "CODIGO1")).ok).toBe(false);
    expect((await checkSimuladoAccess("comprador@exemplo.com", "CODIGO2")).ok).toBe(true);
    expect(await cancelSimuladoAccessByEmail("sem-pagamento@exemplo.com")).toBe(0);
  });
});
