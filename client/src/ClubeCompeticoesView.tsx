import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ClipboardList, DollarSign, Trophy, UserCheck } from "lucide-react";
import QRCode from "qrcode";
import { api } from "./api";
import { gerarPdfRankingChaFraldas, nomeArquivoRankingCompeticao } from "./rankingChaFraldasPdf";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";
import { MODALIDADES_PROVA } from "./modelosProvas";

const cardCls = "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm";
const inputCls = "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none focus:border-[var(--brand-orange)]";
const btnCls = "flex w-full items-center justify-center rounded-xl bg-[#0b2239] px-4 py-3 text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSecCls = "flex w-full items-center justify-center rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-bold disabled:opacity-60";
const CATS = [
  ["pistola", "Pistola"], ["revolver", "Revólver"], ["carabina-fuzil", "Carabina/Fuzil"], ["espingarda", "Espingarda"],
] as const;
const TABELA_INSCRICAO = [
  [0, 1000], [3000, 1000], [4000, 1300], [5000, 1500], [6000, 1700],
  [7000, 2000], [8000, 2300], [9000, 2500], [10000, 2500],
] as const;
const fmtBRL = (centavos?: number | null) => ((centavos ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const divisaoValor = (valorCentavos: number) => {
  const faixa = TABELA_INSCRICAO.find(([valor]) => valor === valorCentavos);
  return faixa ? { valorCentavos, parteTiroFacilCentavos: faixa[1], parteClubeCentavos: Math.max(0, valorCentavos - faixa[1]) } : null;
};
const labelCat = (c: string) => CATS.find(([v]) => v === c)?.[1] ?? c;
const labelStatus = (s: string) => ({ inscrito: "Inscrito", checkin: "Check-in feito", cancelado: "Cancelado", finalizado: "Resultado finalizado" } as Record<string, string>)[s] ?? s;
const descricaoArma = (r: any) => r?.armaDescricao || [r?.armaModelo, r?.armaCalibre].filter(Boolean).join(" · ") || r?.armaEspecificacao || "";
function SeloProva({ status }: { status?: string }) {
  const encerrada = status === "encerrada";
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${encerrada ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"}`}>
    <span className={`h-2 w-2 rounded-full ${encerrada ? "bg-slate-500" : "bg-emerald-500"}`} />
    {encerrada ? "Prova encerrada" : "Prova em andamento"}
  </span>;
}
const fmtQuando = (iso?: string | null) => iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
async function fileBase64(file: File | null): Promise<{ dataBase64: string; nome: string } | null> {
  if (!file) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { dataBase64: btoa(bin), nome: file.name };
}

export type ClubeCompeticoesModo = "lancamentos" | "nova" | "pedidos" | "financeiro";
export function ClubeCompeticoesView({ open, onToggle, modo = "lancamentos", onAbrirFinanceiro, onCriada }: { open?: boolean; onToggle?: () => void; modo?: ClubeCompeticoesModo; onAbrirFinanceiro?: () => void; onCriada?: () => void }) {
  const qc = useQueryClient();
  const [msg, setMsg] = useState(""); const [erro, setErro] = useState("");
  const [nome, setNome] = useState(""); const [modeloId, setModeloId] = useState(""); const [data, setData] = useState(""); const [hora, setHora] = useState("");
  const [local, setLocal] = useState(""); const [descricao, setDescricao] = useState("");
  const [cats, setCats] = useState<string[]>(["pistola"]); const [publicar, setPublicar] = useState(true);
  const [editInter, setEditInter] = useState<Record<number, any>>({});
  const [fotosAlvo, setFotosAlvo] = useState<Record<number, File | null>>({});
  const [valor, setValor] = useState("0"); const [vagas, setVagas] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [walkNome, setWalkNome] = useState(""); const [walkWhatsapp, setWalkWhatsapp] = useState(""); const [walkAthlete, setWalkAthlete] = useState("");
  const [walkCat, setWalkCat] = useState("pistola"); const [walkOrigem, setWalkOrigem] = useState("clube");
  const [walkArmaModelo, setWalkArmaModelo] = useState(""); const [walkArmaCalibre, setWalkArmaCalibre] = useState("");
  const [armaDrafts, setArmaDrafts] = useState<Record<number, { armaModelo: string; armaCalibre: string }>>({});
  const [resultados, setResultados] = useState<Record<number, { tempo: string; pontuacao: string; penalidade: string }>>({});
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [mostrarExecutadas, setMostrarExecutadas] = useState(false);
  const [pixChave, setPixChave] = useState(""); const [pixNome, setPixNome] = useState(""); const [pixCidade, setPixCidade] = useState("");
  const [pixCarregado, setPixCarregado] = useState(false);
  const [pixSalvo, setPixSalvo] = useState<{ chave: string; nome: string; cidade: string; atualizadoEm: string | null } | null>(null);
  const [pixMsg, setPixMsg] = useState("");
  const [avisoLocal, setAvisoLocal] = useState<{ compId: number; texto: string; erro: boolean } | null>(null);

  const linkQ = useQuery({ queryKey: ["clube-atletas-link"], queryFn: () => api.getClubeAtletasLink(), enabled: !!open });
  const clubeQ = useQuery({ queryKey: ["club-settings"], queryFn: () => api.getClubSettings(), enabled: !!open });
  const atletasQ = useQuery({ queryKey: ["clube-atletas"], queryFn: () => api.listClubeAtletas(), enabled: !!open });
  const pedidosQ = useQuery({ queryKey: ["clube-pedidos-cadastro"], queryFn: () => api.listPedidosCadastroAtletas(), enabled: !!open });
  const pedidosCadastro: any[] = pedidosQ.data?.pedidos ?? [];
  const compsQ = useQuery({ queryKey: ["clube-competicoes"], queryFn: () => api.listClubeCompeticoes(), enabled: !!open });
  const competicoes: any[] = compsQ.data?.competicoes ?? [];
  const financeiro = compsQ.data?.financeiro as any;
  const creditos: any[] = compsQ.data?.creditos ?? [];
  const pagamentosPendentes = compsQ.data?.pagamentosPendentes ?? 0;
  useEffect(() => {
    if (!pixCarregado && compsQ.data?.pix) {
      setPixChave(compsQ.data.pix.chave ?? ""); setPixNome(compsQ.data.pix.nome ?? ""); setPixCidade(compsQ.data.pix.cidade ?? "");
      if (compsQ.data.pix.chave) setPixSalvo({ chave: compsQ.data.pix.chave, nome: compsQ.data.pix.nome ?? "", cidade: compsQ.data.pix.cidade ?? "", atualizadoEm: compsQ.data.pix.atualizadoEm ?? null });
      setPixCarregado(true);
    }
  }, [compsQ.data?.pix, pixCarregado]);
  const notif = compsQ.data?.notificacoes as { atletasVinculados: number; comNotificacoes: number; aparelhos: number } | undefined;
  const textoAviso = (aviso: any) => !aviso ? "" : aviso.comNotificacoes > 0
    ? ` Aviso de competição nova enviado para ${aviso.comNotificacoes} atleta(s) com notificações ativadas.`
    : ` Nenhum dos ${aviso.atletasVinculados} atleta(s) vinculado(s) ativou as notificações no aplicativo ainda, então ninguém recebeu o aviso: peça para tocarem em Ativar notificações no aplicativo do atleta e depois toque em Avisar atletas.`;
  const textoAvisoEncerrada = (aviso: any) => !aviso ? "" : aviso.comNotificacoes > 0
    ? ` Notificação de prova encerrada enviada para ${aviso.comNotificacoes} atleta(s) com resultado e notificações ativadas; quem ficou em 1º, 2º ou 3º recebeu a própria posição.`
    : ` Nenhum dos ${aviso.atletasComResultado} atleta(s) com resultado ativou as notificações no aplicativo ainda, então ninguém recebeu o aviso: peça para tocarem em Ativar notificações no aplicativo do atleta e depois toque em Avisar prova encerrada.`;

  const ativas = competicoes.filter((c) => c.status !== "encerrada");
  const executadas = competicoes.filter((c) => c.status === "encerrada");
  const comp = useMemo(() => competicoes.find((c) => c.id === selected) ?? ativas[0], [competicoes, selected]);
  useEffect(() => { if (comp?.categorias?.length && !comp.categorias.includes(walkCat)) setWalkCat(comp.categorias[0]); }, [comp?.id, comp?.categorias?.join(","), walkCat]);
  const inviteUrl = linkQ.data?.path ? `${window.location.origin}${linkQ.data.path}` : "";
  const [qrDataUrl, setQrDataUrl] = useState("");
  useEffect(() => {
    if (!inviteUrl) { setQrDataUrl(""); return; }
    let vivo = true;
    QRCode.toDataURL(inviteUrl, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b2239", light: "#ffffff" } })
      .then((url) => { if (vivo) setQrDataUrl(url); })
      .catch(() => { if (vivo) setQrDataUrl(""); });
    return () => { vivo = false; };
  }, [inviteUrl]);
  function imprimirQr() {
    if (!qrDataUrl) return;
    const w = window.open("", "_blank", "width=800,height=1000");
    if (!w) { setErro("O navegador bloqueou a janela de impressão. Toque em Baixar QR Code e imprima a imagem."); return; }
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>QR Code — Cadastro de atletas</title><style>body{font-family:Arial,sans-serif;text-align:center;color:#0b2239;margin:40px}h1{font-size:34px;margin:0 0 8px}p{font-size:20px;margin:8px 0}img{width:520px;max-width:90vw;height:auto;margin:24px auto;display:block}.link{font-size:13px;word-break:break-all;color:#444}</style></head><body><h1>Cadastro de atletas</h1><p>Aponte a câmera do celular para o QR Code</p><p>e entre no aplicativo do atleta do clube.</p><img src="${qrDataUrl}" alt="QR Code de cadastro dos atletas"><p class="link">${inviteUrl}</p><script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`);
    w.document.close();
  }
  function invalidar() { qc.invalidateQueries({ queryKey: ["clube-competicoes"] }); qc.invalidateQueries({ queryKey: ["clube-atletas"] }); qc.invalidateQueries({ queryKey: ["clube-pedidos-cadastro"] }); }
  function tratar(res: any, okMsg: string) {
    if (!res?.ok) { setErro(res?.message || "Não foi possível concluir."); return; }
    setErro(""); setMsg(okMsg); invalidar();
  }
  const criar = useMutation({
    mutationFn: async () => api.createClubeCompeticao({ nome, data, hora, local, descricao, categorias: cats, publicar, escopo: "clube", valorCentavos: Number(valor) || 0, vagas: Number(vagas) || 0 }),
    onSuccess: (res: any) => { tratar(res, (publicar ? "Competição publicada no aplicativo dos atletas." : "Competição salva como rascunho.") + textoAviso(res?.aviso)); if (res?.ok) { setNome(""); setDescricao(""); onCriada?.(); } },
  });
  const salvarInter = useMutation({
    mutationFn: async ({ id, draft }: any) => {
      const video = await fileBase64(draft.file ?? null);
      return api.clubeCompeticaoInterclubes(id, { grupoInterclube: draft.grupo, regrasVideoUrl: draft.regrasVideoUrl, regrasVideoDataBase64: video?.dataBase64 ?? "", regrasVideoNome: video?.nome ?? "", iatResponsavelNome: draft.iatNome, iatResponsavelPortaria: draft.iatPortaria });
    },
    onSuccess: (r: any) => tratar(r, "Dados entre clubes salvos: vídeo das regras e IAT."),
  });
  const pixAlterado = !!pixSalvo && (pixChave.trim() !== pixSalvo.chave || pixNome.trim() !== pixSalvo.nome || pixCidade.trim() !== pixSalvo.cidade);
  const salvarPix = useMutation({ mutationFn: () => api.salvarPixClube({ chave: pixChave, nome: pixNome, cidade: pixCidade }), onSuccess: (r: any) => { if (r?.ok && r?.pix) { setPixSalvo({ chave: r.pix.chave, nome: r.pix.nome, cidade: r.pix.cidade, atualizadoEm: r.pix.atualizadoEm ?? null }); setPixMsg(r.message || "✓ Pix salvo."); } tratar(r, r?.message || "✓ Pix salvo."); } });
  const decidirPedido = useMutation({ mutationFn: ({ id, acao }: any) => api.decidirPedidoCadastroAtleta(id, acao), onSuccess: (r: any) => tratar(r, r?.message || "Pedido respondido.") });
  const acaoComp = useMutation({ mutationFn: ({ id, acao }: any) => api.clubeCompeticaoAcao(id, acao),
    onSuccess: (r: any, v: any) => {
      const texto = (v.acao === "avisar-atletas" ? "Aviso aos atletas:" : v.acao === "avisar-encerrada" ? "Prova encerrada:" : v.acao === "publicar" ? "Competição publicada." : v.acao === "encerrar" ? "Prova encerrada e ranking publicado; os inscritos com resultado foram avisados." : "Competição atualizada.")
        + (r?.aviso?.duplicado ? " Já avisado há pouco (menos de 10 minutos), não duplicado." : v.acao === "avisar-encerrada" ? textoAvisoEncerrada(r?.aviso) : textoAviso(r?.aviso));
      // Resposta colada no botão (30/12/2026): a mensagem geral fica
      // no topo da tela, longe do botão, e parecia que nada acontecia.
      if (v.acao === "avisar-encerrada" || v.acao === "avisar-atletas")
        setAvisoLocal({ compId: v.id, texto: r?.ok ? texto : (r?.message || "Não foi possível enviar o aviso."), erro: !r?.ok });
      tratar(r, texto);
    },
    onError: (_e: any, v: any) => {
      const texto = "Falha de conexão ao enviar o aviso. Confira a internet e toque de novo.";
      if (v?.acao === "avisar-encerrada" || v?.acao === "avisar-atletas")
        setAvisoLocal({ compId: v.id, texto, erro: true });
      setErro(texto);
    } });
  const inscreverHora = useMutation({
    mutationFn: () => api.clubeCompeticaoInscreverNaHora(comp.id, { athleteId: walkAthlete ? Number(walkAthlete) : null, nome: walkNome, whatsapp: walkWhatsapp, categoria: walkCat, origemArma: walkOrigem, armaModelo: walkArmaModelo, armaCalibre: walkArmaCalibre }),
    onSuccess: (r: any) => { tratar(r, "Inscrito na hora, já com check-in feito."); if (r?.ok) { setWalkNome(""); setWalkWhatsapp(""); setWalkArmaModelo(""); setWalkArmaCalibre(""); } },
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

  async function gerarRankingPdf(compartilhar = false) {
    const rows = comp?.ranking ?? [];
    if (!rows.length) { setErro("Lance pelo menos um resultado antes de gerar o PDF do ranking."); return; }
    setGerandoPdf(true); setErro("");
    try {
      const agora = new Date();
      const bytes = await gerarPdfRankingChaFraldas(rows.map((r: any) => ({ nome: r.nome, categoria: r.categoria, armaModelo: r.armaModelo ?? "", armaCalibre: r.armaCalibre ?? "", armaDescricao: descricaoArma(r), tempo: String(r.tempo ?? ""), pontuacao: Number(r.pontuacao ?? 0), penalidade: Number(r.penalidade ?? 0), pontuacaoFinal: Number(r.pontuacaoFinal ?? 0) })), agora, "Geral", [], {
        titulo: comp.nome,
        subtitulo: comp.status === "encerrada" ? "Ranking final · Prova encerrada" : "Ranking parcial · Prova em andamento",
        abrangencia: comp.data ? new Date(`${comp.data}T12:00:00`).toLocaleDateString("pt-BR") : "Competição do clube",
        categorias: comp.categorias,
        clubeNome: clubeQ.data?.clube || comp.local || "",
        clubeCnpj: clubeQ.data?.cnpj || "",
        clubeLogoUrl: clubeQ.data?.logoUrl || null,
        tiroFacilLogoUrl,
      });
      const nomeArquivo = nomeArquivoRankingCompeticao(comp.nome, agora);
      const arquivo = new File([bytes as BlobPart], nomeArquivo, { type: "application/pdf" });
      if (compartilhar && navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: `Ranking — ${comp.nome}`, text: `🏆 Ranking ${comp.status === "encerrada" ? "final" : "parcial"} — ${comp.nome}` });
        setMsg("PDF do ranking pronto para enviar no grupo de Filiados.");
      } else {
        const url = URL.createObjectURL(arquivo);
        const a = document.createElement("a"); a.href = url; a.download = nomeArquivo; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setMsg(compartilhar ? "PDF baixado. Anexe o arquivo no grupo de Filiados do WhatsApp." : "PDF do ranking gerado.");
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setErro("Não foi possível gerar o PDF do ranking.");
    } finally { setGerandoPdf(false); }
  }
  if (!open) return null;
  const cabecalho = {
    lancamentos: { titulo: "Competições em Andamento", descricao: "Só lançamentos: inscritos, check-in, resultados e ranking.", Icone: Trophy },
    nova: { titulo: "Cadastrar competição nova", descricao: "Crie a prova e publique para os atletas.", Icone: ClipboardList },
    pedidos: { titulo: "Aplicativo do Atleta", descricao: "Link de cadastro dos atletas e pedidos de alteração para aprovar.", Icone: UserCheck },
    financeiro: { titulo: "Financeiro", descricao: "Comprovantes para liberar, Pix do clube, saldo e histórico.", Icone: DollarSign },
  }[modo];
  const IconeCabecalho = cabecalho.Icone;
  return (
    <section className={`${cardCls} mt-6`} aria-label={cabecalho.titulo}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 text-left">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg)]"><IconeCabecalho className="h-6 w-6" /></span>
        <span className="flex-1"><span className="block text-lg font-extrabold">{cabecalho.titulo}</span>
        <span className="text-xs text-[var(--dim)]">{cabecalho.descricao}</span></span>
        <ChevronDown className="h-5 w-5" />
      </button>
      {msg && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{msg}</p>}
      {erro && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{erro}</p>}

      {modo === "pedidos" && <div className="mt-5 rounded-2xl bg-[#0b2239] p-4 text-white">
        <h3 className="font-extrabold">Link de cadastro dos atletas</h3>
        <p className="mt-1 text-sm text-white/80">Envie este link ou deixe o QR Code na recepção. O atleta se cadastra uma vez, cria o acesso dele e entra no aplicativo. Cadastro não é inscrição em competição.</p>
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="shrink-0 rounded-2xl bg-white p-3 text-center">
            {qrDataUrl
              ? <img src={qrDataUrl} alt="QR Code de cadastro dos atletas deste clube" className="h-60 w-60 max-w-[78vw]" />
              : <div className="flex h-60 w-60 max-w-[78vw] items-center justify-center text-sm font-bold text-[#0b2239]">Gerando QR Code…</div>}
            <p className="mt-2 text-xs font-bold text-[#0b2239]">Aponte a câmera do celular</p>
          </div>
          <div className="w-full min-w-0 flex-1">
            <input readOnly value={inviteUrl} aria-label="Link de cadastro dos atletas" className="w-full rounded-xl bg-white px-3 py-3 text-sm text-[#0b2239]" />
            <div className="mt-3 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
              <button className="rounded-xl bg-[var(--brand-orange)] px-3 py-3 text-sm font-bold text-[#0b2239]" onClick={() => navigator.clipboard?.writeText(inviteUrl).then(() => setMsg("Link copiado."))}>Copiar link</button>
              <a className="rounded-xl bg-[#25d366] px-3 py-3 text-center text-sm font-bold text-[#06351b]" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Cadastre-se no aplicativo do atleta do clube: ${inviteUrl}`)}`}>Enviar no WhatsApp</a>
              <a className={`rounded-xl bg-white px-3 py-3 text-center text-sm font-bold text-[#0b2239] ${qrDataUrl ? "" : "pointer-events-none opacity-50"}`} href={qrDataUrl || undefined} download="qr-code-cadastro-atletas.png">Baixar QR Code</a>
              <button className="rounded-xl border border-white/50 px-3 py-3 text-sm font-bold text-white disabled:opacity-50" disabled={!qrDataUrl} onClick={imprimirQr}>Imprimir para a recepção</button>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-white/70">{atletasQ.data?.atletas?.length ?? 0} atleta(s) vinculado(s) a este clube.</p>
      </div>}


      {modo === "lancamentos" && pagamentosPendentes > 0 && <button type="button" onClick={() => onAbrirFinanceiro?.()} className="mt-4 w-full rounded-xl bg-amber-100 p-3 text-center text-sm font-extrabold text-amber-900">⏳ {pagamentosPendentes} comprovante(s) aguardando liberação — toque para abrir o Financeiro.</button>}

      {modo === "pedidos" && <div className="mt-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 dark:bg-amber-950/20">
        <h3 className="font-extrabold">Pedidos de alteração de cadastro dos atletas</h3>
        <p className="mt-1 text-sm text-[var(--dim)]">O atleta editou os dados no aplicativo, mas nada muda até você aprovar. Confira antes e depois, campo a campo. Negar mantém os dados atuais. Documentos privados do atleta não aparecem aqui.</p>
        {pedidosQ.isLoading && <p className="mt-2 text-sm">Carregando pedidos…</p>}
        {!pedidosQ.isLoading && pedidosCadastro.length === 0 && <p className="mt-2 text-sm font-semibold">Nenhum pedido de alteração.</p>}
        <div className="mt-3 space-y-3">
          {pedidosCadastro.map((pedido: any) => {
            const campos = [["Nome", pedido.antes?.nome, pedido.depois?.nome], ["WhatsApp", pedido.antes?.whatsapp, pedido.depois?.whatsapp], ["E-mail", pedido.antes?.email, pedido.depois?.email]].filter(([, a, d]) => a !== d);
            return (
              <article key={pedido.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="flex-1">{pedido.antes?.nome || "Atleta"}</strong>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase ${pedido.status === "pendente" ? "bg-amber-100 text-amber-800" : pedido.status === "aprovado" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                    {pedido.status === "pendente" ? "Aguardando você" : pedido.status === "aprovado" ? "Aprovado" : "Negado"}
                  </span>
                </div>
                <div className="mt-3 overflow-hidden rounded-xl border border-[var(--border)] text-sm">
                  <div className="grid grid-cols-[86px_1fr_1fr] bg-[var(--bg)] px-3 py-2 font-extrabold"><span>Campo</span><span>Antes</span><span>Depois</span></div>
                  {campos.map(([titulo, antes, depois]: any) => (
                    <div key={titulo} className="grid grid-cols-[86px_1fr_1fr] gap-2 border-t border-[var(--border)] px-3 py-2">
                      <strong>{titulo}</strong><span className="break-all line-through opacity-60">{antes || "—"}</span><span className="break-all font-bold">{depois || "—"}</span>
                    </div>
                  ))}
                </div>
                {pedido.status === "pendente" && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" className={btnCls} disabled={decidirPedido.isPending} onClick={() => decidirPedido.mutate({ id: pedido.id, acao: "aprovar" })}>Aprovar e aplicar</button>
                    <button type="button" className={btnSecCls} disabled={decidirPedido.isPending} onClick={() => decidirPedido.mutate({ id: pedido.id, acao: "negar" })}>Negar e manter</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>}

      {modo === "financeiro" && <div className="mt-3 rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 dark:bg-emerald-950/20">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-extrabold">Pix do clube para inscrição</h3>
          {pixSalvo && !pixAlterado && <span className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold uppercase text-white">✓ Pix salvo{pixSalvo.atualizadoEm ? ` · ${new Date(pixSalvo.atualizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}</span>}
          {pixAlterado && <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold uppercase text-amber-950">Alterações ainda não salvas</span>}
          {pixCarregado && !pixSalvo && <span className="rounded-full bg-[var(--bg)] px-2.5 py-1 text-[11px] font-extrabold uppercase text-[var(--dim)]">Pix ainda não cadastrado</span>}
        </div>
        <p className="mt-1 text-sm text-[var(--dim)]">Cadastre uma vez. Ao tocar em Inscrever-se em prova paga, abre a página exclusiva do Pix no aplicativo do atleta: ele paga direto para o clube e só sai dela enviando o comprovante. Comprovante enviado libera a próxima inscrição — ele pode inscrever várias vezes, mesma arma ou outras, pagando cada uma, e cada inscrição aparece separada aqui, com check-in, resultado e taxa próprios. Só confirma quando você aprovar o comprovante de cada inscrição aqui no Financeiro. Sem Pix cadastrado, prova paga não aceita inscrição pelo aplicativo.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Chave Pix do clube<input className={inputCls} value={pixChave} onChange={(e) => setPixChave(e.target.value)} placeholder="CNPJ, e-mail, telefone ou chave aleatória" /></label>
          <label className="block text-sm font-semibold">Nome do recebedor<input className={inputCls} value={pixNome} onChange={(e) => setPixNome(e.target.value)} placeholder="Igual ao que aparece no banco" /></label>
          <label className="block text-sm font-semibold">Cidade do recebedor<input className={inputCls} value={pixCidade} onChange={(e) => setPixCidade(e.target.value)} placeholder="Ex.: São Pedro da Aldeia" /></label>
        </div>
        <button type="button" className={`${btnCls} mt-3`} disabled={salvarPix.isPending} onClick={() => salvarPix.mutate()}>{salvarPix.isPending ? "Salvando…" : "Salvar Pix do clube"}</button>
        {pixMsg && !pixAlterado && <p className="mt-3 rounded-xl bg-emerald-600 p-3 text-sm font-extrabold text-white">{pixMsg}</p>}
        {pixSalvo && !pixAlterado && !pixMsg && <p className="mt-3 text-sm font-semibold text-emerald-800 dark:text-emerald-200">Esta chave já está salva no servidor. Se você sair e voltar, ela continua aqui.</p>}
        {pagamentosPendentes > 0 && <p className="mt-3 rounded-xl bg-amber-100 p-3 text-sm font-extrabold text-amber-900">⏳ {pagamentosPendentes} comprovante(s) aguardando sua confirmação aqui no Financeiro.</p>}
        {creditos.length > 0 && <div className="mt-4">
          <h4 className="font-extrabold">Créditos dos atletas neste clube</h4>
          <p className="mt-1 text-sm text-[var(--dim)]">Falta avisada antes pelo aplicativo e aprovada por você vira crédito; a próxima inscrição usa o saldo parcial ou total. Falta sem aviso perde o valor.</p>
          <div className="mt-2 space-y-1.5">{creditos.slice(0, 20).map((cr: any) => (
            <div key={cr.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface)] px-3 py-2 text-sm">
              <span className="min-w-0 flex-1"><strong className="block truncate">{cr.nome}</strong><span className="block truncate text-xs text-[var(--dim)]">{cr.descricao} · {fmtQuando(cr.createdAt)}</span></span>
              <strong className={cr.valorCentavos >= 0 ? "text-emerald-700" : "text-red-700"}>{cr.valorCentavos >= 0 ? "+" : "−"}{fmtBRL(Math.abs(cr.valorCentavos))}</strong>
            </div>))}</div>
        </div>}
      </div>}

      {modo === "financeiro" && <div className="mt-3 rounded-2xl border-2 border-[#0b2239] bg-[#0b2239] p-4 text-white">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-extrabold">Financeiro das competições</h3>
            <p className="mt-1 text-sm text-white/80">Cada inscrição paga registra automaticamente a parte do clube e a taxa do aplicativo pela tabela fixa. A taxa do aplicativo fica como saldo devido para cobrança mensal posterior.</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <span className="block text-[11px] font-extrabold uppercase tracking-wide text-amber-300">Saldo devido</span>
            <strong className="text-2xl">{fmtBRL(financeiro?.saldoDevidoCentavos)}</strong>
          </div>
        </div>
        <div className="mt-4">
          <h4 className="font-extrabold">Comprovantes aguardando aprovação</h4>
          {(() => { const pendentes = competicoes.flatMap((c: any) => (c.inscricoes ?? []).filter((r: any) => r.pagamentoStatus === "aguardando_confirmacao").map((r: any) => ({ ...r, competicaoNome: c.nome })));
            return pendentes.length === 0 ? <p className="mt-1 text-sm text-white/75">Nenhum comprovante aguardando.</p> : <div className="mt-2 space-y-2">{pendentes.map((r: any) => (
              <div key={r.id} className="rounded-xl bg-white p-3 text-sm text-[#0b2239]">
                <p className="font-extrabold">{r.nome} · {r.competicaoNome}</p>
                <p className="mt-0.5 text-[var(--dim)]">{r.categoriaLabel} · Inscrição {fmtBRL(r.valorCentavos)}{r.valorPixCentavos > 0 ? ` · Pix ${fmtBRL(r.valorPixCentavos)}` : ""}{r.createdAt ? ` · ${fmtQuando(r.createdAt)}` : ""}</p>
                {r.comprovanteUrl && <a className="mt-1 block font-extrabold underline" href={r.comprovanteUrl} target="_blank" rel="noreferrer">Ver comprovante enviado (privado)</a>}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" className={btnCls} disabled={acaoReg.isPending} onClick={() => acaoReg.mutate({ id: r.id, acao: "aprovar-pagamento", body: {} })}>Aprovar e confirmar</button>
                  <button type="button" className={btnSecCls} disabled={acaoReg.isPending} onClick={() => { if (window.confirm(`Negar o pagamento de ${r.nome}? A vaga será liberada.`)) acaoReg.mutate({ id: r.id, acao: "negar-pagamento", body: {} }); }}>Negar e liberar vaga</button>
                </div>
              </div>))}</div>; })()}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/10 p-3"><strong className="block">{financeiro?.inscricoesPagas ?? 0}</strong><span className="text-xs text-white/75">inscrições com taxa</span></div>
          <div className="rounded-xl bg-white/10 p-3"><strong className="block">{fmtBRL(financeiro?.totalParteClubeCentavos)}</strong><span className="text-xs text-white/75">parte do clube</span></div>
          <div className="rounded-xl bg-white/10 p-3"><strong className="block">{fmtBRL(financeiro?.totalParteTiroFacilCentavos)}</strong><span className="text-xs text-white/75">taxa do aplicativo</span></div>
        </div>
        <p className="mt-3 rounded-xl bg-amber-300/15 p-3 text-sm font-semibold text-amber-100">Cada inscrição paga tem seu Pix e seu comprovante; a taxa do aplicativo é por inscrição e só entra no financeiro quando você aprovar o comprovante dela aqui. A taxa do aplicativo fica como saldo devido para cobrança mensal posterior.{pagamentosPendentes > 0 ? ` Há ${pagamentosPendentes} comprovante(s) aguardando você.` : ""}</p>
        <div className="mt-3 space-y-2">
          {(financeiro?.lancamentos ?? []).slice(0, 30).map((l: any) => (
            <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1"><strong className="block truncate">{l.nome}</strong><span className="block truncate text-xs text-white/75">{l.competicaoNome} · {l.categoriaLabel} · {fmtQuando(l.createdAt)}</span></span>
              <span className="text-right"><strong className="block">{fmtBRL(l.valorCentavos)}</strong><span className="block text-xs text-white/75">clube {fmtBRL(l.parteClubeCentavos)} · taxa do aplicativo {fmtBRL(l.parteTiroFacilCentavos)}</span></span>
              <span className={`rounded-full px-2 py-1 text-[11px] font-extrabold uppercase ${l.status === "estornado" ? "bg-red-200 text-red-800" : l.status === "pago" ? "bg-emerald-200 text-emerald-800" : "bg-amber-200 text-amber-900"}`}>{l.status === "estornado" ? "Estornado" : l.status === "pago" ? "Pago" : "A cobrar"}</span>
            </div>
          ))}
          {(financeiro?.lancamentos ?? []).length === 0 && <p className="text-sm text-white/75">Nenhum lançamento ainda. Inscrições gratuitas não geram lançamento.</p>}
        </div>
      </div>}

      {modo === "nova" && <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); criar.mutate(); }}>
        <h3 className="font-extrabold">Cadastrar competição nova</h3>
        <label className="block text-sm font-semibold">Modelo de prova (opcional)<select className={inputCls} value={modeloId} onChange={(e) => { const m = MODALIDADES_PROVA.find((x) => x.id === e.target.value); setModeloId(e.target.value); if (m) { setNome(m.nome); setDescricao([m.resumo, ...m.passos.map((passo, i) => `${i + 1}. ${passo}`), `Pontuação: ${m.pontuacao}`, `Alvo: ${m.alvoNome}.`].join("\n")); if (m.categorias?.length) setCats(m.categorias); } }}><option value="">Sem modelo — preencher manualmente</option>{MODALIDADES_PROVA.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select><span className="text-xs font-normal text-[var(--dim)]">Escolhendo um modelo de Modelos de Provas, o nome, a descrição com as regras e as categorias já vêm preenchidos.</span></label>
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
          <label className="text-sm font-semibold">Inscrição
            <select className={inputCls} value={valor} onChange={(e) => setValor(e.target.value)}>
              {TABELA_INSCRICAO.map(([v]) => <option key={v} value={v}>{v === 0 ? "Grátis" : fmtBRL(v)}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Vagas<input inputMode="numeric" className={inputCls} value={vagas} onChange={(e) => setVagas(e.target.value)} placeholder="Sem limite" /></label>
        </div>
        {(() => { const d = divisaoValor(Number(valor) || 0); return d ? <p className="rounded-xl bg-amber-50 p-3 text-center text-sm font-bold text-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><span className="block">Você recebe {fmtBRL(d.parteClubeCentavos)}</span><span className="block">Taxa do aplicativo {fmtBRL(d.parteTiroFacilCentavos)} por inscrição</span></p> : null; })()}
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} /> Publicar agora no aplicativo dos atletas</label>
        <button className={btnCls} disabled={criar.isPending}>{criar.isPending ? "Salvando…" : "Salvar competição"}</button>
      </form>}

      {modo === "lancamentos" && <div className="mt-6">
        <h3 className="font-extrabold">Competições cadastradas</h3>
        {compsQ.isLoading && <p className="mt-2 text-sm text-[var(--dim)]">Carregando…</p>}
        {!compsQ.isLoading && competicoes.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma competição nova cadastrada.</p>}
        {!compsQ.isLoading && competicoes.length > 0 && ativas.length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma competição ativa. As já realizadas ficam em Competições executadas.</p>}
        <div className="mt-3 space-y-2">{ativas.map((c) => (
          <button key={c.id} onClick={() => setSelected(c.id)} className={`w-full rounded-2xl border p-4 text-left ${comp?.id === c.id ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}>
            <span className="font-bold">{c.nome}</span><span className="block text-xs text-[var(--dim)]">{c.data || "Sem data"} {c.hora} · {c.status} · {c.categorias.map(labelCat).join(", ")} · {c.inscricoes?.length ?? 0} inscrito(s) · {c.valorCentavos ? `inscrição ${fmtBRL(c.valorCentavos)}` : "grátis"}{c.escopo === "interclubes" ? ` · entre clubes: ${c.grupoInterclube}` : ""}</span>
          </button>))}</div>
        {executadas.length > 0 && <div className="mt-4">
          <button type="button" aria-expanded={mostrarExecutadas} onClick={() => setMostrarExecutadas((v) => !v)} className={btnSecCls}>
            <span className="flex-1 text-left">Competições executadas ({executadas.length})</span>
            <ChevronDown className={`h-5 w-5 transition-transform ${mostrarExecutadas ? "rotate-180" : ""}`} />
          </button>
          {mostrarExecutadas && <div className="mt-2 space-y-2">{executadas.map((c) => (
            <button key={c.id} onClick={() => setSelected(c.id)} className={`w-full rounded-2xl border p-3 text-left ${comp?.id === c.id ? "border-[var(--brand-orange)]" : "border-[var(--border)]"}`}>
              <span className="text-sm font-bold">{c.nome}</span>
              <span className="block text-xs text-[var(--dim)]">{c.data || "Sem data"} {c.hora} · encerrada · {c.categorias.map(labelCat).join(", ")} · {c.inscricoes?.length ?? 0} inscrito(s) — toque para ver ranking, resultados e PDF</span>
            </button>))}</div>}
        </div>}
      </div>}

      {modo === "lancamentos" && comp && <div className="mt-6 rounded-2xl border border-[var(--border)] p-4">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-extrabold">{comp.nome}</h3><SeloProva status={comp.status} /></div>
        <p className="mt-2 text-sm font-semibold text-[var(--dim)]">{comp.valorCentavos ? <>Inscrição {fmtBRL(comp.valorCentavos)} por atleta · clube {fmtBRL(comp.parteClubeCentavos)} · taxa do aplicativo {fmtBRL(comp.parteTiroFacilCentavos)}</> : "Inscrição gratuita"}</p>
        {comp.escopo === "interclubes" && (() => { const d = editInter[comp.id] ?? { grupo: comp.grupoInterclube ?? "", regrasVideoUrl: comp.temRegrasVideoUpload ? "" : (comp.regrasVideoUrl ?? ""), iatNome: comp.iatResponsavelNome ?? "", iatPortaria: comp.iatResponsavelPortaria ?? "", file: null };
          const setD = (patch: any) => setEditInter({ ...editInter, [comp.id]: { ...d, ...patch } });
          return <div className="mt-3 space-y-3 rounded-2xl border border-[var(--brand-orange)] p-3">
            <p className="text-sm font-extrabold">Entre clubes — vídeo das regras e IAT</p>
            {comp.regrasVideoUrl && <a className="block text-sm font-bold underline" href={comp.regrasVideoUrl} target="_blank" rel="noreferrer">Assistir ao vídeo das regras</a>}
            {comp.iatResponsavelNome && <p className="text-sm">IAT: <strong>{comp.iatResponsavelNome}</strong>{comp.iatResponsavelPortaria ? ` · Portaria: ${comp.iatResponsavelPortaria}` : ""}</p>}
            <label className="block text-sm font-semibold">Código do grupo<input className={inputCls} value={d.grupo} onChange={(e) => setD({ grupo: e.target.value })} /></label>
            <label className="block text-sm font-semibold">Link do vídeo das regras<input className={inputCls} value={d.regrasVideoUrl} onChange={(e) => setD({ regrasVideoUrl: e.target.value })} placeholder="https://..." /></label>
            <label className="block text-sm font-semibold">Ou troque o vídeo enviado<input type="file" accept="video/mp4,video/quicktime,video/webm" className={inputCls} onChange={(e) => setD({ file: e.target.files?.[0] ?? null })} /></label>
            <label className="block text-sm font-semibold">IAT<input className={inputCls} required value={d.iatNome} onChange={(e) => setD({ iatNome: e.target.value })} /></label>
            <label className="block text-sm font-semibold">Portaria<input className={inputCls} required value={d.iatPortaria} onChange={(e) => setD({ iatPortaria: e.target.value })} /></label>
            <button className={btnCls} disabled={salvarInter.isPending} onClick={() => salvarInter.mutate({ id: comp.id, draft: d })}>Salvar vídeo e IAT</button>
          </div>; })()}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {comp.status !== "publicada" && comp.status !== "encerrada" && <button className={btnCls} onClick={() => acaoComp.mutate({ id: comp.id, acao: "publicar" })}>Publicar</button>}
          {comp.status !== "encerrada" && <button className={btnSecCls} onClick={() => acaoComp.mutate({ id: comp.id, acao: "encerrar" })}>Encerrar</button>}
        </div>
        {comp.status === "publicada" && <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3">
          <p className="text-sm font-semibold">🔔 Notificações: {notif ? `${notif.comNotificacoes} de ${notif.atletasVinculados} atleta(s) vinculado(s) ativaram no aplicativo` : "conferindo…"}</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Só recebe quem tocou em Ativar notificações no aplicativo do atleta (no iPhone, aberto pelo ícone instalado). Publicar avisa na hora; use o botão para avisar de novo quem ativou depois.</p>
          <button className={`${btnCls} mt-2`} disabled={acaoComp.isPending} onClick={() => { setAvisoLocal(null); acaoComp.mutate({ id: comp.id, acao: "avisar-atletas" }); }}>{acaoComp.isPending ? "Enviando…" : "Avisar atletas"}</button>
          {avisoLocal?.compId === comp.id && <p className={`mt-2 rounded-xl p-3 text-sm font-semibold ${avisoLocal.erro ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{avisoLocal.texto}</p>}
        </div>}
        {comp.status === "encerrada" && <div className="mt-3 rounded-2xl bg-[var(--bg)] p-3">
          <p className="text-sm font-semibold">🏆 Prova encerrada — ranking publicado</p>
          <p className="mt-1 text-xs text-[var(--dim)]">Encerrar já avisa os inscritos com resultado. Use o botão para enviar de novo a notificação de prova encerrada, por exemplo para quem ativou as notificações depois; 1º, 2º e 3º de cada categoria recebem a própria posição. No máximo um aviso a cada 10 minutos.</p>
          <button className={`${btnCls} mt-2`} disabled={acaoComp.isPending} onClick={() => { setAvisoLocal(null); acaoComp.mutate({ id: comp.id, acao: "avisar-encerrada" }); }}>{acaoComp.isPending ? "Enviando…" : "Avisar prova encerrada"}</button>
          {avisoLocal?.compId === comp.id && <p className={`mt-2 rounded-xl p-3 text-sm font-semibold ${avisoLocal.erro ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{avisoLocal.texto}</p>}
        </div>}
        <h4 className="mt-5 font-bold">Inscrever na hora</h4>
        <label className="mt-2 block text-sm font-semibold">Atleta já cadastrado
          <select className={inputCls} value={walkAthlete} onChange={(e) => setWalkAthlete(e.target.value)}>
            <option value="">Não cadastrado / digitar nome</option>
            {(atletasQ.data?.atletas ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.nome} — {a.whatsapp}</option>)}
          </select></label>
        {!walkAthlete && <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Nome<input className={inputCls} value={walkNome} onChange={(e) => setWalkNome(e.target.value)} /></label>
          <label className="block text-sm font-semibold">WhatsApp<input className={inputCls} inputMode="tel" value={walkWhatsapp} onChange={(e) => setWalkWhatsapp(e.target.value)} placeholder="(22) 99999-9999" /></label>
        </div>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-sm font-semibold">Categoria<select className={inputCls} value={walkCat} onChange={(e) => setWalkCat(e.target.value)}>{comp.categorias.map((c: string) => <option key={c} value={c}>{labelCat(c)}</option>)}</select></label>
          <label className="text-sm font-semibold">Arma<select className={inputCls} value={walkOrigem} onChange={(e) => setWalkOrigem(e.target.value)}><option value="clube">Cedida pelo clube</option><option value="propria">Própria</option></select></label>
        </div>
        <div className="mt-2 grid grid-cols-[1fr_110px] gap-2">
          <label className="block text-sm font-semibold">Modelo da arma *<input required className={inputCls} value={walkArmaModelo} onChange={(e) => setWalkArmaModelo(e.target.value)} placeholder={walkOrigem === "clube" ? "Ex.: Taurus PT92" : "Ex.: Rossi Puma"} /></label>
          <label className="block text-sm font-semibold">Calibre *<input required className={inputCls} value={walkArmaCalibre} onChange={(e) => setWalkArmaCalibre(e.target.value)} placeholder="9mm" /></label>
        </div>
        <p className="mt-1 text-xs text-[var(--dim)]">Modelo e calibre são obrigatórios{walkOrigem === "clube" ? " na arma cedida pelo clube" : ""} e aparecem no ranking e no PDF. O calibre não muda a categoria.</p>
        <button className={`${btnCls} mt-3`} disabled={inscreverHora.isPending} onClick={() => {
          if (walkArmaModelo.trim().length < 2) return setErro(walkOrigem === "clube" ? "Informe o modelo da arma cedida pelo clube." : "Informe o modelo da arma própria.");
          if (!walkArmaCalibre.trim()) return setErro(walkOrigem === "clube" ? "Informe o calibre da arma cedida pelo clube." : "Informe o calibre da arma própria.");
          setErro(""); inscreverHora.mutate();
        }}>Inscrever e fazer check-in</button>

        <h4 className="mt-6 font-bold">Inscritos, check-in e resultados</h4>
        <div className="mt-2 space-y-3">{(comp.inscricoes ?? []).map((r: any) => {
          const draft = resultados[r.id] ?? { tempo: r.tempo || "", pontuacao: r.pontuacao ?? "", penalidade: r.penalidade ?? 0 };
          const armaDraft = armaDrafts[r.id] ?? { armaModelo: r.armaModelo ?? "", armaCalibre: r.armaCalibre ?? "" };
          const faltaArmaCedida = r.origemArma === "clube" && (!armaDraft.armaModelo.trim() || !armaDraft.armaCalibre.trim());
          const pagamentoPendente = r.valorCentavos > 0 && r.pagamentoStatus !== "confirmado";
          if (r.pagamentoStatus === "aguardando_confirmacao") return <div key={r.id} className="rounded-2xl bg-[var(--bg)] p-3 opacity-80">
            <p className="font-bold">{r.nome}</p>
            <p className="mt-2 rounded-xl bg-amber-100 p-3 text-center text-sm font-extrabold text-amber-900">⏳ Aguardando liberação da Secretaria</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" disabled className={`${btnSecCls} opacity-40`}>Fazer check-in</button>
              <button type="button" disabled className={`${btnCls} opacity-40`}>Lançar resultado</button>
            </div>
          </div>;
          return <div key={r.id} className="rounded-2xl bg-[var(--bg)] p-3">
            <p className="font-bold">{r.nome}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">{r.categoriaLabel} · {r.origemArma === "propria" ? "arma própria" : "arma cedida pelo clube"}{descricaoArma(r) && descricaoArma(r) !== "Arma cedida pelo clube" ? ` · ${descricaoArma(r)}` : ""}</p>
            {r.origemArma === "clube" && <div className="mt-2">
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <label className="block text-xs font-bold">Modelo da arma cedida *<input aria-label="Modelo da arma cedida" className={inputCls} value={armaDraft.armaModelo} onChange={(e) => setArmaDrafts({ ...armaDrafts, [r.id]: { ...armaDraft, armaModelo: e.target.value } })} placeholder="Ex.: Taurus PT92" /></label>
                <label className="block text-xs font-bold">Calibre *<input aria-label="Calibre da arma cedida" className={inputCls} value={armaDraft.armaCalibre} onChange={(e) => setArmaDrafts({ ...armaDrafts, [r.id]: { ...armaDraft, armaCalibre: e.target.value } })} placeholder="9mm" /></label>
              </div>
              {faltaArmaCedida && <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">Complete modelo e calibre para fazer o check-in e não perder a informação no ranking.</p>}
            </div>}
            <p className="mt-1 text-xs font-semibold text-[var(--dim)]">{labelStatus(r.status)} · código de check-in {r.id}{r.createdAt ? ` · inscrito em ${fmtQuando(r.createdAt)}` : ""}{r.checkinAt ? ` · check-in em ${fmtQuando(r.checkinAt)}` : ""}</p>
            {r.whatsapp && <p className="mt-1 text-xs text-[var(--dim)]">WhatsApp: <a className="font-bold underline" target="_blank" rel="noreferrer" href={`https://wa.me/55${String(r.whatsapp).replace(/\D/g, "").replace(/^55/, "")}`}>{r.whatsapp}</a>{r.athleteId ? " · pelo aplicativo do atleta" : " · inscrito na hora"}</p>}
            {r.pontuacaoFinal !== null && <p className="mt-2 rounded-xl bg-[var(--surface)] p-2 text-sm font-bold">Resultado: {r.pontuacao} pts − penalidade {r.penalidade} = {r.pontuacaoFinal} pts finais · tempo {r.tempo}</p>}
            {r.valorCentavos > 0 && <div className="mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
              <p className="font-extrabold">Pagamento: {({ aguardando_pagamento: "⏳ aguardando Pix e comprovante (vaga reservada)", aguardando_confirmacao: "⏳ comprovante aguardando sua confirmação", confirmado: "✅ confirmado", negado: "❌ negado — vaga liberada", expirado: "⌛ reserva expirada — vaga liberada", credito: "💳 virou crédito do atleta", falta: "Falta registrada sem crédito" } as Record<string, string>)[r.pagamentoStatus] ?? r.pagamentoStatus}</p>
              <p className="mt-1 text-[var(--dim)]">Inscrição {fmtBRL(r.valorCentavos)}{r.creditoUsadoCentavos > 0 ? ` · crédito usado ${fmtBRL(r.creditoUsadoCentavos)}` : ""}{r.valorPixCentavos > 0 ? ` · Pix ${fmtBRL(r.valorPixCentavos)}` : ""}{r.pagamentoPrazoAt && r.pagamentoStatus === "aguardando_pagamento" ? ` · reservada até ${fmtQuando(r.pagamentoPrazoAt)}` : ""}</p>
              {r.avisoFaltaAt && <p className="mt-1 font-bold text-amber-700 dark:text-amber-300">⚠️ Atleta avisou a falta pelo aplicativo em {fmtQuando(r.avisoFaltaAt)}.</p>}
              {r.comprovanteUrl && <a className="mt-2 block font-extrabold underline" href={r.comprovanteUrl} target="_blank" rel="noreferrer">Ver comprovante enviado (privado)</a>}
              {r.pagamentoStatus === "aguardando_confirmacao" && <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" className={btnCls} disabled={acaoReg.isPending} onClick={() => acaoReg.mutate({ id: r.id, acao: "aprovar-pagamento", body: {} })}>Aprovar e confirmar</button>
                <button type="button" className={btnSecCls} disabled={acaoReg.isPending} onClick={() => { if (window.confirm(`Negar o pagamento de ${r.nome}? A vaga será liberada.`)) acaoReg.mutate({ id: r.id, acao: "negar-pagamento", body: {} }); }}>Negar e liberar vaga</button>
              </div>}
              {r.pagamentoStatus === "confirmado" && r.athleteId && !r.checkinAt && r.pontuacaoFinal === null && <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" className={btnSecCls} disabled={acaoReg.isPending || !r.avisoFaltaAt} title={r.avisoFaltaAt ? "" : "Só com falta avisada pelo aplicativo"} onClick={() => { if (window.confirm(`Liberar crédito de ${fmtBRL(r.valorCentavos)} para ${r.nome}?`)) acaoReg.mutate({ id: r.id, acao: "conceder-credito", body: {} }); }}>Conceder crédito</button>
                <button type="button" className={btnSecCls} disabled={acaoReg.isPending} onClick={() => { if (window.confirm(`Registrar falta de ${r.nome} sem crédito? O valor pago fica com o clube.`)) acaoReg.mutate({ id: r.id, acao: "registrar-falta", body: {} }); }}>Registrar falta</button>
              </div>}
            </div>}
            {pagamentoPendente ? <div className="mt-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-3 text-center">
              <p className="text-sm font-extrabold">🔒 Check-in e resultado travados</p>
              <p className="mt-1 text-xs text-[var(--dim)]">Tempo, pontos e penalidade só liberam depois que você conferir o comprovante e aprovar o pagamento.</p>
              <button className={`${btnSecCls} mt-3`} disabled={r.status === "cancelado" || acaoReg.isPending} onClick={() => { if (window.confirm(`Cancelar a inscrição de ${r.nome}?`)) acaoReg.mutate({ id: r.id, acao: "cancelar", body: {} }); }}>Cancelar inscrição</button>
            </div> : <>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <label className="min-w-0 text-xs font-bold">Tempo<input aria-label="Tempo" className={`${inputCls} min-w-0 px-2 text-center`} placeholder="0:00" value={draft.tempo} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, tempo: e.target.value } })} /></label>
              <label className="min-w-0 text-xs font-bold">Pontos<input aria-label="Pontuação" inputMode="decimal" className={`${inputCls} min-w-0 px-2 text-center`} placeholder="0" value={draft.pontuacao} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, pontuacao: e.target.value } })} /></label>
              <label className="min-w-0 text-xs font-bold">Penalidade<input aria-label="Penalidade" inputMode="decimal" className={`${inputCls} min-w-0 px-2 text-center`} placeholder="0" value={draft.penalidade} onChange={(e) => setResultados({ ...resultados, [r.id]: { ...draft, penalidade: e.target.value } })} /></label>
            </div>
            {comp.escopo === "interclubes" && <div className="mt-2">
              <label className="block text-sm font-semibold">Foto do alvo (obrigatória para finalizar)<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className={inputCls} onChange={(e) => setFotosAlvo({ ...fotosAlvo, [r.id]: e.target.files?.[0] ?? null })} /></label>
              {r.fotoAlvoUrl && <a className="mt-1 block text-sm font-bold underline" href={r.fotoAlvoUrl} target="_blank" rel="noreferrer">Ver foto do alvo já enviada</a>}
              <p className="mt-1 text-xs text-[var(--dim)]">{r.finalizado ? "Resultado finalizado e contado no ranking entre clubes." : "Sem foto do alvo, o resultado não finaliza nem entra no ranking conjunto."}</p>
            </div>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button className={`${btnSecCls} px-1 text-[13px] leading-tight`} disabled={r.status === "cancelado" || acaoReg.isPending} onClick={() => {
                if (faltaArmaCedida) return setErro("Informe modelo e calibre da arma cedida pelo clube para fazer o check-in.");
                setErro(""); acaoReg.mutate({ id: r.id, acao: "checkin", body: r.origemArma === "clube" ? armaDraft : {} });
              }}>{r.checkinAt ? "Check-in feito · salvar arma" : "Fazer check-in"}</button>
              <button className={`${btnSecCls} px-1 text-[13px] leading-tight`} disabled={r.status === "cancelado" || acaoReg.isPending} onClick={() => { if (window.confirm(`Cancelar a inscrição de ${r.nome}?`)) acaoReg.mutate({ id: r.id, acao: "cancelar", body: {} }); }}>Cancelar inscrição</button>
              <button className={`${btnCls} col-span-2 whitespace-nowrap`} disabled={r.status === "cancelado" || acaoReg.isPending} onClick={() => {
                if (faltaArmaCedida) return setErro("Informe modelo e calibre da arma cedida pelo clube antes de lançar o resultado.");
                setErro(""); acaoReg.mutate({ id: r.id, acao: "resultado", body: { ...draft, ...(r.origemArma === "clube" ? armaDraft : {}) } });
              }}>{comp.escopo === "interclubes" ? "Finalizar resultado" : r.pontuacaoFinal !== null ? "Atualizar resultado" : "Lançar resultado"}</button>
            </div>
            </>}
          </div>;
        })}</div>
        <div className="mt-6 flex flex-wrap items-center gap-2"><h4 className="font-bold">Ranking</h4><SeloProva status={comp.status} /></div>
        {CATS.map(([cat, label]) => { const rows = (comp.ranking ?? []).filter((r: any) => r.categoria === cat); return rows.length ? (
          <div key={cat} className="mt-3"><p className="font-bold">{label}</p>{rows.map((r: any, i: number) => (
            <div key={r.id} className="mt-1.5 flex items-start gap-2 text-sm">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0b2239] text-[11px] font-extrabold text-amber-300">{i + 1}º</span>
              <span className="min-w-0 flex-1"><span className="font-semibold">{r.nome}</span>{descricaoArma(r) && <span className="block text-xs leading-tight text-[var(--dim)]">{descricaoArma(r)}</span>}</span>
              <span className="shrink-0 text-right font-semibold">{r.pontuacaoFinal} pts<span className="block text-xs font-normal text-[var(--dim)]">{r.tempo}</span></span>
            </div>))}</div>) : null; })}
        {(comp.ranking ?? []).length === 0 && <p className="mt-2 text-sm text-[var(--dim)]">{comp.escopo === "interclubes" ? "Nenhum resultado finalizado com foto do alvo ainda." : "Nenhum resultado lançado ainda."}</p>}
        {(comp.ranking ?? []).length > 0 && <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button className={btnCls} disabled={gerandoPdf} onClick={() => gerarRankingPdf(false)}>{gerandoPdf ? "Gerando PDF…" : "Gerar PDF do ranking"}</button>
          <button className="flex w-full items-center justify-center rounded-xl bg-[#25d366] px-4 py-3 text-sm font-bold text-[#06351b] disabled:opacity-60" disabled={gerandoPdf} onClick={() => gerarRankingPdf(true)}>Compartilhar PDF no WhatsApp</button>
          <p className="text-xs text-[var(--dim)] sm:col-span-2">PDF por categoria, com modelo e calibre da arma de cada atleta, nome completo e CNPJ do clube e as logos do clube e da Tiro Fácil. Sem CR e sem WhatsApp dos atletas.</p>
        </div>}
      </div>}
    </section>
  );
}
