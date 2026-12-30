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

// Foto do alvo do treino leve (30/12/2026, limite aprovado por
// Felipe): no máximo 300 KB guardados por foto. Reduz para até
// 1280px e baixa a qualidade até caber; se nem assim couber,
// devolve a menor versão e o servidor recusa com aviso claro.
export async function comprimirFotoTreino(arquivo: File): Promise<File> {
  const LIMITE = 300 * 1024;
  if (!arquivo.type.startsWith("image/")) return arquivo;
  try {
    const bitmap = await createImageBitmap(arquivo);
    let maiorLado = Math.min(1280, Math.max(bitmap.width, bitmap.height));
    let menor: Blob | null = null;
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const escala = maiorLado / Math.max(bitmap.width, bitmap.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * escala));
      canvas.height = Math.max(1, Math.round(bitmap.height * escala));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const qualidade of [0.82, 0.72, 0.62, 0.52]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", qualidade));
        if (blob && (!menor || blob.size < menor.size)) menor = blob;
        if (blob && blob.size <= LIMITE) {
          bitmap.close();
          const base = arquivo.name.replace(/\.[^.]+$/, "") || "alvo";
          return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
        }
      }
      maiorLado = Math.round(maiorLado * 0.75);
    }
    bitmap.close();
    if (menor) {
      const base = arquivo.name.replace(/\.[^.]+$/, "") || "alvo";
      return new File([menor], `${base}.jpg`, { type: "image/jpeg" });
    }
    return arquivo;
  } catch {
    return arquivo;
  }
}
