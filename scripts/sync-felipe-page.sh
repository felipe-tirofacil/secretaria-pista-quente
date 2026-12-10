#!/usr/bin/env bash
# Sincroniza a pagina premium de Felipe Cruz (artefato
# formulario-de-laudo-de-tiro-premium) para felipe-page/, que e o que o
# servidor serve em tirofacil.com.br/instrutorfelipecruz.
# Uso: bash scripts/sync-felipe-page.sh   (rode a partir da raiz do repo)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$HOME/workspace/ts-spaces/formulario-de-laudo-de-tiro-premium"
DEST="$ROOT/felipe-page"

[ -f "$SRC/index.html" ] || { echo "ERRO: artefato nao encontrado em $SRC"; exit 1; }

cp "$SRC/index.html" "$DEST/index.html"
mkdir -p "$DEST/assets"
# Copia so os assets referenciados pelo index.html (nada de arquivo morto).
grep -o 'assets/[A-Za-z0-9._-]*' "$SRC/index.html" | sort -u | while read -r rel; do
  cp "$SRC/$rel" "$DEST/$rel"
done
# Remove assets que deixaram de ser referenciados.
grep -o 'assets/[A-Za-z0-9._-]*' "$DEST/index.html" | sort -u > /tmp/felipe-page-refs.txt
find "$DEST/assets" -type f | while read -r f; do
  rel="assets/${f#"$DEST/assets/"}"
  grep -qx "$rel" /tmp/felipe-page-refs.txt || { echo "removendo asset nao referenciado: $rel"; rm "$f"; }
done
# Reescreve os caminhos relativos para o absoluto /instrutorfelipecruz/assets/*:
# servida em /instrutorfelipecruz (sem barra final), o navegador resolveria
# "assets/..." contra a raiz e bateria nos assets da pagina principal.
sed -i 's#src="assets/#src="/instrutorfelipecruz/assets/#g' "$DEST/index.html"

if grep -q "muse.ai" "$DEST/index.html"; then
  echo "ERRO: index.html contem link para muse.ai — revise antes de publicar."
  exit 1
fi
echo "Sincronizado. Mudancas:"
git -C "$ROOT" status --short felipe-page/ || true
