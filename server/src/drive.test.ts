// Testes do Google Drive do despachante (funcoes puras de drive.ts).
// Nao tocam no Google de verdade: sem credenciais, nada de rede.
import { describe, expect, test } from "bun:test";
import {
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_SCOPE,
  clientFolderName,
  decryptRefreshToken,
  driveAuthUrl,
  encryptRefreshToken,
  sanitizeDriveFileName,
  signDriveState,
  uploadClientDocument,
  verifyDriveState,
} from "./drive";

process.env.SESSION_SECRET = "segredo-de-teste-drive";

describe("nomes de pasta e arquivo", () => {
  test("pasta do cliente: nome — servico", () => {
    expect(clientFolderName("Maria Silva", "CR")).toBe("Maria Silva — CR");
    expect(clientFolderName("João  da  Silva", "Renovação de CRAF")).toBe(
      "João da Silva — Renovação de CRAF",
    );
  });
  test("arquivo renomeado pelo item do checklist", () => {
    expect(sanitizeDriveFileName("Certidão Federal", "foto.jpg")).toBe("certidao-federal.jpg");
    expect(sanitizeDriveFileName("RG / CNH", "doc.PDF")).toBe("rg-cnh.pdf");
    expect(sanitizeDriveFileName("Comprovante de residência", "scan.png")).toBe(
      "comprovante-de-residencia.png",
    );
  });
});

describe("state do OAuth", () => {
  test("assinado e verificado volta o e-mail; adulterado ou expirado nao", () => {
    const state = signDriveState("despachante@exemplo.com");
    expect(verifyDriveState(state)).toBe("despachante@exemplo.com");
    expect(verifyDriveState(`${state}x`)).toBeNull();
    expect(verifyDriveState("lixo")).toBeNull();
  });
});

describe("refresh token cifrado", () => {
  test("cifra e decifra; texto cifrado nao contem o token", () => {
    const token = "1//refresh-token-secreto-123";
    const enc = encryptRefreshToken(token);
    expect(enc).not.toContain(token);
    expect(decryptRefreshToken(enc)).toBe(token);
    expect(() => decryptRefreshToken("invalido")).toThrow();
  });
});

describe("upload para o Drive (fetch simulado)", () => {
  test("cria pasta raiz, pasta do cliente e sobe o arquivo renomeado", async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const bodyText =
        init?.body instanceof Buffer ? init.body.toString("utf8") : typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method: init?.method ?? "GET", body: bodyText });
      const u = new URL(url);
      if (u.pathname === "/drive/v3/files" && (init?.method ?? "GET") === "GET") {
        return new Response(JSON.stringify({ files: [] }), { status: 200 });
      }
      if (u.pathname === "/drive/v3/files") {
        return new Response(JSON.stringify({ id: "pasta-1" }), { status: 200 });
      }
      if (u.pathname === "/upload/drive/v3/files") {
        return new Response(
          JSON.stringify({ id: "arq-1", name: "certidao-federal.pdf", webViewLink: "https://drive.google.com/file/d/arq-1/view" }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;
    try {
      const res = await uploadClientDocument("token-teste", {
        cliente: "Maria Silva",
        servico: "CR",
        item: "Certidão Federal",
        filename: "certidao.pdf",
        mimeType: "application/pdf",
        bytes: new Uint8Array([37, 80, 68, 70]),
      });
      expect(res.fileName).toBe("certidao-federal.pdf");
      expect(res.folderName).toBe("Maria Silva — CR");
      expect(res.webViewLink).toContain("drive.google.com");
      const created = calls.filter((c) => c.method === "POST" && c.url.includes("/drive/v3/files"));
      expect(created.some((c) => c.body.includes(`"name":"${DRIVE_ROOT_FOLDER_NAME}"`))).toBe(true);
      expect(created.some((c) => c.body.includes("Maria Silva — CR"))).toBe(true);
      const upload = calls.find((c) => c.url.includes("/upload/drive/v3/files"));
      expect(upload?.body).toContain("certidao-federal.pdf");
      expect(upload?.body).toContain("pasta-1");
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe("URL de autorizacao do Google", () => {
  test("escopo minimo drive.file, acesso offline e consentimento", () => {
    process.env.GOOGLE_DRIVE_CLIENT_ID = "id-de-teste.apps.googleusercontent.com";
    const u = new URL(driveAuthUrl("despachante@exemplo.com"));
    expect(u.hostname).toBe("accounts.google.com");
    expect(u.searchParams.get("scope")).toBe(DRIVE_SCOPE);
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("client_id")).toBe("id-de-teste.apps.googleusercontent.com");
    expect(verifyDriveState(u.searchParams.get("state") ?? "")).toBe("despachante@exemplo.com");
  });
});
