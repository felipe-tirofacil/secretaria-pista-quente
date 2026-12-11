// Guia do Armeiro — listas de peças extraídas dos manuais oficiais,
// 2026-12-11. NADA de diagrama desenhado (decisão do Felipe,
// 2026-12-11: ele não confia no desenho) e nenhuma imagem de manual
// reproduzida — só a lista digitada + link para o manual oficial.
//
// REGRA DO FELIPE (2026-12-11): "Muito ruim, quero que entre lá
// somente armas que tenha o detalhamento completo". Critério aplicado
// com rigor: só entra o modelo com lista completa peça por peça,
// conferida em fonte oficial, sem lacuna e sem nenhum dado
// pendente de confirmação. Se tiver lacuna, "a confirmar" ou fonte não oficial,
// sai.
//
// RESULTADO DA REVISÃO (2026-12-11): NENHUM dos 4 modelos do piloto
// passou no critério — todos foram removidos (ver
// ~/workspace/revisao-guia-armeiro.md para o motivo de cada um):
// - IWI Masada 9mm: o manual só traz 6 conjuntos, sem lista completa.
// - Taurus RT66 .357: fonte em cópias de terceiros, sem download
//   oficial localizado, sem códigos, manual genérico (não é do RT66).
// - CBC Puma .38 SPL: PDF oficial confirmado, mas sem códigos de peça,
//   2 quantidades "a confirmar" (itens 45 e 62G), nomes em português
//   traduzidos e sem revisão de armeiro, peso ausente no manual.
// - CBC Pump 12 (586.2): fonte em cópia de terceiros, modelo
//   descontinuado, PDF oficial fora do ar, capacidade "a confirmar".
// As 4 listas extraídas foram preservadas em
// ~/workspace/lista-pecas-*.md para reavaliação futura — nenhuma delas
// está mais na guia.
// STATUS: PARA REVISÃO DO FELIPE — não publicar sem a aprovação dele.

export type PecaArmeiro = { num: string; nome: string; original: string; codigo: string; qtd: string };
export type GrupoPecas = { titulo: string; pecas: PecaArmeiro[] };
export type ArmaArmeiro = {
  id: string; fabricante: string; tipo: string; modelo: string; nome: string;
  calibre: string; capacidade: string; cano: string; peso: string; comprimento: string;
  foto: string; manualTitulo: string; manualEdicao: string; manualUrl: string;
  manualUrlRotulo: string; fonteStatus: "oficial" | "copia-conferencia";
  fonteAviso: string; grupos: GrupoPecas[]; outrasPecasCitadas: string[];
};

export const AVISO_ARMEIRO =
  "Troca de peça e desmontagem total, só por armeiro qualificado. A desmontagem de 1º escalão (limpeza) pode ser feita pelo usuário conforme o manual; qualquer outra desmontagem pode anular a garantia e deve ser feita por armeiro qualificado.";

export const ARMAS_ARMEIRO: ArmaArmeiro[] = [];

// Total: 0 modelos — nenhum passou no critério de detalhamento completo.
