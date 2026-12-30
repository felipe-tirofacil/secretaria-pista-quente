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
  /** Assinaturas de instrutores cadastradas (até 5): {nome, url}. */
  assinaturasInstrutores?: { nome: string; url: string | null }[] | null;
  /** Nome real do instrutor logado (do perfil em Configurações): aparece embaixo
   *  da assinatura dele no termo quando a assinatura cadastrada não
   *  tem nome — ou só tem o genérico "Instrutor responsável" da
   *  migração da assinatura única antiga. Igual ao nome do aluno
   *  embaixo da assinatura dele. */
  nomeInstrutor?: string;
  /** Assinatura do clube: {rotulo, url}. */
  assinaturaClube?: { rotulo: string; url: string | null } | null;
  /** URL (mesma origem) da logo do clube. */
  clubeLogoUrl?: string | null;
  /** URL (mesma origem) da logo da Tiro Fácil, para o rodapé. */
  tiroFacilLogoUrl?: string | null;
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
/**
 * Monta o termo numa página A4 e devolve o documento, a página e a
 * posição (y) onde o conteúdo do termo termina — sem rodapé e sem
 * nenhuma mensagem de assinatura digital: o termo só tem assinatura
 * ICP quando o PDF é de fato assinado com o certificado A1 (o painel
 * de assinaturas do leitor mostra isso); sem assinar, nada no termo
 * pode dizer que ele "possui" assinatura ICP.
 *
 * Layout bem compacto para o documento anexado ficar GRANDE na
 * mesma folha: margem 28 pt, texto 8,5 pt, e a logo do clube é
 * medida ANTES do cabeçalho — o texto do título/clube só usa a
 * largura que sobra ao lado da logo (máx. 36 pt), então a logo
 * nunca cobre a escrita. O termo ocupa só o topo da folha e o
 * resto é do documento com foto.
 */
async function montarTermo(dados: TermoPdfDados): Promise<{
  doc: any;
  pagina: any;
  helvetica: any;
  helveticaBold: any;
  rgb: any;
  yFim: number;
}> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("Termo de Curso de Fundamentos Práticos de Tiro");
  doc.setAuthor("Tiro Fácil — Secretaria Pista Quente");
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const LARGURA = 595.28; // A4
  const ALTURA = 841.89;
  const MARGEM = 28;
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

  const desenharParagrafo = (texto: string, tamanho: number, fonte: any, espacamento = 13, cor = preto, larguraMax = LARGURA_TEXTO) => {
    const linhas = quebrarTexto(texto, (t) => fonte.widthOfTextAtSize(t, tamanho), larguraMax);
    for (const linha of linhas) {
      novaPaginaSePrecisar(espacamento);
      pagina.drawText(linha, { x: MARGEM, y, size: tamanho, font: fonte, color: cor });
      y -= espacamento;
    }
  };

  // Logo do clube: mede primeiro (máx. 36 pt de lado) e o cabeçalho só
  // usa a largura que sobra — a logo fica no canto superior direito,
  // sem passar por cima de nenhuma linha de texto.
  let logoImg: any = null;
  let logoLargura = 0;
  let logoAltura = 0;
  if (dados.clubeLogoUrl) {
    const bytes = await buscarBytesImagem(dados.clubeLogoUrl);
    if (bytes && (isPng(bytes) || isJpeg(bytes))) {
      try {
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        logoLargura = Math.min(36, img.width);
        logoAltura = (img.height / img.width) * logoLargura;
        if (logoAltura > 36) {
          logoAltura = 36;
          logoLargura = (img.width / img.height) * 36;
        }
        logoImg = img;
      } catch {
        // Logo inválida: segue sem ela, o termo continua válido.
      }
    }
  }
  const larguraCabecalho = logoLargura ? LARGURA_TEXTO - logoLargura - 10 : LARGURA_TEXTO;

  // Título
  desenharParagrafo("TERMO DE CURSO DE FUNDAMENTOS PRÁTICOS DE TIRO", 11, helveticaBold, 13, preto, larguraCabecalho);
  desenharParagrafo("Clube de tiro — termo de ciência e responsabilidade do aluno", 8, helvetica, 10, cinza, larguraCabecalho);
  const clubeIdent = [dados.clube || "", dados.clubeCnpj ? `CNPJ ${dados.clubeCnpj}` : "", dados.clubeCr ? `CR ${dados.clubeCr}` : ""]
    .filter(Boolean)
    .join(" — ");
  if (clubeIdent) desenharParagrafo(clubeIdent, 8.5, helveticaBold, 11, preto, larguraCabecalho);
  if (logoImg) {
    pagina.drawImage(logoImg, { x: LARGURA - MARGEM - logoLargura, y: ALTURA - MARGEM - logoAltura, width: logoLargura, height: logoAltura });
  }
  y -= 3;
  pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 1.5, color: preto });
  y -= 11;

  // O aluno FAZ o curso NO clube — não "é do clube": a frase antiga
  // ("do clube de tiro ...") dava a entender que ele era do clube.
  // Sem WhatsApp no termo: nome e CPF bastam, junto com a foto do
  // documento anexado (pedido do responsável, 09/12/2026).
  const intro = `Eu, ${dados.nome || "—"}${dados.cpf ? `, CPF ${dados.cpf}` : ""}, aluno do Curso de Fundamentos Práticos de Tiro realizado no ${clubeIdent ? `${clubeIdent}` : "clube de tiro"}, declaro que li, entendi e aceito as condições abaixo para participar do curso:`;
  desenharParagrafo(intro, 8.5, helvetica, 11);
  y -= 2;
  dados.clausulas.forEach((clausula, i) => {
    desenharParagrafo(`${i + 1}. ${clausula}`, 8.5, helvetica, 11);
  });
  y -= 2;
  if (dados.submittedAt) {
    desenharParagrafo(`Enviado em: ${formatarDataHoraBR(dados.submittedAt)} — aceite registrado eletronicamente.`, 8, helvetica, 10);
  }

  // Assinaturas desenhadas (imagens) sobre as linhas — todas na mesma
  // folha A4: a do aluno, as dos instrutores cadastrados (até 5, cada
  // uma com o nome do instrutor embaixo) e a do clube. A primeira
  // linha é aluno + 1º instrutor (ou clube, se não houver instrutor);
  // as demais vão numa grade compacta (3 por linha, imagem menor), para
  // 5 instrutores + clube caberem sem estourar a folha. Sem nenhuma
  // assinatura cadastrada, sai só a linha do aluno + a linha em branco
  // do instrutor, como antes. A assinatura única antiga
  // (assinaturaInstrutorUrl) vale como o 1º instrutor.
  y -= 6;
  novaPaginaSePrecisar(80);
  // Nome sob a linha: quebra em até 2 linhas medidas (nunca corta o
  // nome com "…" numa 1ª linha que caberia inteira); se nem 2 linhas
  // bastarem, a 2ª termina com "…".
  const linhasNome = (nome: string, larguraMax: number, fonte: any, tamanho: number): string[] => {
    const linhas = quebrarTexto(nome, (t) => fonte.widthOfTextAtSize(t, tamanho), larguraMax).slice(0, 2);
    if (linhas.length === 2) {
      const segunda = linhas[1]!;
      if (fonte.widthOfTextAtSize(segunda, tamanho) > larguraMax) {
        let s = segunda;
        while (s.length > 1 && fonte.widthOfTextAtSize(`${s}…`, tamanho) > larguraMax) s = s.slice(0, -1).trimEnd();
        linhas[1] = `${s}…`;
      }
    }
    return linhas;
  };
  const resolverNomeInstrutor = (nome: string | null | undefined): string => {
    const gravado = nome?.trim() || "";
    const perfil = dados.nomeInstrutor?.trim() || "";
    const substituir = !gravado || gravado === "Instrutor responsável"
      || (perfil && gravado !== perfil && gravado === (dados.clube || "").trim());
    return substituir ? (perfil || "Instrutor responsável") : gravado;
  };
  const instrutores: { nome: string; url: string | null }[] =
    dados.assinaturasInstrutores && dados.assinaturasInstrutores.length > 0
      ? dados.assinaturasInstrutores.map((i) => ({ nome: resolverNomeInstrutor(i.nome), url: i.url }))
      : dados.assinaturaInstrutorUrl
        ? [{ nome: resolverNomeInstrutor(null), url: dados.assinaturaInstrutorUrl }]
        : [];
  const clube: { nome: string; url: string | null } | null =
    dados.assinaturaClube && dados.assinaturaClube.url
      ? { nome: dados.assinaturaClube.rotulo || "Clube de Tiro", url: dados.assinaturaClube.url }
      : null;
  const assinarBloco = async (
    x: number,
    url: string | null | undefined,
    nome: string,
    rotulo: string,
    largura = 230,
    alturaImgMax = 34,
    tamNome = 8,
    tamRotulo = 7,
  ) => {
    let alturaImg = 0;
    if (url) {
      const bytes = await buscarBytesImagem(url);
      if (bytes && (isPng(bytes) || isJpeg(bytes))) {
        try {
          const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          // Encaixe "contain": escala única pelos dois eixos, para a
          // imagem NUNCA distorcer. Antes a largura ficava fixa em
          // `largura` e só a altura era cortada para `alturaImgMax`,
          // então uma assinatura de canvas largo (ex.: 800x240 px)
          // saía achatada/esticada na horizontal — foi o que o Felipe
          // viu na foto de 09/12/2026. Agora largura e altura usam a
          // mesma escala (a menor que cabe na caixa), a imagem fica
          // centralizada na coluna e mantém a proporção original.
          const escala = Math.min(largura / img.width, alturaImgMax / img.height);
          const larguraImg = img.width * escala;
          const altura = img.height * escala;
          pagina.drawImage(img, { x: x + (largura - larguraImg) / 2, y: y - altura - 4, width: larguraImg, height: altura });
          alturaImg = altura;
        } catch {
          // Assinatura inválida: fica só a linha em branco.
        }
      }
    }
    const linhaY = y - Math.max(alturaImg, 0) - 6;
    pagina.drawLine({ start: { x, y: linhaY }, end: { x: x + largura, y: linhaY }, thickness: 1, color: preto });
    const linhas = linhasNome(nome, largura, helveticaBold, tamNome);
    linhas.forEach((linha, i) => {
      pagina.drawText(linha, { x, y: linhaY - 11 - i * (tamNome + 2), size: tamNome, font: helveticaBold, color: preto });
    });
    const rotuloY = linhaY - 11 - (linhas.length - 1) * (tamNome + 2) - 10;
    pagina.drawText(rotulo, { x, y: rotuloY, size: tamRotulo, font: helvetica, color: cinza });
    return rotuloY - 9;
  };
  const yAluno = await assinarBloco(MARGEM, dados.assinaturaAlunoUrl, dados.nome || "Aluno(a)", "Assinatura do(a) aluno(a)");
  let yFim = yAluno;
  const segundo = instrutores[0] ?? clube;
  if (segundo) {
    const rotuloSegundo = instrutores[0] ? "Assinatura do instrutor" : "Assinatura do clube";
    const ySegundo = await assinarBloco(MARGEM + 309, segundo.url, segundo.nome, rotuloSegundo);
    yFim = Math.min(yFim, ySegundo);
  } else {
    // Sem assinatura cadastrada: linha em branco do instrutor, como antes.
    const ySegundo = await assinarBloco(MARGEM + 309, null, resolverNomeInstrutor(null), "Assinatura do instrutor / clube");
    yFim = Math.min(yFim, ySegundo);
  }
  // Grade compacta com os demais instrutores + o clube (quando o clube
  // não ocupou a 2ª coluna da 1ª linha): 3 por linha, imagem de até
  // 22 pt de altura (encaixe "contain", sem distorcer), nome 8,5 pt e rótulo 7,5 pt.
  const extras: { nome: string; url: string | null; rotulo: string }[] = [
    ...instrutores.slice(1).map((i) => ({ nome: i.nome, url: i.url, rotulo: "Assinatura do instrutor" })),
    ...(clube && instrutores[0] ? [{ nome: clube.nome, url: clube.url, rotulo: "Assinatura do clube" }] : []),
  ];
  if (extras.length > 0) {
    const LARGURA_COL = (LARGURA_TEXTO - 2 * 12) / 3;
    let yTopo = yFim - 2;
    for (let i = 0; i < extras.length; i += 3) {
      const linha = extras.slice(i, i + 3);
      let yBaixoLinha = yTopo;
      y = yTopo; // assinarBloco desenha a partir do y atual
      for (let j = 0; j < linha.length; j++) {
        const e = linha[j]!;
        const x = MARGEM + j * (LARGURA_COL + 12);
        const yBaixo = await assinarBloco(x, e.url, e.nome, e.rotulo, LARGURA_COL, 22, 8, 7);
        yBaixoLinha = Math.min(yBaixoLinha, yBaixo);
      }
      yFim = yBaixoLinha;
      yTopo = yFim - 4;
    }
  }
  yFim -= 6;

  return { doc, pagina, helvetica, helveticaBold, rgb, yFim };
}

/**
 * Rodapé da página do termo: logozinha da Tiro Fácil (14 pt) ao lado
 * do texto "Documento emitido por tirofacil.com.br", centralizado no
 * fim da folha, acima da margem.
 */
async function desenharRodapeTermo(
  doc: any,
  pagina: any,
  helvetica: any,
  rgb: any,
  logoUrl?: string | null,
): Promise<void> {
  const LARGURA = 595.28;
  const MARGEM = 28;
  const texto = "Documento emitido por tirofacil.com.br";
  const tamanho = 8;
  const larguraTexto = helvetica.widthOfTextAtSize(texto, tamanho);
  let logoImg: any = null;
  let logoLargura = 0;
  let logoAltura = 0;
  if (logoUrl) {
    const bytes = await buscarBytesImagem(logoUrl);
    if (bytes && (isPng(bytes) || isJpeg(bytes))) {
      try {
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        logoAltura = 14;
        logoLargura = (img.width / img.height) * logoAltura;
        if (logoLargura > 28) {
          logoLargura = 28;
          logoAltura = (img.height / img.width) * 28;
        }
        logoImg = img;
      } catch {
        // Logo inválida: rodapé sai só com o texto.
      }
    }
  }
  const total = logoImg ? logoLargura + 5 + larguraTexto : larguraTexto;
  let x = (LARGURA - total) / 2;
  const yBase = 24;
  pagina.drawLine({ start: { x: MARGEM, y: 40 }, end: { x: LARGURA - MARGEM, y: 40 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
  if (logoImg) {
    pagina.drawImage(logoImg, { x, y: yBase - 2, width: logoLargura, height: logoAltura });
    x += logoLargura + 5;
  }
  pagina.drawText(texto, { x, y: yBase, size: tamanho, font: helvetica, color: rgb(0.35, 0.35, 0.35) });
}

/**
 * Gera o PDF do termo preenchido (A4), com os mesmos dados do TermoDocument
 * em HTML: título, clube com CNPJ e CR, aluno, cláusulas, data/hora do
 * envio e as assinaturas desenhadas (aluno com o dedo + instrutor
 * cadastrado). Devolve os bytes do PDF ainda SEM assinatura digital.
 * Sem a mensagem da ICP: ela só existe de fato quando o PDF é assinado
 * com o certificado A1 (o painel de assinaturas do leitor mostra).
 */
export async function gerarPdfTermo(dados: TermoPdfDados): Promise<Uint8Array> {
  const { doc, pagina, helvetica, rgb } = await montarTermo(dados);
  await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
  return doc.save();
}

// ---------------------------------------------------------------------------
// Termo de autorização — uso da senha gov.br pelo despachante + ciência
// de prazo da PF (pedido do Felipe, 10/12/2026, guia Despachante).
//
// O cliente autoriza o despachante a usar a senha da conta gov.br dele
// só para consultar o andamento e dar entrada/protocolar processos na
// PF, e declara que entende que o prazo de o processo ficar pronto
// depende pura e exclusivamente da Polícia Federal, depois de o
// despachante ter dado entrada e protocolado. O PDF é gerado no
// navegador com pdf-lib (mesma base do termo do clube), 1 página A4,
// com a assinatura do cliente feita com o dedo e a do despachante
// (com o dedo na tela ou à mão, depois de imprimir).
//
// ATENÇÃO — revisão jurídica: o texto abaixo foi redigido como termo
// de autorização/ciência, sem promessa de prazo ou de resultado, mas
// NÃO substitui a revisão de um advogado. Antes de usar em massa,
// vale o Felipe mostrar a um advogado de confiança.
// ---------------------------------------------------------------------------

export const TERMO_AUTORIZACAO_GOV_CLAUSULAS: string[] = [
  "Autorizo o(a) despachante acima identificado(a) a acessar a minha conta gov.br, com o meu CPF e a minha senha, exclusivamente para consultar o andamento dos meus processos e dar entrada e protocolar processos junto à Polícia Federal.",
  "A senha só pode ser usada para os fins acima. O(a) despachante deve guardá-la em sigilo, não pode compartilhá-la com terceiros nem usá-la para nenhum outro serviço. Posso trocar a minha senha a qualquer momento e devo avisar o(a) despachante, e posso revogar esta autorização a qualquer momento, por escrito.",
  "Estou ciente de que o prazo para o processo ficar pronto depende pura e exclusivamente da Polícia Federal, após o(a) despachante ter dado entrada no processo e protocolado. O(a) despachante não pode garantir prazo, deferimento ou qualquer resultado do processo.",
  "Declaro que os dados e documentos que entreguei são verdadeiros e que a senha informada é da minha própria conta gov.br.",
  "Esta autorização vale até a conclusão do processo ou até eu revogá-la por escrito, o que acontecer primeiro.",
];

export interface TermoAutorizacaoGovDados {
  nome: string;
  cpf: string;
  despachante: string;
  /** Data por extenso, ex.: "10 de dezembro de 2026". */
  data: string;
  /** URL (data: ou mesma origem) da assinatura do cliente feita com o dedo. */
  assinaturaClienteUrl?: string | null;
  /** URL (data: ou mesma origem) da assinatura do despachante feita com o dedo. */
  assinaturaDespachanteUrl?: string | null;
  /** URL (mesma origem) da logo da Tiro Fácil, para o rodapé. */
  tiroFacilLogoUrl?: string | null;
  /** URL (mesma origem) da logo do(a) despachante / clube de tiro /
   *  instrutor — aparece no topo do termo, como a logo do clube no
   *  Termo de Curso. */
  logoUrl?: string | null;
  /** Identificação de quem assina pelo(a) despachante / clube de
   *  tiro, já formatada, ex.: "CPF 123.456.789-00" ou
   *  "CNPJ 12.345.678/0001-90 — CR 123456". */
  despachanteIdent?: string;
}

/** Formata a identificação de quem assina pelo(a) despachante /
 *  clube de tiro: CPF (11 dígitos) ou CNPJ (14 dígitos) com
 *  máscara, mais o CR do clube quando houver. */
export function formatarIdentDespachante(
  identTipo: string | null | undefined,
  identNumero: string | null | undefined,
  clubeCr: string | null | undefined,
): string {
  const digitos = (identNumero ?? "").replace(/\D/g, "");
  let ident = "";
  if (digitos.length === 11) {
    ident = `CPF ${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
  } else if (digitos.length === 14) {
    ident = `CNPJ ${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
  } else if (digitos) {
    ident = `${identTipo === "cnpj" ? "CNPJ" : "CPF"} ${digitos}`;
  }
  const cr = (clubeCr ?? "").trim();
  const partes = [ident, cr ? `CR ${cr}` : ""].filter(Boolean);
  return partes.join(" — ");
}

/** Nome do arquivo do PDF do termo de autorização gov.br. */
export function nomeArquivoTermoAutorizacaoGov(nome: string): string {
  const base = (nome || "termo").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "termo";
  return `termo-autorizacao-gov-br-${base}.pdf`;
}

/**
 * Monta o Termo de Autorização gov.br numa página A4 e devolve o
 * documento, a página e a posição (y) onde o conteúdo termina —
 * sem rodapé: o rodapé é desenhado por quem gera o PDF final, e o
 * documento com foto (quando houver) é embutido no espaço que sobra
 * na mesma folha, como no Termo de Curso.
 *
 * Cabeçalho nos moldes do Termo de Curso: logo do(a) despachante /
 * clube de tiro / instrutor no canto superior direito (máx. 36 pt),
 * nome de quem assina com CPF ou CNPJ e CR do clube quando houver,
 * e a assinatura com o rótulo "Despachante / Clube de Tiro".
 */
async function montarTermoAutorizacaoGov(dados: TermoAutorizacaoGovDados): Promise<{
  doc: any;
  pagina: any;
  helvetica: any;
  helveticaBold: any;
  rgb: any;
  yFim: number;
}> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("Termo de Autorização — Uso da senha gov.br e ciência de prazo");
  doc.setAuthor("Tiro Fácil — Secretaria Pista Quente");
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const LARGURA = 595.28; // A4
  const ALTURA = 841.89;
  const MARGEM = 28; // igual ao Termo de Curso — margem 40 deixava o
  // termo mais comprido e sobrava pouco espaço para o documento anexo,
  // que saía pequeno no meio da folha (foto do Felipe, 10/12/2026).
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;
  const preto = rgb(0, 0, 0);
  const cinza = rgb(0.35, 0.35, 0.35);

  const pagina = doc.addPage([LARGURA, ALTURA]);
  let y = ALTURA - MARGEM;

  const desenharParagrafo = (texto: string, tamanho: number, fonte: any, espacamento = 11, cor = preto, larguraMax = LARGURA_TEXTO) => {
    const linhas = quebrarTexto(texto, (t) => fonte.widthOfTextAtSize(t, tamanho), larguraMax);
    for (const linha of linhas) {
      pagina.drawText(linha, { x: MARGEM, y, size: tamanho, font: fonte, color: cor });
      y -= espacamento;
    }
  };

  // Logo do(a) despachante / clube de tiro / instrutor: mede primeiro
  // (máx. 36 pt de lado) e o cabeçalho só usa a largura que sobra —
  // a logo fica no canto superior direito, sem passar por cima de
  // nenhuma linha de texto (mesmo padrão do Termo de Curso).
  let logoImg: any = null;
  let logoLargura = 0;
  let logoAltura = 0;
  if (dados.logoUrl) {
    const bytes = await buscarBytesImagem(dados.logoUrl);
    if (bytes && (isPng(bytes) || isJpeg(bytes))) {
      try {
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        logoLargura = Math.min(36, img.width);
        logoAltura = (img.height / img.width) * logoLargura;
        if (logoAltura > 36) {
          logoAltura = 36;
          logoLargura = (img.width / img.height) * 36;
        }
        logoImg = img;
      } catch {
        // Logo inválida: segue sem ela, o termo continua válido.
      }
    }
  }
  const larguraCabecalho = logoLargura ? LARGURA_TEXTO - logoLargura - 10 : LARGURA_TEXTO;

  desenharParagrafo("TERMO DE AUTORIZAÇÃO", 11, helveticaBold, 13, preto, larguraCabecalho);
  desenharParagrafo("Uso da senha gov.br pelo despachante e ciência do prazo da Polícia Federal", 8, helvetica, 10, cinza, larguraCabecalho);
  // Quem assina pelo(a) despachante / clube de tiro, com CPF ou CNPJ
  // e CR do clube quando houver — nos moldes do Termo de Curso.
  const identDespachante = [dados.despachante || "", dados.despachanteIdent || ""].filter(Boolean).join(" — ");
  if (identDespachante) desenharParagrafo(identDespachante, 8.5, helveticaBold, 11, preto, larguraCabecalho);
  if (logoImg) {
    pagina.drawImage(logoImg, { x: LARGURA - MARGEM - logoLargura, y: ALTURA - MARGEM - logoAltura, width: logoLargura, height: logoAltura });
  }
  y -= 3;
  pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 1.5, color: preto });
  y -= 11;

  const intro = `Eu, ${dados.nome || "—"}${dados.cpf ? `, CPF ${dados.cpf}` : ""}, autorizo ${dados.despachante ? `${dados.despachante}, despachante` : "o(a) despachante"} a usar a senha da minha conta gov.br para os fins abaixo, e declaro que li, entendi e aceito as condições deste termo:`;
  desenharParagrafo(intro, 8.5, helvetica, 11);
  y -= 2;
  TERMO_AUTORIZACAO_GOV_CLAUSULAS.forEach((clausula, i) => {
    desenharParagrafo(`${i + 1}. ${clausula}`, 8.5, helvetica, 11);
  });
  y -= 2;
  if (dados.data) desenharParagrafo(`Data: ${dados.data}.`, 8, helvetica, 10);

  // Assinaturas: cliente (com o dedo) e despachante / clube de tiro
  // (com o dedo, salvo uma vez só, ou à mão, depois de imprimir).
  // Encaixe "contain", sem distorcer.
  const assinarBloco = async (x: number, url: string | null | undefined, nome: string, rotulo: string, linhaExtra?: string) => {
    const largura = 230;
    let alturaImg = 0;
    if (url) {
      const bytes = await buscarBytesImagem(url);
      if (bytes && (isPng(bytes) || isJpeg(bytes))) {
        try {
          const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const escala = Math.min(largura / img.width, 34 / img.height);
          const larguraImg = img.width * escala;
          const altura = img.height * escala;
          pagina.drawImage(img, { x: x + (largura - larguraImg) / 2, y: y - altura - 4, width: larguraImg, height: altura });
          alturaImg = altura;
        } catch {
          // Assinatura inválida: fica só a linha em branco.
        }
      }
    }
    const linhaY = y - Math.max(alturaImg, 0) - 6;
    pagina.drawLine({ start: { x, y: linhaY }, end: { x: x + largura, y: linhaY }, thickness: 1, color: preto });
    const linhasNome = quebrarTexto(nome, (t) => helveticaBold.widthOfTextAtSize(t, 8), largura).slice(0, 2);
    linhasNome.forEach((linha, i) => {
      pagina.drawText(linha, { x, y: linhaY - 11 - i * 10, size: 8, font: helveticaBold, color: preto });
    });
    let rotuloY = linhaY - 11 - (linhasNome.length - 1) * 10 - 10;
    pagina.drawText(rotulo, { x, y: rotuloY, size: 7, font: helvetica, color: cinza });
    if (linhaExtra) {
      rotuloY -= 10;
      pagina.drawText(linhaExtra, { x, y: rotuloY, size: 7, font: helvetica, color: cinza });
    }
    return rotuloY - 9;
  };

  y -= 6;
  const yCliente = await assinarBloco(MARGEM, dados.assinaturaClienteUrl, dados.nome || "Cliente", "Assinatura do(a) cliente");
  const yDesp = await assinarBloco(
    MARGEM + 309,
    dados.assinaturaDespachanteUrl,
    dados.despachante || "Despachante",
    "Assinatura do(a) despachante / clube de tiro",
    dados.despachanteIdent || undefined,
  );
  void yCliente;
  return { doc, pagina, helvetica, helveticaBold, rgb, yFim: Math.min(yCliente, yDesp) - 6 };
}

export async function gerarPdfTermoAutorizacaoGov(dados: TermoAutorizacaoGovDados): Promise<Uint8Array> {
  const { doc, pagina, helvetica, rgb } = await montarTermoAutorizacaoGov(dados);
  await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
  return doc.save();
}

// ---------------------------------------------------------------------------
// PDF do Termo de Autorização gov.br + documento com foto (CNH ou
// identidade) — igual ao Termo de Curso: UMA única página A4, o termo
// em cima e o documento reduzido embaixo, na mesma folha. O anexo é
// passado já como bytes; se falhar, o termo sai sozinho e o `aviso`
// explica — nunca bloqueia o termo. Como no Termo de Curso, cabem até
// 2 páginas do documento em PDF, lado a lado, na mesma folha.
// ---------------------------------------------------------------------------

export interface TermoAutorizacaoGovComAnexoResultado {
  bytes: Uint8Array;
  paginasAnexo: number;
  aviso: string | null;
}

export async function gerarPdfTermoAutorizacaoGovComAnexo(
  dados: TermoAutorizacaoGovDados,
  anexo: TermoAnexo | null,
): Promise<TermoAutorizacaoGovComAnexoResultado> {
  if (!anexo || !anexo.bytes.length) {
    const bytes = await gerarPdfTermoAutorizacaoGov(dados);
    return { bytes, paginasAnexo: 0, aviso: null };
  }
  const { PDFDocument } = await import("pdf-lib");
  const LARGURA = 595.28; // A4
  const MARGEM = 28; // igual ao Termo de Curso: o documento anexo usa
  // a largura total da folha (539,28 pt), não 515,28 pt.
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;
  try {
    const { doc, pagina, helvetica, helveticaBold, rgb, yFim } = await montarTermoAutorizacaoGov(dados);
    const chao = 44; // acima da linha do rodapé (40 pt)
    const rotuloY = yFim - 8;
    const topoAnexo = rotuloY - 12;
    const alturaDisp = Math.max(90, topoAnexo - chao);
    pagina.drawText("Documento com foto — anexo (reduzido, na mesma folha)", {
      x: MARGEM, y: rotuloY, size: 8.5, font: helveticaBold, color: rgb(0, 0, 0),
    });

    let incluidos = 0;
    let totalAnexo = 0;
    let aviso: string | null = null;

    // Recorta uma página do anexo para a caixa disponível: a página é
    // desenhada na largura total da caixa e o que passa da altura é
    // cortado — a CNH digital do gov.br é uma folha A4 retrato com o
    // conteúdo só no topo e o resto em branco, então sem o corte ela
    // ficava minúscula no meio da folha. Só recorta quando o excesso
    // é de até 80% da altura disponível; acima disso, usa o encaixe
    // normal, para não cortar documento que preenche a folha.
    // Mesmo método do Termo de Curso (gerarPdfTermoComAnexo).
    const recortarPaginaAnexo = async (
      bytesAnexo: Uint8Array,
      indice: number,
      larguraCaixa: number,
      alturaCaixa: number,
    ): Promise<{ embutida: any; largura: number; altura: number }> => {
      const src = await PDFDocument.load(bytesAnexo);
      const pg = src.getPage(indice);
      if (!pg) throw new Error("página do documento não encontrada.");
      const w = pg.getWidth();
      const h = pg.getHeight();
      const alturaEscalada = h * (larguraCaixa / w);
      if (h > w && alturaEscalada > alturaCaixa && alturaEscalada <= alturaCaixa * 1.8) {
        const tmp = await PDFDocument.create();
        const embTmp = await tmp.embedPdf(bytesAnexo, [indice]);
        const tp = tmp.addPage([larguraCaixa, alturaCaixa]);
        tp.drawPage(embTmp[0]!, { x: 0, y: alturaCaixa - alturaEscalada, width: larguraCaixa, height: alturaEscalada });
        const tmpBytes = await tmp.save();
        const rec = await doc.embedPdf(tmpBytes, [0]);
        return { embutida: rec[0]!, largura: larguraCaixa, altura: alturaCaixa };
      }
      const emb = await doc.embedPdf(bytesAnexo, [indice]);
      const e = emb[0]!;
      const escala = Math.min(larguraCaixa / e.width, alturaCaixa / e.height);
      return { embutida: e, largura: e.width * escala, altura: e.height * escala };
    };

    if (anexo.tipo === "application/pdf") {
      const docAnexo = await PDFDocument.load(anexo.bytes);
      totalAnexo = docAnexo.getPageCount();
      if (totalAnexo === 0) throw new Error("PDF do documento sem páginas.");
      // Na mesma folha cabem até 2 páginas do documento, lado a lado.
      // A identidade/CNH é a 1ª página. Página única usa a LARGURA
      // TOTAL da folha; página retrato com conteúdo só no topo (CNH
      // digital) é recortada na altura disponível, para ficar grande.
      incluidos = Math.min(totalAnexo, 2);
      const larguraCaixa = incluidos === 2 ? (LARGURA_TEXTO - 12) / 2 : LARGURA_TEXTO;
      const paginas: { embutida: any; largura: number; altura: number }[] = [];
      for (let i = 0; i < incluidos; i++) {
        paginas.push(await recortarPaginaAnexo(anexo.bytes, i, larguraCaixa, alturaDisp));
      }
      const larguraTotal = paginas.reduce((s, m) => s + m.largura, 0) + 12 * (incluidos - 1);
      let x = MARGEM + (LARGURA_TEXTO - larguraTotal) / 2;
      paginas.forEach((m) => {
        pagina.drawPage(m.embutida, {
          x,
          y: topoAnexo - m.altura,
          width: m.largura,
          height: m.altura,
        });
        x += m.largura + 12;
      });
    } else if (anexo.tipo.startsWith("image/")) {
      let bytesImg = anexo.bytes;
      let jpeg = isJpeg(bytesImg);
      if (!jpeg && !isPng(bytesImg)) {
        if (!isWebp(bytesImg)) throw new Error("formato de imagem sem suporte (só JPG, PNG e WebP).");
        const convertido = await converterImagemParaJpeg(bytesImg);
        if (!convertido) throw new Error("não foi possível converter a imagem WebP neste aparelho.");
        bytesImg = convertido;
        jpeg = true;
      }
      const img = jpeg ? await doc.embedJpg(bytesImg) : await doc.embedPng(bytesImg);
      const escala = Math.min(LARGURA_TEXTO / img.width, alturaDisp / img.height);
      const largura = img.width * escala;
      const altura = img.height * escala;
      pagina.drawImage(img, {
        x: MARGEM + (LARGURA_TEXTO - largura) / 2,
        y: topoAnexo - altura,
        width: largura,
        height: altura,
      });
      totalAnexo = 1;
      incluidos = 1;
    } else {
      throw new Error("tipo de documento sem suporte (só PDF ou imagem).");
    }

    if (totalAnexo > incluidos) {
      aviso = `O documento anexado tem ${totalAnexo} páginas: só ${incluidos === 1 ? "a 1ª página (foto)" : "as 2 primeiras páginas"} cabem na mesma folha do termo. Imprima as demais páginas do documento original à parte.`;
    }

    await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
    return { bytes: await doc.save(), paginasAnexo: incluidos, aviso };
  } catch (e: any) {
    const bytes = await gerarPdfTermoAutorizacaoGov(dados);
    return {
      bytes,
      paginasAnexo: 0,
      aviso: `O documento anexado (${anexo.nome || "arquivo do cliente"}) não pôde ser incluído neste PDF: ${e?.message || "arquivo inválido."} Baixe o documento original e imprima junto com o termo.`,
    };
  }
}

// ---------------------------------------------------------------------------
// DECLARAÇÃO DE RESIDÊNCIA — guia Despachante (pedido do Felipe,
// 10/12/2026). Texto exato do modelo aprovado por ele (em
// workspace/your_files/declaracao-de-residencia.md): quem declara
// (nome, CPF, RG, proprietário/inquilino), quem é declarado (nome,
// CPF, RG), endereço completo, vínculo (grau de parentesco ou
// relação) e desde quando mora lá, mais a ciência da falsidade
// (art. 299 do Código Penal e Lei nº 7.115/83). Duas assinaturas:
// declarante e declarado, lado a lado, como cliente e despachante no
// termo gov.br. Medidas exatas do Termo de Curso / termo gov.br
// (margem 28, fontes 8,5/11), para o documento anexo sair grande na
// mesma folha A4.
// ---------------------------------------------------------------------------

export interface DeclaracaoResidenciaDados {
  declaranteNome: string;
  declaranteCpf: string;
  declaranteRg: string;
  /** "proprietario" ou "inquilino" — como quem declara se apresenta. */
  declaranteCondicao: string;
  declaradoNome: string;
  declaradoCpf: string;
  declaradoRg: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  /** Grau de parentesco ou relação, ex.: "filho", "cônjuge", "inquilino". */
  vinculo: string;
  /** Data por extenso, ex.: "10 de dezembro de 2026" — data do envio. */
  data: string;
  /** Desde quando o declarado mora no endereço, ex.: "15/03/2024". */
  resideDesde: string;
  /** URL (data: ou mesma origem) da assinatura do declarante (dedo). */
  assinaturaDeclaranteUrl?: string | null;
  /** URL (data: ou mesma origem) da assinatura do declarado (dedo). */
  assinaturaDeclaradoUrl?: string | null;
  /** Quando true, o PDF é a versão para assinar pelo gov.br: sem
   *  assinatura de dedo e sem o espaço em branco dela — no lugar de
   *  cada assinatura fica um quadrado "[ assinatura gov aqui ]"
   *  acima da linha, para o Assinador gov.br posicionar a
   *  assinatura digital ali. */
  espacoGovBr?: boolean;
  /** URL (mesma origem) da logo da Tiro Fácil, para o rodapé. */
  tiroFacilLogoUrl?: string | null;
  /** URL (mesma origem) da logo do(a) despachante / clube de tiro. */
  logoUrl?: string | null;
  /** Identificação de quem assina pelo(a) despachante / clube de
   *  tiro, já formatada. */
  despachanteIdent?: string;
  /** Nome do(a) despachante fixado (aparece no rodapé do termo). */
  despachante?: string;
}

/** Nome do arquivo do PDF da Declaração de residência. */
export function nomeArquivoDeclaracaoResidencia(nome: string): string {
  const base = (nome || "declaracao").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "declaracao";
  return `declaracao-de-residencia-${base}.pdf`;
}

function formatarDataResideDesde(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

async function montarDeclaracaoResidencia(dados: DeclaracaoResidenciaDados): Promise<{
  doc: any;
  pagina: any;
  helvetica: any;
  helveticaBold: any;
  rgb: any;
  yFim: number;
}> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle("Declaração de Residência");
  doc.setAuthor("Tiro Fácil — Secretaria Pista Quente");
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const LARGURA = 595.28; // A4
  const ALTURA = 841.89;
  const MARGEM = 28; // igual ao Termo de Curso / termo gov.br
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;
  const preto = rgb(0, 0, 0);
  const cinza = rgb(0.35, 0.35, 0.35);

  const pagina = doc.addPage([LARGURA, ALTURA]);
  let y = ALTURA - MARGEM;

  const desenharParagrafo = (texto: string, tamanho: number, fonte: any, espacamento = 11, cor = preto, larguraMax = LARGURA_TEXTO) => {
    const linhas = quebrarTexto(texto, (t) => fonte.widthOfTextAtSize(t, tamanho), larguraMax);
    for (const linha of linhas) {
      pagina.drawText(linha, { x: MARGEM, y, size: tamanho, font: fonte, color: cor });
      y -= espacamento;
    }
  };

  let logoImg: any = null;
  let logoLargura = 0;
  let logoAltura = 0;
  if (dados.logoUrl) {
    const bytes = await buscarBytesImagem(dados.logoUrl);
    if (bytes && (isPng(bytes) || isJpeg(bytes))) {
      try {
        const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        logoLargura = Math.min(36, img.width);
        logoAltura = (img.height / img.width) * logoLargura;
        if (logoAltura > 36) {
          logoAltura = 36;
          logoLargura = (img.width / img.height) * 36;
        }
        logoImg = img;
      } catch {
        // Logo inválida: segue sem ela.
      }
    }
  }
  const larguraCabecalho = logoLargura ? LARGURA_TEXTO - logoLargura - 10 : LARGURA_TEXTO;

  desenharParagrafo("DECLARAÇÃO DE RESIDÊNCIA", 11, helveticaBold, 13, preto, larguraCabecalho);
  desenharParagrafo("Declaração de residência para fins de comprovação de endereço", 8, helvetica, 10, cinza, larguraCabecalho);
  const identDespachante = [dados.despachante || "", dados.despachanteIdent || ""].filter(Boolean).join(" — ");
  if (identDespachante) desenharParagrafo(identDespachante, 8.5, helveticaBold, 11, preto, larguraCabecalho);
  if (logoImg) {
    pagina.drawImage(logoImg, { x: LARGURA - MARGEM - logoLargura, y: ALTURA - MARGEM - logoAltura, width: logoLargura, height: logoAltura });
  }
  y -= 3;
  pagina.drawLine({ start: { x: MARGEM, y }, end: { x: LARGURA - MARGEM, y }, thickness: 1.5, color: preto });
  y -= 11;

  const condicao = "proprietário(a)"; // Quem declara é SEMPRE o proprietário do imóvel (regra do Felipe, 11/12/2026) — não há opção de inquilino para o declarante.
  const endereco = `${dados.logradouro || "—"}, nº ${dados.numero || "—"}${dados.complemento ? `, ${dados.complemento}` : ""}, bairro ${dados.bairro || "—"}, ${dados.cidade || "—"}/${dados.uf || "—"}, CEP ${dados.cep || "—"}`;
  // Texto exato do modelo aprovado pelo Felipe (só com os campos
  // preenchidos no lugar dos traços).
  desenharParagrafo("Quem está declarando", 8.5, helveticaBold, 11);
  desenharParagrafo(`Eu, ${dados.declaranteNome || "—"}, brasileiro(a), portador(a) do CPF nº ${dados.declaranteCpf || "—"} e do RG nº ${dados.declaranteRg || "—"}, ${condicao} do imóvel no endereço abaixo, declaro, para os devidos fins e sob as penas da lei, que:`, 8.5, helvetica, 11);
  y -= 2;
  desenharParagrafo("Quem é o declarado", 8.5, helveticaBold, 11);
  desenharParagrafo(`O(a) Sr(a). ${dados.declaradoNome || "—"}, brasileiro(a), portador(a) do CPF nº ${dados.declaradoCpf || "—"} e do RG nº ${dados.declaradoRg || "—"}, reside no meu endereço, no seguinte local:`, 8.5, helvetica, 11);
  desenharParagrafo(endereco, 8.5, helvetica, 11);
  y -= 2;
  desenharParagrafo("Vínculo entre o declarante e o declarado", 8.5, helveticaBold, 11);
  desenharParagrafo(`O(a) declarado(a) é meu(minha) ${dados.vinculo || "—"} e reside neste endereço desde ${formatarDataResideDesde(dados.resideDesde) || "—"}.`, 8.5, helvetica, 11);
  y -= 2;
  desenharParagrafo("Declaro ainda que as informações acima são verdadeiras, estando ciente de que a falsidade desta declaração configura crime, nos termos do art. 299 do Código Penal, e da Lei nº 7.115, de 29 de agosto de 1983.", 8.5, helvetica, 11);
  y -= 2;
  if (dados.data) desenharParagrafo(`${dados.cidade || ""}${dados.cidade ? ", " : ""}${dados.data}.`, 8, helvetica, 10);

  // Assinaturas: declarante (esquerda) e declarado (direita) —
  // mesmo bloco do termo gov.br (imagem "contain", sem distorcer).
  // Na versão para o gov.br (espacoGovBr), NÃO desenha a assinatura
  // de dedo nem deixa o espaço em branco dela: no lugar fica um
  // quadrado "[ assinatura gov aqui ]" acima da linha, com só a
  // linha, o nome e o CPF embaixo.
  const assinarBloco = async (x: number, url: string | null | undefined, nome: string, rotulo: string, linhaExtra?: string) => {
    const largura = 230;
    let alturaImg = 0;
    if (dados.espacoGovBr) {
      const alturaQuadrado = 72;
      const textoQuadrado = "[ assinatura gov aqui ]";
      pagina.drawRectangle({
        x,
        y: y - alturaQuadrado,
        width: largura,
        height: alturaQuadrado,
        borderWidth: 1,
        borderColor: preto,
      });
      const larguraTexto = helvetica.widthOfTextAtSize(textoQuadrado, 8);
      pagina.drawText(textoQuadrado, {
        x: x + (largura - larguraTexto) / 2,
        y: y - alturaQuadrado / 2 - 3,
        size: 8,
        font: helvetica,
        color: cinza,
      });
      alturaImg = alturaQuadrado;
    } else if (url) {
      const bytes = await buscarBytesImagem(url);
      if (bytes && (isPng(bytes) || isJpeg(bytes))) {
        try {
          const img = isPng(bytes) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const escala = Math.min(largura / img.width, 34 / img.height);
          const larguraImg = img.width * escala;
          const altura = img.height * escala;
          pagina.drawImage(img, { x: x + (largura - larguraImg) / 2, y: y - altura - 4, width: larguraImg, height: altura });
          alturaImg = altura;
        } catch {
          // Assinatura inválida: fica só a linha em branco.
        }
      }
    }
    const linhaY = y - Math.max(alturaImg, 0) - 6;
    pagina.drawLine({ start: { x, y: linhaY }, end: { x: x + largura, y: linhaY }, thickness: 1, color: preto });
    const linhasNome = quebrarTexto(nome, (t) => helveticaBold.widthOfTextAtSize(t, 8), largura).slice(0, 2);
    linhasNome.forEach((linha, i) => {
      pagina.drawText(linha, { x, y: linhaY - 11 - i * 10, size: 8, font: helveticaBold, color: preto });
    });
    let rotuloY = linhaY - 11 - (linhasNome.length - 1) * 10 - 10;
    if (!dados.espacoGovBr) {
      pagina.drawText(rotulo, { x, y: rotuloY, size: 7, font: helvetica, color: cinza });
    }
    if (linhaExtra) {
      rotuloY -= 10;
      pagina.drawText(linhaExtra, { x, y: rotuloY, size: 7, font: helvetica, color: cinza });
    }
    return rotuloY - 9;
  };

  y -= 6;
  const yDeclarante = await assinarBloco(MARGEM, dados.assinaturaDeclaranteUrl, dados.declaranteNome || "Declarante", "Assinatura do(a) declarante", dados.declaranteCpf ? `CPF ${dados.declaranteCpf}` : undefined);
  const yDeclarado = await assinarBloco(MARGEM + 309, dados.assinaturaDeclaradoUrl, dados.declaradoNome || "Declarado(a)", "Assinatura do(a) declarado(a)", dados.declaradoCpf ? `CPF ${dados.declaradoCpf}` : undefined);
  void yDeclarante;
  return { doc, pagina, helvetica, helveticaBold, rgb, yFim: Math.min(yDeclarante, yDeclarado) - 6 };
}

export async function gerarPdfDeclaracaoResidencia(dados: DeclaracaoResidenciaDados): Promise<Uint8Array> {
  const { doc, pagina, helvetica, rgb } = await montarDeclaracaoResidencia(dados);
  await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
  return doc.save();
}

// ---------------------------------------------------------------------------
// PDF da Declaração de residência + documento do declarante (CNH digital
// ou RG digital) — igual ao termo gov.br / Termo de Curso: UMA única
// página A4, a declaração em cima e o documento reduzido embaixo, na
// mesma folha. Até 2 páginas do documento em PDF, lado a lado.
// ---------------------------------------------------------------------------

export interface DeclaracaoResidenciaComAnexoResultado {
  bytes: Uint8Array;
  paginasAnexo: number;
  aviso: string | null;
}

export async function gerarPdfDeclaracaoResidenciaComAnexo(
  dados: DeclaracaoResidenciaDados,
  anexo: TermoAnexo | null,
): Promise<DeclaracaoResidenciaComAnexoResultado> {
  if (!anexo || !anexo.bytes.length) {
    const bytes = await gerarPdfDeclaracaoResidencia(dados);
    return { bytes, paginasAnexo: 0, aviso: null };
  }
  const { PDFDocument } = await import("pdf-lib");
  const LARGURA = 595.28; // A4
  const MARGEM = 28;
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;
  try {
    const { doc, pagina, helvetica, helveticaBold, rgb, yFim } = await montarDeclaracaoResidencia(dados);
    const chao = 44;
    const rotuloY = yFim - 8;
    const topoAnexo = rotuloY - 12;
    const alturaDisp = Math.max(90, topoAnexo - chao);
    pagina.drawText("Documento do declarante — anexo (reduzido, na mesma folha)", {
      x: MARGEM, y: rotuloY, size: 8.5, font: helveticaBold, color: rgb(0, 0, 0),
    });

    let incluidos = 0;
    let totalAnexo = 0;
    let aviso: string | null = null;

    const recortarPaginaAnexo = async (
      bytesAnexo: Uint8Array,
      indice: number,
      larguraCaixa: number,
      alturaCaixa: number,
    ): Promise<{ embutida: any; largura: number; altura: number }> => {
      const src = await PDFDocument.load(bytesAnexo);
      const pg = src.getPage(indice);
      if (!pg) throw new Error("página do documento não encontrada.");
      const w = pg.getWidth();
      const h = pg.getHeight();
      const alturaEscalada = h * (larguraCaixa / w);
      if (h > w && alturaEscalada > alturaCaixa && alturaEscalada <= alturaCaixa * 1.8) {
        const tmp = await PDFDocument.create();
        const embTmp = await tmp.embedPdf(bytesAnexo, [indice]);
        const tp = tmp.addPage([larguraCaixa, alturaCaixa]);
        tp.drawPage(embTmp[0]!, { x: 0, y: alturaCaixa - alturaEscalada, width: larguraCaixa, height: alturaEscalada });
        const tmpBytes = await tmp.save();
        const rec = await doc.embedPdf(tmpBytes, [0]);
        return { embutida: rec[0]!, largura: larguraCaixa, altura: alturaCaixa };
      }
      const emb = await doc.embedPdf(bytesAnexo, [indice]);
      const e = emb[0]!;
      const escala = Math.min(larguraCaixa / e.width, alturaCaixa / e.height);
      return { embutida: e, largura: e.width * escala, altura: e.height * escala };
    };

    if (anexo.tipo === "application/pdf") {
      const docAnexo = await PDFDocument.load(anexo.bytes);
      totalAnexo = docAnexo.getPageCount();
      if (totalAnexo === 0) throw new Error("PDF do documento sem páginas.");
      incluidos = Math.min(totalAnexo, 2);
      const larguraCaixa = incluidos === 2 ? (LARGURA_TEXTO - 12) / 2 : LARGURA_TEXTO;
      const paginas: { embutida: any; largura: number; altura: number }[] = [];
      for (let i = 0; i < incluidos; i++) {
        paginas.push(await recortarPaginaAnexo(anexo.bytes, i, larguraCaixa, alturaDisp));
      }
      const larguraTotal = paginas.reduce((s, m) => s + m.largura, 0) + 12 * (incluidos - 1);
      let x = MARGEM + (LARGURA_TEXTO - larguraTotal) / 2;
      paginas.forEach((m) => {
        pagina.drawPage(m.embutida, { x, y: topoAnexo - m.altura, width: m.largura, height: m.altura });
        x += m.largura + 12;
      });
    } else if (anexo.tipo.startsWith("image/")) {
      let bytesImg = anexo.bytes;
      let jpeg = isJpeg(bytesImg);
      if (!jpeg && !isPng(bytesImg)) {
        if (!isWebp(bytesImg)) throw new Error("formato de imagem sem suporte (só JPG, PNG e WebP).");
        const convertido = await converterImagemParaJpeg(bytesImg);
        if (!convertido) throw new Error("não foi possível converter a imagem WebP neste aparelho.");
        bytesImg = convertido;
        jpeg = true;
      }
      const img = jpeg ? await doc.embedJpg(bytesImg) : await doc.embedPng(bytesImg);
      const escala = Math.min(LARGURA_TEXTO / img.width, alturaDisp / img.height);
      const largura = img.width * escala;
      const altura = img.height * escala;
      pagina.drawImage(img, {
        x: MARGEM + (LARGURA_TEXTO - largura) / 2,
        y: topoAnexo - altura,
        width: largura,
        height: altura,
      });
      totalAnexo = 1;
      incluidos = 1;
    } else {
      throw new Error("tipo de documento sem suporte (só PDF ou imagem).");
    }

    if (totalAnexo > incluidos) {
      aviso = `O documento anexado tem ${totalAnexo} páginas: só ${incluidos === 1 ? "a 1ª página (foto)" : "as 2 primeiras páginas"} cabem na mesma folha da declaração. Imprima as demais páginas do documento original à parte.`;
    }

    await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
    return { bytes: await doc.save(), paginasAnexo: incluidos, aviso };
  } catch (e: any) {
    const bytes = await gerarPdfDeclaracaoResidencia(dados);
    return {
      bytes,
      paginasAnexo: 0,
      aviso: `O documento anexado (${anexo.nome || "arquivo do cliente"}) não pôde ser incluído neste PDF: ${e?.message || "arquivo inválido."} Baixe o documento original e imprima junto com a declaração.`,
    };
  }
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
//   UMA única página A4: o termo completo em cima (montarTermo, com
//   nome, CPF, clube, CNPJ/CR, logo sem cobrir o texto, assinaturas do
//   aluno e do instrutor) e o documento anexado reduzido embaixo, na
//   mesma folha — PDF copiado com embedPdf (vetorial, sem re-renderizar
//   — funciona no iOS), até 2 páginas lado a lado; imagem (JPG/PNG) é
//   embutida escalada para o espaço que sobra. Se o documento tiver
//   mais páginas, só as 2 primeiras cabem na folha e o aviso explica.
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
  // Tudo numa única folha A4: o termo em cima e o documento com foto
  // embaixo, na mesma página, GRANDE — o documento ocupa todo o espaço
  // que sobra entre as assinaturas e o rodapé (largura total da folha
  // e altura disponível), sem deixar a folha com um terço em branco.
  // Nunca numa página nova.
  const { PDFDocument } = await import("pdf-lib");

  if (!anexo || !anexo.bytes.length) {
    const bytes = await gerarPdfTermo(dados);
    return { bytes, paginasAnexo: 0, aviso: null };
  }

  const LARGURA = 595.28; // A4
  const MARGEM = 28;
  const LARGURA_TEXTO = LARGURA - MARGEM * 2;

  try {
    const { doc, pagina, helvetica, helveticaBold, rgb, yFim } = await montarTermo(dados);
    const chao = 44; // acima da linha do rodapé (40 pt)
    const rotuloY = yFim - 8;
    const topoAnexo = rotuloY - 12;
    const alturaDisp = Math.max(90, topoAnexo - chao);

    // Recorta uma página do anexo para a caixa disponível: a página é
    // desenhada na largura total da caixa e o que passa da altura é
    // cortado — a CNH digital do gov.br é uma folha A4 retrato com o
    // conteúdo só no topo e o resto em branco, então sem o corte ela
    // ficava minúscula no meio da folha (na foto do responsável, de
    // 09/12/2026, a CNH ocupava ~40% da largura). Só recorta quando o
    // excesso é de até 80% da altura disponível; acima disso, usa o
    // encaixe normal, para não cortar documento que preenche a folha.
    const recortarPaginaAnexo = async (
      bytesAnexo: Uint8Array,
      indice: number,
      larguraCaixa: number,
      alturaCaixa: number,
    ): Promise<{ embutida: any; largura: number; altura: number }> => {
      const src = await PDFDocument.load(bytesAnexo);
      const pg = src.getPage(indice);
      if (!pg) throw new Error("página do documento não encontrada.");
      const w = pg.getWidth();
      const h = pg.getHeight();
      const alturaEscalada = h * (larguraCaixa / w);
      if (h > w && alturaEscalada > alturaCaixa && alturaEscalada <= alturaCaixa * 1.8) {
        const tmp = await PDFDocument.create();
        const embTmp = await tmp.embedPdf(bytesAnexo, [indice]);
        const tp = tmp.addPage([larguraCaixa, alturaCaixa]);
        tp.drawPage(embTmp[0]!, { x: 0, y: alturaCaixa - alturaEscalada, width: larguraCaixa, height: alturaEscalada });
        const tmpBytes = await tmp.save();
        const rec = await doc.embedPdf(tmpBytes, [0]);
        return { embutida: rec[0]!, largura: larguraCaixa, altura: alturaCaixa };
      }
      const emb = await doc.embedPdf(bytesAnexo, [indice]);
      const e = emb[0]!;
      const escala = Math.min(larguraCaixa / e.width, alturaCaixa / e.height);
      return { embutida: e, largura: e.width * escala, altura: e.height * escala };
    };
    pagina.drawText("Documento com foto — anexo (reduzido, na mesma folha)", {
      x: MARGEM, y: rotuloY, size: 8.5, font: helveticaBold, color: rgb(0, 0, 0),
    });

    let incluidos = 0;
    let totalAnexo = 0;
    let aviso: string | null = null;

    if (anexo.tipo === "application/pdf") {
      const docAnexo = await PDFDocument.load(anexo.bytes);
      totalAnexo = docAnexo.getPageCount();
      if (totalAnexo === 0) throw new Error("PDF do documento sem páginas.");
      // Na mesma folha cabem até 2 páginas do documento, lado a lado.
      // A identidade/CNH é a 1ª página. Página única usa a LARGURA
      // TOTAL da folha; página retrato com conteúdo só no topo (CNH
      // digital) é recortada na altura disponível, para ficar grande.
      incluidos = Math.min(totalAnexo, 2);
      const larguraCaixa = incluidos === 2 ? (LARGURA_TEXTO - 12) / 2 : LARGURA_TEXTO;
      const paginas: { embutida: any; largura: number; altura: number }[] = [];
      for (let i = 0; i < incluidos; i++) {
        paginas.push(await recortarPaginaAnexo(anexo.bytes, i, larguraCaixa, alturaDisp));
      }
      const larguraTotal = paginas.reduce((s, m) => s + m.largura, 0) + 12 * (incluidos - 1);
      let x = MARGEM + (LARGURA_TEXTO - larguraTotal) / 2;
      paginas.forEach((m) => {
        pagina.drawPage(m.embutida, {
          x,
          y: topoAnexo - m.altura,
          width: m.largura,
          height: m.altura,
        });
        x += m.largura + 12;
      });
    } else if (anexo.tipo.startsWith("image/")) {
      let bytesImg = anexo.bytes;
      let jpeg = isJpeg(bytesImg);
      if (!jpeg && !isPng(bytesImg)) {
        if (!isWebp(bytesImg)) throw new Error("formato de imagem sem suporte (só JPG, PNG e WebP).");
        const convertido = await converterImagemParaJpeg(bytesImg);
        if (!convertido) throw new Error("não foi possível converter a imagem WebP neste aparelho.");
        bytesImg = convertido;
        jpeg = true;
      }
      const img = jpeg ? await doc.embedJpg(bytesImg) : await doc.embedPng(bytesImg);
      const escala = Math.min(LARGURA_TEXTO / img.width, alturaDisp / img.height);
      const largura = img.width * escala;
      const altura = img.height * escala;
      pagina.drawImage(img, {
        x: MARGEM + (LARGURA_TEXTO - largura) / 2,
        y: topoAnexo - altura,
        width: largura,
        height: altura,
      });
      totalAnexo = 1;
      incluidos = 1;
    } else {
      throw new Error("tipo de documento sem suporte (só PDF ou imagem).");
    }

    if (totalAnexo > incluidos) {
      aviso = `O documento anexado tem ${totalAnexo} páginas: só ${incluidos === 1 ? "a 1ª página (foto)" : "as 2 primeiras páginas"} cabem na mesma folha do termo. Imprima as demais páginas do documento original à parte.`;
    }

    await desenharRodapeTermo(doc, pagina, helvetica, rgb, dados.tiroFacilLogoUrl);
    return { bytes: await doc.save(), paginasAnexo: incluidos, aviso };
  } catch (e: any) {
    // Anexo inválido: o termo sai sozinho, com o motivo no aviso — o
    // instrutor baixa o documento original e imprime junto.
    const bytes = await gerarPdfTermo(dados);
    return {
      bytes,
      paginasAnexo: 0,
      aviso: `O documento anexado (${anexo.nome || "arquivo do aluno"}) não pôde ser incluído neste PDF: ${e?.message || "arquivo inválido."} Baixe o documento original e imprima junto com o termo.`,
    };
  }
}

/** Nome do arquivo do PDF só do documento: documento-<nome>.pdf */
export function nomeArquivoDocumentoPdf(nome: string): string {
  const base = (nome || "documento").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "documento";
  return `documento-${base}.pdf`;
}

/**
 * PDF SÓ do documento anexado (frente e verso), sem o termo — para o
 * clube salvar o documento do aluno no computador. Uma página A4 por
 * lado, com o rótulo Frente/Verso; PDF anexado tem as páginas copiadas.
 */
export async function gerarPdfDocumentoSomente(
  anexos: { bytes: Uint8Array; tipo: string; nome?: string; rotulo: string }[],
  nomeAluno: string,
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const LARGURA = 595.28, ALTURA = 841.89, MARGEM = 36;
  for (const anexo of anexos) {
    if (!anexo.bytes.length) continue;
    if (anexo.tipo === "application/pdf") {
      const src = await PDFDocument.load(anexo.bytes);
      const total = src.getPageCount();
      for (let i = 0; i < total; i++) {
        const pagina = doc.addPage([LARGURA, ALTURA]);
        pagina.drawText(`Documento — ${anexo.rotulo}${total > 1 ? ` (página ${i + 1} de ${total})` : ""}${nomeAluno ? ` — ${nomeAluno}` : ""}`,
          { x: MARGEM, y: ALTURA - 40, size: 12, font: helveticaBold, color: rgb(0, 0, 0) });
        const emb = await doc.embedPdf(anexo.bytes, [i]);
        const e = emb[0]!;
        const escala = Math.min((LARGURA - MARGEM * 2) / e.width, (ALTURA - 110) / e.height);
        pagina.drawPage(e, { x: (LARGURA - e.width * escala) / 2, y: ALTURA - 60 - e.height * escala, width: e.width * escala, height: e.height * escala });
      }
    } else if (anexo.tipo.startsWith("image/")) {
      let bytesImg = anexo.bytes;
      let jpeg = isJpeg(bytesImg);
      if (!jpeg && !isPng(bytesImg)) {
        if (!isWebp(bytesImg)) throw new Error("formato de imagem sem suporte (só JPG, PNG e WebP).");
        const convertido = await converterImagemParaJpeg(bytesImg);
        if (!convertido) throw new Error("não foi possível converter a imagem WebP neste aparelho.");
        bytesImg = convertido; jpeg = true;
      }
      const img = jpeg ? await doc.embedJpg(bytesImg) : await doc.embedPng(bytesImg);
      const pagina = doc.addPage([LARGURA, ALTURA]);
      pagina.drawText(`Documento — ${anexo.rotulo}${nomeAluno ? ` — ${nomeAluno}` : ""}`,
        { x: MARGEM, y: ALTURA - 40, size: 12, font: helveticaBold, color: rgb(0, 0, 0) });
      const escala = Math.min((LARGURA - MARGEM * 2) / img.width, (ALTURA - 110) / img.height);
      pagina.drawImage(img, { x: (LARGURA - img.width * escala) / 2, y: ALTURA - 60 - img.height * escala, width: img.width * escala, height: img.height * escala });
      pagina.drawText("Documento anexado pelo aluno no Termo de Curso — tirofacil.com.br",
        { x: MARGEM, y: 32, size: 8, font: helvetica, color: rgb(0.35, 0.35, 0.35) });
    }
  }
  if (doc.getPageCount() === 0) throw new Error("nenhum documento anexado neste termo.");
  return doc.save();
}
