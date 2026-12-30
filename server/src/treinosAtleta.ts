// Registro de treino do atleta por modelo de prova (30/12/2026).
// Pontuação máxima de cada modelo, conferida com as regras em
// client/src/modelosProvas.ts — o servidor não confia no máximo que
// o aparelho mandar.
export const PONTUACAO_MAXIMA_MODELO: Record<string, number> = {
  "precisao-classica": 100,
  "serie-relampago": 50,
  "desafio-do-centro": 75,
  "duelo-silhueta": 100,
  "quatro-cores": 120,
  "caca-circulos": 55,
};

export function validarRegistroTreino(
  input: { modeloId?: unknown; data?: unknown; pontuacao?: unknown },
  hoje = new Date(),
): { erro: string } | { modeloId: string; data: string; pontuacao: number; pontuacaoMaxima: number } {
  const modeloId = String(input.modeloId ?? "");
  const pontuacaoMaxima = PONTUACAO_MAXIMA_MODELO[modeloId];
  if (!pontuacaoMaxima) return { erro: "Modelo de prova não encontrado." };
  const data = String(input.data ?? "");
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m) return { erro: "Informe a data do treino." };
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3]))
    return { erro: "Data do treino inválida." };
  const hojeData = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  if (d > hojeData) return { erro: "A data do treino não pode ser no futuro." };
  const bruto = typeof input.pontuacao === "string"
    ? input.pontuacao.trim().replace(",", ".")
    : input.pontuacao;
  const pontuacao = typeof bruto === "number" ? bruto : Number(bruto);
  if (bruto === "" || bruto == null || !Number.isFinite(pontuacao))
    return { erro: "Informe a pontuação do treino." };
  if (pontuacao < 0 || pontuacao > pontuacaoMaxima)
    return { erro: `A pontuação deste modelo vai de 0 a ${pontuacaoMaxima}.` };
  return { modeloId, data, pontuacao, pontuacaoMaxima };
}

export function publicRegistroTreino(r: any) {
  return {
    id: r.id, modeloId: r.modeloId, data: r.data,
    pontuacao: r.pontuacao, pontuacaoMaxima: r.pontuacaoMaxima,
    observacao: r.observacao ?? "",
    fotoUrl: r.fotoPath ? `/api/atleta/treinos/${r.id}/foto` : "",
    fotoNome: r.fotoNome ?? "",
  };
}

export const LIMITE_FOTOS_TREINO = 50;
export const TAMANHO_MAX_FOTO_TREINO = 300 * 1024;
export const PRECOS_ESPACO_EXTRA = { mensal: 9.9, anual: 59.9 } as const;
export function espacoExtraAtivo(row: { status?: string; pagoAte?: Date | null } | null | undefined, agora = new Date()) {
  return !!row && (row.status === "ativa" || row.status === "cancelada") && !!row.pagoAte && row.pagoAte.getTime() >= agora.getTime();
}
