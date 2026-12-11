// Página pública da campanha mensal de competição: aberta pelo
// atirador a partir do link (?campanha=<token>), sem login. O link
// vale até o fim do mês da campanha e pode ser usado por todos os
// atiradores. A inscrição é em dois passos (11/12/2026): aqui ele
// escolhe a prova da semana e se inscreve com nome, CR, modelo da
// arma e calibre — SEM CPF, por decisão do Felipe — e recebe o link
// pessoal para enviar a pontuação com a foto do alvo depois da prova.
// A pontuação só entra no ranking depois que o instrutor aprova no
// painel. Quem perdeu o link pessoal digita a semana e o CR e recebe
// o link de volta.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { fmtDataBR } from "./rankingRegionais";
import {
  CALIBRES_POR_TIPO,
  CALIBRE_OUTRO,
  ROTULO_TIPO,
  TIPOS_ARMA,
  classificarArma,
  type AjusteCalibre,
  type TipoArma,
} from "./categoriasArmas";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";

const cardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";
const inputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const btnPrimaryCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";

type SemanaPublica = {
  id: number;
  numero: number;
  nome: string;
  modalidade: string;
  data: string;
  encerramento: string;
  aberta: boolean;
};

function fmtMes(mes: string): string {
  const [y = "", m = ""] = mes.split("-");
  return m && y ? `${m}/${y}` : mes;
}

export function PublicCampanhaView({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [semanaId, setSemanaId] = useState(0);
  const [nome, setNome] = useState("");
  const [cr, setCr] = useState("");
  const [armaModelo, setArmaModelo] = useState("");
  const [tipoArma, setTipoArma] = useState("");
  const [acaoArma, setAcaoArma] = useState("");
  const [calibre, setCalibre] = useState("");
  const [calibreOutro, setCalibreOutro] = useState("");
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");
  const [resultadoToken, setResultadoToken] = useState("");
  const [copied, setCopied] = useState(false);
  // Já me inscrevi — completar o resultado (quem perdeu o link).
  const [buscaSemanaId, setBuscaSemanaId] = useState(0);
  const [buscaCr, setBuscaCr] = useState("");
  const [buscaError, setBuscaError] = useState("");
  const [buscando, setBuscando] = useState(false);

  // Link pessoal do resultado (passo 2), na mesma origem da página.
  const linkResultado =
    resultadoToken && typeof window !== "undefined" && window.location.origin
      ? `${window.location.origin}/?resultado=${resultadoToken}`
      : "";

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(linkResultado);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  const status = useQuery({
    queryKey: ["campanha-publica", token],
    queryFn: () => api.getPublicCampanha(token),
  });

  // Calibre efetivo: o da lista, ou o digitado quando é "Outro".
  const calibreEfetivo = calibre === CALIBRE_OUTRO ? calibreOutro.trim() : calibre;
  const ajustes: AjusteCalibre[] = (status.data as any)?.tabelaCalibres ?? [];
  const categoriaPrevia =
    tipoArma && calibreEfetivo
      ? classificarArma(tipoArma, acaoArma, calibreEfetivo, ajustes)
      : "";

  const submit = useMutation({
    mutationFn: async () => {
      return await api.submitPublicCampanhaInscricao({
        token,
        semanaId,
        nome: nome.trim(),
        cr: cr.trim(),
        armaModelo: armaModelo.trim(),
        calibre: calibreEfetivo,
        tipoArma,
        acaoArma,
      });
    },
    onSuccess: (res: any) => {
      if (res?.ok) {
        setDoneMessage(res.message ?? "Inscrição feita!");
        if (typeof res?.resultadoToken === "string") {
          setResultadoToken(res.resultadoToken);
        }
        queryClient.invalidateQueries({ queryKey: ["campanha-publica", token] });
      } else {
        setError(res?.message ?? "Não foi possível enviar a inscrição.");
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar a inscrição. Tente de novo.",
      ),
  });

  async function buscarLinkPessoal() {
    if (!buscaSemanaId) {
      setBuscaError("Escolha a prova da semana.");
      return;
    }
    if (!buscaCr.trim()) {
      setBuscaError("Informe o seu CR.");
      return;
    }
    setBuscaError("");
    setBuscando(true);
    try {
      const res: any = await api.buscarInscricaoCampanha({
        token,
        semanaId: buscaSemanaId,
        cr: buscaCr.trim(),
      });
      if (res?.ok && typeof res?.resultadoToken === "string" && res.resultadoToken) {
        window.location.href = `${window.location.origin}/?resultado=${res.resultadoToken}`;
        return;
      }
      setBuscaError(res?.message ?? "Não encontramos a sua inscrição.");
    } catch (e) {
      setBuscaError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível buscar a sua inscrição. Tente de novo.",
      );
    } finally {
      setBuscando(false);
    }
  }

  function validar(): string {
    if (!semanaId) return "Escolha a prova da semana.";
    if (nome.trim().length < 3) return "Informe o seu nome completo.";
    if (!cr.trim()) return "Informe o seu CR.";
    if (!armaModelo.trim()) return "Informe o modelo da arma.";
    if (!tipoArma) return "Escolha o tipo da arma.";
    if ((tipoArma === "carabina" || tipoArma === "espingarda") && !acaoArma) {
      return "Informe se a arma é semiautomática ou de repetição.";
    }
    if (!calibreEfetivo) return "Informe o calibre.";
    return "";
  }

  const isLoading = status.isPending;
  const data = status.data as any;
  const st: string = data?.status ?? "";
  const campanha = data?.campanha as { nome: string; mes: string; clube: string } | null;
  const semanas: SemanaPublica[] = (data?.semanas ?? []) as SemanaPublica[];
  const semanaEscolhida = semanas.find((s) => s.id === semanaId);

  return (
    <main className="mx-auto w-full max-w-2xl px-4 pb-10 pt-4 sm:px-5">
      <div className="tf-brand-band overflow-hidden rounded-[24px] shadow-[0_20px_38px_-22px_rgba(11,34,57,0.7)] ring-1 ring-white/10">
        <div className="flex items-center gap-3.5 px-5 py-4">
          <img
            src={tiroFacilLogoUrl}
            alt="Logo da Tiro Fácil"
            className="h-12 w-12 shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[var(--brand-orange)]"
          />
          <div className="min-w-0">
            <p className="font-[family-name:var(--font-display)] text-base font-extrabold tracking-[0.18em] text-white">
              TIRO <span className="text-[var(--brand-orange)]">FÁCIL</span>
            </p>
            <p className="mt-0.5 text-[13px] font-medium text-[#b9cbdc]">
              Campanha mensal de competição
            </p>
          </div>
        </div>
        <div aria-hidden="true" className="tf-gold-rule h-1 w-full" />
      </div>

      {isLoading && (
        <p className="mt-6 text-sm text-[var(--dim)]">Conferindo o seu link…</p>
      )}

      {!isLoading && doneMessage && (
        <section className={`${cardCls} mt-6`} aria-label="Inscrição feita">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Inscrição feita ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          {linkResultado && (
            <>
              <p className="mt-3 text-sm leading-relaxed">
                <strong>Passo 2 — depois da prova:</strong> abra o seu link
                pessoal e envie a pontuação com a foto do alvo. Guarde este
                link — ele só vale para a sua inscrição nesta prova.
              </p>
              <input
                readOnly
                value={linkResultado}
                aria-label="Seu link pessoal para enviar o resultado"
                onFocus={(e) => e.target.select()}
                className={`${inputCls} mt-3 text-sm`}
              />
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => void copiarLink()}
                  className={`${btnPrimaryCls} flex-1`}
                >
                  {copied ? "Link copiado ✓" : "Copiar link"}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Meu link para enviar o resultado da prova: ${linkResultado}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-[#06351b]"
                >
                  Enviar no meu WhatsApp
                </a>
              </div>
            </>
          )}
        </section>
      )}

      {!isLoading && !doneMessage && (st === "invalido" || st === "encerrada") && (
        <section className={`${cardCls} mt-6`} aria-label="Link indisponível">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {st === "encerrada" ? "Esta campanha já acabou" : "Link não encontrado"}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {st === "encerrada"
              ? "O mês desta campanha acabou. Acompanhe a próxima campanha do clube."
              : "Este link de campanha não é válido. Confira se você abriu o link completo que o instrutor enviou."}
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st === "ok" && campanha && (
        <>
          <section className={`${cardCls} mt-6`} aria-label="Sua inscrição">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              {campanha.nome}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {campanha.clube ? `${campanha.clube} • ` : ""}Mês {fmtMes(campanha.mes)} • 1º se inscreva, 2º depois da
              prova envie a sua pontuação e a foto do alvo pelo seu link pessoal.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label htmlFor="pc-semana" className="text-sm font-medium">Prova da semana</label>
                <select
                  id="pc-semana"
                  value={semanaId}
                  onChange={(e) => setSemanaId(Number(e.target.value))}
                  className={inputCls}
                >
                  <option value={0}>Escolha a prova da semana</option>
                  {semanas.map((s) => (
                    <option key={s.id} value={s.id} disabled={!s.aberta}>
                      {s.nome} — {fmtDataBR(s.data)}
                      {s.modalidade ? ` • ${s.modalidade}` : ""}
                      {s.aberta ? "" : " (prazo encerrado)"}
                    </option>
                  ))}
                </select>
                {semanaEscolhida && (
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    Envios até {fmtDataBR(semanaEscolhida.encerramento)}.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="pc-nome" className="text-sm font-medium">Nome completo</label>
                <input
                  id="pc-nome"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Carlos Mendes"
                  autoComplete="name"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pc-cr" className="text-sm font-medium">CR</label>
                <input
                  id="pc-cr"
                  value={cr}
                  onChange={(e) => setCr(e.target.value)}
                  placeholder="Ex.: 123456"
                  inputMode="text"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pc-arma" className="text-sm font-medium">Modelo da arma</label>
                <input
                  id="pc-arma"
                  value={armaModelo}
                  onChange={(e) => setArmaModelo(e.target.value)}
                  placeholder="Ex.: Pistola IWI Masada"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="pc-tipo" className="text-sm font-medium">Tipo da arma</label>
                <select
                  id="pc-tipo"
                  value={tipoArma}
                  onChange={(e) => {
                    setTipoArma(e.target.value);
                    setAcaoArma("");
                    setCalibre("");
                    setCalibreOutro("");
                  }}
                  className={inputCls}
                >
                  <option value="">Escolha o tipo da arma</option>
                  {TIPOS_ARMA.map((t: TipoArma) => (
                    <option key={t} value={t}>{ROTULO_TIPO[t]}</option>
                  ))}
                </select>
              </div>
              {(tipoArma === "carabina" || tipoArma === "espingarda") && (
                <div>
                  <label htmlFor="pc-acao" className="text-sm font-medium">Ação da arma</label>
                  <select
                    id="pc-acao"
                    value={acaoArma}
                    onChange={(e) => setAcaoArma(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Semiautomática ou repetição?</option>
                    <option value="semi">Semiautomática</option>
                    <option value="repeticao">
                      {tipoArma === "espingarda" ? "Repetição ou tiro simples" : "Repetição"}
                    </option>
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="pc-calibre" className="text-sm font-medium">Calibre</label>
                <select
                  id="pc-calibre"
                  value={calibre}
                  disabled={!tipoArma}
                  onChange={(e) => {
                    setCalibre(e.target.value);
                    setCalibreOutro("");
                  }}
                  className={inputCls}
                >
                  <option value="">{tipoArma ? "Escolha o calibre" : "Escolha o tipo da arma primeiro"}</option>
                  {tipoArma &&
                    CALIBRES_POR_TIPO[tipoArma as TipoArma].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  {tipoArma && <option value={CALIBRE_OUTRO}>{CALIBRE_OUTRO}</option>}
                </select>
              </div>
              {calibre === CALIBRE_OUTRO && (
                <div>
                  <label htmlFor="pc-calibre-outro" className="text-sm font-medium">Qual calibre?</label>
                  <input
                    id="pc-calibre-outro"
                    value={calibreOutro}
                    onChange={(e) => setCalibreOutro(e.target.value)}
                    placeholder="Ex.: .44-40"
                    className={inputCls}
                  />
                </div>
              )}
              {categoriaPrevia && (
                <p className="rounded-xl bg-[var(--bg)] px-4 py-3 text-sm">
                  Sua categoria:{" "}
                  <strong>
                    {categoriaPrevia === "Sem categoria"
                      ? "a confirmar pelo instrutor"
                      : categoriaPrevia}
                  </strong>
                </p>
              )}
            </div>
          </section>

          {error && (
            <p role="alert" className="mt-4 text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={submit.isPending}
            onClick={() => {
              const erro = validar();
              if (erro) {
                setError(erro);
                return;
              }
              setError("");
              submit.mutate();
            }}
            className={`${btnPrimaryCls} mt-4 w-full`}
          >
            {submit.isPending ? "Enviando…" : "Enviar inscrição"}
          </button>
          <p className="mt-3 text-center text-xs text-[var(--dim)]">
            Um CR vale uma inscrição por prova da semana.
          </p>

          <section className={`${cardCls} mt-4`} aria-label="Já me inscrevi">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Já me inscrevi — completar o resultado
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Perdeu o seu link pessoal? Escolha a prova e informe o seu CR
              para abrir o envio do resultado.
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <div>
                <label htmlFor="pc-busca-semana" className="text-sm font-medium">Prova da semana</label>
                <select
                  id="pc-busca-semana"
                  value={buscaSemanaId}
                  onChange={(e) => setBuscaSemanaId(Number(e.target.value))}
                  className={inputCls}
                >
                  <option value={0}>Escolha a prova da semana</option>
                  {semanas.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome} — {fmtDataBR(s.data)}
                      {s.modalidade ? ` • ${s.modalidade}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pc-busca-cr" className="text-sm font-medium">CR</label>
                <input
                  id="pc-busca-cr"
                  value={buscaCr}
                  onChange={(e) => setBuscaCr(e.target.value)}
                  placeholder="Ex.: 123456"
                  inputMode="text"
                  className={inputCls}
                />
              </div>
              {buscaError && (
                <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                  {buscaError}
                </p>
              )}
              <button
                type="button"
                disabled={buscando}
                onClick={() => void buscarLinkPessoal()}
                className={btnPrimaryCls}
              >
                {buscando ? "Buscando…" : "Abrir envio do resultado"}
              </button>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
