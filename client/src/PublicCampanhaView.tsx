// Página pública da campanha mensal de competição: aberta pelo
// atirador a partir do link (?campanha=<token>), sem login. O link
// vale até o fim do mês da campanha e pode ser usado por todos os
// atiradores. Ele escolhe a prova da semana e se inscreve com nome,
// CR, modelo da arma e calibre — SEM CPF, por decisão do Felipe — e
// envia a foto do alvo (obrigatória) com a pontuação. A foto é
// comprimida antes do envio (máx. 1600px, JPEG 0,82, igual ao Termo),
// para não cair no 4G. A pontuação só entra no ranking depois que o
// instrutor aprova no painel.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { comprimirFotoDocumento } from "./comprimirFoto";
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
  const [pontos, setPontos] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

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
      if (!foto) throw new Error("Tire uma foto do seu alvo e anexe para enviar a pontuação.");
      return await api.submitPublicCampanhaInscricao({
        token,
        semanaId,
        nome: nome.trim(),
        cr: cr.trim(),
        armaModelo: armaModelo.trim(),
        calibre: calibreEfetivo,
        tipoArma,
        acaoArma,
        pontos: pontos.trim(),
        foto: await comprimirFotoDocumento(foto),
      });
    },
    onSuccess: (res: any) => {
      if (res?.ok) {
        setDoneMessage(res.message ?? "Inscrição enviada!");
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
    if (!pontos.trim()) return "Informe a sua pontuação.";
    if (!foto) return "Tire uma foto do seu alvo e anexe para enviar a pontuação.";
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
        <section className={`${cardCls} mt-6`} aria-label="Inscrição enviada">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Inscrição enviada ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            A sua pontuação entra no ranking depois que o instrutor conferir a foto do seu alvo e aprovar o envio.
          </p>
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
              {campanha.clube ? `${campanha.clube} • ` : ""}Mês {fmtMes(campanha.mes)} • Escolha a prova da semana,
              informe os seus dados e envie a foto do alvo com a sua pontuação.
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
              <div>
                <label htmlFor="pc-pontos" className="text-sm font-medium">Pontuação</label>
                <input
                  id="pc-pontos"
                  value={pontos}
                  onChange={(e) => setPontos(e.target.value)}
                  placeholder="Ex.: 95"
                  inputMode="decimal"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          <section className={`${cardCls} mt-4`} aria-label="Foto do alvo">
            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
              Foto do alvo
            </h3>
            <p className="mt-1 text-sm text-[var(--dim)]">
              Tire uma foto do seu alvo com os furos bem visíveis. A foto é a
              prova da sua pontuação: o instrutor confere a foto antes de
              aprovar o envio para o ranking.
            </p>
            <label
              htmlFor="pc-foto"
              className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
            >
              {foto ? `Foto escolhida: ${foto.name}` : "Tocar para tirar a foto do alvo"}
            </label>
            <input
              id="pc-foto"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
            />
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
        </>
      )}
    </main>
  );
}
