#!/bin/bash
# Regressão 2026-12-10: a guia "Processos" virou "Despachante" no singular
# na barra (pedido do Felipe, 10/12/2026 às 11:28 e 12:13) e a consulta de
# processos fica atrás do botão "Consulta de processos" dentro dela. Nada pode se perder: a mesma tela de
# sempre (clientes, última consulta automática, observação editável, botão
# Consultar, extensão, temporizador) continua existindo, só muda o rótulo e
# a entrada. A chave interna continua "processos" (API, estado e rotas não
# mudam) — só os rótulos visíveis mudam.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. Rótulo "Despachante" (singular, pedido do Felipe 10/12/2026 às 12:13)
# na barra de PC e na lista de guias; nada de "Processos" como rótulo.
grep -q 'processos: "Despachante"' "$SRC" || { echo "FALHOU: DESKTOP_TAB_LABELS sem Despachante"; exit 1; }
grep -q '\["processos", "Desp.", "Despachante", FileSearch\]' "$SRC" || { echo "FALHOU: ALL_TABS sem rótulo Despachante/Desp."; exit 1; }
if grep -q 'processos: "Processos"\|"Proc\.", "Processos"' "$SRC"; then
  echo "FALHOU: rótulo antigo 'Processos' ainda presente"
  exit 1
fi

# 2. Botão "Consulta de processos" dentro da guia, e a tela de consulta intacta.
grep -q 'function ProcessosView()' "$SRC" || { echo "FALHOU: wrapper ProcessosView sumiu"; exit 1; }
grep -q 'function ConsultaProcessosView()' "$SRC" || { echo "FALHOU: ConsultaProcessosView sumiu"; exit 1; }
grep -q 'Consulta de processos' "$SRC" || { echo "FALHOU: texto 'Consulta de processos' ausente"; exit 1; }
grep -q 'Voltar para Despachantes' "$SRC" || { echo "FALHOU: botão Voltar ausente"; exit 1; }
grep -q 'Última consulta' "$SRC" || { echo "FALHOU: campo Última consulta sumiu da tela"; exit 1; }
grep -q 'api.listProcessos' "$SRC" || { echo "FALHOU: listagem de clientes sumiu"; exit 1; }

# 3. No bundle compilado: rótulo novo, botão e tela de consulta.
for txt in "Despachantes" "Consulta de processos" "Última consulta"; do
  grep -q "$txt" "$BUNDLE" || { echo "FALHOU: '$txt' ausente no bundle"; exit 1; }
done
echo "OK: guia Despachantes com botão Consulta de processos"
