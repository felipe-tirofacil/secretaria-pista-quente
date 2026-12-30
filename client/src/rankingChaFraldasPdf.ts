// PDF do ranking da Prova Interna Chá de Fraldas (pedido do Felipe,
// 26/12/2026): arquivo real gerado com pdf-lib, abre/baixa no iPhone
// e no computador. Abrangência estadual, padrão azul-marinho Tiro Fácil.
export type RankingPdfLinha = {
  nome: string;
  categoria?: string;
  armaModelo?: string;
  armaCalibre?: string;
  armaDescricao?: string;
  tempo: string;
  pontuacao: number;
  penalidade?: number;
  pontuacaoFinal?: number;
};

function fmtPontos(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function textoSeguro(texto: string): string {
  // Helvetica (WinAnsi) não tem alguns símbolos; troca por equivalentes
  // para um nome com emoji não derrubar a geração do PDF.
  return texto
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\u0020-\u00FF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const ROTULOS_CATEGORIA: Record<string, string> = {
  pistola: "Pistola",
  revolver: "Revólver",
  "carabina-fuzil": "Carabina/Fuzil",
  espingarda: "Espingarda",
};

export type RankingPdfOpcoes = {
  titulo?: string;
  subtitulo?: string;
  abrangencia?: string;
  categorias?: string[];
  clubeNome?: string;
  clubeCnpj?: string;
  clubeLogoUrl?: string | null;
  tiroFacilLogoUrl?: string | null;
};

function formatarCnpj(valor?: string): string {
  const d = String(valor ?? "").replace(/\D/g, "");
  return d.length === 14 ? `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}` : String(valor ?? "").trim();
}

async function bytesImagemPdf(url?: string | null, preservarOriginal = false): Promise<{ bytes: Uint8Array; tipo: "png" | "jpg" } | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const bytes = new Uint8Array(await resp.arrayBuffer());
    if (preservarOriginal) {
      // Logo do clube exatamente como enviada: sem recortar a moldura
      // e sem remover/tornar transparente o branco dela.
      const ehPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
      const ehJpg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      if (ehPng) return { bytes, tipo: "png" };
      if (ehJpg) return { bytes, tipo: "jpg" };
      // WebP não entra direto no pdf-lib: converte a imagem inteira,
      // sem recorte e sem mexer nos pixels/fundo.
      const bitmapOriginal = await createImageBitmap(new Blob([bytes as BlobPart]));
      const canvasOriginal = document.createElement("canvas");
      canvasOriginal.width = bitmapOriginal.width;
      canvasOriginal.height = bitmapOriginal.height;
      canvasOriginal.getContext("2d")?.drawImage(bitmapOriginal, 0, 0);
      const blobOriginal = await new Promise<Blob | null>((resolve) => canvasOriginal.toBlob(resolve, "image/png"));
      return blobOriginal ? { bytes: new Uint8Array(await blobOriginal.arrayBuffer()), tipo: "png" } : null;
    }
    // Recorta a moldura branca e torna o branco transparente: a logo
    // entra integrada ao azul do cabeçalho, sem quadrado branco.
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
    const origem = document.createElement("canvas");
    origem.width = bitmap.width; origem.height = bitmap.height;
    const ctxOrigem = origem.getContext("2d");
    if (!ctxOrigem) return null;
    ctxOrigem.drawImage(bitmap, 0, 0);
    const dados = ctxOrigem.getImageData(0, 0, origem.width, origem.height);
    const px = dados.data;
    let minX = origem.width, minY = origem.height, maxX = -1, maxY = -1;
    for (let y = 0; y < origem.height; y++) {
      for (let x = 0; x < origem.width; x++) {
        const i = (y * origem.width + x) * 4;
        const branco = Math.min(px[i], px[i + 1], px[i + 2]);
        if (px[i + 3] > 12 && branco < 242) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
        // Suaviza a borda: branco puro some, quase-branco fica translúcido.
        if (branco > 242) px[i + 3] = 0;
        else if (branco > 225) px[i + 3] = Math.min(px[i + 3], Math.round(((242 - branco) / 17) * 255));
      }
    }
    if (maxX < 0) return null;
    ctxOrigem.putImageData(dados, 0, 0);
    const folga = 4;
    minX = Math.max(0, minX - folga); minY = Math.max(0, minY - folga);
    maxX = Math.min(origem.width - 1, maxX + folga); maxY = Math.min(origem.height - 1, maxY + folga);
    const canvas = document.createElement("canvas");
    canvas.width = maxX - minX + 1; canvas.height = maxY - minY + 1;
    canvas.getContext("2d")?.drawImage(origem, minX, minY, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return blob ? { bytes: new Uint8Array(await blob.arrayBuffer()), tipo: "png" } : null;
  } catch { return null; }
}

export async function gerarPdfRankingChaFraldas(
  linhas: RankingPdfLinha[],
  geradoEm = new Date(),
  filtroRotulo = "Geral",
  organizacao: RankingPdfLinha[] = [],
  opcoes: RankingPdfOpcoes = {},
): Promise<Uint8Array> {
  const titulo = opcoes.titulo ?? "Prova Interna Chá de Fraldas";
  const subtitulo = opcoes.subtitulo ?? `Ranking ${filtroRotulo}`;
  const abrangencia = opcoes.abrangencia ?? "Abrangência: Estadual";
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(`${titulo} — ${subtitulo}`);
  doc.setAuthor("Secretaria Pista Quente — tirofacil.com.br");
  doc.setSubject(`${subtitulo} — ${titulo}. ${abrangencia}.`);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const embutirLogo = async (url?: string | null, preservarOriginal = false) => {
    const img = await bytesImagemPdf(url, preservarOriginal);
    if (!img) return null;
    try { return img.tipo === "png" ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes); } catch { return null; }
  };
  const [logoClube, logoTiroFacil] = await Promise.all([
    embutirLogo(opcoes.clubeLogoUrl, true),
    embutirLogo(opcoes.tiroFacilLogoUrl),
  ]);
  const clubeNome = textoSeguro(opcoes.clubeNome ?? "");
  const clubeCnpj = formatarCnpj(opcoes.clubeCnpj);

  const largura = 595.28; // A4
  const altura = 841.89;
  const margem = 42;
  const larguraUtil = largura - margem * 2;
  const marinho = rgb(11 / 255, 34 / 255, 57 / 255);
  const laranja = rgb(1, 122 / 255, 26 / 255);
  const branco = rgb(1, 1, 1);
  const cinza = rgb(0.38, 0.42, 0.47);
  const fundoLinha = rgb(0.965, 0.975, 0.99);
  const destaque = rgb(1, 0.94, 0.88);
  const vermelho = rgb(185 / 255, 28 / 255, 28 / 255);
  const fundoOrganizacao = rgb(254 / 255, 242 / 255, 242 / 255);

  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(geradoEm);

  // Modelo e calibre pequenos e organizados (29/12/2026): a
  // categoria já é o título da seção, então a coluna dela vira a
  // coluna da arma sem apertar pontos/tempo.
  const temArma = [...linhas, ...organizacao].some((l) => l.armaModelo || l.armaCalibre || l.armaDescricao);
  const colunas = [
    { titulo: "Posição", x: margem, largura: 42, alinhamento: "centro" },
    { titulo: "Nome do inscrito", x: margem + 42, largura: 132, alinhamento: "esquerda" },
    { titulo: temArma ? "Modelo e calibre" : "Categoria", x: margem + 174, largura: 142, alinhamento: temArma ? "esquerda" : "centro" },
    { titulo: "Pontuação", x: margem + 316, largura: 50, alinhamento: "centro" },
    { titulo: "Penalidade", x: margem + 366, largura: 52, alinhamento: "centro" },
    { titulo: "Final", x: margem + 418, largura: 46, alinhamento: "centro" },
    { titulo: "Tempo", x: margem + 464, largura: larguraUtil - 464, alinhamento: "centro" },
  ] as const;

  let pagina: any;
  let y = 0;
  let numeroPagina = 0;

  const textoCentrado = (texto: string, centroX: number, yTexto: number, tamanho: number, fonte: any, cor: any) => {
    const larguraTexto = fonte.widthOfTextAtSize(texto, tamanho);
    pagina.drawText(texto, { x: centroX - larguraTexto / 2, y: yTexto, size: tamanho, font: fonte, color: cor });
  };

  const desenharCabecalhoTabela = (cor = marinho) => {
    pagina.drawRectangle({ x: margem, y: y - 28, width: larguraUtil, height: 28, color: cor });
    for (const coluna of colunas) {
      const centro = coluna.x + coluna.largura / 2;
      const x = coluna.alinhamento === "esquerda" ? coluna.x + 8 : centro - bold.widthOfTextAtSize(coluna.titulo, 8) / 2;
      pagina.drawText(coluna.titulo, { x, y: y - 18, size: 8, font: bold, color: branco });
    }
    y -= 28;
  };

  const novaPagina = (primeira = false, comTabela = true) => {
    pagina = doc.addPage([largura, altura]);
    numeroPagina += 1;

    const alturaCabecalho = clubeNome || clubeCnpj ? 158 : 138;
    pagina.drawRectangle({ x: 0, y: altura - alturaCabecalho, width: largura, height: alturaCabecalho, color: marinho });
    pagina.drawRectangle({ x: 0, y: altura - alturaCabecalho - 6, width: largura, height: 6, color: laranja });
    // Logo do clube original à esquerda, com o fundo dela preservado.
    if (logoClube) {
      const escala = Math.min(118 / logoClube.width, 82 / logoClube.height);
      const w = logoClube.width * escala, h = logoClube.height * escala;
      pagina.drawImage(logoClube, { x: 30, y: altura - alturaCabecalho / 2 - h / 2, width: w, height: h });
    }
    const tituloY = altura - 48;
    textoCentrado(textoSeguro(titulo).slice(0, 42), largura / 2, tituloY, titulo.length > 30 ? 16 : 21, bold, branco);
    textoCentrado(textoSeguro(subtitulo), largura / 2, tituloY - 24, 13, bold, branco);
    let linhaY = tituloY - 44;
    if (clubeNome) { textoCentrado(clubeNome.slice(0, 52), largura / 2, linhaY, clubeNome.length > 38 ? 10 : 11.5, bold, branco); linhaY -= 16; }
    if (clubeCnpj) { textoCentrado(`CNPJ ${clubeCnpj}`, largura / 2, linhaY, 10, regular, branco); linhaY -= 16; }
    textoCentrado(textoSeguro(abrangencia), largura / 2, linhaY, 10, regular, branco);

    y = altura - alturaCabecalho - 32;
    pagina.drawText(`Gerado em ${data}`, { x: margem, y, size: 9, font: regular, color: cinza });
    const totalInscritos = linhas.length + organizacao.length;
    const total = `${totalInscritos} ${totalInscritos === 1 ? "inscrito" : "inscritos"}`;
    pagina.drawText(total, {
      x: largura - margem - regular.widthOfTextAtSize(total, 9),
      y,
      size: 9,
      font: regular,
      color: cinza,
    });
    y -= 16;
    if (!primeira) {
      pagina.drawText("Continuação do ranking", { x: margem, y, size: 9, font: bold, color: marinho });
      y -= 14;
    }
    if (comTabela) desenharCabecalhoTabela();

    pagina.drawLine({
      start: { x: margem, y: 42 },
      end: { x: largura - margem, y: 42 },
      thickness: 0.7,
      color: rgb(0.82, 0.85, 0.88),
    });
    // Tiro Fácil só simbólica: selo pequeno no rodapé, sem competir
    // com o clube nem com o título da competição.
    if (logoTiroFacil) {
      const escala = Math.min(26 / logoTiroFacil.width, 26 / logoTiroFacil.height);
      const w = logoTiroFacil.width * escala, h = logoTiroFacil.height * escala;
      pagina.drawImage(logoTiroFacil, { x: margem, y: 16, width: w, height: h });
      pagina.drawText("TIRO FÁCIL", { x: margem + w + 6, y: 24, size: 7.5, font: bold, color: laranja });
    }
    textoCentrado("Secretaria Pista Quente  |  tirofacil.com.br", largura / 2 + 28, 29, 8, regular, cinza);
    pagina.drawText(`Página ${numeroPagina}`, {
      x: largura - margem - regular.widthOfTextAtSize(`Página ${numeroPagina}`, 8),
      y: 17,
      size: 8,
      font: regular,
      color: cinza,
    });
  };

  const quebrarTexto = (texto: string, tamanho: number, larguraMax: number): string[] => {
    const palavras = textoSeguro(texto).split(" ").filter(Boolean);
    const linhasTexto: string[] = [];
    let atual = "";
    for (const palavra of palavras) {
      const teste = atual ? `${atual} ${palavra}` : palavra;
      if (regular.widthOfTextAtSize(teste, tamanho) <= larguraMax || !atual) atual = teste;
      else {
        linhasTexto.push(atual);
        atual = palavra;
      }
    }
    if (atual) linhasTexto.push(atual);
    return linhasTexto.slice(0, 2);
  };
  const quebrarNome = (nome: string) => quebrarTexto(nome, 10, 116);

  const desenharLinha = (linha: RankingPdfLinha, indice: number, daOrganizacao = false) => {
    const nomeLinhas = quebrarNome(linha.nome);
    const armaTexto = [linha.armaModelo, linha.armaCalibre].filter(Boolean).join(" · ") || linha.armaDescricao || "";
    const armaLinhas = armaTexto ? quebrarTexto(armaTexto, 7.5, 126) : [];
    const alturaLinha = Math.max(30, 18 + Math.max(nomeLinhas.length * 12, armaLinhas.length * 10));
    if (y - alturaLinha < 58) novaPagina();

    if (daOrganizacao || indice < 3 || indice % 2 === 1) {
      pagina.drawRectangle({
        x: margem,
        y: y - alturaLinha,
        width: larguraUtil,
        height: alturaLinha,
        color: daOrganizacao ? fundoOrganizacao : indice < 3 ? destaque : fundoLinha,
      });
    }
    pagina.drawLine({
      start: { x: margem, y: y - alturaLinha },
      end: { x: largura - margem, y: y - alturaLinha },
      thickness: 0.5,
      color: rgb(0.86, 0.88, 0.9),
    });

    const centroY = y - alturaLinha / 2 - 3.5;
    textoCentrado(`${indice + 1}º`, colunas[0].x + colunas[0].largura / 2, centroY, 11, bold, daOrganizacao ? vermelho : marinho);
    const inicioNomeY = y - (alturaLinha - nomeLinhas.length * 12) / 2 - 9;
    nomeLinhas.forEach((parte, i) => {
      pagina.drawText(parte, { x: colunas[1].x + 8, y: inicioNomeY - i * 12, size: 10, font: daOrganizacao || indice < 3 ? bold : regular, color: daOrganizacao ? vermelho : marinho });
    });
    if (temArma) {
      const inicioArmaY = y - (alturaLinha - armaLinhas.length * 10) / 2 - 8;
      armaLinhas.forEach((parte, i) => {
        pagina.drawText(parte, { x: colunas[2].x + 8, y: inicioArmaY - i * 10, size: 7.5, font: regular, color: cinza });
      });
    } else {
      textoCentrado(ROTULOS_CATEGORIA[linha.categoria ?? ""] ?? "Pistola", colunas[2].x + colunas[2].largura / 2, centroY, 9, regular, marinho);
    }
    textoCentrado(fmtPontos(linha.pontuacao), colunas[3].x + colunas[3].largura / 2, centroY, 10, regular, marinho);
    textoCentrado(fmtPontos(linha.penalidade ?? 0), colunas[4].x + colunas[4].largura / 2, centroY, 10, regular, marinho);
    textoCentrado(fmtPontos(linha.pontuacaoFinal ?? linha.pontuacao - (linha.penalidade ?? 0)), colunas[5].x + colunas[5].largura / 2, centroY, 10.5, bold, daOrganizacao ? vermelho : marinho);
    textoCentrado(textoSeguro(linha.tempo), colunas[6].x + colunas[6].largura / 2, centroY, 10, regular, marinho);
    y -= alturaLinha;
    };

  const desenharSecao = (titulo: string, linhasSecao: RankingPdfLinha[]) => {
    y -= 24;
    if (y < 110) novaPagina(false, false);
    pagina.drawText(titulo, { x: margem, y, size: 13, font: bold, color: marinho });
    y -= 10;
    desenharCabecalhoTabela();
    if (linhasSecao.length === 0) {
      y -= 22;
      pagina.drawText("Nenhum inscrito nesta categoria ainda.", {
        x: margem,
        y,
        size: 9,
        font: regular,
        color: cinza,
      });
      return;
    }
    linhasSecao.forEach((linha, indice) => desenharLinha(linha, indice));
  };

  novaPagina(true, false);
  if (filtroRotulo === "Geral") {
    const categorias = opcoes.categorias?.length ? opcoes.categorias : Object.keys(ROTULOS_CATEGORIA);
    for (const categoria of categorias) {
      const rotulo = ROTULOS_CATEGORIA[categoria] ?? categoria;
      desenharSecao(
        rotulo,
        linhas.filter((linha) => (linha.categoria || "pistola") === categoria),
      );
    }
  } else {
    desenharSecao(filtroRotulo, linhas);
  }
  if (organizacao.length > 0) {
    y -= 24;
    if (y < 110) novaPagina(false, false);
    pagina.drawText("Organização — fora do ranking oficial", { x: margem, y, size: 13, font: bold, color: vermelho });
    y -= 10;
    desenharCabecalhoTabela(vermelho);
    organizacao.forEach((linha, indice) => desenharLinha(linha, indice, true));
  }
  y -= 22;
  if (y < 70) novaPagina();
  pagina.drawText("Critério por categoria: pontuação final = pontuação - penalidade; maior final primeiro;", {
    x: margem,
    y,
    size: 8.5,
    font: regular,
    color: cinza,
  });
  pagina.drawText("no empate, menor tempo primeiro. Organização fora do ranking oficial.", {
    x: margem,
    y: y - 12,
    size: 8.5,
    font: regular,
    color: cinza,
  });

  return doc.save();
}

export function nomeArquivoRankingChaFraldas(geradoEm = new Date(), filtro = "geral"): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(geradoEm);
  return `ranking-prova-interna-cha-de-fraldas-${filtro}-estadual-${partes}.pdf`;
}

export function nomeArquivoRankingCompeticao(nome: string, geradoEm = new Date()): string {
  const slug = textoSeguro(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "competicao";
  const partes = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(geradoEm);
  return `ranking-${slug}-${partes}.pdf`;
}
