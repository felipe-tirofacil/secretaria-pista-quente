#!/bin/bash
# Regressão 2026-12-10: a guia "Processos" virou "Despachante" no singular
# na barra (pedido do Felipe, 10/12/2026 às 11:28 e 12:13) e a consulta de
# processos fica atrás do botão "Consulta de processos" dentro dela. Nada pode se perder: a mesma tela de
# sempre (clientes, última consulta automática, observação editável, botão
# Consultar, extensão, temporizador) continua existindo, só muda o rótulo e
# a entrada. A chave interna continua "processos" (API, estado e rotas não
# mudam) — só os rótulos visíveis mudam.
# Layout (pedido do Felipe, 10/12/2026): a guia Despachante usa o MESMO
# layout do painel da guia Clube de Tiro ("Painel do clube") — menu
# "Painel do despachante" com as 2 ferramentas, mesmo cartão (cursoCardCls),
# mesmos botões do clube e "Voltar ao menu do painel".
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. Rótulo "Despachante" (singular, pedido do Felipe 10/12/2026 às 12:13)
# na lista de guias; nada de "Processos" como rótulo. (A barra antiga do
# PC com os rótulos por guia não existe mais desde 2026-12-11: PC e celular
# usam os 3 grupos, e a sub-guia aparece como "Despachante" no grupo.)
grep -q '\["processos", "Desp.", "Despachante", FileSearch\]' "$SRC" || { echo "FALHOU: ALL_TABS sem rótulo Despachante/Desp."; exit 1; }
if grep -q 'processos: "Processos"\|"Proc\.", "Processos"' "$SRC"; then
  echo "FALHOU: rótulo antigo 'Processos' ainda presente"
  exit 1
fi

# 2. Botão "Consulta de processos" dentro da guia, e a tela de consulta intacta.
grep -q 'function ProcessosView()' "$SRC" || { echo "FALHOU: wrapper ProcessosView sumiu"; exit 1; }
grep -q 'function ConsultaProcessosView(' "$SRC" || { echo "FALHOU: ConsultaProcessosView sumiu"; exit 1; }
grep -q 'function TermoAutorizacaoGovView(' "$SRC" || { echo "FALHOU: TermoAutorizacaoGovView sumiu"; exit 1; }
grep -q 'Consulta de processos' "$SRC" || { echo "FALHOU: texto 'Consulta de processos' ausente"; exit 1; }
grep -q 'Voltar ao menu do painel' "$SRC" || { echo "FALHOU: botão Voltar ao menu do painel ausente"; exit 1; }
grep -q 'Última consulta' "$SRC" || { echo "FALHOU: campo Última consulta sumiu da tela"; exit 1; }
grep -q 'api.listProcessos' "$SRC" || { echo "FALHOU: listagem de clientes sumiu"; exit 1; }

# 2b. Layout igual ao painel do clube (pedido do Felipe, 10/12/2026):
# menu "Painel do despachante", aviso de nenhuma ferramenta aberta, e as
# duas ferramentas como seções no mesmo cartão do clube; nada do botão
# antigo "Voltar para Despachante(s)" (tela separada) pode restar.
grep -q 'Painel do despachante' "$SRC" || { echo "FALHOU: menu 'Painel do despachante' ausente"; exit 1; }
grep -q 'Nenhuma ferramenta aberta' "$SRC" || { echo "FALHOU: aviso de nenhuma ferramenta aberta ausente"; exit 1; }
grep -q 'despachanteMenuItems' "$SRC" || { echo "FALHOU: itens do menu do painel do despachante sumiram"; exit 1; }
grep -q 'Contrato / Termo de autorização' "$SRC" || { echo "FALHOU: ferramenta Termo de autorização ausente do menu"; exit 1; }
if grep -q 'Voltar para Despachante' "$SRC"; then
  echo "FALHOU: botão antigo 'Voltar para Despachante(s)' ainda presente"
  exit 1
fi

# 3. No bundle compilado: rótulo novo, botão e tela de consulta.
for txt in "Despachantes" "Consulta de processos" "Última consulta" "Painel do despachante" "Voltar ao menu do painel" "Contrato / Termo de autorização" "Nenhuma ferramenta aberta"; do
  grep -q "$txt" "$BUNDLE" || { echo "FALHOU: '$txt' ausente no bundle"; exit 1; }
done
echo "OK: guia Despachantes com botão Consulta de processos"
