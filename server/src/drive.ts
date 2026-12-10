// ---------------------------------------------------------------------------
// Google Drive do despachante — conexao OAuth por assinante + upload dos
// anexos do cliente da pagina do despachante.
//
// Desenho aprovado pelo Felipe (07/12/2026): o despachante conecta o Drive
// DELE sozinho, em um toque, autorizando so a pasta da Tiro Facil; no
// primeiro anexo a pasta e criada automaticamente no Drive dele,
// organizada por cliente e servico, com o arquivo renomeado pelo item do
// checklist; os documentos ficam na conta dele, nao na do Felipe; sem
// conexao, a pagina continua funcionando com envio pelo WhatsApp.
//
// Detalhes de implementacao:
//  - Escopo minimo: https://www.googleapis.com/auth/drive.file — o app
//    so enxerga/cria arquivos e pastas que ELE criou. A pasta raiz
//    "Tiro Facil" e criada pelo app no primeiro connect; tudo fica
//    dentro dela. Nenhum outro arquivo do Drive do despachante e visivel.
//  - OAuth 2.0 do Google (sem SDK, so fetch): precisa das credenciais do
//    app Tiro Facil no Google Cloud (GOOGLE_DRIVE_CLIENT_ID e
//    GOOGLE_DRIVE_CLIENT_SECRET, variaveis do Railway). Sem elas, o
//    status devolve configured:false e o botao mostra que falta a
//    configuracao — nada quebra.
//  - O refresh token fica cifrado (AES-256-GCM, chave = SHA-256 do
//    SESSION_SECRET) na tabela dispatcher_drive_connections. Se o
//    SESSION_SECRET mudar, os tokens cifrados deixam de abrir e o
//    despachante precisa conectar de novo (o status mostra desconectado).
//  - O `state` do OAuth e assinado com HMAC-SHA256 (SESSION_SECRET) e
//    tem validade de 10 minutos, para ninguem concluir o fluxo por
//    outra conta.
//  - Upload publico (cliente sem login): POST
//    /api/public/despachante/:slug/anexo — o slug identifica DE QUAL
//    despachante e a pagina; sem conexao dele, devolve
//    {ok:true, driveConnected:false} e o cliente mantem a previa local
//    + WhatsApp, como hoje.
// ---------------------------------------------------------------------------
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_ROOT_FOLDER_NAME = "Tiro Fácil";
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3/files";

export function driveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_DRIVE_CLIENT_ID && process.env.GOOGLE_DRIVE_CLIENT_SECRET);
}

export function driveRedirectUri(): string {
  const base = (process.env.BASE_URL ?? "https://secretaria.tirofacil.com.br").replace(/\/$/, "");
  return `${base}/api/drive/callback`;
}

function encryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (!secret) throw new Error("SESSION_SECRET nao configurado");
  return createHash("sha256").update(secret).digest();
}

/** Cifra o refresh token: "ivHex:cipherHex:tagHex". */
export function encryptRefreshToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${ct.toString("hex")}:${cipher.getAuthTag().toString("hex")}`;
}

export function decryptRefreshToken(enc: string): string {
  const parts = enc.split(":");
  if (parts.length !== 3) throw new Error("token cifrado invalido");
  const [ivHex, ctHex, tagHex] = parts;
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(ctHex, "hex")), decipher.final()]).toString("utf8");
}

/** Assina o state do OAuth: base64(payload).base64(hmac). Expira em 10 min. */
export function signDriveState(email: string): string {
  const secret = process.env.SESSION_SECRET ?? "";
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + 10 * 60 * 1000 }), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDriveState(state: string): string | null {
  try {
    const secret = process.env.SESSION_SECRET ?? "";
    const [payload, sig] = state.split(".");
    if (!payload || !sig) return null;
    const expected = createHmac("sha256", secret).update(payload).digest("base64url");
    const sigBuf = Buffer.from(sig, "base64url");
    const expBuf = Buffer.from(expected, "base64url");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { email?: unknown; exp?: unknown };
    if (typeof data.email !== "string" || typeof data.exp !== "number") return null;
    if (Date.now() > data.exp) return null;
    return data.email;
  } catch {
    return null;
  }
}

export function driveAuthUrl(email: string): string {
  const u = new URL(GOOGLE_AUTH_URL);
  u.searchParams.set("client_id", process.env.GOOGLE_DRIVE_CLIENT_ID ?? "");
  u.searchParams.set("redirect_uri", driveRedirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", DRIVE_SCOPE);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", signDriveState(email));
  return u.toString();
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

async function postForm(url: string, params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  return (await res.json().catch(() => ({}))) as TokenResponse;
}

export async function exchangeDriveCode(code: string): Promise<{ accessToken: string; refreshToken: string }> {
  const data = await postForm(GOOGLE_TOKEN_URL, {
    code,
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
    redirect_uri: driveRedirectUri(),
    grant_type: "authorization_code",
  });
  if (!data.access_token || !data.refresh_token) {
    throw new Error(`Google nao devolveu os tokens (${data.error ?? "erro desconhecido"})`);
  }
  return { accessToken: data.access_token, refreshToken: data.refresh_token };
}

export async function refreshDriveAccessToken(refreshToken: string): Promise<string> {
  const data = await postForm(GOOGLE_TOKEN_URL, {
    refresh_token: refreshToken,
    client_id: process.env.GOOGLE_DRIVE_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_DRIVE_CLIENT_SECRET ?? "",
    grant_type: "refresh_token",
  });
  if (!data.access_token) throw new Error(`Nao foi possivel renovar o acesso ao Drive (${data.error ?? "erro desconhecido"})`);
  return data.access_token;
}

export async function revokeDriveToken(token: string): Promise<void> {
  try {
    await postForm(GOOGLE_REVOKE_URL, { token });
  } catch {
    // Revogar e melhor esforco: mesmo que falhe, a conexao e apagada
    // aqui e o token deixa de ser usado.
  }
}

export async function driveAccountEmail(accessToken: string): Promise<string> {
  const res = await fetch(GOOGLE_USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new Error("Nao foi possivel ler a conta Google conectada");
  const data = (await res.json()) as { email?: string };
  return data.email ?? "";
}

async function driveFetch(accessToken: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${DRIVE_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, ...(init?.headers ?? {}) },
  });
}

/** Procura uma pasta pelo nome dentro do pai; cria se nao existir. */
export async function ensureDriveFolder(accessToken: string, name: string, parentId: string | null): Promise<string> {
  const q = [
    `name = '${name.replace(/'/g, "\\'")}'`,
    "mimeType = 'application/vnd.google-apps.folder'",
    "trashed = false",
    parentId ? `'${parentId}' in parents` : "'root' in parents",
  ].join(" and ");
  const list = await driveFetch(accessToken, `/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`);
  const found = (await list.json().catch(() => ({ files: [] }))) as { files?: { id: string }[] };
  if (found.files?.[0]?.id) return found.files[0].id;
  const created = await driveFetch(accessToken, "/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  const data = (await created.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!data.id) throw new Error(`Nao foi possivel criar a pasta "${name}" no Drive (${data.error?.message ?? "erro desconhecido"})`);
  return data.id;
}

/** Nome da pasta do cliente: "Maria Silva — CR" (sem caracteres proibidos). */
export function clientFolderName(cliente: string, servico: string): string {
  const clean = (s: string) => s.trim().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").slice(0, 80);
  return `${clean(cliente)} — ${clean(servico)}`;
}

/** Nome do arquivo: item do checklist + extensao original, sem acento nem espacos. */
export function sanitizeDriveFileName(item: string, originalName: string): string {
  const ext = (originalName.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10);
  const base = item
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "documento"}${ext ? `.${ext}` : ""}`;
}

export interface DriveUploadResult {
  fileId: string;
  fileName: string;
  webViewLink: string;
  folderName: string;
}

/**
 * Sobe o anexo para o Drive do despachante:
 * pasta raiz "Tiro Facil" > pasta do cliente ("Nome — Servico") >
 * arquivo renomeado pelo item do checklist.
 */
export async function uploadClientDocument(
  accessToken: string,
  args: { cliente: string; servico: string; item: string; filename: string; mimeType: string; bytes: Uint8Array },
): Promise<DriveUploadResult> {
  const rootId = await ensureDriveFolder(accessToken, DRIVE_ROOT_FOLDER_NAME, null);
  const folderName = clientFolderName(args.cliente, args.servico);
  const folderId = await ensureDriveFolder(accessToken, folderName, rootId);
  const fileName = sanitizeDriveFileName(args.item, args.filename);

  const boundary = `tirofacil-${randomBytes(8).toString("hex")}`;
  const meta = JSON.stringify({ name: fileName, parents: [folderId], mimeType: args.mimeType });
  const head = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${args.mimeType}\r\n\r\n`,
    "utf8",
  );
  const tail = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([head, Buffer.from(args.bytes), tail]);

  const res = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  const data = (await res.json().catch(() => ({}))) as { id?: string; name?: string; webViewLink?: string; error?: { message?: string } };
  if (!res.ok || !data.id) {
    throw new Error(`Upload para o Drive falhou (${data.error?.message ?? `HTTP ${res.status}`})`);
  }
  return { fileId: data.id, fileName: data.name ?? fileName, webViewLink: data.webViewLink ?? "", folderName };
}
