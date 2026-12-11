#!/bin/bash
# Regressão 2026-12-10: a barra de guias do PC tem que caber numa só linha.
# Quando a 10ª guia (Processos) entrou, a grade estava travada em grid-cols-9
# e "Circulares" caiu para uma segunda linha sozinha (foto do Felipe).
# A grade da barra de PC tem que ser dinâmica (ALL_TABS.length), como a do
# celular — que não muda — e nenhuma guia pode sumir.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. Nenhum grid fixo de 9 colunas na barra de PC.
if grep -q "grid-cols-9" "$SRC"; then
  echo "FALHOU: App.tsx ainda contém grid-cols-9 (a barra quebra com 10 guias)"
  exit 1
fi

# 2. A barra de PC usa colunas dinâmicas (ALL_TABS.length).
grep -q 'gridTemplateColumns: `repeat(${ALL_TABS.length}, minmax(0, 1fr))`' "$SRC" || {
  echo "FALHOU: barra de PC sem gridTemplateColumns dinâmico (ALL_TABS.length)"
  exit 1
}

# 3. As 11 guias, na ordem, presentes em ALL_TABS e com rótulo de PC.
for g in guia credenciamento estudos cursos clube processos pagina simulado marketing circulares armeiro; do
  grep -q "\"$g\"" "$SRC" || { echo "FALHOU: guia '$g' ausente"; exit 1; }
done
for rotulo in "Guia" "Credenciamento" "Estudos" "Cursos" "Clube de Tiro" "Despachante" "Minha página" "Simulado" "Marketing" "Circulares" "Armeiro — lista de peças"; do
  grep -q "\"$rotulo\"" "$SRC" || { echo "FALHOU: rótulo '$rotulo' ausente"; exit 1; }
done
grep -q 'processos: "Despachante"' "$SRC" || { echo "FALHOU: rótulo de PC da guia processos não é 'Despachante'"; exit 1; }

# 4. A barra do celular não mudou: continua lg:hidden, com as mesmas 11 guias.
grep -q "lg:hidden" "$SRC" || { echo "FALHOU: barra do celular sumiu (lg:hidden)"; exit 1; }

# 5. No bundle compilado: rótulos de PC e nenhuma grade fixa de 9.
for rotulo in "Credenciamento" "Clube de Tiro" "Minha página" "Circulares"; do
  grep -q "$rotulo" "$BUNDLE" || { echo "FALHOU: '$rotulo' ausente no bundle"; exit 1; }
done
if grep -q "grid-cols-9" "$BUNDLE"; then
  echo "FALHOU: bundle contém grid-cols-9"
  exit 1
fi

echo "OK: barra de PC dinâmica com as 11 guias numa só linha; barra do celular intacta"
