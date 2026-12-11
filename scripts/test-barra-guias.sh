#!/bin/bash
# Regressão da barra de guias (atualizado 2026-12-11, navegação mobile em
# 3 grupos, prévia aprovada pelo Felipe):
# - PC não muda: as 11 guias numa só linha, grade dinâmica
#   (ALL_TABS.length). Quando a 10ª guia (Processos) entrou, a grade
#   travada em grid-cols-9 empurrou "Circulares" para uma segunda linha
#   sozinha (foto do Felipe, 10/12/2026) — nunca mais grade fixa.
# - Celular: barra de 3 grupos em cima (Instrutor, Clube de Tiro,
#   Despachante) + barra inferior só com as sub-guias do grupo ativo.
#   Nenhuma guia pode sumir: toda guia está em exatamente um grupo.
#   Circulares NÃO é guia (foi para o rodapé da Guia do instrutor).
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. Nenhum grid fixo de 9 colunas.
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
for g in guia credenciamento estudos cursos clube processos pagina simulado marketing cacnews armeiro; do
  grep -q "\"$g\"" "$SRC" || { echo "FALHOU: guia '$g' ausente"; exit 1; }
done
for rotulo in "Guia" "Credenciamento" "Estudos" "Cursos" "Clube de Tiro" "Despachante" "Minha página" "Simulado" "Marketing" "CAC News" "Armeiro — lista de peças"; do
  grep -q "\"$rotulo\"" "$SRC" || { echo "FALHOU: rótulo '$rotulo' ausente"; exit 1; }
done
grep -q 'processos: "Despachante"' "$SRC" || { echo "FALHOU: rótulo de PC da guia processos não é 'Despachante'"; exit 1; }

# 4. Celular: barra de 3 grupos (lg:hidden) + barra inferior do grupo ativo.
grep -q "MobileGroupBar" "$SRC" || { echo "FALHOU: barra de grupos do celular sumiu (MobileGroupBar)"; exit 1; }
grep -q "MOBILE_GROUPS" "$SRC" || { echo "FALHOU: MOBILE_GROUPS ausente"; exit 1; }
grep -q "Guias do grupo selecionado" "$SRC" || { echo "FALHOU: barra inferior de sub-guias sumiu"; exit 1; }
grep -q 'gridTemplateColumns: `repeat(${groupTabs.length}, minmax(0, 1fr))`' "$SRC" || {
  echo "FALHOU: barra inferior do celular sem colunas dinâmicas (groupTabs.length)"
  exit 1
}
for grupo in '"instrutor"' '"clube"' '"despachante"'; do
  grep -q "key: $grupo" "$SRC" || { echo "FALHOU: grupo $grupo ausente em MOBILE_GROUPS"; exit 1; }
done

# 5. No bundle compilado: marcadores da navegação mobile + rótulos de PC,
#    e nenhuma grade fixa de 9.
for marcador in "Grupos da Secretaria" "Guias do grupo selecionado" "Credenciamento" "Clube de Tiro" "Minha página" "CAC News" "Armeiro"; do
  grep -q "$marcador" "$BUNDLE" || { echo "FALHOU: '$marcador' ausente no bundle"; exit 1; }
done
if grep -q "grid-cols-9" "$BUNDLE"; then
  echo "FALHOU: bundle contém grid-cols-9"
  exit 1
fi

echo "OK: barra de PC dinâmica com as 11 guias numa só linha; celular com 3 grupos + sub-guias do grupo ativo"
