// Foto de documento/alvo comprimida antes do envio (correção do
// "Failed to fetch" no termo gov.br, 10/12/2026): foto grande no 4G
// caía no upload. Só comprime foto maior que 1,5 MB e com o maior lado
// acima de 1600px — vira JPEG 0,82, no máximo 1600px no maior lado.
export async function comprimirFotoDocumento(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith("image/") || arquivo.size <= 1_500_000) return arquivo;
  try {
    const bitmap = await createImageBitmap(arquivo);
    const maiorLado = Math.max(bitmap.width, bitmap.height);
    if (maiorLado <= 1600) {
      bitmap.close();
      return arquivo;
    }
    const escala = 1600 / maiorLado;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return arquivo;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob) return arquivo;
    const base = arquivo.name.replace(/\.[^.]+$/, "") || "documento";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return arquivo;
  }
}
