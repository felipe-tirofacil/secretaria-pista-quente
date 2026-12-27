import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Trophy } from "lucide-react";
import { api } from "./api";

const cardCls = "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm";
const inputCls = "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none focus:border-[var(--brand-orange)]";
const btnCls = "flex w-full items-center justify-center rounded-xl bg-[#0b2239] px-4 py-3 text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSecCls = "flex w-full items-center justify-center rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold disabled:opacity-60";
const CATS = [
  ["pistola", "Pistola"], ["revolver", "Revólver"], ["carabina-fuzil", "Carabina/Fuzil"], ["espingarda", "Espingarda"],
] as const;
const labelCat = (c: string) => CATS.find(([v]) => v === c)?.[1] ?? c;
async function fileBase64(file: File | null): Promise<{ dataBase64: string; nome: string } | null> {
  if (!file) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { dataBase64: btoa(bin), nome: file.name };
}

export function ClubeCompeticoesView({ open, onToggle }: { open?: boolean; onToggle?: () => void }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState(""); const [erro, setErro] = useState("");
  const [nome, setNome] = useState(""); const [data, setData] = useState(""); const [hora, setHora] = useState("");
  const [local, setLocal] = useState(""); const [descricao, setDescricao] = useState("");
  const [cats, setCats] = useState<string[]>(["pistola"]); const [publicar, setPublicar] = useState(true);
  const [interclubes, setInterclubes] = useState(false); const [grupo, setGrupo] = useState("");
  const [regrasVideoUrl, setRegrasVideoUrl] = useState(""); const [regrasVideoFile, setRegrasVideoFile] = useState<File | null>(null);
  const [iatNome, setIatNome] = useState(""); const [iatCredencial, setIatCredencial] = useState("");
  const [editInter, setEditInter] = useState<Record<number, any>>({});
  const [fotosAlvo, setFotosAlvo] = useState<Record<number, File | null>>({});
  const [valor, setValor] = useState(""); const [vagas, setVagas] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [walkNome, setWalkNome] = useState(""); const [walkAthlete, setWalkAthlete] = useState("");
  const [walkCat, setWalkCat] = useState("pistola"); const [walkOrigem, setWalkOrigem] = useState("clube");
  const [walkArma, setWalkArma] = useState("");
  const [resultados, setResultados] = useState<Record<number, { tempo: string; pontuacao: string; penalidade: string }>>({});

  const linkQ = useQuery({ queryKey: ["clube-atletas-link"], queryFn: () => api.getClubeAtletasLink(), enabled: !!open });
  const atletasQ = useQuery({ queryKey: ["clube-atletas"], queryFn: () => api.listClubeAtletas(), enabled: !!open });
  const compsQ = useQuery({ queryKey: ["clube-competicoes"], queryFn: () => api.listClubeCompeticoes(), enabled: !!open });
  const competicoes: any[] = compsQ.data?.competicoes ?? [];
  const comp = useMemo(() => competicoes.find((c) => c.id === selected) ?? competicoes[0], [competicoes, selected]);
  const inviteUrl = linkQ.data?.path ? `${window.location.origin}${linkQ.data.path}` : "";
  function invalidar() { qc.invalidateQueries({ queryKey: ["clube-competicoes"] }); qc.invalidateQueries({ queryKey: ["clube-atletas"] }); }
  function tratar(res: any, okMsg: string) {
    if (!res?.ok) { setErro(res?.message || "Não foi possível concluir."); return; }
    setErro(""); setMsg(okMsg); invalidar();
  }
  const criar = useMutation({
    mutationFn: async () => {
      const video = interclubes ? await fileBase64(regrasVideoFile) : null;
      return api.createClubeCompeticao({ nome, data, hora, local, descricao, categorias: cats, publicar, escopo: interclubes ? "interclubes" : "clube", grupoInterclube: grupo, regrasVideoUrl, regrasVideoDataBase64: video?.dataBase64 ?? "", regrasVideoNome: video?.nome ?? "", iatResponsavelNome: iatNome, iatResponsavelCredencial: iatCredencial, valorCentavos: Math.round(Number(valor.replace(",", ".")) * 100) || 0, vagas: Number(vagas) || 0 });
    },
    onSuccess: (res: any) => { tratar(res, publicar ? "Competição publicada no aplicativo dos atletas." : "Competição salva como rascunho."); if (res?.ok) { setNome(""); setDescricao(""); setRegrasVideoFile(null); } },
  });
  const salvarInter = useMutation({
    mutationFn: async ({ id, draft }: any) => {
      const video = await fileBase64(draft.file ?? null);
      return api.clubeCompeticaoInterclubes(id, { grupoInterclube: draft.grupo, regrasVideoUrl: draft.regrasVideoUrl, regrasVideoDataBase64: video?.dataBase64 ?? "", regrasVideoNome: video?.nome ?? "", iatResponsavelNome: draft.iatNome, iatResponsavelCredencial: draft.iatCredencial });
    },
    onSuccess: (r: any) => tratar(r, "Dados entre clubes salvos: vídeo das regras e IAT responsável pela prova."),
  });
  const acaoComp = useMutation({ mutationFn: ({ id, acao }: any) => api.clubeCompeticaoAcao(id, acao), onSuccess: (r: any) => tratar(r, "Competição atualizada.") });
  const inscreverHora = useMutation({
    mutationFn: () => api.clubeCompeticaoInscreverNaHora(comp.id, { athleteId: walkAthlete ? Number(walkAthlete) : null, nome: walkNome, categoria: walkCat, origemArma: walkOrigem, armaEspecificacao: walkArma }),
    onSuccess: (r: any) => { tratar(r, "Inscrito na hora, já com check-in feito."); if (r?.ok) setWalkNome(""); },
  });
  const acaoReg = useMutation({
    mutationFn: async ({ id, acao, body }: any) => {
      let extra = {};
      if (acao === "resultado" && fotosAlvo[id]) {
        const foto = await fileBase64(fotosAlvo[id]);
        extra = { fotoAlvoDataBase64: foto?.dataBase64 ?? "", fotoAlvoNome: foto?.nome ?? "" };
      }
      return api.clubeInscricaoAcao(id, acao, { ...body, ...extra });
    },
    onSuccess: (r: any) => tratar(r, "Inscrição atualizada e histórico do atleta atualizado."),
  });

  if (!open) return null;
  return (
    <section className={`${cardCls} mt-6`} aria-label="Competições e aplicativo do atleta">
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 text-left">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg)]"><Trophy className="h-6 w-6" /></span>
        <span className="flex-1"><span className="block text-lg font-extrabold">Competições e aplicativo do atleta</span>
        <span className="text-xs text-[var(--dim)]">Cadastre provas, publique para os atletas e lance resultados.</span></span>
        <ChevronDown className="h-5 w-5" />
      </button>
      {msg && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</p>}
      {erro && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{erro}</p>}

      <div className="mt-5 rounded-2xl bg-[#0b2239] p-4 text-white">
        <h3 className="font-extrabold">Link de cadastro dos atletas</h3>
        <p className="mt-1 text-sm text-white/80">Envie este link ou deixe o QR Code na recepção. O atleta se cadastra uma vez, cria o acesso dele e entra no aplicativo. Cadastro não é inscrição em competição.</p>
        <input readOnly value={inviteUrl} className="mt-3 w-full rounded-xl bg-white px-3 py-3 text-sm text-[#0b2239]" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="rounded-xl bg-[var(--brand-orange)] px-3 py-3 text-sm font-bold text-[#0b2239]" onClick={() => navigator.clipboard?.writeText(inviteUrl).then(() => setMsg("Link copiado."))}>Copiar link</button>
          <a className="rounded-xl bg-[#25d366] px-3 py-3 text-center text-sm font-bold text-[#06351b]" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Cadastre-se no aplicativo do atleta do clube: ${inviteUrl}`)}`}>Enviar no WhatsApp</a>
        </div>
        <p className="mt-2 text-xs text-white/70">{atletasQ.data?.atletas?.length ?? 0} atleta(s) vinculado(s) a este clube.</p>
      </div>

      <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); criar.mutate(); }}>
        <h3 className="font-extrabold">Cadastrar competição</h3>
        <label className="block text-sm font-semibold">Nome<input className={inputCls} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Prova de Pistola — Janeiro" /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm font-semibold">Data<input type="date" className={inputCls} value={data} onChange={(e) => setData(e.target.value)} /></label>
          <label className="text-sm font-semibold">Hora<input type="time" className={inputCls} value={hora} onChange={(e) => setHora(e.target.value)} /></label>
        </div>
        <label className="block text-sm font-semibold">Local<input className={inputCls} value={local} onChange={(e) => setLocal(e.target.value)} /></label>
        <label className="block text-sm font-semibold">Descrição e regras<textarea className={inputCls} value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} /></label>
        <div><p className="text-sm font-semibold">Categorias</p><div className="mt-2 flex flex-wrap gap-2">{CATS.map(([v, l]) => (
          <button type="button" key={v} onClick={() => setCats((cur) => cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v])}
            className={`rounded-full px-4 py-2 text-sm font-bold ${cats.includes(v) ? "bg-[#0b2239] text-white" : "border border-[var(--border)]"}`}>{l}</button>))}</div></div>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm font-semibold">Valor (R$)<input inputMode="decimal" className={inputCls} value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" /></label>
          <label className="text-sm font-semibold">Vagas<input inputMode="numeric" className={inputCls} value={vagas} onChange={(e) => setVagas(e.target.value)} placeholder="Sem limite" /></label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={interclubes} onChange={(e) => setInterclubes(e.target.checked)} /> Competição entre clubes</label>
        {interclubes && <div className="space-y-3 rounded-2xl border border-[var(--brand-orange)] p-3">
          <p className="text-sm font-extrabold">Competição entre clubes</p>
          <label className="block text-sm font-semibold">Código do grupo entre clubes<input className={inputCls} value={grupo} onChange={(e) => setGrupo(e.target.value)} placeholder="Ex.: estadual-2027-etapa-1" /><span className="text-xs font-normal text-[var(--dim)]">Cada clube cadastra sua prova local com o mesmo código; o ranking conjunto só conta resultado finalizado com foto do alvo.</span></label>
          <label className="block text-sm font-semibold">Vídeo das regras da prova — link<input className={inputCls} value={regrasVideoUrl} onChange={(e) => setRegrasVideoUrl(e.target.value)} placeholder="https://youtube.com/..." /></label>
          <label className="block text-sm font-semibold">Ou envie o vídeo das regras<input type="file" accept="video/mp4,video/quicktime,video/webm" className={inputCls} onChange={(e) => setRegrasVideoFile(e.target.files?.[0] ?? null)} /><span className="text-xs font-normal text-[var(--dim)]">MP4, MOV ou WebM, até 100 MB. Cole o link ou envie o arquivo.</span></label>
          <label className="block text-sm font-semibold">IAT responsável pela prova<input className={inputCls} value={iatNome} onChange={(e) => setIatNome(e.target.value)} placeholder="Nome completo do IAT responsável" /></label>
          <label className="block text-sm font-semibold">Credencial do IAT (opcional)<input className={inputCls} value={iatCredencial} onChange={(e) => setIatCredencial(e.target.value)} placeholder="Registro da credencial, se quiser informar" /></label>
        </div>}
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} /> Publicar agora no aplicativo dos atletas</label>
        <button className={btnCls} disabled={criar.isPending}>{criar.isPending ? "Salvando…" : "Salvar competição"}</button>
      </form>

      <div className="mt-6">
        <h3 className="font-extrabold">Competições cadastradas</h3>
        {compsQ.isLoading && <p className="mt-2 text-sm text-[var(--dim)]">Carregando…</p>}
        {!compsQ.isLoading && competicoes.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma competição nova cadastrada. A campanha mensal e o Chá de Fraldas continuam nas ferramentas próprias.</p>}
        <div className="mt-3 space-y-2">{competicoes.map((c) => (
          <button key={c.id} onClick={() => setSelected(c.id)} className={`w-full rounded-2xl border p-4 text-left ${comp?.id === c.id ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}>
            <span className="font-bold">{c.nome}</span><span className="block text-xs text-[var(--dim)]">{c.data || "Sem data"} {c.hora} · {c.status} · {c.categorias.map(labelCat).join(", ")} · {c.inscricoes?.length ?? 0} inscrito(s){c.escopo === "interclubes" ? ` · entre clubes: ${c.grupoInterclube}` : ""}</span>
          </button>))}</div>
      </div>

      {comp && <div className="mt-6 rounded-2xl border border-[var(--border)] p-4">
        <h3 className="font-extrabold">{comp.nome}</h3>
        {comp.escopo === "interclubes" && (() => { const d = editInter[comp.id] ?? { grupo: comp.grupoInterclube ?? "", regrasVideoUrl: comp.temRegrasVideoUpload ? "" : (comp.regrasVideoUrl ?? ""), iatNome: comp.iatResponsavelNome ?? "", iatCredencial: comp.iatResponsavelCredencial ?? "", file: null };
          const setD = (patch: any) => setEditInter({ ...editInter, [comp.id]: { ...d, ...patch } });
          return <div className="mt-3 space-y-3 rounded-2xl border border-[var(--brand-orange)] p-3">
            <p className="text-sm font-extrabold">Entre clubes — vídeo das regras e IAT responsável pela prova</p>
            {comp.regrasVideoUrl && <a className="block text-sm font-bold underline" href={comp.regrasVideoUrl} target="_blank" rel="noreferrer">Assistir ao vídeo das regras</a>}
            {comp.iatResponsavelNome && <p className="text-sm">IAT responsável pela prova: <strong>{comp.iatResponsavelNome}</strong> · {comp.iatResponsavelCredencial ? ` · ${comp.iatResponsavelCredencial}` : ""}</p>}
            <label className="block text-sm font-semibold">Código do grupo<input className={inputCls} value={d.grupo} onChange={(e) => setD({ grupo: e.target.value })} /></label>
            <label className="block text-sm font-semibold">Link do vídeo das regras<input className={inputCls} value={d.regrasVideoUrl} onChange={(e) => setD({ regrasVideoUrl: e.target.value })} placeholder="https://..." /></label>
            <label className="block text-sm font-semibold">Ou troque o vídeo enviado<input type="file" accept="video/mp4,video/quicktime,video/webm" className={inputCls} onChange={(e) => setD({ file: e.target.files?.[0] ?? null })} /></label>
            <label className="block text-sm font-semibold">IAT responsável pela prova<input className={inputCls} value={d.iatNome} onChange={(e) => setD({ iatNome: e.target.value })} /></label>
            <label className="block text-sm font-semibold">Credencial do IAT (opcional)<input className={inputCls} value={d.iatCredencial} onChange={(e) => setD({ iatCredencial: e.target.value })} /></label>
            <button className={btnCls} disabled={salvarInter.isPending} onClick={() => salvarInter.mutate({ id: comp.id, draft: d })}>Salvar vídeo e IAT responsável pela prova</button>
          </div>; })()}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {comp.status !== "publicada" && <button className={btnCls} onClick={() => acaoComp.mutate({ id: comp.id, acao: "publicar" })}>Publicar</button>}
          {comp.status !== "encerrada" && <button className={btnSecCls} onClick={() => acaoComp.mutate({ id: comp.id, acao: "encerrar" })}>Encerrar</button>}
        </div>
        <h4 className="mt-5 font-bold">Inscrever na hora</h4>
        <label className="mt-2 block text-sm font-semibold">Atleta já cadastrado
          <select className={inputCls} value={walkAthlete} onChange={(e) => setWalkAthlete(e.target.value)}>
            <option value="">Não cadastrado / digitar nome</option>
            {(atletasQ.data?.atletas ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.nome} — {a.whatsapp}</option>)}
          </select></label>
        {!walkAthlete && <label className="mt-2 block text-sm font-semibold">Nome<input className={inputCls} value={walkNome} onChange={(e) => setWalkNome(e.target.value)} /></label>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-sm font-semibold">Categoria<select className={inputCls} value={walkCat} onChange={(e) => setWalkCat(e.target.value)}>{comp.categorias.map((c: string) => <option key={c} value={c}>{labelCat(c)}</option>)}</select></label>
          <label className="text-sm font-semibold">Arma<select className={inputCls} value={walkOrigem} onChange={(e) => setWalkOrigem(e.target.value)}><option value="clube">Cedida pelo clube</option><option value="propria">Própria</option></select></label>
        </div>
        <label className="mt-2 block text-sm font-semibold">Especificação da arma<input className={inputCls} value={walkArma} onChange={(e) => setWalkArma(e.target.value)} placeholder={walkOrigem === "clube" ? "Arma cedida pelo clube" : "Modelo e calibre"} /></label>
        <button className={`${btnCls} mt-3`} disabled={inscreverHora.isPending} onClick={() => inscreverHora.mutate()}>Inscrever e fazer check-in</button>

        <h4 className="mt-6 font-bold">Inscritos, check-in e resultados</h4>
        <div className="mt-2 space-y-3">{(comp.inscricoes ?? []).map((r: any) => {
          const draft = resultados[r.id] ?? { tempo: r.tempo || "", pontuacao: r.pontuacao ?? "", penalidade: r.penalidade ?? 0 };
          return <div key={r.id} className="rounded-2xl bg-[var(--bg)] p-3">
            <p className="font-bold">{r.nome}</p>
            <p className="text-xs text-[var(--dim)]">{r.categoriaLabel} · {r.origemArma === "propria" ? "arma própria" : "arma do clube"} · {r.armaEspecificacao} · {r.status}{r.pontuacaoFinal !== null ? ` · final ${r.pontuacaoFinal} pts · ${r.tempo}` : ""}</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <input aria-label="Tempo" className={inputCls} placeholder="Tempo" value={draft.tempo} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, tempo: e.target.value } })} />
              <input aria-label="Pontuação" className={inputCls} placeholder="Pontos" value={draft.pontuacao} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, pontuacao: e.target.value } })} />
              <input aria-label="Penalidade" className={inputCls} placeholder="Penalidade" value={draft.penalidade} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, penalidade: e.target.value } })} />
            </div>
            {comp.escopo === "interclubes" && <div className="mt-2">
              <label className="block text-sm font-semibold">Foto do alvo (obrigatória para finalizar)<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className={inputCls} onChange={(e) => setFotosAlvo({ ...fotosAlvo, [r.id]: e.target.files?.[0] ?? null })} /></label>
              {r.fotoAlvoUrl && <a className="mt-1 block text-sm font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">Ver foto do alvo já enviada</a>}
              <p className="mt-1 text-xs text-[var(--dim)]">{r.finalizado ? "Resultado finalizado e contado no ranking entre clubes." : "Sem foto do alvo, o resultado não finaliza nem entra no ranking conjunto."}</p>
            </div>}
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button className={btnSecCls} onClick={() => acaoReg.mutate({ id: r.id, acao: "checkin", body: {} })}>Check-in</button>
              <button className={btnCls} onClick={() => acaoReg.mutate({ id: r.id, acao: "resultado", body: draft })}>{comp.escopo === "interclubes" ? "Finalizar resultado" : "Lançar resultado"}</button>
              <button className={btnSecCls} onClick={() => acaoReg.mutate({ id: r.id, acao: "cancelar", body: {} })}>Cancelar</button>
            </div>
          </div>;
        })}</div>
        <h4 className="mt-6 font-bold">Ranking</h4>
        {CATS.map(([cat, label]) => { const rows = (comp.ranking ?? []).filter((r: any) => r.categoria === cat); return rows.length ? (
          <div key={cat} className="mt-3"><p className="font-bold">{label}</p>{rows.map((r: any, i: number) => <p key={r.id} className="text-sm">{i + 1}º {r.nome} — {r.pontuacaoFinal} pts — {r.tempo}</p>)}</div>) : null; })}
        {(comp.ranking ?? []).length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">{comp.escopo === "interclubes" ? "Nenhum resultado finalizado com foto do alvo ainda." : "Nenhum resultado lançado ainda."}</p>}
      </div>}
    </section>
  );
}
