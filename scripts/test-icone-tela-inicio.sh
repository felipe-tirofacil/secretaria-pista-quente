#!/bin/bash
# Ícone de tela de início do iPhone (11/12/2026): o iPhone mostrava um
# quadrado cinza com "S" ao "Adicionar à Tela de Início" porque não havia
# apple-touch-icon. Este teste cobra: arquivos em client/public/ com os
# tamanhos certos e fundo opaco, tags no HTML gerado e nas páginas
# estáticas (principal e premium) e arquivos copiados para client/dist/.
set -e
cd "$(dirname "$0")/.."

python3 - <<'PY'
from PIL import Image
for path, size in [("client/public/apple-touch-icon.png", 180),
                   ("client/public/icon-192.png", 192),
                   ("client/public/icon-512.png", 512)]:
    im = Image.open(path)
    assert im.size == (size, size), f"{path}: {im.size} != {size}x{size}"
    assert im.getpixel((0, 0)) == (10, 22, 40), f"{path}: canto nao e azul-marinho opaco"
print("icones ok: 180/192/512, fundo azul-marinho opaco")
PY

grep -q '"name": "Secretaria Pista Quente"' client/public/manifest.webmanifest
grep -q '"/icon-512.png"' client/public/manifest.webmanifest

for f in client/build.mjs client/index.html main-page/index.html felipe-page/index.html; do
  grep -q 'rel="apple-touch-icon" href="/apple-touch-icon.png"' "$f" || { echo "falta apple-touch-icon em $f"; exit 1; }
  grep -q 'rel="manifest" href="/manifest.webmanifest"' "$f" || { echo "falta manifest em $f"; exit 1; }
done
grep -q 'apple-mobile-web-app-capable' client/build.mjs
grep -q 'apple-mobile-web-app-title" content="Secretaria Pista Quente"' client/build.mjs

bun run build:client > /tmp/build-icone-tela-inicio.log 2>&1
for f in apple-touch-icon.png icon-192.png icon-512.png manifest.webmanifest; do
  [ -f "client/dist/$f" ] || { echo "falta client/dist/$f apos o build"; exit 1; }
done
grep -q 'rel="apple-touch-icon" href="/apple-touch-icon.png"' client/dist/index.html
grep -q 'rel="manifest" href="/manifest.webmanifest"' client/dist/index.html
echo "icone-tela-inicio ok"
