// Mede o retângulo desenhado do anexo (página de PDF embutida) na
// página 1 de um PDF gerado, em pontos, usando a API do pdf-lib:
// lê o stream de conteúdo da página, acompanha a CTM (q/Q/cm) e, a
// cada `Do` de um Form XObject, multiplica o BBox dele pela CTM.
// Imagens (/Image) não entram.
import { PDFDocument, PDFName, PDFDict, PDFNumber } from "pdf-lib";

export interface AnexoDesenhado {
  nome: string;
  largura: number;
  altura: number;
  x: number;
  y: number;
}

export async function medirFormulariosDesenhados(bytes: Uint8Array): Promise<AnexoDesenhado[]> {
  const doc = await PDFDocument.load(bytes);
  const pagina = doc.getPage(0)!;
  const ctx = doc.context;
  const contents = pagina.node.get(PDFName.of("Contents"));
  const refs: any[] = [];
  const contentsObj: any = ctx.lookup(contents as any);
  if (typeof contentsObj?.asArray === "function") {
    for (const r of contentsObj.asArray()) refs.push(r);
  } else if (contentsObj) refs.push(contents);
  const { inflateSync } = await import("node:zlib");
  let texto = "";
  for (const ref of refs) {
    const stream: any = ctx.lookup(ref as any);
    const cru: Uint8Array = typeof stream?.getContents === "function" ? stream.getContents() : new Uint8Array(0);
    try { texto += new TextDecoder("latin1").decode(inflateSync(cru)) + "\n"; }
    catch { texto += new TextDecoder("latin1").decode(cru) + "\n"; }
  }
  const recursos: any = pagina.node.Resources();
  const xobjDict: any = recursos?.get(PDFName.of("XObject"));
  const nomes: Record<string, { largura: number; altura: number }> = {};
  if (xobjDict instanceof PDFDict) {
    for (const [nome, ref] of xobjDict.entries()) {
      const obj: any = ctx.lookup(ref as any);
      const dict = obj?.dict ?? obj;
      const subtype = dict?.get(PDFName.of("Subtype"))?.decodeText?.() ?? String(dict?.get(PDFName.of("Subtype")) ?? "");
      if (!subtype.includes("Form")) continue;
      const bbox: any = dict?.get(PDFName.of("BBox"));
      if (!bbox) continue;
      const nums = (bbox as any).asArray?.() ?? [];
      const w = nums[2] instanceof PDFNumber ? (nums[2] as PDFNumber).asNumber() : Number(nums[2]);
      const h = nums[3] instanceof PDFNumber ? (nums[3] as PDFNumber).asNumber() : Number(nums[3]);
      const x0 = nums[0] instanceof PDFNumber ? (nums[0] as PDFNumber).asNumber() : Number(nums[0] ?? 0);
      const y0 = nums[1] instanceof PDFNumber ? (nums[1] as PDFNumber).asNumber() : Number(nums[1] ?? 0);
      nomes[nome.decodeText()] = { largura: w - x0, altura: h - y0 };
    }
  }
  // CTM: [a b c d e f]; q empilha, Q desempilha, cm multiplica.
  const mul = (m1: number[], m2: number[]) => [
    m1[0]! * m2[0]! + m1[1]! * m2[2]!, m1[0]! * m2[1]! + m1[1]! * m2[3]!,
    m1[2]! * m2[0]! + m1[3]! * m2[2]!, m1[2]! * m2[1]! + m1[3]! * m2[3]!,
    m1[4]! * m2[0]! + m1[5]! * m2[2]! + m2[4]!, m1[4]! * m2[1]! + m1[5]! * m2[3]! + m2[5]!,
  ];
  let ctm = [1, 0, 0, 1, 0, 0];
  const pilha: number[][] = [];
  const out: AnexoDesenhado[] = [];
  const tokens = texto.split(/\s+/).filter(Boolean);
  let nums: number[] = [];
  let nomeAtual = "";
  for (const tok of tokens) {
    if (tok === "q") pilha.push([...ctm]);
    else if (tok === "Q") { const p = pilha.pop(); if (p) ctm = p; }
    else if (tok === "cm") { ctm = mul(ctm, nums.slice(-6)); nums = []; }
    else if (tok === "Do") {
      const bb = nomes[nomeAtual];
      if (bb) out.push({ nome: nomeAtual, largura: +(bb.largura * ctm[0]!).toFixed(2), altura: +(bb.altura * ctm[3]!).toFixed(2), x: +ctm[4]!.toFixed(2), y: +ctm[5]!.toFixed(2) });
      nums = [];
    } else if (tok.startsWith("/")) nomeAtual = tok.slice(1);
    else if (!Number.isNaN(Number(tok))) nums.push(Number(tok));
    else nums = [];
  }
  return out;
}
