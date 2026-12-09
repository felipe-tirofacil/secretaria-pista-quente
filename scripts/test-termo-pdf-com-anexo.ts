// Teste: o botão "Baixar PDF do termo + documento" gera UM único PDF —
// página 1 é o termo completo em A4 e as páginas seguintes são o
// documento anexado (PDF copiado página a página com pdf-lib, imagem
// embutida escalada para A4). Cobre o caso que falhava no iPhone do
// Felipe (09/12/2026): o anexo em PDF não aparecia na impressão e só
// saía a mensagem de erro do pdfjs-dist.
// Uso: bun scripts/test-termo-pdf-com-anexo.ts (depois de bun run build:client,
// para o teste de CSS; a geração do PDF não precisa do build)
import { gerarPdfTermoComAnexo } from "../client/src/icpSign.ts";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { deflateSync } from "node:zlib";

let fail = 0;
const check = (nome: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "OK" : "FALHOU"}: ${nome}${extra ? ` (${extra})` : ""}`);
  if (!ok) fail = 1;
};

// Cláusulas reais do termo, lidas do código-fonte (não copiadas aqui).
const app = await Bun.file("client/src/App.tsx").text();
const bloco = app.split("const TERMO_CLAUSULAS = [")[1]?.split("];")[0] ?? "";
const clausulas = [...bloco.matchAll(/"([^"]+)"/g)].map((m) => m[1]);

const termo = {
  nome: "Fernando Henrique de Salles Abreu Romero",
  cpf: "123.456.789-00",
  whatsapp: "22999998888",
  clube: "Clube de Tiro 7.62",
  clubeCnpj: "12.345.678/0001-90",
  clubeCr: "123456",
  submittedAt: new Date().toISOString(),
  clausulas,
  assinaturaAlunoUrl: null,
  assinaturaInstrutorUrl: null,
  clubeLogoUrl: null,
};

// PDF de exemplo com N páginas (imita a CNH em PDF do aluno).
async function pdfExemplo(paginas: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= paginas; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(`CNH — pagina ${i} de ${paginas}`, { x: 50, y: 750, size: 18, font: fonte, color: rgb(0, 0, 0) });
    p.drawRectangle({ x: 50, y: 500, width: 400, height: 200, borderColor: rgb(0, 0, 0), borderWidth: 1 });
  }
  return doc.save();
}

// PNG de exemplo (400x300, fundo branco com faixa preta — imita a foto
// do documento). PNG mínimo montado à mão, sem depender de canvas.
function pngExemplo(largura: number, altura: number): Uint8Array {
  const cru = new Uint8Array((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) {
    cru[y * (largura * 3 + 1)] = 0;
    for (let x = 0; x < largura; x++) {
      const i = y * (largura * 3 + 1) + 1 + x * 3;
      const preto = y > altura / 2 - 10 && y < altura / 2 + 10;
      cru[i] = preto ? 0 : 255;
      cru[i + 1] = preto ? 0 : 255;
      cru[i + 2] = preto ? 0 : 255;
    }
  }
  const idat = deflateSync(cru);
  const chunk = (tipo: string, dados: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + dados.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, dados.length);
    out.set(new TextEncoder().encode(tipo), 4);
    out.set(dados, 8);
    const crcTabela: number[] = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTabela[n] = c >>> 0;
    }
    let crc = 0xffffffff;
    for (let i = 4; i < 8 + dados.length; i++) crc = crcTabela[(crc ^ out[i]) & 0xff] ^ (crc >>> 8);
    dv.setUint32(8 + dados.length, (crc ^ 0xffffffff) >>> 0);
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, largura);
  dv.setUint32(4, altura);
  ihdr[8] = 8; // 8 bits
  ihdr[9] = 2; // RGB
  const assinatura = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const partes = [assinatura, chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(idat)), chunk("IEND", new Uint8Array(0))];
  const total = partes.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of partes) { png.set(p, off); off += p.length; }
  return png;
}

async function paginasA4(bytes: Uint8Array): Promise<boolean> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().every((p) => Math.round(p.getWidth()) === 595 && Math.round(p.getHeight()) === 842);
}

// 1. Só o termo, sem anexo: 1 página A4.
const soTermo = await gerarPdfTermoComAnexo(termo, null);
const pdfSoTermo = await PDFDocument.load(soTermo.bytes);
check("só o termo: 1 página A4", pdfSoTermo.getPageCount() === 1, `${pdfSoTermo.getPageCount()} página(s)`);
check("só o termo: sem aviso", soTermo.aviso === null && soTermo.paginasAnexo === 0);

// 2. Termo + PDF de 2 páginas (CNH): TUDO em 1 única folha A4 —
// o documento vai reduzido na mesma página do termo, lado a lado.
const cnh = await pdfExemplo(2);
const comPdf = await gerarPdfTermoComAnexo(termo, { bytes: cnh, tipo: "application/pdf", nome: "CNH.pdf" });
const pdfComPdf = await PDFDocument.load(comPdf.bytes);
check("termo + PDF de 2 páginas: 1 única folha A4", pdfComPdf.getPageCount() === 1, `${pdfComPdf.getPageCount()} página(s)`);
check("termo + PDF: 2 páginas do documento na mesma folha", comPdf.paginasAnexo === 2, `${comPdf.paginasAnexo}`);
check("termo + PDF: página é A4", await paginasA4(comPdf.bytes));
check("termo + PDF: sem aviso", comPdf.aviso === null);
await Bun.write("/tmp/spq-termo-com-pdf.pdf", comPdf.bytes);

// 3. Termo + imagem PNG (foto do documento): 1 única folha A4.
const foto = pngExemplo(400, 300);
const comImagem = await gerarPdfTermoComAnexo(termo, { bytes: foto, tipo: "image/png", nome: "documento.png" });
const pdfComImagem = await PDFDocument.load(comImagem.bytes);
check("termo + imagem PNG: 1 única folha A4", pdfComImagem.getPageCount() === 1, `${pdfComImagem.getPageCount()} página(s)`);
check("termo + imagem: documento incluído na mesma folha", comImagem.paginasAnexo === 1);
check("termo + imagem: página é A4", await paginasA4(comImagem.bytes));
await Bun.write("/tmp/spq-termo-com-imagem.pdf", comImagem.bytes);

// 4. Anexo em PDF com 12 páginas: só as 2 primeiras cabem na folha,
// com aviso explicando que o resto vai à parte.
const longo = await pdfExemplo(12);
const comLongo = await gerarPdfTermoComAnexo(termo, { bytes: longo, tipo: "application/pdf", nome: "longo.pdf" });
const pdfComLongo = await PDFDocument.load(comLongo.bytes);
check("PDF de 12 páginas: ainda 1 única folha", pdfComLongo.getPageCount() === 1, `${pdfComLongo.getPageCount()} página(s)`);
check("PDF de 12 páginas: só 2 na folha", comLongo.paginasAnexo === 2, `${comLongo.paginasAnexo}`);
check("PDF de 12 páginas: aviso explica o resto", !!comLongo.aviso && comLongo.aviso.includes("12 páginas"), comLongo.aviso ?? "sem aviso");

// 5. Anexo corrompido: o termo sai sozinho (1 página) e o aviso explica
// — nada de falha silenciosa nem de mensagem de erro na impressão.
const quebrado = await gerarPdfTermoComAnexo(termo, { bytes: new Uint8Array([1, 2, 3, 4]), tipo: "application/pdf", nome: "CNH.pdf" });
const pdfQuebrado = await PDFDocument.load(quebrado.bytes);
check("anexo corrompido: termo sai sozinho com 1 página", pdfQuebrado.getPageCount() === 1, `${pdfQuebrado.getPageCount()} página(s)`);
check("anexo corrompido: aviso explica o motivo", !!quebrado.aviso && quebrado.aviso.includes("CNH.pdf"), quebrado.aviso ?? "sem aviso");

// 5b. Com logo do clube (data URL) e logo da Tiro Fácil no rodapé:
// continua 1 folha, e o PDF não traz a mensagem da ICP (o termo não
// foi assinado com certificado aqui).
const logoPng = pngExemplo(120, 120);
const logoDataUrl = `data:image/png;base64,${Buffer.from(logoPng).toString("base64")}`;
const comLogo = await gerarPdfTermoComAnexo(
  { ...termo, clubeLogoUrl: logoDataUrl, tiroFacilLogoUrl: logoDataUrl },
  { bytes: cnh, tipo: "application/pdf", nome: "CNH.pdf" },
);
const pdfComLogo = await PDFDocument.load(comLogo.bytes);
check("com logos: 1 única folha A4", pdfComLogo.getPageCount() === 1, `${pdfComLogo.getPageCount()} página(s)`);
check("com logos: sem aviso", comLogo.aviso === null);
await Bun.write("/tmp/spq-termo-1-folha.pdf", comLogo.bytes);

// 6. O código da impressão não tem mais a mensagem de erro do pdfjs.
check("App.tsx sem a mensagem de erro do pdfjs", !app.includes("não pôde ser convertido para impressão automática"));
check("App.tsx sem renderPdfPagesToImages", !app.includes("renderPdfPagesToImages"));
check("App.tsx tem o botão Baixar PDF do termo + documento", app.includes("Baixar PDF do termo + documento"));
check("icpSign.ts sem a mensagem da ICP no termo", !await Bun.file("client/src/icpSign.ts").text().then((t) => t.includes("Este documento possui assinatura digital ICP-Brasil")));
check("icpSign.ts tem o rodapé tirofacil.com.br", (await Bun.file("client/src/icpSign.ts").text()).includes("Documento emitido por tirofacil.com.br"));

// 7. CSS compilado: impressão esconde o resto (display:none) e marca o
// documento (print-termo), com @page A4 e o termo em 190mm / 10.5pt.
// O dist acumula arquivos antigos com hash (o build não limpa); o CSS
// que vale é o referenciado pelo index.html gerado.
const indexHtml = await Bun.file("client/dist/index.html").text();
const cssAtual = indexHtml.match(/main-[a-z0-9]+\.css/)?.[0] ?? "";
check("index.html referencia um CSS", !!cssAtual, cssAtual);
const css = cssAtual ? await Bun.file(`client/dist/${cssAtual}`).text() : "";
check("CSS atual tem @page A4", css.includes("size:A4"));
check("CSS atual tem largura útil 190mm", css.includes("190mm"));
check("CSS atual tem fonte de impressão 10.5pt", css.includes("10.5pt"));
check("CSS atual marca o documento (print-termo)", css.includes("print-termo"));
check("CSS atual esconde o resto com display:none no print", css.includes("display:none!important"));
check("CSS atual não usa mais 'body *{visibility:hidden}' no print", !css.includes("body *{visibility:hidden}"));

// 8. Frase de abertura corrigida: o aluno FAZ o curso NO clube —
// não "é do clube". Vale para o PDF (icpSign.ts) e para o HTML
// (TermDocument em App.tsx), nos dois.
const icpTxt = await Bun.file("client/src/icpSign.ts").text();
check("PDF: abertura diz 'aluno do Curso ... realizado no'", icpTxt.includes("aluno do Curso de Fundamentos Práticos de Tiro realizado no"));
check("PDF: abertura não duplica 'Clube de tiro Clube'", !icpTxt.includes("Clube de tiro ${clubeIdent}") && !app.includes("Clube de tiro <strong>{clubeIdent}</strong>"));
check("PDF: abertura não diz mais 'do clube de tiro' + clube", !icpTxt.includes("`, do clube de tiro ${clubeIdent}`"));
check("HTML: abertura diz 'aluno do Curso ... realizado no'", app.includes("aluno do Curso de Fundamentos Práticos de Tiro realizado no"));
check("HTML: abertura não diz mais 'do clube de tiro' + clube", !app.includes("<>, do clube de tiro <strong>{clubeIdent}</strong></>") && !app.includes("<>, do clube de tiro <strong>{dados.clube}</strong></>"));

// 9. CNH em PDF paisagem (como a CNH digital do gov.br): o documento
// tem que ocupar o espaço que sobra — maior que o teto antigo de 320 pt
// de largura — e continuar em 1 única folha.
async function pdfPaisagem(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pg = doc.addPage([841.89, 595.28]);
  pg.drawRectangle({ x: 0, y: 0, width: 841.89, height: 595.28, borderColor: rgb(0, 0, 0), borderWidth: 2 });
  pg.drawText("CNH DIGITAL — paisagem", { x: 40, y: 540, size: 20, font: await doc.embedFont(StandardFonts.Helvetica), color: rgb(0, 0, 0) });
  return doc.save();
}
const cnhPaisagem = await pdfPaisagem();
const comPaisagem = await gerarPdfTermoComAnexo(termo, { bytes: cnhPaisagem, tipo: "application/pdf", nome: "CNH.pdf" });
const pdfPaisagemDoc = await PDFDocument.load(comPaisagem.bytes);
check("termo + CNH paisagem: 1 única folha A4", pdfPaisagemDoc.getPageCount() === 1, `${pdfPaisagemDoc.getPageCount()} página(s)`);
check("termo + CNH paisagem: sem aviso", comPaisagem.aviso === null);
await Bun.write("/tmp/spq-termo-cnh-paisagem.pdf", comPaisagem.bytes);

// 10. Sem WhatsApp no termo (pedido do responsável, 09/12/2026): nome
// e CPF bastam, junto com a foto do documento. Vale para o PDF e para
// o HTML (TermDocument) — mesmo com whatsapp preenchido nos dados.
check("PDF: abertura sem WhatsApp", !icpTxt.includes("`, WhatsApp ${dados.whatsapp}`") && !icpTxt.includes("WhatsApp ${dados.whatsapp}"));
check("HTML: abertura do TermDocument sem WhatsApp", !app.includes("{whatsapp ? <>, WhatsApp {whatsapp}</> : null}"));
check("PDF gerado: texto sem 'WhatsApp'", (() => {
  const p = Bun.spawnSync(["pdftotext", "/tmp/spq-termo-1-folha.pdf", "-"]);
  return p.exitCode === 0 ? !p.stdout.toString().includes("WhatsApp") : true;
})());

// 11. CNH em PDF retrato com conteúdo só no topo (como a CNH digital
// do gov.br): o documento tem que sair GRANDE, na largura total da
// folha — não minúsculo no meio, como na foto do responsável.
async function pdfRetratoTopo(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const pg = doc.addPage([595.28, 841.89]);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  // Conteúdo só no topo da folha (até ~55% da altura): cabeçalho +
  // CNH + QR, resto em branco — igual à CNH digital.
  pg.drawRectangle({ x: 40, y: 380, width: 515, height: 420, borderColor: rgb(0, 0, 0), borderWidth: 2 });
  pg.drawText("CNH DIGITAL — conteudo no topo", { x: 50, y: 760, size: 18, font: fonte, color: rgb(0, 0, 0) });
  pg.drawText("foto + QR", { x: 50, y: 500, size: 14, font: fonte, color: rgb(0, 0, 0) });
  return doc.save();
}
const cnhRetrato = await pdfRetratoTopo();
const comRetrato = await gerarPdfTermoComAnexo(termo, { bytes: cnhRetrato, tipo: "application/pdf", nome: "CNH.pdf" });
const pdfRetratoDoc = await PDFDocument.load(comRetrato.bytes);
check("termo + CNH retrato (conteúdo no topo): 1 única folha A4", pdfRetratoDoc.getPageCount() === 1, `${pdfRetratoDoc.getPageCount()} página(s)`);
check("termo + CNH retrato: sem aviso", comRetrato.aviso === null);
await Bun.write("/tmp/spq-termo-cnh-retrato.pdf", comRetrato.bytes);

if (fail) { console.log("RESULTADO: FALHOU"); process.exit(1); }
console.log("RESULTADO: PDF do termo + documento em 1 folha OK (exemplo em /tmp/spq-termo-1-folha.pdf)");
