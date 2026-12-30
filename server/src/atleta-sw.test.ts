import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Regressão 30/12/2026: no iPhone, Reativar notificações mostrava
// "SyntaxError: Unexpected identifier 'janela'" porque o clique na
// notificação usava await dentro de uma função comum do service
// worker. O arquivo inteiro deixava de carregar e nada assinava.
describe("service worker do atleta", () => {
  test("atleta-sw.js compila sem erro de sintaxe", () => {
    const fonte = readFileSync(join(import.meta.dir, "../../client/public/atleta-sw.js"), "utf8");
    expect(() => new Function(fonte)).not.toThrow();
    expect(fonte).toContain(".then(async (janelas)");
  });
});
