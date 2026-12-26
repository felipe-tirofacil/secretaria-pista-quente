// Prova Interna Chá de Fraldas (guia Clube de Tiro, pedido do Felipe,
// 26/12/2026): o IAT lança nome, tempo e pontuação e o ranking monta
// sozinho — maior pontuação primeiro; no empate, menor tempo primeiro.
// Lançamentos ficam na conta do assinante, não só neste aparelho.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, FileDown, Pencil, Trash2, Trophy } from "lucide-react";
import { api } from "./api";
import { baixarArquivo } from "./icpSign";
import { gerarPdfRankingChaFraldas, nomeArquivoRankingChaFraldas } from "./rankingChaFraldasPdf";

const cardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";
const inputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const btnPrimaryCls =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSecondaryCls =
  "flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[var(--text)] disabled:opacity-60";
const btnWhatsCls =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b] disabled:opacity-60";
const btnSmCls =
  "flex items-center justify-center gap-1.5 rounded-lg bg-[#0b2239] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSmSecCls =
  "flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-[var(--text)] disabled:opacity-60";

type Lancamento = {
  id: number;
  nome: string;
  tempoMs: number;
  tempo: string;
  pontuacao: number;
};

function fmtPontos(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function textoRanking(linhas: Lancamento[]): string {
  const corpo = linhas
    .map((l, i) => `${i + 1}º ${l.nome} — ${fmtPontos(l.pontuacao)} pts — ${l.tempo}`)
    .join("\n");
  return `🏆 Prova Interna Chá de Fraldas\nRanking\n\n${corpo}\n\n— Mensagem emitida por tirofacil.com.br`;
}

export function ChaFraldasView({
  open,
  onToggle,
}: {
  open?: boolean;
  onToggle?: () => void;
}) {
  const queryClient = useQueryClient();
  const [internalOpen, setInternalOpen] = useState(false);
  const sectionOpen = open ?? internalOpen;
  const [nome, setNome] = useState("");
  const [tempo, setTempo] = useState("");
  const [pontuacao, setPontuacao] = useState("");
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);

  const lista = useQuery({
    queryKey: ["prova-cha-fraldas"],
    queryFn: () => api.listChaFraldas({}),
    enabled: sectionOpen,
  });
  const linhas: Lancamento[] = useMemo(() => {
    const arr = (lista.data?.lancamentos ?? []) as Lancamento[];
    return [...arr].sort(
      (a, b) => b.pontuacao - a.pontuacao || a.tempoMs - b.tempoMs || a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }, [lista.data]);

  function invalidar() {
    queryClient.invalidateQueries({ queryKey: ["prova-cha-fraldas"] });
  }
  function limparFormulario() {
    setNome("");
    setTempo("");
    setPontuacao("");
    setEditandoId(null);
  }
  const salvar = useMutation({
    mutationFn: async () =>
      editandoId
        ? api.updateChaFraldas({ id: editandoId, nome, tempo, pontuacao })
        : api.createChaFraldas({ nome, tempo, pontuacao }),
    onSuccess: (res: any) => {
      if (!res?.ok) {
        setErro(res?.message || "Não foi possível salvar. Confira nome, tempo e pontuação.");
        return;
      }
      setErro("");
      setAviso(editandoId ? "Lançamento atualizado e ranking remontado." : "Inscrito adicionado ao ranking.");
      limparFormulario();
      invalidar();
    },
    onError: () => setErro("Não foi possível salvar. Confira a internet e tente de novo."),
  });
  const excluir = useMutation({
    mutationFn: (id: number) => api.deleteChaFraldas({ id }),
    onSuccess: () => {
      setAviso("Lançamento excluído.");
      invalidar();
    },
  });
  const limpar = useMutation({
    mutationFn: () => api.clearChaFraldas({}),
    onSuccess: () => {
      limparFormulario();
      setAviso("Prova limpa. Ranking zerado para começar de novo.");
      invalidar();
    },
  });

  function enviar() {
    if (nome.trim().length < 2) return setErro("Informe o nome do inscrito.");
    if (!tempo.trim()) return setErro("Informe o tempo, por exemplo 1:23,45 ou 83,45.");
    if (!pontuacao.trim()) return setErro("Informe a pontuação, por exemplo 95 ou 95,5.");
    setErro("");
    setAviso("");
    salvar.mutate();
  }
  function editar(l: Lancamento) {
    setEditandoId(l.id);
    setNome(l.nome);
    setTempo(l.tempo);
    setPontuacao(String(l.pontuacao).replace(".", ","));
    setErro("");
    setAviso("Editando lançamento — confira e toque em Salvar edição.");
  }
  async function gerarPdf() {
    if (linhas.length === 0) {
      setErro("Lance pelo menos um inscrito antes de gerar o PDF do ranking.");
      setAviso("");
      return;
    }
    setGerandoPdf(true);
    setErro("");
    try {
      const agora = new Date();
      const bytes = await gerarPdfRankingChaFraldas(linhas, agora);
      baixarArquivo(bytes, nomeArquivoRankingChaFraldas(agora), "application/pdf");
      setAviso("PDF do ranking gerado com abrangência estadual.");
    } catch {
      setErro("Não foi possível gerar o PDF neste aparelho. Tente de novo.");
    } finally {
      setGerandoPdf(false);
    }
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoRanking(linhas));
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não foi possível copiar neste aparelho. Use o botão do WhatsApp.");
    }
  }

  return (
    <section className={`${cardCls} mt-5`} aria-label="Prova Interna Chá de Fraldas">
      <button
        type="button"
        aria-expanded={sectionOpen}
        aria-label="Prova Interna Chá de Fraldas"
        onClick={() => (onToggle ? onToggle() : setInternalOpen((o) => !o))}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Trophy aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Prova Interna Chá de Fraldas
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            Nome, tempo e pontuação — o ranking monta sozinho
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`} />
      </button>

      {sectionOpen && (
        <div className="mt-4">
          <p className="text-center text-sm leading-relaxed text-[var(--dim)]">
            Lance cada inscrito depois da prova. Maior pontuação fica na
            frente; empatou na pontuação, ganha quem fez em menor tempo.
            Os lançamentos ficam guardados na sua conta.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <div>
              <label htmlFor="cha-nome" className="block text-center text-sm font-bold">Nome do inscrito</label>
              <input id="cha-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do inscrito" autoComplete="off" className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cha-tempo" className="block text-center text-sm font-bold">Tempo</label>
                <input id="cha-tempo" value={tempo} onChange={(e) => setTempo(e.target.value)} placeholder="1:23,45" inputMode="decimal" autoComplete="off" className={inputCls} />
              </div>
              <div>
                <label htmlFor="cha-pontuacao" className="block text-center text-sm font-bold">Pontuação</label>
                <input id="cha-pontuacao" value={pontuacao} onChange={(e) => setPontuacao(e.target.value)} placeholder="95,5" inputMode="decimal" autoComplete="off" className={inputCls} />
              </div>
            </div>
            <p className="-mt-1 text-center text-xs text-[var(--dim)]">
              Tempo também aceita só os segundos, por exemplo 83,45.
            </p>
            <button type="button" onClick={enviar} disabled={salvar.isPending} className={btnPrimaryCls}>
              {salvar.isPending ? "Salvando…" : editandoId ? "Salvar edição" : "Adicionar ao ranking"}
            </button>
            {editandoId && (
              <button type="button" onClick={() => { limparFormulario(); setAviso(""); }} className={btnSecondaryCls}>
                Cancelar edição
              </button>
            )}
            {erro && <p role="alert" className="text-center text-sm font-medium text-red-600 dark:text-red-400">{erro}</p>}
            {aviso && <p className="text-center text-sm font-medium text-green-700 dark:text-green-400">{aviso}</p>}
          </div>

          <h3 className="mt-6 text-center font-[family-name:var(--font-display)] text-base font-extrabold">
            Ranking {linhas.length > 0 ? `(${linhas.length})` : ""}
          </h3>
          <button
            type="button"
            onClick={gerarPdf}
            disabled={gerandoPdf || lista.isLoading}
            className={`${btnPrimaryCls} mt-3`}
          >
            <FileDown aria-hidden="true" className="h-4 w-4" />
            {gerandoPdf ? "Gerando PDF…" : "Gerar PDF do ranking"}
          </button>
          <p className="mt-1.5 text-center text-xs text-[var(--dim)]">
            PDF com o nome da prova e abrangência estadual.
          </p>
          {lista.isLoading ? (
            <p className="mt-2 text-center text-sm text-[var(--dim)]">Carregando ranking…</p>
          ) : linhas.length === 0 ? (
            <p className="mt-2 text-center text-sm text-[var(--dim)]">
              Nenhum inscrito lançado ainda. O primeiro nome entra no formulário acima.
            </p>
          ) : (
            <ol className="mt-3 flex flex-col gap-2">
              {linhas.map((l, i) => (
                <li
                  key={l.id}
                  className={`rounded-2xl border px-3.5 py-3 shadow-sm ${
                    i < 3
                      ? "border-[var(--brand-orange)]/60 bg-[var(--brand-orange)]/10"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-extrabold ${i === 0 ? "bg-[var(--brand-orange)] text-[#0b2239]" : "bg-[#0b2239] text-white dark:bg-[var(--bg)] dark:text-[var(--text)]"}`}>
                      {i + 1}º
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{l.nome}</span>
                      <span className="block text-xs text-[var(--dim)]">Tempo {l.tempo}</span>
                    </span>
                    <span className="shrink-0 text-sm font-extrabold">{fmtPontos(l.pontuacao)} pts</span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button type="button" onClick={() => editar(l)} className={`${btnSmSecCls} flex-1`}>
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      disabled={excluir.isPending}
                      onClick={() => {
                        if (window.confirm(`Excluir ${l.nome} do ranking?`)) excluir.mutate(l.id);
                      }}
                      className={`${btnSmSecCls} flex-1`}
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" /> Excluir
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          {linhas.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(textoRanking(linhas))}`}
                target="_blank"
                rel="noreferrer"
                className={btnWhatsCls}
              >
                Enviar ranking no WhatsApp
              </a>
              <button type="button" onClick={copiar} className={btnSecondaryCls}>
                {copiado ? "Ranking copiado" : "Copiar ranking"}
              </button>
              <button
                type="button"
                disabled={limpar.isPending}
                onClick={() => {
                  if (window.confirm("Limpar toda a Prova Interna Chá de Fraldas? Todos os lançamentos serão apagados.")) limpar.mutate();
                }}
                className={btnSecondaryCls}
              >
                Limpar prova e zerar ranking
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
