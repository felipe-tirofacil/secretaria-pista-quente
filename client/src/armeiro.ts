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
// PUBLICADO EM 2026-12-11, a pedido do Felipe ("Publique pra eu ver" +
// "publique o Nível B TAMBÉM"): 80 modelos aprovados no garimpo —
// 31 do Nível A (lista completa COM códigos) + 49 do Nível B
// (lista completa numerada, sem códigos — o manual do fabricante
// não publica códigos). FOTOS (decisão do Felipe, 2026-12-11, assumindo
// o risco): foto oficial da arma montada na capa de cada modelo, direto
// do site oficial do fabricante (fotoUrl, com crédito em fotoFonte);
// 73/80 têm foto, 7 sem foto oficial acessível ficam "Foto em breve".
// Os 4 modelos do laudo dele continuam FORA:
// Masada (só 6 conjuntos), RT66 (sem PDF oficial), Puma (sem códigos,
// 2 quantidades "a confirmar") e Pump 12 586.2 (descontinuada, PDF fora
// do ar). Dados gerados por scripts/gerar-armeiro.py a partir de
// ~/workspace/lista-pecas-*.md — ver ~/workspace/revisao-guia-armeiro.md.

import { ARMAS_ARMEIRO_IMBEL } from "./armeiro-imbel";
import { ARMAS_ARMEIRO_BOITO } from "./armeiro-boito";
import { ARMAS_ARMEIRO_CBC_ROSSI } from "./armeiro-cbc-rossi";
import { ARMAS_ARMEIRO_TAURUS } from "./armeiro-taurus";
import { ARMAS_ARMEIRO_OUTROS } from "./armeiro-outros";

export type PecaArmeiro = { num: string; nome: string; original: string; codigo: string; qtd: string };
export type GrupoPecas = { titulo: string; pecas: PecaArmeiro[] };
export type ArmaArmeiro = {
  id: string; fabricante: string; tipo: string; modelo: string; nome: string;
  calibre: string; capacidade: string; cano: string; peso: string; comprimento: string;
  foto: string; fotoUrl: string; fotoFonte: string; manualTitulo: string; manualEdicao: string; manualUrl: string;
  manualUrlRotulo: string; fonteStatus: "oficial" | "copia-conferencia";
  fonteAviso: string; grupos: GrupoPecas[]; outrasPecasCitadas: string[];
};

export const AVISO_ARMEIRO =
  "Troca de peça e desmontagem total, só por armeiro qualificado. A desmontagem de 1º escalão (limpeza) pode ser feita pelo usuário conforme o manual; qualquer outra desmontagem pode anular a garantia e deve ser feita por armeiro qualificado.";

export const ARMAS_ARMEIRO: ArmaArmeiro[] = [
  ...ARMAS_ARMEIRO_IMBEL,
  ...ARMAS_ARMEIRO_BOITO,
  ...ARMAS_ARMEIRO_CBC_ROSSI,
  ...ARMAS_ARMEIRO_TAURUS,
  ...ARMAS_ARMEIRO_OUTROS,
];
