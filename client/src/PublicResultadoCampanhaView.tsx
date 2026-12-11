// Passo 2 da campanha mensal de competição: o atirador abre o link
// pessoal (/?resultado=<token>) depois da prova e envia a pontuação
// com a foto do alvo (obrigatória), até o encerramento da semana. Sem
// login. O link é único por inscrição e vale só para aquela prova —
// sem CPF em lugar nenhum. A foto é comprimida antes do envio (máx.
// 1600px, JPEG 0,82, igual ao Termo), para não cair no 4G.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { comprimirFotoDocumento } from "./comprimirFoto";
import { fmtDataBR } from "./rankingRegionais";
import tiroFacilLogoUrl from "./assets/tiro-facil-logo.png";

const cardCls =
  "tf-card-sm rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[0_1px_2px_rgba(11,34,57,0.05),0_12px_28px_-18px_rgba(11,34,57,0.35)]";
const inputCls =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base shadow-sm outline-none transition-shadow focus:border-[var(--brand-orange)] focus:ring-2 focus:ring-[var(--brand-orange)]/40";
const btnPrimaryCls =
  "flex items-center justify-center gap-2 rounded-xl bg-[#0b2239] px-4 py-3 text-center font-[family-name:var(--font-display)] text-sm font-bold text-white disabled:opacity-60 dark:bg-[var(--brand-orange)] dark:text-[#0b2239]";

export function PublicResultadoCampanhaView({ token }: { token: string }) {
  const [pontos, setPontos] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  const status = useQuery({
    queryKey: ["campanha-resultado", token],
    queryFn: () => api.getPublicResultado(token),
  });

  const submit = useMutation({
    mutationFn: async () => {
      if (!foto) throw new Error("Tire uma foto do seu alvo e anexe para enviar a pontuação.");
      return await api.submitPublicResultado({
        token,
        pontos: pontos.trim(),
        foto: await comprimirFotoDocumento(foto),
      });
    },
    onSuccess: (res: any) => {
      if (res?.ok) {
        setDoneMessage(res.message ?? "Resultado enviado!");
      } else {
        setError(res?.message ?? "Não foi possível enviar o resultado.");
      }
    },
    onError: (e) =>
      setError(
        e instanceof Error && e.message
          ? e.message
          : "Não foi possível enviar o resultado. Tente de novo.",
      ),
  });

  function validar(): string {
    if (!pontos.trim()) return "Informe a sua pontuação.";
    if (!foto) return "Tire uma foto do seu alvo e anexe para enviar a pontuação.";
    return "";
  }

  const isLoading = status.isPending;
  const data = status.data as any;
  const st: string = data?.status ?? "";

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
        <section className={`${cardCls} mt-6`} aria-label="Resultado enviado">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            Resultado enviado ✓
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed">{doneMessage}</p>
          <p className="mt-2 text-sm text-[var(--dim)]">
            A sua pontuação entra no ranking depois que o instrutor conferir a foto do seu alvo e aprovar o envio.
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && (st === "invalido" || st === "encerrado" || st === "ja_enviado") && (
        <section className={`${cardCls} mt-6`} aria-label="Link indisponível">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
            {st === "encerrado"
              ? "O prazo desta prova já acabou"
              : st === "ja_enviado"
                ? "Resultado já enviado"
                : "Link não encontrado"}
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {st === "encerrado"
              ? "O prazo de envio desta prova já acabou. Acompanhe a próxima prova da campanha."
              : st === "ja_enviado"
                ? "O resultado desta prova já foi enviado. Se precisar corrigir, peça ao instrutor para rejeitar o envio anterior."
                : "Este link não é válido. Confira se você abriu o link completo que recebeu ao se inscrever."}
          </p>
        </section>
      )}

      {!isLoading && !doneMessage && st === "ok" && data && (
        <>
          <section className={`${cardCls} mt-6`} aria-label="Enviar o resultado">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-extrabold">
              {data.campanhaNome}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {data.nome} • {data.semanaNome} — {fmtDataBR(data.data)}
              {data.categoria ? ` • ${data.categoria}` : ""}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">
              Envios até {fmtDataBR(data.encerramento)}.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label htmlFor="pr-pontos" className="text-sm font-medium">Pontuação</label>
                <input
                  id="pr-pontos"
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
              htmlFor="pr-foto"
              className="mt-3 block cursor-pointer rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-center text-sm font-semibold"
            >
              {foto ? `Foto escolhida: ${foto.name}` : "Tocar para tirar a foto do alvo"}
            </label>
            <input
              id="pr-foto"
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
            {submit.isPending ? "Enviando…" : "Enviar resultado"}
          </button>
        </>
      )}
    </main>
  );
}
