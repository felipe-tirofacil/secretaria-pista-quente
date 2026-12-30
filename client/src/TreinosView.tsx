import { useEffect, useRef, useState } from "react";
import { BarChart3, Camera, CheckCircle2, ChevronDown, Clock3, Crosshair, Download, Pause, Pencil, Play, Printer, RotateCcw, Target, Timer, Trash2, Trophy, X } from "lucide-react";
import { comprimirFotoTreino } from "./comprimirFoto";
import { MODALIDADES_PROVA, buildTargetSvg, type ModalidadeProva } from "./modelosProvas";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";

type EspacoFotos = { fotos: number; limite: number; extraAtivo: boolean; plano: string | null; status: string | null; pagoAte: string | null; precos: { mensal: number; anual: number } };
type RegistroTreino = { id: number; modeloId: string; data: string; pontuacao: number; pontuacaoMaxima: number; observacao: string; fotoUrl: string; fotoNome: string };
const inputCls = "mt-1.5 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none focus:border-amber-500";
const fmtData = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : iso; };
const fmtPontos = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
async function reqTreinos(path: string, init?: RequestInit) {
  const deviceId = localStorage.getItem("atleta-aparelho-id") ?? "";
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", "X-Atleta-Device": deviceId, ...(init?.headers ?? {}) } });
  return res.json().catch(() => ({ ok: false, message: "Resposta inesperada do servidor." }));
}
function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}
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


function Registro({ mod, registros, recarregar, oculto = false, onFecharEvolucao }: { mod: ModalidadeProva; registros: RegistroTreino[]; recarregar: (d: any) => void; oculto?: boolean; onFecharEvolucao?: () => void }) {
  const hoje = new Date(); const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  const [formAberto, setFormAberto] = useState(false);
  const [editando, setEditando] = useState<RegistroTreino | null>(null);
  const [data, setData] = useState(hojeIso);
  const [pontuacao, setPontuacao] = useState("");
  const [observacao, setObservacao] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [fotoAberta, setFotoAberta] = useState<RegistroTreino | null>(null);
  const [evolucaoAberta, setEvolucaoAberta] = useState(oculto);
  const [simulando, setSimulando] = useState(false);
  const fecharEvolucao = () => { setEvolucaoAberta(false); onFecharEvolucao?.(); };
  const [decisaoFotos, setDecisaoFotos] = useState<{ corpo: any; antiga: string } | null>(null);
  const [assinando, setAssinando] = useState("");
  const ordenados = [...registros].sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  const recorde = ordenados.length ? Math.max(...ordenados.map((r) => r.pontuacao)) : 0;
  const media = ordenados.length ? ordenados.reduce((s, r) => s + r.pontuacao, 0) / ordenados.length : 0;
  const ultimo = ordenados[ordenados.length - 1];
  const anterior = ordenados[ordenados.length - 2];
  const grafico = ordenados.slice(-12);

  function abrirNovo() { setEditando(null); setData(hojeIso); setPontuacao(""); setObservacao(""); setFoto(null); setRemoverFoto(false); setErro(""); setFormAberto(true); }
  function abrirEdicao(r: RegistroTreino) { setEditando(r); setData(r.data); setPontuacao(String(r.pontuacao).replace(".", ",")); setObservacao(r.observacao); setFoto(null); setRemoverFoto(false); setErro(""); setFormAberto(true); }
  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const corpo: any = { modeloId: mod.id, data, pontuacao, observacao };
      if (foto) { const comprimida = await comprimirFotoTreino(foto); corpo.dataBase64 = await fileBase64(comprimida); corpo.fotoNome = comprimida.name; }
      if (editando && removerFoto && !foto) corpo.removerFoto = true;
      let d = await reqTreinos(editando ? `/api/atleta/treinos/${editando.id}` : "/api/atleta/treinos",
        { method: editando ? "PATCH" : "POST", body: JSON.stringify(corpo) });
      if (!d.ok && d.codigo === "limite_fotos") {
        setDecisaoFotos({ corpo, antiga: d.fotoAntiga?.data ? fmtData(d.fotoAntiga.data) : "mais antiga" });
        return;
      }
      if (!d.ok) { setErro(d.message || "Não foi possível salvar o treino."); return; }
      recarregar(d); setFormAberto(false);
    } catch { setErro("Não foi possível salvar o treino. Confira a conexão e tente de novo."); }
    finally { setSalvando(false); }
  }
  async function apagarAntigaESalvar() {
    if (!decisaoFotos) return;
    setSalvando(true); setErro("");
    try {
      const d = await reqTreinos(editando ? `/api/atleta/treinos/${editando.id}` : "/api/atleta/treinos",
        { method: editando ? "PATCH" : "POST", body: JSON.stringify({ ...decisaoFotos.corpo, confirmarApagarAntiga: true }) });
      if (!d.ok) { setErro(d.message || "Não foi possível salvar o treino."); return; }
      recarregar(d); setDecisaoFotos(null); setFormAberto(false);
    } catch { setErro("Não foi possível salvar o treino. Confira a conexão e tente de novo."); }
    finally { setSalvando(false); }
  }
  async function assinarManterTodas(plano: "mensal" | "anual") {
    setAssinando(plano); setErro("");
    try {
      const d = await reqTreinos("/api/atleta/treinos/espaco-extra", { method: "POST", body: JSON.stringify({ plano }) });
      recarregar(d);
      if (d.checkoutUrl) {
        window.open(d.checkoutUrl, "_blank");
        setErro("Assinatura criada no cartão. Depois de pagar, toque em Salvar treino de novo: nenhuma foto será apagada.");
      } else setErro(d.message || "Não foi possível criar a assinatura agora.");
    } catch { setErro("Não foi possível criar a assinatura agora. Confira a conexão."); }
    finally { setAssinando(""); }
  }
  async function excluir(r: RegistroTreino) {
    if (!window.confirm(`Excluir o treino de ${fmtData(r.data)} com ${fmtPontos(r.pontuacao)} pontos?`)) return;
    const d = await reqTreinos(`/api/atleta/treinos/${r.id}`, { method: "DELETE" });
    if (!d.ok) { setErro(d.message || "Não foi possível excluir."); return; }
    recarregar(d); setFotoAberta(null);
  }

  const formulario = formAberto ? <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
      <p className="text-center font-[family-name:var(--font-display)] font-extrabold">{editando ? "Editar treino" : "Treino feito"}</p>
      <label className="mt-3 block text-sm font-bold">Data do treino
        <input type="date" max={hojeIso} value={data} onChange={(e) => setData(e.target.value)} className={inputCls} /></label>
      <label className="mt-3 block text-sm font-bold">Pontuação (máximo {mod.pontuacaoMaxima})
        <input inputMode="decimal" value={pontuacao} onChange={(e) => setPontuacao(e.target.value)} placeholder={`Ex.: ${Math.round(mod.pontuacaoMaxima * 0.8)}`} className={inputCls} /></label>
      <label className="mt-3 block text-sm font-bold">Foto do alvo
        <span className="mt-1.5 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-center text-sm font-bold">
          <Camera className="h-5 w-5 shrink-0 text-amber-600" />
          {foto ? foto.name : editando?.fotoUrl && !removerFoto ? "Trocar a foto do alvo" : "Fotografar ou escolher o alvo"}
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
          onChange={(e) => { setFoto(e.target.files?.[0] ?? null); setRemoverFoto(false); }} /></label>
      {editando?.fotoUrl && !foto && !removerFoto && <button type="button" onClick={() => setRemoverFoto(true)} className="mt-2 w-full text-center text-[13px] font-bold text-red-600">Remover a foto guardada</button>}
      {removerFoto && <p className="mt-2 text-center text-[13px] font-semibold text-[var(--dim)]">A foto será removida ao salvar.</p>}
      <label className="mt-3 block text-sm font-bold">Observação <span className="font-semibold text-[var(--dim)]">(opcional)</span>
        <input value={observacao} maxLength={300} onChange={(e) => setObservacao(e.target.value)} placeholder="Ex.: treinei com o João" className={inputCls} /></label>
      {erro && <p role="alert" className="mt-2 text-center text-sm font-semibold text-red-600">{erro}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={salvando} onClick={() => setFormAberto(false)} className={`${btn} border border-[var(--border)] bg-[var(--surface)]`}>Cancelar</button>
        <button type="button" disabled={salvando} onClick={() => void salvar()} className={`${btn} bg-[#0b2239] text-white disabled:opacity-60`}>{salvando ? "Salvando…" : "Salvar treino"}</button>
      </div>
    </div> : null;

  const janelas = <>
    {evolucaoAberta && <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 px-3 pt-3 sm:items-center" style={{ paddingBottom: "calc(92px + env(safe-area-inset-bottom))" }} role="dialog" aria-modal="true" aria-label={`Minha evolução — ${mod.nome}`}
      onClick={fecharEvolucao}>
      <div className="max-h-full w-full max-w-lg touch-pan-y overflow-y-auto overscroll-contain rounded-[20px] bg-[var(--surface)] px-4 pb-4 shadow-2xl" style={{ WebkitOverflowScrolling: "touch" }} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 bg-[var(--surface)] px-4 pb-2 pt-4">
          <h3 className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">Minha evolução</h3>
          <button type="button" aria-label="Fechar minha evolução" onClick={fecharEvolucao}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)]"><X className="h-6 w-6" /></button>
        </div>
        <p className="mt-0.5 text-center text-sm font-bold text-[var(--dim)]">{mod.nome}</p>
    {ordenados.length ? <>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[[`${ordenados.length}`, ordenados.length === 1 ? "treino feito" : "treinos feitos"],
          [`${fmtPontos(recorde)}`, "recorde"],
          [`${fmtPontos(media)}`, "média"]].map(([v, r]) =>
          <div key={r} className="rounded-xl bg-[#0b2239] px-1.5 py-2.5 text-white">
            <strong className="block text-lg leading-none text-amber-300">{v}</strong>
            <span className="mt-1 block text-[10px] font-extrabold uppercase tracking-wide text-white/70">{r}</span>
          </div>)}
      </div>
      <p className="mt-2 text-center text-[13px] font-semibold text-[var(--dim)]">
        Último: <strong className="text-[var(--text)]">{fmtPontos(ultimo!.pontuacao)} de {mod.pontuacaoMaxima}</strong> em {fmtData(ultimo!.data)}
        {anterior && <> · {ultimo!.pontuacao >= anterior.pontuacao ? "▲" : "▼"} {fmtPontos(Math.abs(ultimo!.pontuacao - anterior.pontuacao))} contra o anterior</>}
      </p>
      <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3">
        <p className="text-center text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">Evolução da pontuação</p>
        <div className="mt-2 flex h-28 items-end justify-center gap-1.5">
          {grafico.map((r) => <div key={r.id} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${fmtData(r.data)}: ${fmtPontos(r.pontuacao)} de ${mod.pontuacaoMaxima}`}>
            <span className="text-[10px] font-extrabold leading-none">{fmtPontos(r.pontuacao)}</span>
            <div className={`w-full max-w-9 rounded-t-md ${r.id === ultimo!.id ? "bg-amber-400" : "bg-[#0b2239]"}`}
              style={{ height: `${Math.max(6, (r.pontuacao / mod.pontuacaoMaxima) * 72)}px` }} />
            <span className="text-[9px] font-semibold leading-none text-[var(--dim)]">{r.data.slice(8, 10)}/{r.data.slice(5, 7)}</span>
          </div>)}
        </div>
        <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">Máximo deste modelo: {mod.pontuacaoMaxima} pontos · barra dourada é o último treino</p>
      </div>
    </> : simulando ? <>
      <p className="mx-auto mt-3 w-fit rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0b2239]">Simulação</p>
      <p className="mt-2 text-center text-[13px] font-semibold leading-relaxed text-[var(--dim)]">Três resultados de exemplo, só para você ver como fica.<br />Nada foi salvo no seu histórico.</p>
      {(() => { const fake = [0.62, 0.74, 0.86].map((f) => Math.round(mod.pontuacaoMaxima * f)); const mediaFake = fake.reduce((a, b) => a + b, 0) / fake.length; return <>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[[`3`, "treinos feitos"], [`${fmtPontos(fake[2])}`, "recorde"], [`${fmtPontos(mediaFake)}`, "média"]].map(([v, r]) =>
          <div key={r} className="rounded-xl bg-[#0b2239] px-1.5 py-2.5 text-white">
            <strong className="block text-lg leading-none text-amber-300">{v}</strong>
            <span className="mt-1 block text-[10px] font-extrabold uppercase tracking-wide text-white/70">{r}</span>
          </div>)}
      </div>
      <p className="mt-2 text-center text-[13px] font-semibold text-[var(--dim)]">Último: <strong className="text-[var(--text)]">{fmtPontos(fake[2])} de {mod.pontuacaoMaxima}</strong> · ▲ {fmtPontos(fake[2] - fake[1])} contra o anterior</p>
      <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3">
        <p className="text-center text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">Evolução da pontuação</p>
        <div className="mt-2 flex h-28 items-end justify-center gap-1.5">
          {fake.map((v, i) => <div key={i} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[10px] font-extrabold leading-none">{fmtPontos(v)}</span>
            <div className={`w-full max-w-9 rounded-t-md ${i === 2 ? "bg-amber-400" : "bg-[#0b2239]"}`} style={{ height: `${Math.max(6, (v / mod.pontuacaoMaxima) * 72)}px` }} />
            <span className="text-[9px] font-semibold leading-none text-[var(--dim)]">Treino {i + 1}</span>
          </div>)}
        </div>
        <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">Máximo deste modelo: {mod.pontuacaoMaxima} pontos · barra dourada é o último treino</p>
      </div></>; })()}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setSimulando(false)} className={`${btn} border border-[var(--border)] bg-[var(--surface)]`}>Voltar</button>
        <button type="button" onClick={() => { setSimulando(false); abrirNovo(); }} className={`${btn} bg-amber-400 text-[#0b2239]`}>Marcar treino de verdade</button>
      </div>
    </> : <>
      <p className="mt-2 text-center text-sm leading-relaxed text-[var(--dim)]">Nenhum treino registrado ainda.<br />Quer ver como fica? Simule uns 3 resultados nesta prova e veja seu gráfico analítico de evolução.</p>
      <button type="button" onClick={() => setSimulando(true)} className={`${btn} mt-3 w-full bg-amber-400 text-[#0b2239]`}><BarChart3 className="h-5 w-5" />Simular 3 resultados</button>
      <p className="mt-1.5 text-center text-xs text-[var(--dim)]">É só uma simulação: nada fica salvo.</p>
    </>}

        {formAberto && formulario}
    {ordenados.some((r) => r.fotoUrl) && <>
      <h4 className="mt-4 text-center text-sm font-extrabold">Fotos dos meus alvos</h4>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[...ordenados].reverse().filter((r) => r.fotoUrl).map((r) =>
          <button key={r.id} type="button" onClick={() => setFotoAberta(r)} className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)] text-left">
            <img src={r.fotoUrl} alt={`Alvo de ${fmtData(r.data)}`} loading="lazy" className="aspect-square w-full object-cover" />
            <span className="block px-2 py-1.5 text-center text-[11px] font-extrabold leading-tight">{fmtPontos(r.pontuacao)} pts<br /><span className="font-semibold text-[var(--dim)]">{fmtData(r.data)}</span></span>
          </button>)}
      </div>
    </>}
    {ordenados.length > 0 && <div className="mt-4 space-y-2">
      {[...ordenados].reverse().map((r) => <div key={r.id} className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] px-3 py-2.5">
        {r.pontuacao === recorde && ordenados.length > 1
          ? <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
          : <Target className="h-5 w-5 shrink-0 text-[var(--dim)]" />}
        <span className="min-w-0 flex-1">
          <strong className="block text-sm leading-tight">{fmtPontos(r.pontuacao)} de {mod.pontuacaoMaxima} pontos</strong>
          <span className="block truncate text-xs font-semibold text-[var(--dim)]">{fmtData(r.data)}{r.observacao ? ` · ${r.observacao}` : ""}</span>
        </span>
        <button type="button" aria-label={`Editar treino de ${fmtData(r.data)}`} onClick={() => abrirEdicao(r)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)]"><Pencil className="h-4.5 w-4.5" /></button>
        <button type="button" aria-label={`Excluir treino de ${fmtData(r.data)}`} onClick={() => void excluir(r)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-red-600"><Trash2 className="h-4.5 w-4.5" /></button>
      </div>)}
    </div>}
        <div className="sticky bottom-0 -mx-4 bg-[var(--surface)] px-4 pb-1 pt-2"><button type="button" onClick={fecharEvolucao} className={`${btn} w-full bg-[#0b2239] text-white`}>Fechar</button></div>
      </div>
    </div>}
    {decisaoFotos && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 px-3 pt-3 sm:items-center" style={{ paddingBottom: "calc(92px + env(safe-area-inset-bottom))" }} role="dialog" aria-modal="true" aria-label="Limite de fotos de treino">
      <div className="max-h-full w-full max-w-lg touch-pan-y overflow-y-auto overscroll-contain rounded-[20px] bg-[var(--surface)] p-4 text-center shadow-2xl" style={{ WebkitOverflowScrolling: "touch" }}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-left font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">Você chegou a 50 fotos</h3>
          <button type="button" aria-label="Fechar decisão das fotos" onClick={() => setDecisaoFotos(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)]"><X className="h-6 w-6" /></button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">Para guardar esta foto, escolha: apagar a foto mais antiga, de {decisaoFotos.antiga} — o treino e a pontuação dela continuam — ou manter todas as fotos com a assinatura no cartão de crédito, com cobrança recorrente e cancelamento quando quiser.</p>
        {erro && <p role="alert" className="mt-2 text-sm font-semibold leading-relaxed text-red-600">{erro}</p>}
        <div className="mt-4 space-y-2">
          <button type="button" disabled={salvando || !!assinando} onClick={() => void assinarManterTodas("mensal")} className={`${btn} w-full bg-amber-400 text-[#0b2239] disabled:opacity-60`}>{assinando === "mensal" ? "Criando assinatura…" : "Manter todas · R$ 9,90/mês no cartão no cartão"}</button>
          <button type="button" disabled={salvando || !!assinando} onClick={() => void assinarManterTodas("anual")} className={`${btn} w-full bg-[#0b2239] text-white disabled:opacity-60`}>{assinando === "anual" ? "Criando assinatura…" : "Manter todas · R$ 59,90/ano no cartão no cartão"}</button>
          <button type="button" disabled={salvando || !!assinando} onClick={() => void apagarAntigaESalvar()} className={`${btn} w-full border border-[var(--border)] bg-[var(--surface)] disabled:opacity-60`}>{salvando ? "Salvando…" : "Apagar a foto antiga e salvar"}</button>
          <button type="button" disabled={salvando || !!assinando} onClick={() => setDecisaoFotos(null)} className="w-full py-2 text-sm font-bold text-[var(--dim)]">Decidir depois</button>
        </div>
      </div>
    </div>}
    {fotoAberta && <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4" role="dialog" aria-label="Foto do alvo">
      <div className="flex items-center justify-between gap-3 text-white">
        <strong className="text-sm">{mod.nome} · {fmtPontos(fotoAberta.pontuacao)} de {mod.pontuacaoMaxima} · {fmtData(fotoAberta.data)}</strong>
        <button type="button" aria-label="Fechar foto" onClick={() => setFotoAberta(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15"><X className="h-6 w-6" /></button>
      </div>
      <img src={fotoAberta.fotoUrl} alt={`Alvo da prova ${mod.nome} de ${fmtData(fotoAberta.data)}`} className="mx-auto mt-3 min-h-0 w-full flex-1 rounded-xl object-contain" />
      {fotoAberta.observacao && <p className="mt-3 text-center text-sm text-white/85">{fotoAberta.observacao}</p>}
    </div>}
  </>;
  if (oculto) return janelas;
  return <div className="mt-5 border-t border-[var(--border)] pt-4">
    <div className="flex gap-2">
      <button type="button" onClick={abrirNovo} className={`${btn} bg-amber-400 text-[#0b2239]`}>
        <CheckCircle2 className="h-5 w-5" />Marcar treino feito
      </button>
      <button type="button" onClick={() => setEvolucaoAberta(true)} className={`${btn} bg-[#0b2239] text-white`}>
        <Trophy className="h-5 w-5 text-amber-300" />Minha evolução{ordenados.length ? ` (${ordenados.length})` : ""}
      </button>
    </div>
    {!editando && formulario}
    {erro && !formAberto && <p role="alert" className="mt-2 text-center text-sm font-semibold text-red-600">{erro}</p>}
    {janelas}
  </div>;
}

function Cronometro({ mod }: { mod: ModalidadeProva }) {
  const [aberto, setAberto] = useState(false);
  const [fase, setFase] = useState<"pronto" | "contagem" | "rodando" | "pausado" | "fim">("pronto");
  const [serie, setSerie] = useState(1);
  const [duracao, setDuracao] = useState(mod.tempoSegundos || 60);
  const [restanteMs, setRestanteMs] = useState((mod.tempoSegundos || 60) * 1000);
  const [contagem, setContagem] = useState(4);
  const audioRef = useRef<AudioContext | null>(null);
  const fimRef = useRef(0);
  const restanteRef = useRef(restanteMs);
  const timerRef = useRef<number | null>(null);
  const ultimoBipRef = useRef(99);

  function bip(frequencia: number, duracaoS: number, volume = 1) {
    try {
      const ctx = audioRef.current;
      if (!ctx) return;
      // Volume máximo sem distorcer: fundamental + harmônicos somando
      // normalizado, envelope sustentado (não apaga no meio) e compressor
      // segurando o teto. Alto-falante de celular responde melhor assim.
      const agora = ctx.currentTime;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 0;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.1;
      const mestre = ctx.createGain();
      const teto = Math.min(1, volume);
      mestre.gain.setValueAtTime(0.0001, agora);
      mestre.gain.exponentialRampToValueAtTime(teto, agora + 0.008);
      mestre.gain.setValueAtTime(teto, agora + Math.max(0.01, duracaoS - 0.06));
      mestre.gain.exponentialRampToValueAtTime(0.0001, agora + duracaoS);
      mestre.connect(compressor).connect(ctx.destination);
      const harmonicos: Array<[number, number, OscillatorType]> = [
        [1, 0.62, "square"],
        [2, 0.24, "sine"],
        [3, 0.14, "sine"],
      ];
      for (const [multiplo, peso, tipo] of harmonicos) {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.type = tipo;
        osc.frequency.value = frequencia * multiplo;
        ganho.gain.value = peso;
        osc.connect(ganho).connect(mestre);
        osc.start(agora);
        osc.stop(agora + duracaoS + 0.02);
      }
    } catch {}
  }
  function liberarAudio() {
    try {
      if (!audioRef.current) audioRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      void audioRef.current.resume();
    } catch {}
  }
  function pararTimer() {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
  }
  function iniciarContagem() {
    liberarAudio();
    pararTimer();
    setFase("contagem");
    setContagem(4);
    ultimoBipRef.current = 4;
    bip(1046, 0.22, 1);
    const inicio = Date.now();
    timerRef.current = window.setInterval(() => {
      const passado = (Date.now() - inicio) / 1000;
      const falta = 4 - passado;
      if (falta <= 0) {
        pararTimer();
        bip(1760, 1, 1); // bip máximo e longo: fogo
        try { navigator.vibrate?.(200); } catch {}
        comecarSerie(duracao * 1000);
        return;
      }
      const inteiro = Math.ceil(falta);
      setContagem(inteiro);
      if (inteiro !== ultimoBipRef.current) { ultimoBipRef.current = inteiro; bip(1046, 0.22, 1); }
    }, 50);
  }
  function comecarSerie(ms: number) {
    restanteRef.current = ms;
    setRestanteMs(ms);
    fimRef.current = Date.now() + ms;
    setFase("rodando");
    pararTimer();
    timerRef.current = window.setInterval(() => {
      const falta = fimRef.current - Date.now();
      if (falta <= 0) {
        pararTimer();
        restanteRef.current = 0;
        setRestanteMs(0);
        setFase("fim");
        bip(1318, 0.4, 1);
        window.setTimeout(() => bip(1318, 0.85, 1), 470);
        try { navigator.vibrate?.([300, 120, 300, 120, 500]); } catch {}
        return;
      }
      restanteRef.current = falta;
      setRestanteMs(falta);
    }, 50);
  }
  function pausar() {
    pararTimer();
    setRestanteMs(restanteRef.current);
    setFase("pausado");
  }
  function continuar() {
    liberarAudio();
    comecarSerie(restanteRef.current);
  }
  function reiniciar() {
    pararTimer();
    setSerie(1);
    setFase("pronto");
    restanteRef.current = duracao * 1000;
    setRestanteMs(duracao * 1000);
  }
  function proximaSerie() {
    setSerie((s) => Math.min(mod.series, s + 1));
    restanteRef.current = duracao * 1000;
    setRestanteMs(duracao * 1000);
    setFase("pronto");
  }
  function fechar() {
    pararTimer();
    setAberto(false);
    reiniciar();
  }
  useEffect(() => () => pararTimer(), []);

  const totalSeg = Math.ceil(restanteMs / 1000);
  const mm = String(Math.floor(totalSeg / 60)).padStart(2, "0");
  const ss = String(totalSeg % 60).padStart(2, "0");
  const decimos = Math.floor((restanteMs % 1000) / 100);
  const livre = mod.tempoSegundos === 0;

  return <>
    <button type="button" onClick={() => { liberarAudio(); setAberto(true); }}
      className={`${btn} mt-3 w-full bg-amber-400 text-[#0b2239]`}>
      <Timer className="h-5 w-5" />Cronômetro da prova
    </button>
    {aberto && <div className="fixed inset-0 z-50 flex flex-col bg-[#0b2239] text-white" role="dialog" aria-modal="true" aria-label={`Cronômetro — ${mod.nome}`}
      style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <p className="truncate font-[family-name:var(--font-display)] font-extrabold">{mod.nome}</p>
          <p className="text-xs font-bold text-white/65">{mod.tempo}{mod.series > 1 ? ` · Série ${serie} de ${mod.series}` : ""}</p>
        </div>
        <button type="button" aria-label="Fechar cronômetro" onClick={fechar}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/12"><X className="h-6 w-6" /></button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
        {fase === "contagem" ? <>
          <p className="text-sm font-extrabold uppercase tracking-[0.25em] text-amber-300">Prepare-se</p>
          <p className="mt-2 font-[family-name:var(--font-display)] text-[150px] font-extrabold leading-none text-amber-300">{contagem}</p>
          <p className="text-sm font-bold text-white/70">O bip alto é o comando de fogo</p>
        </> : fase === "fim" ? <>
          <p className="text-sm font-extrabold uppercase tracking-[0.25em] text-red-300">Tempo encerrado</p>
          <p className="mt-2 font-[family-name:var(--font-display)] text-[110px] font-extrabold leading-none">00:00</p>
          <p className="text-sm font-bold text-white/70">{serie < mod.series ? `Fim da série ${serie}` : "Fim da prova"}</p>
        </> : <>
          <p className="text-sm font-extrabold uppercase tracking-[0.25em] text-amber-300">
            {fase === "rodando" ? "Valendo" : fase === "pausado" ? "Pausado" : "Pronto para começar"}
          </p>
          <p className={`mt-2 font-[family-name:var(--font-display)] font-extrabold leading-none ${restanteMs <= 5000 && fase === "rodando" ? "text-red-300" : ""}`}
            style={{ fontSize: "clamp(84px, 24vw, 150px)" }}>
            {mm}:{ss}<span className="text-[0.38em] text-white/60">,{decimos}</span>
          </p>
          {livre && fase === "pronto" && <div className="mt-4 flex items-center gap-3">
            <button type="button" aria-label="Diminuir tempo" onClick={() => { const d = Math.max(10, duracao - 10); setDuracao(d); setRestanteMs(d * 1000); restanteRef.current = d * 1000; }}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-xl font-extrabold">−</button>
            <span className="text-sm font-bold text-white/75">Tempo livre: ajuste a série</span>
            <button type="button" aria-label="Aumentar tempo" onClick={() => { const d = Math.min(600, duracao + 10); setDuracao(d); setRestanteMs(d * 1000); restanteRef.current = d * 1000; }}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-xl font-extrabold">+</button>
          </div>}
        </>}
      </div>

      <div className="space-y-2 px-4 pb-5">
        {fase === "pronto" && <button type="button" onClick={iniciarContagem}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-extrabold text-[#0b2239]">
          <Play className="h-6 w-6" />Iniciar em 4 segundos
        </button>}
        {fase === "rodando" && <button type="button" onClick={pausar}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-white/14 text-lg font-extrabold">
          <Pause className="h-6 w-6" />Pausar
        </button>}
        {fase === "pausado" && <button type="button" onClick={continuar}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-extrabold text-[#0b2239]">
          <Play className="h-6 w-6" />Continuar
        </button>}
        {fase === "fim" && serie < mod.series && <button type="button" onClick={proximaSerie}
          className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 text-lg font-extrabold text-[#0b2239]">
          <Play className="h-6 w-6" />Próxima série
        </button>}
        {fase !== "contagem" && <button type="button" onClick={reiniciar}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-white/25 font-extrabold">
          <RotateCcw className="h-5 w-5" />Reiniciar
        </button>}
        <p className="pt-1 text-center text-xs font-semibold text-white/55">Suba o volume do celular: bip alto no início e no fim do tempo.</p>
      </div>
    </div>}
  </>;
}

function Detalhe({ mod, logoDataUrl, registros, recarregar }: { mod: ModalidadeProva; logoDataUrl: string; registros: RegistroTreino[]; recarregar: (d: any) => void }) {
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
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Regras — ${mod.nome}</title><style>body{font-family:Arial,sans-serif;color:#0b2239;margin:32px;line-height:1.5}h1{font-size:24px;margin:0}h2{font-size:15px;margin:24px 0 6px}.meta{color:#54687c}li{margin:6px 0}footer{border-top:2px solid #d9a441;margin-top:28px;padding-top:10px;text-align:center;font-weight:bold}</style></head><body><h1>REGRAS DA PROVA — ${mod.nome.toUpperCase()}</h1><p class="meta">Modelo de treino • Distância: ${mod.distancia ?? "7 metros"}</p><p><strong>Arma:</strong> ${mod.arma} • <strong>Tiros:</strong> ${mod.tiros} • <strong>Tempo:</strong> ${mod.tempo}</p><p><strong>Alvo:</strong> ${mod.alvoNome}</p><p>${mod.resumo}</p><h2>PASSO A PASSO</h2><ol>${passos}</ol><h2>PONTUAÇÃO</h2><p>${mod.pontuacao}</p>${mod.alvoOficial ? `<h2>ALVO OFICIAL</h2><p>${mod.alvoOficial}</p>` : ""}<footer>TIRO FÁCIL • tirofacil.com.br</footer><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }

  return <div className="border-t border-[var(--border)] px-4 pb-4 pt-3">
    <p className="text-sm leading-relaxed text-[var(--dim)]">{mod.resumo}</p>
    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
      {[["Arma", mod.arma], ["Tiros", mod.tiros], ["Distância", mod.distancia ?? "7 metros"]].map(([r, v]) =>
        <div key={r} className="rounded-xl bg-[var(--bg)] px-1.5 py-2">
          <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[var(--dim)]">{r}</span>
          <strong className="mt-0.5 block text-[12px] leading-tight">{v}</strong>
        </div>)}
    </div>
    <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[13px] font-bold"><Clock3 className="h-4 w-4 text-amber-600" />{mod.tempo}</p>
    <Cronometro mod={mod} />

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
    <Registro mod={mod} registros={registros} recarregar={recarregar} />
  </div>;
}

export function TreinosView() {
  const [aberto, setAberto] = useState("");
  const [evolucaoCard, setEvolucaoCard] = useState("");
  const [logoDataUrl, setLogoDataUrl] = useState("");
  const [treinos, setTreinos] = useState<RegistroTreino[]>([]);
  const [espaco, setEspaco] = useState<EspacoFotos | null>(null);
  const [assinando, setAssinando] = useState("");
  const [erroEspaco, setErroEspaco] = useState("");
  const aplicar = (d: any) => { if (d?.treinos) setTreinos(d.treinos); if (d?.espaco) setEspaco(d.espaco); };
  async function assinarEspaco(plano: "mensal" | "anual") {
    setAssinando(plano); setErroEspaco("");
    try {
      const d = await reqTreinos("/api/atleta/treinos/espaco-extra", { method: "POST", body: JSON.stringify({ plano }) });
      aplicar(d);
      if (d.checkoutUrl) window.open(d.checkoutUrl, "_blank");
      else setErroEspaco(d.message || "Não foi possível criar a cobrança agora.");
    } catch { setErroEspaco("Não foi possível criar a cobrança agora. Confira a conexão."); }
    finally { setAssinando(""); }
  }
  async function cancelarEspaco() {
    if (!window.confirm("Cancelar o espaço extra? Você mantém todas as fotos até o fim do período já pago.")) return;
    const d = await reqTreinos("/api/atleta/treinos/espaco-extra/cancelar", { method: "POST", body: "{}" });
    aplicar(d); setErroEspaco(d.message || "");
  }
  useEffect(() => {
    let vivo = true;
    fetch(tiroFacilLogoUrl).then((r) => r.blob()).then((blob) => new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => resolve("");
      reader.readAsDataURL(blob);
    })).then((url) => { if (vivo && url) setLogoDataUrl(url); }).catch(() => {});
    reqTreinos("/api/atleta/treinos").then((d) => { if (vivo && d.ok) aplicar(d); }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  return <section className="mt-4 space-y-2.5">
    <div className="overflow-hidden rounded-[20px] bg-[#0b2239] text-center text-white shadow-lg">
      <div className="h-0.5 bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500" />
      <div className="px-4 py-4">
        <p className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><Target className="h-4 w-4" />Modelos de provas</p>
        <h2 className="mt-1 whitespace-nowrap font-[family-name:var(--font-display)] text-[clamp(16px,5vw,19px)] font-extrabold uppercase leading-tight tracking-wide">Competição entre amigos</h2>
        <p className="mx-auto mt-2 max-w-sm text-[clamp(11.5px,3.5vw,13px)] leading-relaxed text-white/75"><span className="block whitespace-nowrap">Você vai ao clube e tá cansado</span><span className="block whitespace-nowrap">de usar o mesmo alvo?</span><span className="block whitespace-nowrap">Treine com nossos modelos de provas</span><span className="block whitespace-nowrap">e leve seu amigo pra competir com você.</span><strong className="block whitespace-nowrap font-extrabold text-amber-200">Quem perder paga a conta! 💸</strong></p>
      </div>
    </div>
    {espaco && (espaco.extraAtivo || espaco.fotos >= espaco.limite) && <div className="tf-card rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-center">
      <p className="text-sm font-extrabold">Fotos de treino guardadas: {espaco.fotos}{espaco.extraAtivo ? "" : ` de ${espaco.limite}`}</p>
      {espaco.extraAtivo ? <>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Espaço extra ativo{espaco.plano ? ` (${espaco.plano})` : ""}: você mantém todas as fotos{espaco.pagoAte ? ` até ${fmtData(espaco.pagoAte.slice(0, 10))}` : ""}.</p>
        {espaco.status === "ativa" && <button type="button" onClick={() => void cancelarEspaco()} className="mt-2 text-[13px] font-bold text-red-600">Cancelar espaço extra</button>}
      </> : <>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Sem o espaço extra, ficam as últimas {espaco.limite} fotos. Ao passar do limite, o aplicativo avisa antes e só apaga a foto mais antiga se você confirmar — o treino e a pontuação continuam.</p>
        <div className="mt-2.5 flex gap-2">
          <button type="button" disabled={!!assinando} onClick={() => void assinarEspaco("mensal")} className={`${btn} bg-[#0b2239] text-white disabled:opacity-60`}>{assinando === "mensal" ? "Criando…" : "Manter todas · R$ 9,90/mês no cartão"}</button>
          <button type="button" disabled={!!assinando} onClick={() => void assinarEspaco("anual")} className={`${btn} bg-amber-400 text-[#0b2239] disabled:opacity-60`}>{assinando === "anual" ? "Criando…" : "Manter todas · R$ 59,90/ano no cartão"}</button>
        </div>
      </>}
      {erroEspaco && <p role="alert" className="mt-2 text-[13px] font-semibold leading-relaxed text-red-600">{erroEspaco}</p>}
    </div>}
    {MODALIDADES_PROVA.map((mod) => {
      const open = aberto === mod.id;
      return <article key={mod.id} className="tf-card overflow-hidden rounded-[18px] border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex w-full items-center gap-1.5 px-3 py-3">
        <button type="button" aria-expanded={open} onClick={() => setAberto(open ? "" : mod.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0b2239] text-amber-300"><Crosshair className="h-5.5 w-5.5" /></span>
          <span className="min-w-0 flex-1">
            <strong className="block whitespace-nowrap font-[family-name:var(--font-display)] text-[clamp(13.5px,4.1vw,16.5px)] leading-tight">{mod.nome}</strong>
            <span className="mt-0.5 block whitespace-nowrap text-[clamp(10px,3vw,12px)] font-semibold leading-snug text-[var(--dim)]">{mod.arma} · {mod.tiros} · {mod.distanciaCurta ?? "7 m"}</span>
            <span className="block whitespace-nowrap text-[clamp(10px,3vw,12px)] font-semibold leading-snug text-[var(--dim)]">{mod.alvoA4 ? "Alvo A4 para baixar" : "Alvo oficial SAT"}</span>
            {(() => { const meus = treinos.filter((t) => t.modeloId === mod.id); return meus.length
              ? <span className="block whitespace-nowrap text-[clamp(10px,3vw,12px)] font-extrabold leading-snug text-amber-700 dark:text-amber-300">{meus.length} {meus.length === 1 ? "treino feito" : "treinos feitos"} · recorde {fmtPontos(Math.max(...meus.map((t) => t.pontuacao)))}</span>
              : null; })()}
          </span>
          <ChevronDown className={`h-4.5 w-4.5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        <button type="button" aria-label={`Minha evolução em ${mod.nome}`} title="Minha evolução"
          onClick={() => setEvolucaoCard(mod.id)}
          className="flex w-[54px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-[#0b2239] px-1.5 py-1.5 text-center text-amber-300">
          <BarChart3 className="h-5 w-5" />
          <span className="whitespace-nowrap text-center text-[7px] font-extrabold uppercase leading-none tracking-[-0.04em]">Evolução</span>
        </button>
        </div>
        {evolucaoCard === mod.id && <Registro mod={mod} registros={treinos.filter((t) => t.modeloId === mod.id)} recarregar={aplicar} oculto onFecharEvolucao={() => setEvolucaoCard("")} />}
        {open && <Detalhe mod={mod} logoDataUrl={logoDataUrl} registros={treinos.filter((t) => t.modeloId === mod.id)} recarregar={aplicar} />}
      </article>;
    })}
  </section>;
}
