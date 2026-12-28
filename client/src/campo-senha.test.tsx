// Olho mostrar/ocultar em senha/PIN/código (Felipe, 28/12/2026):
// nasce oculto, botão não submete e anuncia o estado.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { CampoSenha } from "./CampoSenha";

describe("CampoSenha (olho mostrar/ocultar)", () => {
  test("senha nasce oculta com olho cortado e aria-pressed falso", () => {
    const html = renderToString(<CampoSenha id="x" value="abc" onChange={() => {}} className="w-full" />);
    expect(html).toContain('type="password"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="Mostrar senha"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("padding-right:3rem");
  });

  test("PIN mantém teclado numérico e rótulo próprio", () => {
    const html = renderToString(
      <CampoSenha rotuloOlho="PIN" centralizado inputMode="numeric" maxLength={6} value="1234" onChange={() => {}} />,
    );
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('aria-label="Mostrar PIN"');
    expect(html).toContain("padding-left:3rem");
  });
});
