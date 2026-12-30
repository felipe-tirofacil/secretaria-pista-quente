// Compartilhar no Instagram (30/12/2026, ideia do Felipe): duas artes
// de story 1080x1920 geradas no aparelho a partir dos dados reais do
// Histórico — colocação de cada prova (arte aprovada por ele) e
// evolução exatamente como o cartão do aplicativo. Rodapé discreto
// com logo e "Conheça a tirofacil.com.br" acima da área inferior do
// Instagram, para não sumir atrás dos botões do story.
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";
const W = 1080, H = 1920;
const NAVY = "#0b2239", NAVY2 = "#123a5f", AMBER = "#fbbf24", AMBER2 = "#f59e0b";

function novoCanvas() {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  return c;
}
function fundo(ctx: CanvasRenderingContext2D, alvo = true) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, NAVY); g.addColorStop(1, NAVY2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (alvo) alvoCanto(ctx, W + 40, 620, 560);
}
function alvoCanto(ctx: CanvasRenderingContext2D, cx: number, cy: number, rMax: number) {
  ctx.save();
  ctx.strokeStyle = "rgba(251,191,36,0.28)"; ctx.lineWidth = 3;
  for (let r = rMax; r >= 90; r -= 115) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - rMax - 60, cy); ctx.lineTo(cx, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - rMax - 60); ctx.lineTo(cx, cy + rMax + 60); ctx.stroke();
  ctx.fillStyle = "rgba(251,191,36,0.5)";
  ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function texto(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, fonte: string, cor: string, align: CanvasTextAlign = "center") {
  ctx.font = fonte; ctx.fillStyle = cor; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(t, x, y);
}
// Encolhe a fonte até o texto caber na largura (título nunca vaza).
function fonteQueCabe(ctx: CanvasRenderingContext2D, t: string, peso: number, tam: number, maxLargura: number) {
  let s = tam;
  while (s > 28) {
    ctx.font = `${peso} ${s}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    if (ctx.measureText(t).width <= maxLargura) break;
    s -= 4;
  }
  return `${peso} ${s}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
}
function caixa(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}
let logoPromise: Promise<HTMLImageElement> | null = null;
function carregarLogo() {
  if (!logoPromise) logoPromise = new Promise((resolve, reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = tiroFacilLogoUrl;
  });
  return logoPromise;
}
async function logoRodape(ctx: CanvasRenderingContext2D, cy: number) {
  const frase = "Conheça a tirofacil.com.br";
  ctx.font = "600 42px system-ui, -apple-system, 'Segoe UI', sans-serif";
  const larg = ctx.measureText(frase).width;
  const logo = await carregarLogo();
  const tam = 70, xLogo = W / 2 - larg / 2 - tam - 22;
  ctx.save(); ctx.beginPath(); ctx.arc(xLogo + tam / 2, cy, tam / 2, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(logo, xLogo, cy - tam / 2, tam, tam); ctx.restore();
  texto(ctx, frase, W / 2 + 34, cy + 2, "600 42px system-ui, -apple-system, 'Segoe UI', sans-serif", "rgba(255,255,255,0.88)");
}
// Ícones próprios em linha, mesmo desenho do aplicativo (Medal/Trophy/Target/Flame).
function iconeMedalha(ctx: CanvasRenderingContext2D, cx: number, cy: number, tam: number, cor: string) {
  ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = tam * 0.09; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath(); ctx.moveTo(cx - tam*.28, cy - tam*.48); ctx.lineTo(cx - tam*.08, cy - tam*.12); ctx.lineTo(cx + tam*.08, cy - tam*.12); ctx.lineTo(cx + tam*.28, cy - tam*.48); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy + tam*.18, tam*.30, 0, Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy + tam*.18, tam*.11, 0, Math.PI*2); ctx.stroke(); ctx.restore();
}
function iconeTrofeu(ctx: CanvasRenderingContext2D, cx: number, cy: number, tam: number, cor: string) {
  ctx.save(); ctx.strokeStyle = cor; ctx.lineWidth = tam*.09; ctx.lineCap="round"; ctx.lineJoin="round";
  ctx.beginPath(); ctx.moveTo(cx-tam*.28,cy-tam*.42); ctx.lineTo(cx+tam*.28,cy-tam*.42); ctx.lineTo(cx+tam*.24,cy); ctx.quadraticCurveTo(cx+tam*.2,cy+tam*.22,cx,cy+tam*.24); ctx.quadraticCurveTo(cx-tam*.2,cy+tam*.22,cx-tam*.24,cy); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx-tam*.34,cy-tam*.24,tam*.16,Math.PI*.5,Math.PI*1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx+tam*.34,cy-tam*.24,tam*.16,-Math.PI*.5,Math.PI*.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx,cy+tam*.24); ctx.lineTo(cx,cy+tam*.38); ctx.moveTo(cx-tam*.24,cy+tam*.48); ctx.lineTo(cx+tam*.24,cy+tam*.48); ctx.stroke(); ctx.restore();
}
function iconeAlvo(ctx: CanvasRenderingContext2D, cx: number, cy: number, tam: number, cor: string) {
  ctx.save(); ctx.strokeStyle=cor; ctx.lineWidth=tam*.09;
  for (const r of [.46,.30,.14]) { ctx.beginPath(); ctx.arc(cx,cy,tam*r,0,Math.PI*2); ctx.stroke(); } ctx.restore();
}
function iconeChama(ctx: CanvasRenderingContext2D, cx: number, cy: number, tam: number, cor: string) {
  ctx.save(); ctx.strokeStyle=cor; ctx.lineWidth=tam*.09; ctx.lineCap="round"; ctx.lineJoin="round";
  ctx.beginPath(); ctx.moveTo(cx+tam*.05,cy-tam*.5); ctx.bezierCurveTo(cx+tam*.38,cy-tam*.18,cx+tam*.42,cy+tam*.08,cx+tam*.34,cy+tam*.28); ctx.bezierCurveTo(cx+tam*.24,cy+tam*.5,cx-tam*.24,cy+tam*.5,cx-tam*.34,cy+tam*.28); ctx.bezierCurveTo(cx-tam*.44,cy+tam*.05,cx-tam*.2,cy-tam*.16,cx-tam*.12,cy-tam*.34); ctx.bezierCurveTo(cx-tam*.02,cy-tam*.2,cx+tam*.02,cy-tam*.08,cx-tam*.04,cy+tam*.08); ctx.bezierCurveTo(cx+tam*.12,cy+tam*.02,cx+tam*.12,cy-tam*.2,cx+tam*.05,cy-tam*.5); ctx.stroke(); ctx.restore();
}
function rotuloComIcone(ctx: CanvasRenderingContext2D, rotulo: string, cx: number, cy: number, fonte: string, cor: string, icone: (c:CanvasRenderingContext2D,x:number,y:number,t:number,cor:string)=>void) {
  ctx.font=fonte; const larg=ctx.measureText(rotulo).width; const tam=42;
  icone(ctx, cx-larg/2-tam/2-10, cy, tam, icone === iconeChama ? AMBER : cor);
  texto(ctx, rotulo, cx+tam/2+6, cy, fonte, cor);
}

export type DadosColocacao = {
  competicao: string; data: string; categoria: string; atleta: string;
  colocacao: number; total: number; pontos: number; tempo: string;
};
export async function storyColocacao(d: DadosColocacao): HTMLCanvasElement {
  const c = novoCanvas(); const ctx = c.getContext("2d")!;
  fundo(ctx);
  ctx.fillStyle = "rgba(251,191,36,0.55)"; ctx.fillRect(0, 1798, W, 3);
  texto(ctx, "R E S U L T A D O   D A   P R O V A", W / 2, 430, "800 40px system-ui, sans-serif", AMBER);
  texto(ctx, d.competicao.toUpperCase(), W / 2, 520, fonteQueCabe(ctx, d.competicao.toUpperCase(), 900, 92, 940), "#fff");
  texto(ctx, `${d.data}  ·  ${d.categoria}`, W / 2, 600, "600 44px system-ui, sans-serif", "rgba(255,255,255,0.75)");
  // Círculo dourado da colocação (arte aprovada).
  const cx = W / 2, cy = 880, r = 215;
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, AMBER); g.addColorStop(1, AMBER2);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r - 18, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(11,34,57,0.35)"; ctx.lineWidth = 3; ctx.stroke();
  // Número exatamente no centro do círculo: o "º" é desenhado menor,
  // ao lado, sem puxar o número para a esquerda (correção do Felipe).
  const num = String(d.colocacao);
  ctx.font = "900 190px system-ui, sans-serif";
  const largNum = ctx.measureText(num).width;
  texto(ctx, num, cx, cy - 28, "900 190px system-ui, sans-serif", NAVY);
  texto(ctx, "º", cx + largNum / 2 + 34, cy - 92, "900 96px system-ui, sans-serif", NAVY);
  texto(ctx, "LUGAR", cx, cy + 92, "900 52px system-ui, sans-serif", NAVY);
  texto(ctx, d.atleta, W / 2, 1195, fonteQueCabe(ctx, d.atleta, 800, 62, 920), "#fff");
  texto(ctx, `${d.colocacao}º de ${d.total} na categoria`, W / 2, 1265, "600 42px system-ui, sans-serif", "rgba(255,255,255,0.7)");
  const bw = 420, bh = 190, by = 1350;
  for (const [i, valor, rotulo] of [[0, String(d.pontos), "PONTOS"], [1, /s$/i.test(d.tempo.trim()) ? d.tempo.trim() : `${d.tempo.trim()}s`, "TEMPO"]] as const) {
    const bx = i === 0 ? 90 : W - 90 - bw;
    caixa(ctx, bx, by, bw, bh, 36, "#123a5f");
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 36);
    ctx.strokeStyle = "rgba(251,191,36,0.35)"; ctx.lineWidth = 2; ctx.stroke();
    texto(ctx, valor, bx + bw / 2, by + 72, fonteQueCabe(ctx, valor, 900, 84, bw - 60), "#fff");
    texto(ctx, rotulo, bx + bw / 2, by + 140, "700 34px system-ui, sans-serif", "rgba(255,255,255,0.65)");
  }
  await logoRodape(ctx, 1615);
  return c;
}

export type DadosEvolucao = {
  categoria: string; categorias: string[]; atleta: string;
  colocacaoUltima: number | null; totalUltima: number | null;
  recorde: number; melhorTempo: string; media: number;
  barras: { pontos: number; data: string; tempo: string; ultima: boolean }[];
  sequenciaPodios: number; meta: string;
};
export async function storyEvolucao(d: DadosEvolucao): HTMLCanvasElement {
  const c = novoCanvas(); const ctx = c.getContext("2d")!;
  fundo(ctx, false);
  alvoCanto(ctx, W + 120, 300, 460);
  // Cartão igual ao do aplicativo, ampliado para o story.
  const x0 = 60, w = W - 120, y0 = 210;
  caixa(ctx, x0, y0, w, 1330, 56, "rgba(9,28,48,0.92)");
  ctx.beginPath(); ctx.roundRect(x0, y0, w, 1330, 56);
  ctx.strokeStyle = "rgba(251,191,36,0.30)"; ctx.lineWidth = 2; ctx.stroke();
  const px = x0 + 48, pw = w - 96;
  texto(ctx, "SUA EVOLUÇÃO", px, y0 + 78, "800 34px system-ui, sans-serif", AMBER, "left");
  texto(ctx, d.categoria, px, y0 + 145, fonteQueCabe(ctx, d.categoria, 900, 72, pw * 0.62), "#fff", "left");
  if (d.colocacaoUltima) {
    const corMedalha = d.colocacaoUltima === 1 ? "#fcd34d" : d.colocacaoUltima === 2 ? "#cbd5e1" : "#d97706";
    if (d.colocacaoUltima <= 3) iconeMedalha(ctx, x0 + w - 205, y0 + 105, 72, corMedalha);
    texto(ctx, `${d.colocacaoUltima}º`, x0 + w - 48, y0 + 105, "900 96px system-ui, sans-serif", AMBER, "right");
    texto(ctx, `de ${d.totalUltima} na última`, x0 + w - 48, y0 + 175, "700 34px system-ui, sans-serif", "rgba(255,255,255,0.7)", "right");
  }
  let y = y0 + 215;
  if (d.categorias.length > 1) {
    const gap = 16, bw = (pw - gap * (d.categorias.length - 1)) / d.categorias.length;
    d.categorias.forEach((cat, i) => {
      const bx = px + i * (bw + gap), sel = cat === d.categoria;
      caixa(ctx, bx, y, bw, 76, 38, sel ? AMBER : "rgba(255,255,255,0.10)");
      texto(ctx, cat, bx + bw / 2, y + 40, fonteQueCabe(ctx, cat, 800, 36, bw - 30), sel ? NAVY : "rgba(255,255,255,0.85)");
    });
    y += 108;
  }
  const stats: [string, string][] = [[String(d.recorde), "RECORDE PTS"], [d.melhorTempo, "MELHOR TEMPO"], [String(d.media), "MÉDIA PTS"]];
  const sw = (pw - 32) / 3;
  stats.forEach(([valor, rotulo], i) => {
    const bx = px + i * (sw + 16);
    caixa(ctx, bx, y, sw, 150, 36, "rgba(255,255,255,0.10)");
    texto(ctx, valor, bx + sw / 2, y + 58, fonteQueCabe(ctx, valor, 900, 68, sw - 36), "#fff");
    texto(ctx, rotulo, bx + sw / 2, y + 114, fonteQueCabe(ctx, rotulo, 800, 27, sw - 24), "rgba(255,255,255,0.65)");
  });
  y += 205;
  const maxP = Math.max(...d.barras.map((b) => b.pontos), 1);
  const baseY = y + 330, slot = pw / Math.max(d.barras.length, 1);
  d.barras.forEach((b, i) => {
    const h = Math.max(40, (b.pontos / maxP) * 280);
    const bw = Math.min(120, slot * 0.55), bx = px + i * slot + (slot - bw) / 2;
    caixa(ctx, bx, baseY - h, bw, h, 18, b.ultima ? AMBER : "rgba(255,255,255,0.35)");
    texto(ctx, String(b.pontos), bx + bw / 2, baseY - h - 34, "800 40px system-ui, sans-serif", b.ultima ? AMBER : "rgba(255,255,255,0.9)");
    texto(ctx, b.data, bx + bw / 2, baseY + 36, "700 32px system-ui, sans-serif", "rgba(255,255,255,0.75)");
    texto(ctx, b.tempo, bx + bw / 2, baseY + 76, "600 30px system-ui, sans-serif", "rgba(255,255,255,0.55)");
  });
  ctx.beginPath(); ctx.moveTo(px, baseY); ctx.lineTo(px + pw, baseY);
  ctx.strokeStyle = "rgba(255,255,255,0.3)"; ctx.lineWidth = 2; ctx.stroke();
  texto(ctx, "Pontos por prova · dourada = última", W / 2, baseY + 132, "600 34px system-ui, sans-serif", "rgba(255,255,255,0.6)");
  const my = baseY + 175, mw = (pw - 20) / 2;
  caixa(ctx, px, my, mw, 210, 36, "rgba(251,191,36,0.16)");
  rotuloComIcone(ctx, "RECORDE", px + mw / 2, my + 48, "800 32px system-ui, sans-serif", AMBER, iconeTrofeu);
  texto(ctx, `${d.recorde} pts`, px + mw / 2, my + 112, "900 58px system-ui, sans-serif", "#fff");
  if (d.sequenciaPodios > 1) rotuloComIcone(ctx, `${d.sequenciaPodios} pódios seguidos`, px + mw / 2, my + 168, "700 34px system-ui, sans-serif", "#fff", iconeChama);
  else texto(ctx, "seu melhor resultado", px + mw / 2, my + 168, "700 34px system-ui, sans-serif", "rgba(255,255,255,0.85)");
  caixa(ctx, px + mw + 20, my, mw, 210, 36, "rgba(56,189,248,0.16)");
  rotuloComIcone(ctx, "PRÓXIMA META", px + mw + 20 + mw / 2, my + 48, "800 32px system-ui, sans-serif", "#7dd3fc", iconeAlvo);
  texto(ctx, d.meta, px + mw + 20 + mw / 2, my + 112, fonteQueCabe(ctx, d.meta, 900, 52, mw - 40), "#fff");
  texto(ctx, "na próxima prova", px + mw + 20 + mw / 2, my + 168, "700 34px system-ui, sans-serif", "rgba(255,255,255,0.7)");
  await logoRodape(ctx, 1660);
  return c;
}

// Web Share com arquivo (iPhone/Android abre a folha com Instagram);
// sem suporte, baixa a imagem para postar manualmente.
export async function compartilharStory(canvas: HTMLCanvasElement, nomeArquivo: string, titulo: string) {
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) throw new Error("Não foi possível gerar a imagem.");
  const file = new File([blob], nomeArquivo, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: titulo }); return "compartilhado" as const; }
    catch (e) { if ((e as Error)?.name === "AbortError") return "cancelado" as const; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nomeArquivo;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "baixado" as const;
}
