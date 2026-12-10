#!/bin/bash
# Regressão 2026-12-10: assets importados no bundle DEVEM usar caminho absoluto
# ("/assets/..."). Caminho relativo ("./assets/...") quebra em rotas aninhadas
# (/despachante/<slug>): o SPA devolve index.html (200 text/html) e a imagem
# aparece quebrada (alt + "?") no celular/WhatsApp.
set -e
cd "$(dirname "$0")/.."
BUNDLE=$(ls client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"
if grep -q '"\./assets/' "$BUNDLE"; then
  echo "FALHOU: bundle contém referências relativas ./assets/"
  grep -o '"\./assets/[^"]*"' "$BUNDLE" | sort -u
  exit 1
fi
for f in despachante-capa despachante-perfil despachante-documentos; do
  ls client/dist/assets/$f-*.webp >/dev/null || { echo "FALHOU: $f ausente em dist/assets"; exit 1; }
done
grep -q '"/assets/despachante-capa-' "$BUNDLE" || { echo "FALHOU: capa sem caminho absoluto no bundle"; exit 1; }
grep -q '"/assets/despachante-perfil-' "$BUNDLE" || { echo "FALHOU: perfil sem caminho absoluto no bundle"; exit 1; }
echo "OK: 0 referências relativas; capa/perfil/documentos com caminho absoluto e presentes em dist/assets"
