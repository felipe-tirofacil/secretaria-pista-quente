#!/bin/bash
# Regressão 2026-12-11: a logo do "Plano de treino" (guia Cursos) tem que
# ser uma arma — o ícone de halteres (Dumbbell) não pode voltar.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx

# 1. O componente de pistola existe e é usado no "Plano de treino".
grep -q "function PistolIcon" "$SRC" || { echo "FALHOU: PistolIcon ausente em App.tsx"; exit 1; }
grep -q 'label: "Plano de treino"' "$SRC" || { echo "FALHOU: seção Plano de treino ausente"; exit 1; }
grep -A2 'label: "Plano de treino"' "$SRC" | grep -q "PistolIcon" || { echo "FALHOU: Plano de treino não usa PistolIcon"; exit 1; }

# 2. O haltere não pode voltar como ícone do Plano de treino.
if grep -q "Icon: Dumbbell" "$SRC"; then
  echo "FALHOU: Dumbbell ainda usado como ícone de alguma seção"
  exit 1
fi

# 3. No bundle compilado, o desenho da pistola está presente (o path do
# guarda-mato é exclusivo do PistolIcon).
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"
grep -q "M8.5 9.5" "$BUNDLE" || { echo "FALHOU: path do PistolIcon ausente no bundle"; exit 1; }

echo "OK: Plano de treino com ícone de pistola"
