#!/bin/bash
# Regressão da barra de guias (atualizado 2026-12-11, navegação em 3 grupos
# no PC também, "exatamente igual do móbile", decisão do Felipe em
# 2026-12-11 16:40 — reverte a de 2026-12-10 de que o PC não mudava):
# - PC e celular: barra de 3 grupos em cima (Instrutor, Clube de Tiro,
#   Despachante) + barra inferior fixa só com as sub-guias do grupo ativo.
#   A barra antiga do PC com as 11 guias (DesktopTabBar) não existe mais.
# - Nenhuma guia pode sumir: toda guia está em exatamente um grupo.
#   Circulares NÃO é guia (foi para o rodapé da Guia do instrutor).
# - No PC a sub-guia "guia" aparece como "Guia do IAT"; no celular, "Guia".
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

# 2. A barra antiga do PC não existe mais.
if grep -q "DesktopTabBar\|DESKTOP_TAB_LABELS" "$SRC"; then
  echo "FALHOU: DesktopTabBar/DESKTOP_TAB_LABELS ainda presentes (o PC agora usa os 3 grupos, igual ao celular)"
  exit 1
fi

# 3. As 11 guias, na ordem, presentes em ALL_TABS.
for g in guia credenciamento estudos cursos clube processos pagina simulado marketing cacnews armeiro; do
  grep -q "\"$g\"" "$SRC" || { echo "FALHOU: guia '$g' ausente"; exit 1; }
done
for rotulo in "Guia" "Credenciamento" "Estudos" "Cursos" "Clube de Tiro" "Despachante" "Minha página" "Simulado" "Marketing" "CAC News" "Armeiro — lista de peças"; do
  grep -q "\"$rotulo\"" "$SRC" || { echo "FALHOU: rótulo '$rotulo' ausente"; exit 1; }
done

# 4. As duas barras valem no PC e no celular: nenhuma das duas pode ter
#    lg:hidden. A barra de grupos fica em cima; a inferior é fixa embaixo.
grep -q "MobileGroupBar" "$SRC" || { echo "FALHOU: barra de grupos sumiu (MobileGroupBar)"; exit 1; }
grep -q "MOBILE_GROUPS" "$SRC" || { echo "FALHOU: MOBILE_GROUPS ausente"; exit 1; }
grep -q "Guias do grupo selecionado" "$SRC" || { echo "FALHOU: barra inferior de sub-guias sumiu"; exit 1; }
grep -q 'className="mx-4 mt-4 sm:mx-5"' "$SRC" || { echo "FALHOU: barra de grupos com lg:hidden (tem que aparecer no PC também)"; exit 1; }
grep -q 'className="fixed inset-x-0 bottom-0 border-t border-\[#1e4258\] bg-\[#071a2e\] pb-safe shadow-\[0_-10px_28px_-14px_rgba(6,22,39,0.8)\]"' "$SRC" || { echo "FALHOU: barra inferior de sub-guias com lg:hidden (tem que ser fixa no PC também)"; exit 1; }
grep -q 'gridTemplateColumns: `repeat(${groupTabs.length}, minmax(0, 1fr))`' "$SRC" || {
  echo "FALHOU: barra inferior sem colunas dinâmicas (groupTabs.length)"
  exit 1
}
for grupo in '"instrutor"' '"clube"' '"despachante"'; do
  grep -q "key: $grupo" "$SRC" || { echo "FALHOU: grupo $grupo ausente em MOBILE_GROUPS"; exit 1; }
done

# 5. No PC a sub-guia "guia" é "Guia do IAT"; no celular continua "Guia".
grep -q 'Guia do IAT' "$SRC" || { echo "FALHOU: rótulo 'Guia do IAT' ausente (barra inferior no PC)"; exit 1; }
grep -q 'hidden lg:inline">Guia do IAT' "$SRC" || { echo "FALHOU: 'Guia do IAT' não está no span de PC da barra inferior"; exit 1; }

# 6. No bundle compilado: marcadores da navegação em 3 grupos + "Guia do
#    IAT", e nenhuma grade fixa de 9.
for marcador in "Grupos da Secretaria" "Guias do grupo selecionado" "Guia do IAT" "Credenciamento" "Clube de Tiro" "Minha página" "CAC News" "Armeiro"; do
  grep -q "$marcador" "$BUNDLE" || { echo "FALHOU: '$marcador' ausente no bundle"; exit 1; }
done
if grep -q "grid-cols-9" "$BUNDLE"; then
  echo "FALHOU: bundle contém grid-cols-9"
  exit 1
fi

echo "OK: PC e celular com 3 grupos em cima + sub-guias do grupo ativo embaixo; 'Guia do IAT' no PC"
