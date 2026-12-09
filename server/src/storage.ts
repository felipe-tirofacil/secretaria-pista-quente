// ---------------------------------------------------------------------------
// Arquivos (fotos de perfil/capa, PDFs de circulares) em disco, dentro do
// volume persistente (DATA_DIR). No artefato original era ctx.blobs; aqui
// o caminho relativo fica guardado no banco e o arquivo no disco.
// Chaves aleatorias e nao adivinhaveis; nada com nome de aluno no caminho.
// ---------------------------------------------------------------------------
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dataDir } from "./db";
import { randomToken } from "./auth";

export function detectImage(bytes: Uint8Array): { ext: string; contentType: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return { ext: "jpg", contentType: "image/jpeg" };
  if (
    bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
    bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  )
    return { ext: "png", contentType: "image/png" };
  if (
    bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 &&
    bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x57
  )
    return { ext: "webp", contentType: "image/webp" };
  return null;
}

export function isPdf(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
}

/** Salva bytes em uploads/<pasta>/<token>.<ext> e devolve o caminho relativo. */
export function saveUpload(folder: string, bytes: Uint8Array, ext: string): string {
  const dir = join(dataDir(), "uploads", folder);
  mkdirSync(dir, { recursive: true });
  const rel = `${folder}/${randomToken(16)}.${ext}`;
  writeFileSync(join(dataDir(), "uploads", rel), bytes);
  return rel;
}

export function uploadPath(rel: string): string {
  return join(dataDir(), "uploads", rel);
}

export function uploadUrl(rel: string): string {
  return rel ? `/api/uploads/${rel}` : "";
}
