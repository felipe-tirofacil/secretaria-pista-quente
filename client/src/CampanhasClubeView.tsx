// Campanha mensal de competição (guia Clube de Tiro > Competições,
// pedido do Felipe, 11/12/2026): o instrutor cria a campanha (nome,
// mês, 4 provas — uma por semana), compartilha o link público no
// WhatsApp e aprova ou rejeita cada envio no painel. Só a pontuação
// aprovada entra no ranking — semanal por prova e do mês (soma das 4
// semanas). O ranking mostra só nome e pontos, nunca CR. A inscrição é
// em dois passos: o atirador se inscreve pelo link com nome, CR, modelo
// da arma e calibre — SEM CPF — e depois da prova envia a pontuação com
// a foto do alvo pelo link pessoal; "inscrito" é quem ainda não enviou
// o resultado, "pendente" é resultado enviado aguardando aprovação.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Trophy, X } from "lucide-react";
import { api } from "./api";
import {
  fmtDataBR,
  fmtPontos,
  mesAtual,
  rankingMensalCampanha,
  rankingSemanalCampanha,
  textoRankingMensalCampanha,
  textoRankingSemanalCampanha,
  type InscricaoCampanha,
  type SemanaCampanha,
} from "./rankingRegionais";

const cardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";
const inputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const btnPrimaryCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSecondaryCls =
  "flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[var(--text)] disabled:opacity-60";
const btnWhatsCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]";
const btnSmCls =
  "flex items-center justify-center gap-1.5 rounded-lg bg-[#0b2239] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";
const btnSmSecCls =
  "flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-[family-name:var(--font-display)] text-xs font-bold text-[var(--text)] disabled:opacity-60";

type ResumoCampanha = {
  id: number;
  nome: string;
  mes: string;
  clube: string;
  token: string;
  encerrada: boolean;
  totalInscricoes: number;
  pendentes: number;
};

type DetalheCampanha = {
  campanha: { id: number; nome: string; mes: string; clube: string; token: string; encerrada: boolean };
  semanas: SemanaCampanha[];
  inscricoes: InscricaoCampanha[];
};

function fmtMes(mes: string): string {
  const [y = "", m = ""] = mes.split("-");
  return m && y ? `${m}/${y}` : mes;
}

function linkCampanha(token: string): string {
  const base =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://secretaria.tirofacil.com.br";
  return `${base}/?campanha=${token}`;
}

// Link pessoal do resultado (passo 2): o atirador abre depois da
// prova para enviar pontuação + foto do alvo.
function linkResultado(token: string): string {
  const base =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://secretaria.tirofacil.com.br";
  return `${base}/?resultado=${token}`;
}

// Sugestão inicial das 4 provas: os sábados do mês, com encerramento
// no dia seguinte (domingo). O instrutor pode mudar qualquer data.
function sugerirSemanas(mes: string): Array<{ nome: string; data: string; encerramento: string; modalidade: string }> {
  const [y = "", m = ""] = mes.split("-");
  const ano = Number(y);
  const mesNum = Number(m);
  const out: Array<{ nome: string; data: string; encerramento: string; modalidade: string }> = [];
  if (!ano || !mesNum) return out;
  const diasNoMes = new Date(Date.UTC(ano, mesNum, 0)).getUTCDate();
  for (let dia = 1; dia <= diasNoMes && out.length < 4; dia++) {
    const d = new Date(Date.UTC(ano, mesNum - 1, dia));
    if (d.getUTCDay() !== 6) continue; // sábado
    const data = `${y}-${m}-${String(dia).padStart(2, "0")}`;
    const enc = new Date(Date.UTC(ano, mesNum - 1, dia + 1));
    const encerramento = `${enc.getUTCFullYear()}-${String(enc.getUTCMonth() + 1).padStart(2, "0")}-${String(enc.getUTCDate()).padStart(2, "0")}`;
    out.push({ nome: `Semana ${out.length + 1}`, data, encerramento, modalidade: "" });
  }
  // Mês com menos de 4 sábados: completa com os últimos dias do mês.
  while (out.length < 4) {
    const dia = diasNoMes - (3 - out.length);
    const data = `${y}-${m}-${String(Math.max(1, dia)).padStart(2, "0")}`;
    out.push({ nome: `Semana ${out.length + 1}`, data, encerramento: data, modalidade: "" });
  }
  return out;
}

function textoConviteCampanha(nome: string, mes: string, clube: string, link: string): string {
  return `🏆 ${nome} — ${fmtMes(mes)}\n${clube || "Clube de tiro"}\n\nInscreva-se pelo link e envie a foto do seu alvo com a pontuação: ${link}\n\n— Mensagem emitida por tirofacil.com.br`;
}

function RankingLista({
  linhas,
  vazio,
}: {
  linhas: Array<{ nome: string; pontos: number; extra?: string }>;
  vazio: string;
}) {
  if (linhas.length === 0) {
    return <p className="mt-2 text-sm text-[var(--dim)]">{vazio}</p>;
  }
  return (
    <ol className="mt-2 flex flex-col gap-2">
      {linhas.map((l, i) => (
        <li
          key={`${l.nome}-${i}`}
          className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-sm"
        >
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-display)] text-sm font-extrabold ${
              i === 0 ? "bg-[var(--brand-orange)] text-[#0b2239]" : "bg-[var(--bg)] text-[var(--dim)]"
            }`}
          >
            {i + 1}º
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-bold">{l.nome}</span>
          {l.extra ? <span className="shrink-0 text-xs text-[var(--dim)]">{l.extra}</span> : null}
          <span className="shrink-0 text-sm font-extrabold">{l.pontos.toLocaleString("pt-BR")} pts</span>
        </li>
      ))}
    </ol>
  );
}

function CampanhaCard({
  resumo,
  clubeNome,
  modalidades,
}: {
  resumo: ResumoCampanha;
  clubeNome: string;
  modalidades: { id: string; nome: string }[];
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [semanaId, setSemanaId] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const detalhe = useQuery({
    queryKey: ["campanha-detalhe", resumo.id],
    queryFn: () => api.getCampanhaDetail({ id: resumo.id }),
    enabled: open,
  });

  const decidir = useMutation({
    mutationFn: (args: { inscricaoId: number; status: string }) =>
      api.decidirInscricaoCampanha({ campanhaId: resumo.id, ...args }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["campanha-detalhe", resumo.id] });
      queryClient.invalidateQueries({ queryKey: ["campanhas"] });
    },
  });

  const data: DetalheCampanha | null = (detalhe.data ?? null) as DetalheCampanha | null;
  const semanas = data?.semanas ?? [];
  const inscricoes = data?.inscricoes ?? [];
  const semanaAtiva = semanas.find((s) => s.id === semanaId) ?? semanas[0];
  const inscricoesSemana = semanaAtiva
    ? inscricoes.filter((i) => i.semanaId === semanaAtiva.id)
    : [];
  const pendentesSemana = inscricoesSemana.filter((i) => i.status === "pendente");
  const inscritosSemana = inscricoesSemana.filter((i) => i.status === "inscrito");
  // Ranking separado por categoria: um atirador só compete com quem
  // está na mesma categoria. A categoria escolhida volta para a
  // primeira da lista quando a prova muda e ela não existe lá.
  const gruposSemana = semanaAtiva ? rankingSemanalCampanha(inscricoes, semanaAtiva.id) : [];
  const [categoriaSemana, setCategoriaSemana] = useState<string | null>(null);
  const grupoSemanaAtivo =
    gruposSemana.find((g) => g.categoria === categoriaSemana) ?? gruposSemana[0];
  const rankingSemana = grupoSemanaAtivo?.linhas ?? [];
  const gruposMes = useMemo(() => rankingMensalCampanha(inscricoes), [inscricoes]);
  const [categoriaMes, setCategoriaMes] = useState<string | null>(null);
  const grupoMesAtivo = gruposMes.find((g) => g.categoria === categoriaMes) ?? gruposMes[0];
  const rankingMes = grupoMesAtivo?.linhas ?? [];
  const link = linkCampanha(resumo.token);

  async function copiar(chave: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopied(chave);
      window.setTimeout(() => setCopied((c) => (c === chave ? null : c)), 2500);
    } catch {
      setCopied(null);
    }
  }

  const textoSemana = semanaAtiva
    ? textoRankingSemanalCampanha({
        campanhaNome: resumo.nome,
        semanaNome: semanaAtiva.nome,
        data: semanaAtiva.data,
        clube: clubeNome || resumo.clube,
        categoria: grupoSemanaAtivo?.categoria,
        linhas: rankingSemana,
      })
    : "";
  const textoMes = textoRankingMensalCampanha({
    campanhaNome: resumo.nome,
    mes: resumo.mes,
    clube: clubeNome || resumo.clube,
    categoria: grupoMesAtivo?.categoria,
    linhas: rankingMes,
  });

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-4 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Trophy aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
            {resumo.nome} • {fmtMes(resumo.mes)}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            {resumo.encerrada ? "Campanha encerrada" : "Campanha no ar"} • {resumo.totalInscricoes}{" "}
            {resumo.totalInscricoes === 1 ? "inscrição" : "inscrições"}
            {resumo.pendentes > 0 ? ` • ${resumo.pendentes} aguardando aprovação` : ""}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={link}
              aria-label="Link público da campanha"
              onFocus={(e) => e.target.select()}
              className={`${inputCls} mt-0 flex-1 text-sm`}
            />
          </div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => void copiar(`link-${resumo.id}`, link)} className={`${btnSecondaryCls} flex-1`}>
              {copied === `link-${resumo.id}` ? "Link copiado ✓" : "Copiar link"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(textoConviteCampanha(resumo.nome, resumo.mes, clubeNome || resumo.clube, link))}`}
              target="_blank"
              rel="noreferrer"
              className={`${btnWhatsCls} flex-1`}
            >
              Enviar link no WhatsApp
            </a>
          </div>

          {detalhe.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Carregando inscrições…</p>}
          {detalhe.isError && (
            <p role="alert" className="mt-4 text-sm text-red-600">
              Não foi possível carregar esta campanha. Feche e abra de novo.
            </p>
          )}
          {data && (
            <>
              <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Prova da semana">
                {semanas.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={semanaAtiva?.id === s.id}
                    onClick={() => setSemanaId(s.id)}
                    className={`min-h-11 rounded-full px-4 py-2 font-[family-name:var(--font-display)] text-sm font-bold transition-colors ${
                      semanaAtiva?.id === s.id
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                    }`}
                  >
                    {s.nome} • {fmtDataBR(s.data)}
                  </button>
                ))}
              </div>

              {semanaAtiva && (
                <>
                  <h4 className="mt-5 font-[family-name:var(--font-display)] text-base font-extrabold">
                    Envios — {semanaAtiva.nome}
                    {semanaAtiva.modalidade
                      ? ` • ${modalidades.find((m) => m.id === semanaAtiva.modalidade)?.nome ?? semanaAtiva.modalidade}`
                      : ""}
                  </h4>
                  <p className="mt-1 text-sm text-[var(--dim)]">
                    Prova em {fmtDataBR(semanaAtiva.data)} • envios até {fmtDataBR(semanaAtiva.encerramento)}
                  </p>
                  {inscricoesSemana.length === 0 ? (
                    <p className="mt-3 text-sm text-[var(--dim)]">Nenhum envio nesta prova ainda.</p>
                  ) : (
                    <ul className="mt-3 flex flex-col gap-2">
                      {inscricoesSemana.map((ins) => (
                        <li
                          key={ins.id}
                          className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 shadow-sm sm:flex-row sm:items-center"
                        >
                          {ins.fotoUrl ? (
                            <a href={ins.fotoUrl} target="_blank" rel="noreferrer" aria-label={`Ver a foto do alvo de ${ins.nome}`}>
                              <img
                                src={ins.fotoUrl}
                                alt={`Foto do alvo de ${ins.nome}`}
                                className="h-16 w-16 shrink-0 rounded-xl border border-[var(--border)] bg-white object-cover"
                              />
                            </a>
                          ) : (
                            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--dim)]">
                              Sem foto
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold">{ins.nome}</span>
                            <span className="mt-0.5 block text-xs text-[var(--dim)]">
                              CR {ins.cr} • {ins.armaModelo} • {ins.calibre}
                            </span>
                            <span className="mt-0.5 block text-xs font-bold">
                              {ins.categoria || "Sem categoria"}
                            </span>
                            <span className="mt-0.5 block text-sm font-extrabold">
                              {ins.status === "inscrito" || !ins.pontos.trim()
                                ? "—"
                                : `${fmtPontos(ins.pontos)} pts`}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${
                              ins.status === "aprovada"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                                : ins.status === "rejeitada"
                                  ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200"
                                  : ins.status === "inscrito"
                                    ? "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"
                            }`}
                          >
                            {ins.status === "aprovada"
                              ? "Aprovada"
                              : ins.status === "rejeitada"
                                ? "Rejeitada"
                                : ins.status === "inscrito"
                                  ? "Inscrito — aguardando resultado"
                                  : "Resultado enviado — aguardando aprovação"}
                          </span>
                          <span className="flex shrink-0 flex-col gap-2">
                            {(ins.status === "inscrito" || ins.status === "rejeitada") &&
                              ins.resultadoToken && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void copiar(
                                      `resultado-${ins.id}`,
                                      linkResultado(ins.resultadoToken as string),
                                    )
                                  }
                                  className={btnSmSecCls}
                                >
                                  {copied === `resultado-${ins.id}`
                                    ? "Link do resultado copiado ✓"
                                    : "Copiar link do resultado"}
                                </button>
                              )}
                            {ins.status === "pendente" ? (
                              <>
                                <span className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={decidir.isPending}
                                    onClick={() => decidir.mutate({ inscricaoId: ins.id, status: "aprovada" })}
                                    className={btnSmCls}
                                  >
                                    <Check aria-hidden="true" className="h-4 w-4" /> Aprovar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={decidir.isPending}
                                    onClick={() => decidir.mutate({ inscricaoId: ins.id, status: "rejeitada" })}
                                    className={btnSmSecCls}
                                  >
                                    <X aria-hidden="true" className="h-4 w-4" /> Rejeitar
                                  </button>
                                </span>
                              </>
                            ) : ins.status === "aprovada" || ins.status === "rejeitada" ? (
                              <button
                                type="button"
                                disabled={decidir.isPending}
                                onClick={() => decidir.mutate({ inscricaoId: ins.id, status: "pendente" })}
                                className={btnSmSecCls}
                              >
                                Voltar para pendente
                              </button>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {pendentesSemana.length > 0 && (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      {pendentesSemana.length} {pendentesSemana.length === 1 ? "envio aguardando" : "envios aguardando"} aprovação nesta prova.
                    </p>
                  )}
                  {inscritosSemana.length > 0 && (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      {inscritosSemana.length} {inscritosSemana.length === 1 ? "inscrito aguardando" : "inscritos aguardando"} o resultado nesta prova.
                    </p>
                  )}

                  <h4 className="mt-5 font-[family-name:var(--font-display)] text-base font-extrabold">
                    Ranking — {semanaAtiva.nome}
                  </h4>
                  {gruposSemana.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Categoria do ranking">
                      {gruposSemana.map((g) => (
                        <button
                          key={g.categoria}
                          type="button"
                          role="tab"
                          aria-selected={grupoSemanaAtivo?.categoria === g.categoria}
                          onClick={() => setCategoriaSemana(g.categoria)}
                          className={`min-h-9 rounded-full px-3 py-1.5 font-[family-name:var(--font-display)] text-xs font-bold transition-colors ${
                            grupoSemanaAtivo?.categoria === g.categoria
                              ? "bg-[var(--accent)] text-[var(--on-accent)]"
                              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                          }`}
                        >
                          {g.categoria}
                        </button>
                      ))}
                    </div>
                  )}
                  <RankingLista
                    linhas={rankingSemana.map((l) => ({ nome: l.nome, pontos: l.pontos }))}
                    vazio="Nenhuma pontuação aprovada nesta prova ainda."
                  />
                  {rankingSemana.length > 0 && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => void copiar(`semana-${semanaAtiva.id}`, textoSemana)}
                        className={`${btnSecondaryCls} flex-1`}
                      >
                        {copied === `semana-${semanaAtiva.id}` ? "Ranking copiado ✓" : "Copiar ranking (WhatsApp)"}
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(textoSemana)}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`${btnWhatsCls} flex-1`}
                      >
                        Enviar ranking no WhatsApp
                      </a>
                    </div>
                  )}
                </>
              )}

              <h4 className="mt-6 font-[family-name:var(--font-display)] text-base font-extrabold">
                Ranking do mês — {fmtMes(resumo.mes)}
              </h4>
              {gruposMes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2" role="tablist" aria-label="Categoria do ranking do mês">
                  {gruposMes.map((g) => (
                    <button
                      key={g.categoria}
                      type="button"
                      role="tab"
                      aria-selected={grupoMesAtivo?.categoria === g.categoria}
                      onClick={() => setCategoriaMes(g.categoria)}
                      className={`min-h-9 rounded-full px-3 py-1.5 font-[family-name:var(--font-display)] text-xs font-bold transition-colors ${
                        grupoMesAtivo?.categoria === g.categoria
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      }`}
                    >
                      {g.categoria}
                    </button>
                  ))}
                </div>
              )}
              <RankingLista
                linhas={rankingMes.map((l) => ({
                  nome: l.nome,
                  pontos: l.total,
                  extra: `${l.provas} ${l.provas === 1 ? "prova" : "provas"}`,
                }))}
                vazio="Nenhuma pontuação aprovada neste mês ainda."
              />
              {rankingMes.length > 0 && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => void copiar(`mes-${resumo.id}`, textoMes)}
                    className={`${btnSecondaryCls} flex-1`}
                  >
                    {copied === `mes-${resumo.id}` ? "Ranking copiado ✓" : "Copiar ranking do mês (WhatsApp)"}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(textoMes)}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`${btnWhatsCls} flex-1`}
                  >
                    Enviar ranking do mês no WhatsApp
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TabelaCalibresEditor() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [calibre, setCalibre] = useState("");
  const [contexto, setContexto] = useState("curta");
  const [classe, setClasse] = useState("permitido");
  const [erro, setErro] = useState("");
  const [salvo, setSalvo] = useState("");

  const list = useQuery({
    queryKey: ["calibres-campanha"],
    queryFn: () => api.listCalibresCampanha({}),
    enabled: open,
  });

  const salvar = useMutation({
    mutationFn: () => api.saveCalibreCampanha({ calibre: calibre.trim(), contexto, classe }),
    onSuccess: (res: any) => {
      if (!res?.ok) {
        setErro(res?.message ?? "Não foi possível salvar o ajuste.");
        return;
      }
      setErro("");
      setSalvo("Ajuste salvo. Vale para os próximos envios.");
      setCalibre("");
      queryClient.invalidateQueries({ queryKey: ["calibres-campanha"] });
    },
    onError: () => setErro("Não foi possível salvar o ajuste. Tente de novo."),
  });

  const remover = useMutation({
    mutationFn: (id: number) => api.deleteCalibreCampanha({ id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["calibres-campanha"] }),
  });

  const ajustes: Array<{ id: number; calibre: string; contexto: string; classe: string }> =
    (list.data?.calibres ?? []) as Array<{ id: number; calibre: string; contexto: string; classe: string }>;
  const rotuloContexto: Record<string, string> = {
    curta: "Arma curta",
    longa_repeticao: "Carabina de repetição",
    espingarda: "Espingarda",
  };

  return (
    <section className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)]" aria-label="Tabela de calibres">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-base font-extrabold leading-snug">
            Tabela de calibres
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            Ajuste quando o decreto mudar — vale para os próximos envios
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="tabela-calibre" className="text-sm font-medium">Calibre</label>
              <input
                id="tabela-calibre"
                value={calibre}
                onChange={(e) => setCalibre(e.target.value)}
                placeholder="Ex.: 9mm"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="tabela-contexto" className="text-sm font-medium">Onde vale</label>
              <select
                id="tabela-contexto"
                value={contexto}
                onChange={(e) => setContexto(e.target.value)}
                className={inputCls}
              >
                <option value="curta">Arma curta (pistola/revólver)</option>
                <option value="longa_repeticao">Carabina/fuzil de repetição</option>
                <option value="espingarda">Espingarda</option>
              </select>
            </div>
            <div>
              <label htmlFor="tabela-classe" className="text-sm font-medium">Classe</label>
              <select
                id="tabela-classe"
                value={classe}
                onChange={(e) => setClasse(e.target.value)}
                className={inputCls}
              >
                <option value="permitido">Permitido</option>
                <option value="restrito">Restrito</option>
              </select>
            </div>
          </div>
          {erro && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">{erro}</p>
          )}
          {salvo && !erro && (
            <p role="status" className="mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">{salvo}</p>
          )}
          <button
            type="button"
            onClick={() => salvar.mutate()}
            disabled={salvar.isPending}
            className={`${btnPrimaryCls} mt-3 w-full sm:w-auto`}
          >
            {salvar.isPending ? "Salvando…" : "Salvar ajuste"}
          </button>
          {list.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Carregando ajustes…</p>}
          {list.data && ajustes.length === 0 && (
            <p className="mt-3 text-sm text-[var(--dim)]">Nenhum ajuste — vale a tabela padrão.</p>
          )}
          {ajustes.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2">
              {ajustes.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 shadow-sm"
                >
                  <span className="min-w-0 flex-1 text-sm font-bold">
                    {a.calibre} • {rotuloContexto[a.contexto] ?? a.contexto} •{" "}
                    {a.classe === "permitido" ? "Permitido" : "Restrito"}
                  </span>
                  <button
                    type="button"
                    disabled={remover.isPending}
                    onClick={() => remover.mutate(a.id)}
                    className={btnSmSecCls}
                  >
                    <X aria-hidden="true" className="h-4 w-4" /> Remover
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export function CampanhasClubeView({
  clubeNome,
  modalidades,
}: {
  clubeNome: string;
  modalidades: { id: string; nome: string }[];
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [mes, setMes] = useState(mesAtual());
  const [semanas, setSemanas] = useState(() => sugerirSemanas(mesAtual()));
  const [erro, setErro] = useState("");
  const [criada, setCriada] = useState("");

  const list = useQuery({
    queryKey: ["campanhas"],
    queryFn: () => api.listCampanhas({}),
    enabled: open,
  });

  const criar = useMutation({
    mutationFn: () =>
      api.createCampanha({ nome: nome.trim(), mes, clube: clubeNome, semanas }),
    onSuccess: (res: any) => {
      if (!res?.ok) {
        setErro(res?.message ?? "Não foi possível criar a campanha.");
        return;
      }
      setErro("");
      setCriada("Campanha criada. Copie o link na campanha abaixo e envie no WhatsApp.");
      setNome("");
      setSemanas(sugerirSemanas(mes));
      queryClient.invalidateQueries({ queryKey: ["campanhas"] });
    },
    onError: () => setErro("Não foi possível criar a campanha. Tente de novo."),
  });

  function trocarMes(novoMes: string) {
    setMes(novoMes);
    setSemanas(sugerirSemanas(novoMes));
  }

  function atualizarSemana(i: number, campo: string, valor: string) {
    setSemanas((prev) => prev.map((s, j) => (j === i ? { ...s, [campo]: valor } : s)));
  }

  const campanhas: ResumoCampanha[] = (list.data?.campanhas ?? []) as ResumoCampanha[];

  return (
    <section className={`${cardCls} mt-5`} aria-label="Campanhas mensais de competição">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Campanhas mensais de competição"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg)] text-[#0b2239] dark:text-[var(--brand-orange)]">
          <Trophy aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--font-display)] text-lg font-extrabold leading-snug">
            Campanhas mensais de competição
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
            1 prova por semana, inscrição do atirador pelo link e ranking aprovado por você
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="mt-4">
          <h3 className="font-[family-name:var(--font-display)] text-base font-extrabold">Nova campanha</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="campanha-nome" className="text-sm font-medium">Nome da campanha</label>
              <input
                id="campanha-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Campanha de dezembro"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="campanha-mes" className="text-sm font-medium">Mês</label>
              <input
                id="campanha-mes"
                type="month"
                value={mes}
                onChange={(e) => trocarMes(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {semanas.map((s, i) => (
              <div key={i} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`campanha-semana-nome-${i}`} className="text-sm font-medium">Prova da Semana {i + 1}</label>
                    <input
                      id={`campanha-semana-nome-${i}`}
                      value={s.nome}
                      onChange={(e) => atualizarSemana(i, "nome", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor={`campanha-semana-modalidade-${i}`} className="text-sm font-medium">Modalidade</label>
                    <select
                      id={`campanha-semana-modalidade-${i}`}
                      value={s.modalidade}
                      onChange={(e) => atualizarSemana(i, "modalidade", e.target.value)}
                      className={inputCls}
                    >
                      <option value="">Sem modalidade</option>
                      {modalidades.map((m) => (
                        <option key={m.id} value={m.id}>{m.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`campanha-semana-data-${i}`} className="text-sm font-medium">Data da prova</label>
                    <input
                      id={`campanha-semana-data-${i}`}
                      type="date"
                      value={s.data}
                      onChange={(e) => atualizarSemana(i, "data", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label htmlFor={`campanha-semana-encerramento-${i}`} className="text-sm font-medium">Envios até</label>
                    <input
                      id={`campanha-semana-encerramento-${i}`}
                      type="date"
                      value={s.encerramento}
                      onChange={(e) => atualizarSemana(i, "encerramento", e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          {erro && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">{erro}</p>
          )}
          {criada && !erro && (
            <p role="status" className="mt-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">{criada}</p>
          )}
          <button
            type="button"
            onClick={() => criar.mutate()}
            disabled={criar.isPending}
            className={`${btnPrimaryCls} mt-3 w-full sm:w-auto`}
          >
            {criar.isPending ? "Criando…" : "Criar campanha"}
          </button>

          <TabelaCalibresEditor />

          <h3 className="mt-6 font-[family-name:var(--font-display)] text-base font-extrabold">Suas campanhas</h3>
          {list.isPending && <p className="mt-2 text-sm text-[var(--dim)]">Carregando campanhas…</p>}
          {list.isError && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              Não foi possível carregar as campanhas. Feche e abra de novo.
            </p>
          )}
          {list.data && campanhas.length === 0 && (
            <p className="mt-2 text-sm text-[var(--dim)]">Nenhuma campanha criada ainda.</p>
          )}
          <div className="mt-3 flex flex-col gap-3">
            {campanhas.map((c) => (
              <CampanhaCard key={c.id} resumo={c} clubeNome={clubeNome} modalidades={modalidades} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
