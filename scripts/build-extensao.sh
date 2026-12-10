#!/usr/bin/env bash
# Empacota a extensão do Chrome "Tiro Fácil — Consulta de Processos".
# Uso: ./scripts/build-extensao.sh
# Gera extension/tiro-facil-processos.zip a partir de extension/
# (manifest.json, background.js, content-*.js, popup.* e README.md).
# O zip é servido em /extensao/tiro-facil-processos.zip para instalar
# carregando descompactada no Chrome. Não há credencial no zip.
set -eu
cd "$(dirname "$0")/.."
EXT=extension
ZIP="$EXT/tiro-facil-processos.zip"
python3 -c "import json, re; m=json.load(open('$EXT/manifest.json')); assert m['manifest_version']==3, 'manifest_version'; assert 'tabs' in m['permissions']; src=open('$EXT/background.js').read(); src=re.sub(r'//.*', '', src); src=re.sub(r'/\*.*?\*/', '', src, flags=re.S); assert 'chrome.windows.create' not in src, 'janelinha proibida'; print('manifest ok:', m['name'], m['version'])"
for f in manifest.json background.js content-secretaria.js content-gov.js popup.html popup.js README.md icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png; do
  test -f "$EXT/$f" || { echo "FALTA: $EXT/$f"; exit 1; }
done
for f in background.js content-secretaria.js content-gov.js popup.js; do
  node --check "$EXT/$f" || { echo "JS inválido: $EXT/$f"; exit 1; }
done
# A extensão nunca persiste credencial nem usa janelinha: verifica o
# código sem os comentários (que citam as proibições para explicar).
python3 -c "
import glob, re
for f in glob.glob('$EXT/*.js'):
    src = open(f).read()
    src = re.sub(r'//.*', '', src)
    src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    assert 'chrome.storage.' not in src, f'chrome.storage em {f}'
    assert 'chrome.windows.create' not in src, f'janelinha em {f}'
print('codigo limpo: sem chrome.storage, sem janelinha')
"
rm -f "$ZIP"
cd "$EXT" && zip -q -X tiro-facil-processos.zip manifest.json background.js content-secretaria.js content-gov.js popup.html popup.js README.md icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png && cd ..
ls -l "$ZIP"
unzip -l "$ZIP"
echo "OK: $ZIP pronto para instalar (chrome://extensions > Carregar sem compactação) ou enviar à Chrome Web Store."
