// ---------------------------------------------------------------------------
// Assinatura digital ICP-Brasil (certificado A1, arquivo .pfx/.p12) no Termo
// de Curso de Fundamentos Práticos — TUDO acontece no navegador/aparelho
// do instrutor, sem enviar a chave privada ao servidor:
//
//   1. O termo preenchido (nome, CPF, clube, cláusulas, assinatura do aluno
//      feita com o dedo) vira um PDF de verdade, gerado aqui com pdf-lib.
//   2. O instrutor escolhe o arquivo .pfx/.p12 e digita a senha — os dois
//      ficam só na memória desta aba. A senha nunca é salva, nunca é
//      enviada ao servidor e é apagada ao fechar a aba.
//   3. O @libpdf/core lê o certificado, extrai a chave privada na memória
//      e assina o PDF em PAdES (assinatura digital embutida no PDF, padrão
//      usado pela ICP-Brasil). A chave privada NUNCA sai do aparelho.
//   4. Só o PDF já assinado é enviado ao servidor, para ficar guardado
//      junto do termo. O .pfx e a senha não vão junto.
//
// Limites honestos (não esconder do instrutor):
// - A assinatura é PAdES-Basic, sem carimbo de tempo (TSA): válida e
//   verificável no Adobe Acrobat Reader e no validador do ITI
//   (validar.iti.gov.br), mas sem a prova de data/hora de um TSA.
// - A assinatura digital fica EMBUTIDA no PDF (painel de assinaturas do
//   leitor de PDF); ela não aparece desenhada na página. O que aparece
//   desenhado são as assinaturas com o dedo / cadastradas, como antes.
// - A cadeia de confiança é a do certificado do instrutor: com um
//   certificado ICP-Brasil válido, o Adobe/ITI confia; com um certificado
//   de teste autoassinado, a integridade é válida mas a confiança não.
// - O .pfx com a senha digitada fica na memória do navegador enquanto a
//   aba está aberta — JavaScript não garante apagar a memória com 100% de
//   certeza. Por isso o fluxo pede para fechar a aba depois de assinar.
// ---------------------------------------------------------------------------

export interface TermoPdfDados {
  nome: string;
  cpf: string;
  whatsapp?: string;
  clube?: string;
  clubeCnpj?: string;
  clubeCr?: string;
  submittedAt?: string;
  clausulas: string[];
  /** URL (mesma origem) da assinatura do aluno feita com o dedo. */
  assinaturaAlunoUrl?: string | null;
  /** URL (mesma origem) da assinatura cadastrada do instrutor/clube. */
  assinaturaInstrutorUrl?: string | null;
  /** URL (mesma origem) da logo do clube. */
  clubeLogoUrl?: string | null;
}

export async function buscarBytesImagem(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { credentials: "same-origin" });
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/** Quebra um texto em linhas que caibam na largura, medindo com a fonte. */
function quebrarTexto(
  texto: string,
  medir: (t: string) => number,
  larguraMax: number,
): string[] {
  const linhas: string[] = [];
  for (const paragrafo of texto.split("\n")) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    let linha = "";
    for (const palavra of palavras) {
      const tentativa = linha ? `${linha} ${palavra}` : palavra;
      if (medir(tentativa) <= larguraMax || !linha) {
        linha = tentativa;
      } else {
        linhas.push(linha);
        linha = palavra;
      }
    }
    if (linha) linhas.push(linha);
  }
  return linhas.length ? linhas : [""];
}

function formatarDataHoraBR(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Gera o PDF do termo preenchido (A4), com os mesmos dados do TermoDocument
 * em HTML: título, clube com CNPJ e CR, aluno, cláusulas, data/hora do
 * envio e as assinaturas desenhadas (aluno com o dedo + instrutor
 * cadastrado). Devolve os bytes do PDF ainda SEM assinatura digital.
 */
export async function gerarPdfTermo(dados: TermoPdfDados): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("Termo de Curso de Fundamentos Práticos de Tiro");
  doc.setAuthor("Tiro Fácil — Secretaria Pista Quente");
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const LARGURA = 595.28; // A4
  const ALTURA = 841.89;
  const MARGEM = 50;
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;
  const preto = rgb(0, 0, 0);
  const cinza = rgb(0.35, 0.35, 0.35);

  let pagina = doc.addPage([LARGURA, ALTURA]);
  let y = ALTURA - MARGEM;

  const novaPaginaSePrecisar = (alturaNecessaria: number) => {
    if (y - alturaNecessaria < MARGEM) {
      pagina = doc.addPage([LARGURA, ALTURA]);
      y = ALTURA - MARGEM;
    }
  };

  const desenharParagrafo = (texto: string, tamanho: number, fonte: any, espacamento = 15, cor = preto) => {
    const linhas = quebrarTexto(texto, (t) => fonte.widthOfTextAtSize(t, tamanho), LARGURA_TEXTO);
    for (const linha of linhas) {
      novaPaginaSePrecisar(espacamento);
      pagina.drawText(linha, { x: MARGEM, y, size: tamanho, font: fonte, color: cor });
      y -= espacamento;
    }
  };

  // Título
  desenharParagrafo("TERMO DE CURSO DE FUNDAMENTOS PRÁTICOS DE TIRO", 14, helveticaBold, 18);
  desenharParagrafo("Clube de tiro — termo de ciência e responsabilidade do aluno", 10, helvetica, 14, cinza);
  const clubeIdent = [dados.clube || "", dados.clubeCnpj ? `CNPJ ${dados.clubeCnpj}` : "", dados.clubeCr ? `CR ${dados.clubeCr}` : ""]
    .filter(Boolean)
    .join(" — ");
  if (clubeIdent) desenharParagrafo(clubeIdent, 10, helveticaBold, 14);
  y -= 6;
  pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 1.5, color: preto });
  y -= 18;

  // Logo do clube, se houver (no topo, pequena, sem quebrar o texto).
  if (dados.clubeLogoUrl) {
    const bytes = await buscarBytesImagem(dados.clubeLogoUrl);
    if (bytes && (isPng(bytes) || isJpeg(bytes))) {
      try {
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const largura = Math.min(90, img.width);
        const altura = (img.height / img.width) * largura;
        pagina.drawImage(img, { x: LARGURA - MARGEM - largura, y: ALTURA - MARGEM - altura, width: largura, height: altura });
      } catch {
        // Logo inválida: segue sem ela, o termo continua válido.
      }
    }
  }

  const intro = `Eu, ${dados.nome || "—"}${dados.cpf ? `, CPF ${dados.cpf}` : ""}${clubeIdent ? `, do clube de tiro ${clubeIdent}` : ""}${dados.whatsapp ? `, WhatsApp ${dados.whatsapp}` : ""}, declaro que li, entendi e aceito as condições abaixo para participar do curso:`;
  desenharParagrafo(intro, 11, helvetica, 16);
  y -= 4;
  dados.clausulas.forEach((clausula, i) => {
    desenharParagrafo(`${i + 1}. ${clausula}`, 11, helvetica, 16);
  });
  y -= 4;
  desenharParagrafo("Documento com foto anexado pelo aluno neste termo.", 11, helvetica, 16);
  if (dados.submittedAt) {
    desenharParagrafo(`Enviado em: ${formatarDataHoraBR(dados.submittedAt)} — data e hora registradas automaticamente no envio. Aceite registrado eletronicamente, junto da assinatura feita com o dedo na tela do celular.`, 11, helvetica, 16);
  }

  // Assinaturas desenhadas (imagens) sobre as linhas.
  y -= 10;
  novaPaginaSePrecisar(120);
  const assinarBloco = async (x: number, url: string | null | undefined, nome: string, rotulo: string) => {
    let alturaImg = 0;
    if (url) {
      const bytes = await buscarBytesImagem(url);
      if (bytes && (isPng(bytes) || isJpeg(bytes))) {
        try {
          const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const largura = Math.min(180, img.width);
          const altura = Math.min(48, (img.height / img.width) * largura);
          pagina.drawImage(img, { x: x + (180 - largura) / 2, y: y - altura - 4, width: largura, height: altura });
          alturaImg = altura;
        } catch {
          // Assinatura inválida: fica só a linha em branco.
        }
      }
    }
    const linhaY = y - Math.max(alturaImg, 0) - 8;
    pagina.drawLine({ start: { x, y: linhaY }, end: { x: x + 180, y: linhaY }, thickness: 1, color: preto });
    pagina.drawText(nome, { x, y: linhaY - 14, size: 10, font: helveticaBold, color: preto, maxWidth: 180 });
    pagina.drawText(rotulo, { x, y: linhaY - 28, size: 9, font: helvetica, color: cinza, maxWidth: 180 });
    return linhaY - 40;
  };
  const yAluno = await assinarBloco(MARGEM, dados.assinaturaAlunoUrl, dados.nome || "Aluno(a)", "Assinatura do(a) aluno(a)");
  const yInstrutor = await assinarBloco(MARGEM + 260, dados.assinaturaInstrutorUrl, "Instrutor responsável", "Assinatura do instrutor / clube");
  y = Math.min(yAluno, yInstrutor) - 10;

  novaPaginaSePrecisar(40);
  desenharParagrafo("Este documento possui assinatura digital ICP-Brasil (PAdES) quando assinado com certificado digital: verifique no painel de assinaturas do Adobe Acrobat Reader ou em validar.iti.gov.br.", 9, helvetica, 12, cinza);

  return doc.save();
}

// --- Leitura do nome do titular no certificado (DER X.509) ---------------
// Parser TLV mínimo, só para achar o CN (OID 2.5.4.3) no subject. Não usa
// nenhuma lib externa: o certificado DER já vem do P12Signer.

function lerTlv(bytes: Uint8Array, offset: number): { tag: number; headerLen: number; len: number; end: number } | null {
  if (offset + 2 > bytes.length) return null;
  const tag = bytes[offset];
  if (tag === undefined) return null;
  let p = offset + 1;
  let len = bytes[p++];
  if (len === undefined) return null;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || p + n > bytes.length) return null;
    len = 0;
    for (let i = 0; i < n; i++) {
      const b = bytes[p++];
      if (b === undefined) return null;
      len = (len << 8) | b;
    }
  }
  const headerLen = p - offset;
  return { tag, headerLen, len, end: p + len };
}

function decodificarValorString(bytes: Uint8Array, tag: number, inicio: number, len: number): string {
  const fatia = bytes.slice(inicio, inicio + len);
  if (tag === 0x1e) {
    // BMPString: UTF-16BE
    let s = "";
    for (let i = 0; i + 1 < fatia.length; i += 2) s += String.fromCharCode(((fatia[i] ?? 0) << 8) | (fatia[i + 1] ?? 0));
    return s;
  }
  return new TextDecoder("utf-8").decode(fatia);
}

/** Extrai o CN (nome comum) do subject de um certificado DER. */
export function extrairNomeCertificado(certDer: Uint8Array): string {
  try {
    const outer = lerTlv(certDer, 0);
    if (!outer || outer.tag !== 0x30) return "";
    const tbs = lerTlv(certDer, outer.headerLen);
    if (!tbs || tbs.tag !== 0x30) return "";
    let p = outer.headerLen + tbs.headerLen;
    const fimTbs = outer.headerLen + tbs.end;
    // Pula: [0] versão (se houver), serial, assinatura, emissor, validade.
    let pulados = 0;
    while (p < fimTbs && pulados < 5) {
      const el = lerTlv(certDer, p);
      if (!el) return "";
      p = el.end;
      pulados++;
    }
    const subject = lerTlv(certDer, p);
    if (!subject || subject.tag !== 0x30) return "";
    let sp = p + subject.headerLen;
    const fimSubject = p + subject.end;
    while (sp < fimSubject) {
      const set = lerTlv(certDer, sp);
      if (!set) break;
      let ap = sp + set.headerLen;
      const fimSet = sp + set.end;
      while (ap < fimSet) {
        const seq = lerTlv(certDer, ap);
        if (!seq) break;
        let vp = ap + seq.headerLen;
        const oid = lerTlv(certDer, vp);
        // OID 2.5.4.3 = 06 03 55 04 03
        if (oid && oid.tag === 0x06 && oid.len === 3 && certDer[vp + oid.headerLen] === 0x55 && certDer[vp + oid.headerLen + 1] === 0x04 && certDer[vp + oid.headerLen + 2] === 0x03) {
          vp = oid.end;
          const valor = lerTlv(certDer, vp);
          if (!valor) return "";
          return decodificarValorString(certDer, valor.tag, vp + valor.headerLen, valor.len).trim();
        }
        ap = seq.end;
      }
      sp = set.end;
    }
    return "";
  } catch {
    return "";
  }
}

export interface AssinaturaIcpResultado {
  bytes: Uint8Array;
  signerName: string;
}

/**
 * Assina o PDF com o certificado A1 (.pfx/.p12) — tudo no navegador.
 * O arquivo .pfx e a senha ficam só na memória desta aba; a chave privada
 * nunca é enviada a lugar nenhum. Devolve o PDF assinado (PAdES) e o nome
 * do titular do certificado, lido do próprio certificado.
 */
export async function assinarPdfComA1(
  pdfBytes: Uint8Array,
  pfxBytes: Uint8Array,
  senha: string,
): Promise<AssinaturaIcpResultado> {
  // Import dinâmico: a lib de assinatura (~1 MB) só baixa quando o
  // instrutor vai assinar de fato, sem pesar a abertura da Secretaria.
  const { PDF, P12Signer } = await import("@libpdf/core");
  let signer: any;
  try {
    signer = await P12Signer.create(pfxBytes, senha);
  } catch {
    throw new Error("Não foi possível abrir o certificado. Confira o arquivo .pfx/.p12 e a senha e tente de novo.");
  }
  const signerName = signer?.certificate ? extrairNomeCertificado(new Uint8Array(signer.certificate)) : "";
  const pdf = await PDF.load(pdfBytes);
  let resultado: any;
  try {
    resultado = await pdf.sign({
      signer,
      reason: "Assinatura digital ICP-Brasil — Termo de Curso de Fundamentos Práticos de Tiro",
      location: "Brasil",
    });
  } catch {
    throw new Error("Não foi possível assinar o PDF com este certificado. Confira se o certificado está válido e tente de novo.");
  }
  const bytes = resultado?.bytes instanceof Uint8Array ? resultado.bytes : new Uint8Array(resultado?.bytes ?? []);
  if (!bytes.length) throw new Error("A assinatura não gerou o PDF assinado. Tente de novo.");
  return { bytes, signerName: signerName || "Titular do certificado" };
}

export function baixarArquivo(bytes: Uint8Array, nomeArquivo: string, tipo: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Nome do arquivo do PDF do termo: termo-curso-<nome-do-aluno>.pdf */
export function nomeArquivoTermoPdf(nome: string): string {
  const base = (nome || "termo").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "termo";
  return `termo-curso-${base}.pdf`;
}

// ---------------------------------------------------------------------------
// PDF único do termo + documento anexado (botão "Baixar PDF do termo +
// documento", guia Clube de Tiro) — o caminho que NÃO depende do print do
// navegador, que no iOS Safari se mostrou frágil: o termo saía em 5
// páginas e o anexo em PDF não aparecia (o pdfjs-dist falhava no aparelho
// e só saía a mensagem de erro). Aqui tudo é pdf-lib, sem worker:
//
//   página 1 = o termo completo em A4 (gerarPdfTermo, com nome, CPF,
//   clube, CNPJ/CR, logo, assinaturas do aluno e do instrutor);
//   páginas seguintes = o documento anexado, copiado página a página
//   com copyPages (vetorial, sem re-renderizar — funciona no iOS) e
//   redimensionado para caber numa A4; imagem (JPG/PNG) é embutida
//   escalada para a mesma A4. Máximo de 10 páginas de anexo.
//
// O anexo é passado já como bytes (o botão baixa o arquivo com
// buscarBytesImagem antes de chamar aqui), então a função é pura e
// testável fora do navegador. Se o anexo falhar (arquivo corrompido,
// formato sem suporte), o termo sai sozinho e o `aviso` explica —
// nunca falha silenciosamente e nunca bloqueia o termo.
export interface TermoAnexo {
  bytes: Uint8Array;
  tipo: string;
  nome?: string;
}

export interface TermoComAnexoResultado {
  bytes: Uint8Array;
  paginasAnexo: number;
  aviso: string | null;
}

const PDF_ANEXO_MAX_PAGINAS = 10;

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
}

/** Converte uma imagem (ex.: WebP, que o pdf-lib não embute) para JPEG
    via canvas — só existe no navegador; fora dele devolve null. */
async function converterImagemParaJpeg(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof document === "undefined" || typeof Image === "undefined") return null;
  try {
    const blob = new Blob([bytes as unknown as BlobPart], { type: "image/webp" });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("imagem"));
        el.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 1;
      canvas.height = img.naturalHeight || 1;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
      const bin = atob(dataUrl.split(",")[1] ?? "");
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

export async function gerarPdfTermoComAnexo(
  dados: TermoPdfDados,
  anexo: TermoAnexo | null,
): Promise<TermoComAnexoResultado> {
  const { PDFDocument } = await import("pdf-lib");
  const termoBytes = await gerarPdfTermo(dados);
  const doc = await PDFDocument.load(termoBytes);

  if (!anexo || !anexo.bytes.length) {
    return { bytes: await doc.save(), paginasAnexo: 0, aviso: null };
  }

  const LARGURA = 595.28; // A4
  const ALTURA = 841.89;
  const MARGEM = 36;
  const LARGURA_UTIL = LARGURA - MARGEM * 2;
  const ALTURA_UTIL = ALTURA - MARGEM * 2;

  try {
    if (anexo.tipo === "application/pdf") {
      const docAnexo = await PDFDocument.load(anexo.bytes);
      const total = Math.min(docAnexo.getPageCount(), PDF_ANEXO_MAX_PAGINAS);
      if (total === 0) throw new Error("PDF do documento sem páginas.");
      const indices = Array.from({ length: total }, (_, i) => i);
      // embedPdf copia as páginas como objetos vetoriais (sem
      // re-renderizar) e devolve o tamanho de cada uma para escalar.
      const embutidas = await doc.embedPdf(anexo.bytes, indices);
      for (const embutida of embutidas) {
        const escala = Math.min(LARGURA_UTIL / embutida.width, ALTURA_UTIL / embutida.height);
        const largura = embutida.width * escala;
        const altura = embutida.height * escala;
        const pagina = doc.addPage([LARGURA, ALTURA]);
        pagina.drawPage(embutida, {
          x: MARGEM + (LARGURA_UTIL - largura) / 2,
          y: MARGEM + (ALTURA_UTIL - altura) / 2,
          width: largura,
          height: altura,
        });
      }
      return { bytes: await doc.save(), paginasAnexo: total, aviso: null };
    }

    if (anexo.tipo.startsWith("image/")) {
      let bytesImg = anexo.bytes;
      let jpeg = isJpeg(bytesImg);
      if (!jpeg && !isPng(bytesImg)) {
        // Só o WebP chega aqui na prática (o servidor só aceita JPG,
        // PNG e WebP como documento); converte via canvas no navegador.
        if (!isWebp(bytesImg)) throw new Error("formato de imagem sem suporte (só JPG, PNG e WebP).");
        const convertido = await converterImagemParaJpeg(bytesImg);
        if (!convertido) throw new Error("não foi possível converter a imagem WebP neste aparelho.");
        bytesImg = convertido;
        jpeg = true;
      }
      const img = jpeg ? await doc.embedJpg(bytesImg) : await doc.embedPng(bytesImg);
      const escala = Math.min(LARGURA_UTIL / img.width, ALTURA_UTIL / img.height);
      const largura = img.width * escala;
      const altura = img.height * escala;
      const pagina = doc.addPage([LARGURA, ALTURA]);
      pagina.drawImage(img, {
        x: MARGEM + (LARGURA_UTIL - largura) / 2,
        y: MARGEM + (ALTURA_UTIL - altura) / 2,
        width: largura,
        height: altura,
      });
      return { bytes: await doc.save(), paginasAnexo: 1, aviso: null };
    }

    throw new Error("tipo de documento sem suporte (só PDF ou imagem).");
  } catch (e: any) {
    // Anexo inválido: o termo sai sozinho, do zero (sem nenhuma página
    // parcial do anexo), com o motivo no aviso — o instrutor baixa o
    // documento original e imprime junto.
    const limpo = await PDFDocument.load(termoBytes);
    return {
      bytes: await limpo.save(),
      paginasAnexo: 0,
      aviso: `O documento anexado (${anexo.nome || "arquivo do aluno"}) não pôde ser incluído neste PDF: ${e?.message || "arquivo inválido."} Baixe o documento original e imprima junto com o termo.`,
    };
  }
}
