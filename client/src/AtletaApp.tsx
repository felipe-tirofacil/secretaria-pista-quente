import { useEffect, useMemo, useState } from "react";

const CATS = [["pistola", "Pistola"], ["revolver", "Revólver"], ["carabina-fuzil", "Carabina/Fuzil"], ["espingarda", "Espingarda"]] as const;
const labelCat = (c: string) => CATS.find(([v]) => v === c)?.[1] ?? c;
const inputCls = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-orange-500";
const btnCls = "flex w-full items-center justify-center rounded-xl bg-[#0b2239] px-4 py-3 text-sm font-bold text-white disabled:opacity-60";
const cardCls = "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm";

async function req(path: string, init?: RequestInit) {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({ ok: false, message: "Resposta inesperada do servidor." }));
  return { status: res.status, data };
}
function fileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] ?? ""); r.onerror = reject; r.readAsDataURL(file); });
}

export function AtletaApp({ inviteToken }: { inviteToken: string }) {
  const [clube, setClube] = useState("Clube de Tiro");
  const [dash, setDash] = useState<any>(null);
  const [tab, setTab] = useState<"inicio" | "documentos" | "armas" | "competicoes" | "historico">("inicio");
  const [mode, setMode] = useState<"cadastro" | "login">("cadastro");
  const [form, setForm] = useState({ nome: "", whatsapp: "", email: "", password: "" });
  const [erro, setErro] = useState(""); const [msg, setMsg] = useState(""); const [loading, setLoading] = useState(true);
  const [weapon, setWeapon] = useState({ categoria: "pistola", especificacao: "", calibre: "" });
  const [doc, setDoc] = useState({ tipo: "cr", weaponId: "", titulo: "", validade: "" });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [choices, setChoices] = useState<Record<number, { origemArma: string; categoria: string; weaponId: string }>>({});
  const [ranking, setRanking] = useState<any>(null);

  async function load() {
    const club = await req(`/api/public/atleta-clube/${encodeURIComponent(inviteToken)}`);
    if (club.data?.ok) setClube(club.data.clube.nome); else setErro(club.data?.message || "Link inválido.");
    const me = await req("/api/atleta/me");
    if (me.data?.ok) setDash(me.data);
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);
  async function auth(e: React.FormEvent) {
    e.preventDefault(); setErro(""); setLoading(true);
    const { data } = await req(mode === "cadastro" ? "/api/atleta/cadastro" : "/api/atleta/login", { method: "POST", body: JSON.stringify({ ...form, inviteToken }) });
    setLoading(false);
    if (!data.ok) return setErro(data.message || "Não foi possível entrar.");
    await load(); setMsg(mode === "cadastro" ? "Cadastro criado. Agora cadastre seu CR, suas armas e documentos." : "Bem-vindo de volta.");
  }
  async function mutate(path: string, body: any, okMsg: string, method = "POST") {
    setErro(""); const { data } = await req(path, { method, body: method === "DELETE" ? undefined : JSON.stringify(body) });
    if (!data.ok) { setErro(data.message || "Não foi possível concluir."); return null; }
    if (data.athlete) setDash(data); else await load();
    setMsg(okMsg); return data;
  }
  const competitions = dash?.competitions ?? [];
  const registrations = dash?.registrations ?? [];
  const compById = useMemo(() => new Map(competitions.map((c: any) => [c.id, c])), [competitions]);

  if (loading && !dash) return <main className="mx-auto max-w-xl p-6 text-center font-bold">Carregando aplicativo do atleta…</main>;
  if (!dash) return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <section className="rounded-[28px] bg-[#0b2239] p-6 text-white shadow-xl">
        <p className="text-xs font-bold uppercase tracking-widest text-orange-300">Aplicativo do atleta</p>
        <h1 className="mt-2 text-3xl font-extrabold">{clube}</h1>
        <p className="mt-2 text-sm text-white/80">Cadastre-se uma vez para guardar documentos, armas, inscrições, resultados e histórico das competições.</p>
      </section>
      <section className={`${cardCls} mt-4`}>
        <div className="grid grid-cols-2 gap-2">
          <button className={mode === "cadastro" ? btnCls : "rounded-xl border px-4 py-3 text-sm font-bold"} onClick={() => setMode("cadastro")}>Criar cadastro</button>
          <button className={mode === "login" ? btnCls : "rounded-xl border px-4 py-3 text-sm font-bold"} onClick={() => setMode("login")}>Já tenho cadastro</button>
        </div>
        {erro && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{erro}</p>}
        <form className="mt-4 space-y-3" onSubmit={auth}>
          {mode === "cadastro" && <>
            <label className="block text-sm font-semibold">Nome completo<input className={inputCls} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
            <label className="block text-sm font-semibold">WhatsApp com DDD<input className={inputCls} inputMode="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} /></label>
          </>}
          <label className="block text-sm font-semibold">E-mail<input className={inputCls} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label className="block text-sm font-semibold">Senha<input className={inputCls} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <button className={btnCls} disabled={loading}>{mode === "cadastro" ? "Criar meu acesso" : "Entrar"}</button>
        </form>
        <p className="mt-3 text-xs text-slate-500">Este cadastro é para entrar no aplicativo. A inscrição em cada competição é feita depois, na guia Competições.</p>
      </section>
    </main>
  );

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-6">
      <section className="rounded-[28px] bg-[#0b2239] p-6 text-white shadow-xl">
        <p className="text-xs font-bold uppercase tracking-widest text-orange-300">Aplicativo do atleta</p>
        <h1 className="mt-2 text-2xl font-extrabold">Olá, {dash.athlete.nome}</h1>
        <p className="mt-1 text-sm text-white/80">{dash.clubs.map((c: any) => c.nome).join(" · ")}</p>
        <button className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold" onClick={async () => { await req("/api/atleta/logout", { method: "POST", body: "{}" }); setDash(null); }}>Sair</button>
      </section>
      {msg && <p className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{msg}</p>}
      {erro && <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm font-semibold text-red-700">{erro}</p>}

      {tab === "inicio" && <section className="mt-4 space-y-4">
        <div className={cardCls}><h2 className="text-lg font-extrabold">Documentos pedindo atenção</h2>
          {dash.alerts.length === 0 ? <p className="mt-2 text-sm text-slate-600">Nenhum documento vencendo nos próximos 30 dias.</p> :
            dash.alerts.map((d: any) => <p key={d.id} className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{d.titulo || d.tipo.toUpperCase()} — {d.alerta.nivel === "vencido" ? "vencido" : `vence em ${d.alerta.dias} dia(s)`} ({d.validade})</p>)}
        </div>
        <div className={cardCls}><h2 className="text-lg font-extrabold">Próximas competições</h2>
          {competitions.filter((c: any) => c.status === "publicada").slice(0, 3).map((c: any) => <p key={c.id} className="mt-2 text-sm"><strong>{c.nome}</strong><span className="block text-slate-500">{c.data} {c.hora} · {c.local || c.clubeNome}</span></p>)}
          {competitions.length === 0 && <p className="mt-2 text-sm text-slate-600">Nenhuma competição publicada ainda.</p>}
        </div>
      </section>}

      {tab === "documentos" && <section className="mt-4 space-y-4">
        <form className={cardCls} onSubmit={async (e) => { e.preventDefault(); if (!docFile) return setErro("Escolha a foto ou PDF do documento."); await mutate("/api/atleta/documentos", { ...doc, weaponId: doc.weaponId ? Number(doc.weaponId) : null, arquivoNome: docFile.name, dataBase64: await fileBase64(docFile) }, "Documento guardado com segurança."); setDocFile(null); }}>
          <h2 className="text-lg font-extrabold">Adicionar documento</h2>
          <label className="mt-3 block text-sm font-semibold">Tipo<select className={inputCls} value={doc.tipo} onChange={(e) => setDoc({ ...doc, tipo: e.target.value })}><option value="cr">CR</option><option value="craf">CRAF da arma</option><option value="guia_transito">Guia de trânsito da arma</option></select></label>
          {doc.tipo !== "cr" && <label className="mt-3 block text-sm font-semibold">Arma<select className={inputCls} value={doc.weaponId} onChange={(e) => setDoc({ ...doc, weaponId: e.target.value })}><option value="">Selecione</option>{dash.weapons.map((w: any) => <option key={w.id} value={w.id}>{w.categoriaLabel} — {w.especificacao}</option>)}</select></label>}
          <label className="mt-3 block text-sm font-semibold">Título<input className={inputCls} value={doc.titulo} onChange={(e) => setDoc({ ...doc, titulo: e.target.value })} placeholder="Ex.: CR principal" /></label>
          <label className="mt-3 block text-sm font-semibold">Validade<input type="date" className={inputCls} value={doc.validade} onChange={(e) => setDoc({ ...doc, validade: e.target.value })} /></label>
          <label className="mt-3 block text-sm font-semibold">Foto ou PDF<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className={inputCls} onChange={(e) => setDocFile(e.target.files?.[0] ?? null)} /></label>
          <p className="mt-2 text-xs text-slate-500">Alertas dentro do aplicativo faltando 30, 15 e 7 dias. O arquivo é privado: só você abre.</p>
          <button className={`${btnCls} mt-4`}>Guardar documento</button>
        </form>
        {dash.documents.map((d: any) => <div key={d.id} className={cardCls}>
          <p className="font-extrabold">{d.titulo || (d.tipo === "cr" ? "CR" : d.tipo === "craf" ? "CRAF" : "Guia de trânsito")}</p>
          <p className="text-sm text-slate-600">Validade {d.validade}{d.alerta.nivel ? ` · ${d.alerta.nivel === "vencido" ? "vencido" : `vence em ${d.alerta.dias} dia(s)`}` : ""}</p>
          <div className="mt-3 grid grid-cols-2 gap-2"><a className={`${btnCls}`} href={d.arquivoUrl} target="_blank" rel="noreferrer">Abrir</a>
          <button className="rounded-xl border px-4 py-3 text-sm font-bold" onClick={() => mutate(`/api/atleta/documentos/${d.id}`, {}, "Documento excluído.", "DELETE")}>Excluir</button></div>
        </div>)}
      </section>}

      {tab === "armas" && <section className="mt-4 space-y-4">
        <form className={cardCls} onSubmit={async (e) => { e.preventDefault(); await mutate("/api/atleta/armas", weapon, "Arma cadastrada. Agora anexe CRAF e guia dela em Documentos."); setWeapon({ categoria: "pistola", especificacao: "", calibre: "" }); }}>
          <h2 className="text-lg font-extrabold">Cadastrar arma</h2>
          <label className="mt-3 block text-sm font-semibold">Categoria<select className={inputCls} value={weapon.categoria} onChange={(e) => setWeapon({ ...weapon, categoria: e.target.value })}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="mt-3 block text-sm font-semibold">Especificação<input className={inputCls} value={weapon.especificacao} onChange={(e) => setWeapon({ ...weapon, especificacao: e.target.value })} placeholder="Marca e modelo" /></label>
          <label className="mt-3 block text-sm font-semibold">Calibre<input className={inputCls} value={weapon.calibre} onChange={(e) => setWeapon({ ...weapon, calibre: e.target.value })} /></label>
          <button className={`${btnCls} mt-4`}>Salvar arma</button>
        </form>
        {dash.weapons.map((w: any) => { const docs = dash.documents.filter((d: any) => d.weaponId === w.id); return <div key={w.id} className={cardCls}>
          <p className="font-extrabold">{w.categoriaLabel} — {w.especificacao}</p><p className="text-sm text-slate-600">{w.calibre}</p>
          <p className="mt-2 text-sm">CRAF: {docs.some((d: any) => d.tipo === "craf") ? "cadastrado" : "falta cadastrar"} · Guia: {docs.some((d: any) => d.tipo === "guia_transito") ? "cadastrada" : "falta cadastrar"}</p>
          <button className="mt-3 rounded-xl border px-4 py-2 text-sm font-bold" onClick={() => mutate(`/api/atleta/armas/${w.id}`, {}, "Arma excluída.", "DELETE")}>Excluir arma</button>
        </div>; })}
      </section>}

      {tab === "competicoes" && <section className="mt-4 space-y-4">
        {competitions.map((c: any) => { const choice = choices[c.id] ?? { origemArma: "clube", categoria: c.categorias[0] ?? "pistola", weaponId: "" }; const mine = registrations.filter((r: any) => r.competitionId === c.id && r.status !== "cancelado"); return (
          <div key={c.id} className={cardCls}>
            <h2 className="text-lg font-extrabold">{c.nome}</h2>
            <p className="text-sm text-slate-600">{c.data} {c.hora} · {c.local || c.clubeNome} · {c.categorias.map(labelCat).join(", ")}{c.escopo === "interclubes" ? " · entre clubes" : ""}</p>
            {c.descricao && <p className="mt-2 whitespace-pre-line text-sm">{c.descricao}</p>}
            {c.escopo === "interclubes" && <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
              {c.regrasVideoUrl && <a className="font-bold text-[#0b2239] underline" href={c.regrasVideoUrl} target="_blank" rel="noreferrer">Assistir ao vídeo das regras da prova</a>}
              {c.iatResponsavelNome && <p className="mt-1">IAT responsável pela prova: <strong>{c.iatResponsavelNome}</strong>{c.iatResponsavelCredencial ? ` · ${c.iatResponsavelCredencial}` : ""}</p>}
              <p className="mt-1 text-slate-600">No ranking entre clubes, só entra resultado finalizado com foto do alvo.</p>
            </div>}
            {mine.map((r: any) => <p key={r.id} className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Inscrito em {r.categoriaLabel} · {r.armaEspecificacao} · código de check-in {r.id}</p>)}
            {c.status === "publicada" && <div className="mt-4 space-y-3">
              <label className="block text-sm font-semibold">Arma<select className={inputCls} value={choice.origemArma} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, origemArma: e.target.value } })}><option value="clube">Arma cedida pelo clube</option><option value="propria">Minha arma cadastrada</option></select></label>
              {choice.origemArma === "clube" ? <label className="block text-sm font-semibold">Categoria<select className={inputCls} value={choice.categoria} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, categoria: e.target.value } })}>{c.categorias.map((cat: string) => <option key={cat} value={cat}>{labelCat(cat)}</option>)}</select></label>
              : <label className="block text-sm font-semibold">Minha arma<select className={inputCls} value={choice.weaponId} onChange={(e) => setChoices({ ...choices, [c.id]: { ...choice, weaponId: e.target.value } })}><option value="">Selecione</option>{dash.weapons.filter((w: any) => c.categorias.includes(w.categoria)).map((w: any) => <option key={w.id} value={w.id}>{w.categoriaLabel} — {w.especificacao} {w.calibre}</option>)}</select></label>}
              <button className={btnCls} onClick={() => mutate(`/api/atleta/competicoes/${c.id}/inscrever`, { origemArma: choice.origemArma, categoria: choice.categoria, weaponId: choice.weaponId ? Number(choice.weaponId) : null }, "Inscrição feita.")}>Inscrever-se</button>
            </div>}
            <button className="mt-3 w-full rounded-xl border px-4 py-3 text-sm font-bold" onClick={async () => { const { data } = await req(`/api/atleta/competicoes/${c.id}/ranking`); if (data.ok) setRanking(data); else setErro(data.message); }}>Ver ranking</button>
            {ranking?.competition?.id === c.id && <div className="mt-3">{CATS.map(([cat, label]) => { const rows = ranking.ranking.filter((r: any) => r.categoria === cat); return rows.length ? <div key={cat} className="mt-2"><p className="font-bold">{label}</p>{rows.map((r: any, i: number) => <p key={r.id} className="text-sm">{i + 1}º {r.nome} — {r.pontuacaoFinal} pts — {r.tempo}{r.fotoAlvoUrl ? <> · <a className="font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">foto do alvo</a></> : ""}</p>)}</div> : null; })}</div>}
          </div>); })}
        {competitions.length === 0 && <div className={cardCls}>Nenhuma competição publicada pelo clube ainda.</div>}
      </section>}

      {tab === "historico" && <section className="mt-4 space-y-4">
        {registrations.map((r: any) => { const c = compById.get(r.competitionId); return <div key={r.id} className={cardCls}>
          <p className="font-extrabold">{c?.nome ?? "Competição"}</p>
          <p className="text-sm text-slate-600">{c?.data} · {r.categoriaLabel} · {r.armaEspecificacao}</p>
          <p className="mt-2 text-sm font-semibold">{r.pontuacaoFinal !== null ? `${r.pontuacaoFinal} pts finais · tempo ${r.tempo} · penalidade ${r.penalidade}${r.finalizado ? " · finalizado" : ""}` : r.status === "checkin" ? "Check-in feito, aguardando resultado" : "Inscrito"}</p>
          {r.fotoAlvoUrl && <a className="mt-1 block text-sm font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">Ver foto do alvo</a>}
        </div>; })}
        {registrations.length === 0 && <div className={cardCls}>Você ainda não participou de competições pelo aplicativo.</div>}
      </section>}

      <nav className="fixed inset-x-0 bottom-0 border-t bg-[#0b2239] px-2 pb-safe text-white">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {([["inicio", "Início"], ["documentos", "Documentos"], ["armas", "Armas"], ["competicoes", "Competições"], ["historico", "Histórico"]] as const).map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)} className={`min-h-[56px] px-1 text-[11px] font-bold ${tab === key ? "text-orange-300" : "text-white/70"}`}>{label}</button>
          ))}
        </div>
      </nav>
    </main>
  );
}
