import { useEffect, useState } from "react";
import { ChevronDown, Clock3, Crosshair, Download, Printer, Target } from "lucide-react";
import { MODALIDADES_PROVA, buildTargetSvg, type ModalidadeProva } from "./modelosProvas";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";

const btn = "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-center text-sm font-extrabold";

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function alvoPng(mod: ModalidadeProva, logoDataUrl: string) {
  const svg = buildTargetSvg(mod, logoDataUrl);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("alvo")); img.src = url; });
    const canvas = document.createElement("canvas");
    canvas.width = 1240; canvas.height = 1754;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("png")), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}

function Detalhe({ mod, logoDataUrl }: { mod: ModalidadeProva; logoDataUrl: string }) {
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const preview = mod.alvoA4 ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildTargetSvg(mod, logoDataUrl))}` : "";

  async function baixarAlvo() {
    setGerando(true); setErro("");
    try { baixar(await alvoPng(mod, logoDataUrl), `alvo-a4-${mod.id}.png`); }
    catch { setErro("Não foi possível gerar o alvo agora. Tente de novo."); }
    finally { setGerando(false); }
  }
  function imprimirRegras() {
    const w = window.open("", "_blank");
    if (!w) { setErro("Permita abrir a janela de impressão e tente de novo."); return; }
    const passos = mod.passos.map((p, i) => `<li><strong>${i + 1}.</strong> ${p}</li>`).join("");
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Regras — ${mod.nome}</title><style>body{font-family:Arial,sans-serif;color:#0b2239;margin:32px;line-height:1.5}h1{font-size:24px;margin:0}h2{font-size:15px;margin:24px 0 6px}.meta{color:#54687c}li{margin:6px 0}footer{border-top:2px solid #d9a441;margin-top:28px;padding-top:10px;text-align:center;font-weight:bold}</style></head><body><h1>REGRAS DA PROVA — ${mod.nome.toUpperCase()}</h1><p class="meta">Modelo de treino • Alvo a 7 metros</p><p><strong>Arma:</strong> ${mod.arma} • <strong>Tiros:</strong> ${mod.tiros} • <strong>Tempo:</strong> ${mod.tempo}</p><p><strong>Alvo:</strong> ${mod.alvoNome}</p><p>${mod.resumo}</p><h2>PASSO A PASSO</h2><ol>${passos}</ol><h2>PONTUAÇÃO</h2><p>${mod.pontuacao}</p>${mod.alvoOficial ? `<h2>ALVO OFICIAL</h2><p>${mod.alvoOficial}</p>` : ""}<footer>TIRO FÁCIL • tirofacil.com.br</footer><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }

  return <div className="border-t border-[var(--border)] px-4 pb-4 pt-3">
    <p className="text-sm leading-relaxed text-[var(--dim)]">{mod.resumo}</p>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
      {[["Arma", mod.arma], ["Tiros", mod.tiros], ["Distância", "7 metros"]].map(([r, v]) =>
        <div key={r} className="rounded-xl bg-[var(--bg)] px-1.5 py-2">
          <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[var(--dim)]">{r}</span>
          <strong className="mt-0.5 block text-[12px] leading-tight">{v}</strong>
        </div>)}
    </div>
    <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[13px] font-bold"><Clock3 className="h-4 w-4 text-amber-600" />{mod.tempo}</p>

    <h3 className="mt-4 text-center font-[family-name:var(--font-display)] font-extrabold">Como treinar</h3>
    <ol className="mt-2 space-y-2">
      {mod.passos.map((p, i) => <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-xs font-extrabold text-amber-300">{i + 1}</span>
        <span>{p}</span>
      </li>)}
    </ol>
    <div className="mt-3 rounded-2xl bg-amber-50 p-3.5 text-sm leading-relaxed text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
      <strong>Pontuação:</strong> {mod.pontuacao}
    </div>

    <h3 className="mt-5 text-center font-[family-name:var(--font-display)] font-extrabold">Alvo</h3>
    <p className="mt-1 text-center text-sm font-semibold text-[var(--dim)]">{mod.alvoNome}</p>
    {mod.alvoA4 ? <>
      <img src={preview} alt={`Alvo A4 da prova ${mod.nome}`} className="mx-auto mt-3 w-full max-w-[320px] rounded-lg border border-[var(--border)] bg-white shadow-sm" />
      <button type="button" disabled={gerando} onClick={() => void baixarAlvo()} className={`${btn} mt-3 w-full bg-[#0b2239] text-white disabled:opacity-60`}>
        <Download className="h-5 w-5" />{gerando ? "Gerando alvo…" : "Baixar alvo A4"}
      </button>
      <p className="mt-1.5 text-center text-xs text-[var(--dim)]">Imprima em folha A4 e treine a 7 metros.</p>
    </> : <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-sm leading-relaxed">
      <strong>Use o alvo oficial.</strong>
      <p className="mt-1">{mod.alvoOficial}</p>
    </div>}

    <button type="button" onClick={imprimirRegras} className={`${btn} mt-3 w-full border border-[var(--border)] bg-[var(--surface)]`}>
      <Printer className="h-5 w-5" />Imprimir regras / salvar em PDF
    </button>
    {erro && <p role="alert" className="mt-2 text-center text-sm font-semibold text-red-600">{erro}</p>}
  </div>;
}

export function TreinosView() {
  const [aberto, setAberto] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState("");
  useEffect(() => {
    let vivo = true;
    fetch(tiroFacilLogoUrl).then((r) => r.blob()).then((blob) => new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    })).then((url) => { if (vivo && url) setLogoDataUrl(url); }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  return <section className="mt-4 space-y-2.5">
    <div className="overflow-hidden rounded-[20px] bg-[#0b2239] text-center text-white shadow-lg">
      <div className="h-0.5 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500" />
      <div className="px-4 py-4">
        <p className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><Target className="h-4 w-4" />Modelos de provas</p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-[19px] font-extrabold uppercase leading-tight tracking-wide">Competição entre amigos</h2>
        <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-white/75">Você vai ao clube e tá cansado<br />de usar o mesmo alvo?<br />Treine com nossos modelos de provas<br />e leve seu amigo pra competir com você.<br /><strong className="font-extrabold text-amber-200">Quem perder paga a conta! 💸</strong></p>
      </div>
    </div>
    {MODALIDADES_PROVA.map((mod) => {
      const open = aberto === mod.id;
      return <article key={mod.id} className="tf-card overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]">
        <button type="button" aria-expanded={open} onClick={() => setAberto(open ? "" : mod.id)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0b2239] text-amber-300"><Crosshair className="h-6 w-6" /></span>
          <span className="min-w-0 flex-1">
            <strong className="block font-[family-name:var(--font-display)] leading-tight">{mod.nome}</strong>
            <span className="mt-0.5 block text-xs font-semibold leading-snug text-[var(--dim)]">{mod.arma} · {mod.tiros} · 7 m</span>
            <span className="block text-xs font-semibold leading-snug text-[var(--dim)]">{mod.alvoA4 ? "Alvo A4 para baixar" : "Alvo oficial SAT"}</span>
          </span>
          <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && <Detalhe mod={mod} logoDataUrl={logoDataUrl} />}
      </article>;
    })}
  </section>;
}
