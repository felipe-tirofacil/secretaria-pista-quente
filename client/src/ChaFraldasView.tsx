// Prova Interna Chá de Fraldas (guia Clube de Tiro, pedido do Felipe,
// 26/12/2026): o IAT lança nome, tempo e pontuação e o ranking monta
// sozinho — maior pontuação final (pontuação - penalidade) primeiro;
// no empate, menor tempo primeiro.
// Lançamentos ficam na conta do assinante, não só neste aparelho.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, FileDown, Pencil, Trash2, Trophy } from "lucide-react";
import { api } from "./api";
import { baixarArquivo } from "./icpSign";
import { gerarPdfRankingChaFraldas, nomeArquivoRankingChaFraldas } from "./rankingChaFraldasPdf";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";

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

type Categoria = "pistola" | "revolver" | "carabina-fuzil";
type Filtro = "geral" | Categoria;
const CATEGORIAS: { valor: Categoria; rotulo: string }[] = [
  { valor: "pistola", rotulo: "Pistola" },
  { valor: "revolver", rotulo: "Revólver" },
  { valor: "carabina-fuzil", rotulo: "Carabina/Fuzil" },
];
function rotuloCategoria(categoria?: string): string {
  return CATEGORIAS.find((c) => c.valor === categoria)?.rotulo ?? "Pistola";
}
function rotuloFiltro(filtro: Filtro): string {
  return filtro === "geral" ? "Geral" : rotuloCategoria(filtro);
}

// Organização da prova (pedido do Felipe, 27/12/2026): estes três nomes
// aparecem em vermelho, fora do ranking oficial (Geral e categorias), numa
// seção separada no final, ordenada entre eles pelo mesmo critério.
const NOMES_ORGANIZACAO = new Set(["felipe cruz", "leonardo teixeira", "marcelo pinto"]);
function ehOrganizacao(nome: string): boolean {
  const normalizado = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  return NOMES_ORGANIZACAO.has(normalizado);
}

type Lancamento = {
  id: number;
  nome: string;
  categoria?: Categoria | "";
  tempoMs: number;
  tempo: string;
  pontuacao: number;
  penalidade?: number;
  pontuacaoFinal?: number;
};

function fmtPontos(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function finalDe(l: Lancamento): number {
  return typeof l.pontuacaoFinal === "number" ? l.pontuacaoFinal : l.pontuacao - (l.penalidade ?? 0);
}

function linhaTextoRanking(l: Lancamento, i: number): string {
  const penalidade = l.penalidade ?? 0;
  const pontos = penalidade > 0
    ? `${fmtPontos(l.pontuacao)} pts - ${fmtPontos(penalidade)} penalidade = ${fmtPontos(finalDe(l))} pts finais`
    : `${fmtPontos(finalDe(l))} pts`;
  return `${i + 1}º ${l.nome} — ${rotuloCategoria(l.categoria)} — ${pontos} — ${l.tempo}`;
}

function textoRanking(linhas: Lancamento[], organizacao: Lancamento[], filtro: Filtro): string {
  const corpo = filtro === "geral"
    ? CATEGORIAS.map((categoria) => {
        const daCategoria = linhas.filter((l) => (l.categoria || "pistola") === categoria.valor);
        const lista = daCategoria.length > 0
          ? daCategoria.map(linhaTextoRanking).join("\n")
          : "Nenhum inscrito nesta categoria ainda.";
        return `📌 ${categoria.rotulo}\n${lista}`;
      }).join("\n\n")
    : linhas.length > 0
      ? `📌 ${rotuloFiltro(filtro)}\n${linhas.map(linhaTextoRanking).join("\n")}`
      : `📌 ${rotuloFiltro(filtro)}\nNenhum inscrito nesta categoria ainda.`;
  const blocoOrganizacao = organizacao.length > 0
    ? `\n\n🔴 Organização (fora do ranking oficial)\n${organizacao.map(linhaTextoRanking).join("\n")}`
    : "";
  return `🏆 Prova Interna Chá de Fraldas\nRanking ${rotuloFiltro(filtro)}\n\n${corpo}${blocoOrganizacao}\n\n— Mensagem emitida por tirofacil.com.br`;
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
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [filtro, setFiltro] = useState<Filtro>("geral");
  const [tempo, setTempo] = useState("");
  const [pontuacao, setPontuacao] = useState("");
  const [penalidade, setPenalidade] = useState("0");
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
  const todas: Lancamento[] = useMemo(() => {
    const arr = (lista.data?.lancamentos ?? []) as Lancamento[];
    return [...arr].sort(
      (a, b) => finalDe(b) - finalDe(a) || a.tempoMs - b.tempoMs || a.nome.localeCompare(b.nome, "pt-BR"),
    );
  }, [lista.data]);
  const organizacao = useMemo(() => todas.filter((l) => ehOrganizacao(l.nome)), [todas]);
  const oficiais = useMemo(() => todas.filter((l) => !ehOrganizacao(l.nome)), [todas]);
  const linhas = useMemo(
    () => filtro === "geral"
      ? oficiais
      : oficiais.filter((l) => (l.categoria || "pistola") === filtro),
    [oficiais, filtro],
  );
  const secoesOficiais = useMemo(
    () => CATEGORIAS.map((categoria) => ({
      ...categoria,
      linhas: oficiais.filter((l) => (l.categoria || "pistola") === categoria.valor),
    })),
    [oficiais],
  );

  function invalidar() {
    queryClient.invalidateQueries({ queryKey: ["prova-cha-fraldas"] });
  }
  function limparFormulario() {
    setNome("");
    setCategoria("");
    setTempo("");
    setPontuacao("");
    setPenalidade("0");
    setEditandoId(null);
  }
  const salvar = useMutation({
    mutationFn: async () =>
      editandoId
        ? api.updateChaFraldas({ id: editandoId, nome, categoria, tempo, pontuacao, penalidade })
        : api.createChaFraldas({ nome, categoria, tempo, pontuacao, penalidade }),
    onSuccess: (res: any) => {
      if (!res?.ok) {
        setErro(res?.message || "Não foi possível salvar. Confira nome, categoria, tempo, pontuação e penalidade.");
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
    if (!categoria) return setErro("Escolha a categoria: Pistola, Revólver ou Carabina/Fuzil.");
    if (!tempo.trim()) return setErro("Informe o tempo, por exemplo 1:23,45 ou 83,45.");
    if (!pontuacao.trim()) return setErro("Informe a pontuação, por exemplo 95 ou 95,5.");
    if (!/^\d+(?:[,.]\d{1,3})?$/.test(penalidade.trim())) return setErro("Informe a penalidade em pontos, por exemplo 0, 5 ou 2,5.");
    setErro("");
    setAviso("");
    salvar.mutate();
  }
  function editar(l: Lancamento) {
    setEditandoId(l.id);
    setNome(l.nome);
    setCategoria(l.categoria || "pistola");
    setTempo(l.tempo);
    setPontuacao(String(l.pontuacao).replace(".", ","));
    setPenalidade(String(l.penalidade ?? 0).replace(".", ","));
    setErro("");
    setAviso("Editando lançamento — confira e toque em Salvar edição.");
  }
  async function gerarPdf() {
    if (linhas.length === 0 && organizacao.length === 0) {
      setErro(`Não há inscrito no ranking ${rotuloFiltro(filtro)} para gerar o PDF.`);
      setAviso("");
      return;
    }
    setGerandoPdf(true);
    setErro("");
    try {
      const agora = new Date();
      const bytes = await gerarPdfRankingChaFraldas(linhas, agora, rotuloFiltro(filtro), organizacao, { tiroFacilLogoUrl });
      baixarArquivo(bytes, nomeArquivoRankingChaFraldas(agora, filtro), "application/pdf");
      setAviso(`PDF do ranking ${rotuloFiltro(filtro)} gerado com abrangência estadual.`);
    } catch {
      setErro("Não foi possível gerar o PDF neste aparelho. Tente de novo.");
    } finally {
      setGerandoPdf(false);
    }
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoRanking(linhas, organizacao, filtro));
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não foi possível copiar neste aparelho. Use o botão do WhatsApp.");
    }
  }

  function renderLancamento(l: Lancamento, i: number, daOrganizacao = false) {
    return (
      <li
        key={l.id}
        className={`rounded-2xl border px-3.5 py-3 shadow-sm ${
          daOrganizacao
            ? "border-red-400 bg-red-50 dark:border-red-700 dark:bg-red-950/30"
            : i < 3
              ? "border-[var(--brand-orange)]/60 bg-[var(--brand-orange)]/10"
              : "border-[var(--border)] bg-[var(--surface)]"
        }`}
      >
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-extrabold ${daOrganizacao ? "bg-red-600 text-white" : i === 0 ? "bg-[var(--brand-orange)] text-[#0b2239]" : "bg-[#0b2239] text-white dark:bg-[var(--bg)] dark:text-[var(--text)]"}`}>
            {i + 1}º
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm font-bold ${daOrganizacao ? "text-red-700 dark:text-red-300" : ""}`}>
              {l.nome}{daOrganizacao ? " · Organização" : ""}
            </span>
            <span className="block text-xs text-[var(--dim)]">{rotuloCategoria(l.categoria)} · Tempo {l.tempo}</span>
            {(l.penalidade ?? 0) > 0 && (
              <span className="block text-xs text-[var(--dim)]">
                Pontuação {fmtPontos(l.pontuacao)} · Penalidade -{fmtPontos(l.penalidade ?? 0)} · Final {fmtPontos(finalDe(l))}
              </span>
            )}
          </span>
          <span className={`shrink-0 text-sm font-extrabold ${daOrganizacao ? "text-red-700 dark:text-red-300" : ""}`}>{fmtPontos(finalDe(l))} pts</span>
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
    );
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
            Nome, categoria, tempo, pontuação e penalidade — o ranking monta sozinho
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${sectionOpen ? "rotate-180" : ""}`} />
      </button>

      {sectionOpen && (
        <div className="mt-4">
          <p className="text-center text-sm leading-relaxed text-[var(--dim)]">
            Lance cada inscrito depois da prova e escolha a categoria.
            Pistola, Revólver e Carabina/Fuzil têm rankings separados.
            A penalidade tira pontos da pontuação. Maior pontuação final
            fica na frente; empatou, ganha quem fez em menor tempo.
            Felipe Cruz, Leonardo Teixeira e Marcelo Pinto são da
            organização: aparecem em vermelho no final, fora do ranking oficial.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            <div>
              <label htmlFor="cha-nome" className="block text-center text-sm font-bold">Nome do inscrito</label>
              <input id="cha-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome do inscrito" autoComplete="off" className={inputCls} />
            </div>
            <fieldset>
              <legend className="block w-full text-center text-sm font-bold">Categoria</legend>
              <div className="mt-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Categoria">
                {CATEGORIAS.map((c) => (
                  <button
                    key={c.valor}
                    type="button"
                    role="radio"
                    aria-checked={categoria === c.valor}
                    onClick={() => setCategoria(c.valor)}
                    className={`rounded-xl border px-2 py-3 text-center text-sm font-bold transition-colors ${
                      categoria === c.valor
                        ? "border-[#0b2239] bg-[#0b2239] text-white dark:border-[var(--brand-orange)] dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                    }`}
                  >
                    {c.rotulo}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cha-tempo" className="block text-center text-sm font-bold">Tempo</label>
                <input id="cha-tempo" value={tempo} onChange={(e) => setTempo(e.target.value)} placeholder="1:23,45" inputMode="decimal" autoComplete="off" className={inputCls} />
              </div>
              <div>
                <label htmlFor="cha-pontuacao" className="block text-center text-sm font-bold">Pontuação</label>
                <input id="cha-pontuacao" value={pontuacao} onChange={(e) => setPontuacao(e.target.value)} placeholder="95,5" inputMode="decimal" autoComplete="off" className={inputCls} />
              </div>
              <div>
                <label htmlFor="cha-penalidade" className="block text-center text-sm font-bold">Penalidade (pontos)</label>
                <input id="cha-penalidade" value={penalidade} onChange={(e) => setPenalidade(e.target.value)} placeholder="0" inputMode="decimal" autoComplete="off" className={inputCls} />
              </div>
            </div>
            <p className="-mt-1 text-center text-xs text-[var(--dim)]">
              Tempo também aceita só os segundos, por exemplo 83,45. Penalidade começa em 0.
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
            Ranking {rotuloFiltro(filtro)} {linhas.length > 0 ? `(${linhas.length})` : ""}
          </h3>
          <div className="mt-3 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Filtrar ranking por categoria">
            {(["geral", "pistola", "revolver", "carabina-fuzil"] as Filtro[]).map((f) => (
              <button
                key={f}
                type="button"
                role="tab"
                aria-selected={filtro === f}
                onClick={() => setFiltro(f)}
                className={`rounded-full border px-3.5 py-2 text-sm font-bold ${
                  filtro === f
                    ? "border-[#0b2239] bg-[#0b2239] text-white dark:border-[var(--brand-orange)] dark:bg-[var(--brand-orange)] dark:text-[#0b2239]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
              >
                {rotuloFiltro(f)}
              </button>
            ))}
          </div>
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
            PDF do ranking escolhido acima, com abrangência estadual.
          </p>
          {lista.isLoading ? (
            <p className="mt-2 text-center text-sm text-[var(--dim)]">Carregando ranking…</p>
          ) : filtro === "geral" ? (
            <div className="mt-3 flex flex-col gap-6">
              {secoesOficiais.map((secao) => (
                <div key={secao.valor}>
                  <h4 className="text-center font-[family-name:var(--font-display)] text-base font-extrabold">
                    {secao.rotulo} {secao.linhas.length > 0 ? `(${secao.linhas.length})` : ""}
                  </h4>
                  {secao.linhas.length === 0 ? (
                    <p className="mt-2 text-center text-sm text-[var(--dim)]">
                      Nenhum inscrito nesta categoria ainda.
                    </p>
                  ) : (
                    <ol className="mt-3 flex flex-col gap-2">
                      {secao.linhas.map((l, i) => renderLancamento(l, i))}
                    </ol>
                  )}
                </div>
              ))}
            </div>
          ) : linhas.length === 0 ? (
            <p className="mt-2 text-center text-sm text-[var(--dim)]">
              Nenhum inscrito no ranking {rotuloFiltro(filtro)} ainda.
            </p>
          ) : (
            <ol className="mt-3 flex flex-col gap-2">{linhas.map((l, i) => renderLancamento(l, i))}</ol>
          )}

          {!lista.isLoading && organizacao.length > 0 && (
            <div className="mt-6">
              <h4 className="text-center font-[family-name:var(--font-display)] text-base font-extrabold text-red-700 dark:text-red-300">
                Organização ({organizacao.length})
              </h4>
              <p className="mt-1 text-center text-xs text-red-700 dark:text-red-300">
                Fora do ranking oficial — pontuação separada, ordenada entre a organização.
              </p>
              <ol className="mt-3 flex flex-col gap-2">
                {organizacao.map((l, i) => renderLancamento(l, i, true))}
              </ol>
            </div>
          )}

          {todas.length > 0 && (
            <div className="mt-4 flex flex-col gap-2">
              {(linhas.length > 0 || organizacao.length > 0) && <a
                href={`https://wa.me/?text=${encodeURIComponent(textoRanking(linhas, organizacao, filtro))}`}
                target="_blank"
                rel="noreferrer"
                className={btnWhatsCls}
              >
                Enviar ranking {rotuloFiltro(filtro)} no WhatsApp
              </a>}
              {(linhas.length > 0 || organizacao.length > 0) && <button type="button" onClick={copiar} className={btnSecondaryCls}>
                {copiado ? "Ranking copiado" : `Copiar ranking ${rotuloFiltro(filtro)}`}
              </button>}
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
