#!/bin/bash
# Guia do Armeiro (publicada em 2026-12-11, a pedido do Felipe:
# Nível A + Nível B, 80 modelos aprovados no garimpo, 5.117 linhas de
# peças). REGRA DO FELIPE — só entram modelos com detalhamento completo
# peça por peça, conferido no manual oficial. Os 4 modelos do laudo
# (Masada, RT66, Puma, Pump 12 586.2) continuam FORA.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/armeiro.ts
VIEW=client/src/ArmeiroView.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. 80 modelos, 5.117 linhas de peças, nos arquivos gerados.
MODELOS=$(grep -h '^    id: "' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$MODELOS" = "80" ] || { echo "FALHOU: esperado 80 modelos, achei $MODELOS"; exit 1; }
PECAS=$(grep -h 'num: "' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$PECAS" = "5117" ] || { echo "FALHOU: esperado 5117 linhas de peças, achei $PECAS"; exit 1; }
echo "modelos: $MODELOS · linhas de peças: $PECAS"

# 2. Os 4 modelos excluídos não podem estar presentes.
for mid in "masada-9mm" "rt66-357" "puma-38spl" "pump-12-5862"; do
  grep -q "id: \"$mid\"" client/src/armeiro-*.ts && { echo "FALHOU: modelo excluído $mid presente"; exit 1; }
done
grep -q 'qtd: "a confirmar"' client/src/armeiro-*.ts && { echo "FALHOU: 'a confirmar' presente nos dados"; exit 1; }

# 3b. Fotos oficiais (decisão do Felipe, 2026-12-11, assumindo o risco):
# 73/80 modelos com fotoUrl oficial; 7 sem foto oficial acessível.
COM_FOTO=$(grep -h 'fotoUrl: "http' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$COM_FOTO" = "73" ] || { echo "FALHOU: esperado 73 modelos com foto oficial, achei $COM_FOTO"; exit 1; }
SEM_FOTO=$(grep -h 'fotoUrl: ""' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$SEM_FOTO" = "7" ] || { echo "FALHOU: esperado 7 modelos sem foto, achei $SEM_FOTO"; exit 1; }
for mid in "cbc-nitro-x-six" "taurus-856ul-hammerless" "taurus-txm-57" "mossberg-715p" "mossberg-mvp-small-action-556" "remington-870-dm" "ruger-new-model-flat-top-blackhawk"; do
  grep -q "id: \"$mid\"" client/src/armeiro-*.ts || { echo "FALHOU: modelo sem foto $mid sumiu dos dados"; exit 1; }
done
# Toda fotoUrl tem crédito/fonte, e o botão da vista explodida existe.
COM_FONTE=$(grep -h 'fotoFonte: "' client/src/armeiro-*.ts | grep -vc 'fotoFonte: ""' | tr -d ' ')
[ "$COM_FONTE" = "73" ] || { echo "FALHOU: esperado 73 modelos com fotoFonte, achei $COM_FONTE"; exit 1; }
grep -q "Ver vista explodida no manual oficial" "$VIEW" || { echo "FALHOU: botão da vista explodida ausente na view"; exit 1; }
# Nenhum manualUrl truncado (os 3 casos com ")" no nome do arquivo:
# A300 "(Web).pdf" e 870 DM "(REV 0426).pdf" — o gerador antigo cortava
# a URL no primeiro ")". Nem todos terminam em .pdf (Glock .ashx, Ruger
# fetch.php são URLs válidas), então o teste é só contra o truncamento.
grep -h 'manualUrl: "' client/src/armeiro-*.ts | grep -E '\(Web"$|\(REV%200426"$|\.\.\.' && { echo "FALHOU: manualUrl truncado"; exit 1; }
grep -h 'manualUrl: ".*(Web)\.pdf"' client/src/armeiro-*.ts | wc -l | tr -d ' ' | grep -q '^2$' || { echo "FALHOU: links A300 não corrigidos"; exit 1; }
grep -q 'manualUrl: "https://remarms.com/sites/default/files/2026%20Revised%20Historical%20OMs/Model%20870%20DM%20(REV%200426).pdf"' client/src/armeiro-*.ts || { echo "FALHOU: link 870 DM não corrigido"; exit 1; }
echo "fotos oficiais: $COM_FOTO com foto, $SEM_FOTO sem foto (Foto em breve)"
SEM_URL=$(grep -h 'manualUrl: ""' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$SEM_URL" = "0" ] || { echo "FALHOU: $SEM_URL modelos sem manualUrl"; exit 1; }

# 4. Aviso fixo de armeiro qualificado e busca de modelo na view.
grep -q "AVISO_ARMEIRO" "$VIEW" || { echo "FALHOU: aviso de armeiro qualificado ausente"; exit 1; }
grep -q "Troca de peça e desmontagem total, só por armeiro qualificado" "$SRC" || { echo "FALHOU: texto do aviso ausente em armeiro.ts"; exit 1; }
grep -q "Buscar arma" "$VIEW" || { echo "FALHOU: busca de modelo ausente na view"; exit 1; }

# 4b. Anexar Manual + marcas como categorias + visual limpo (pedido do
# Felipe, 11/12/2026): botão "Anexar Manual" com os dois textos exatos,
# modelos agrupados por marca (TAURUS, IMBEL, GLOCK...) e rota de envio
# para revisão (não publica direto).
grep -q "Anexar Manual" "$VIEW" || { echo "FALHOU: botão 'Anexar Manual' ausente na view"; exit 1; }
grep -q "Caso tenha mais armas pra adicionar aqui, só anexar o documento" "$VIEW" || { echo "FALHOU: texto do Anexar Manual ausente"; exit 1; }
grep -q "Alguns manuais estão em inglês pois é o que o fabricante fornece" "$VIEW" || { echo "FALHOU: aviso de manual em inglês ausente"; exit 1; }
grep -q "fabricante.toUpperCase()" "$VIEW" || { echo "FALHOU: agrupamento por marca ausente na view"; exit 1; }
grep -q '"/api/armeiro/manual"' server/src/routes.ts || { echo "FALHOU: rota /api/armeiro/manual ausente no servidor"; exit 1; }
grep -q "pendentes.jsonl" server/src/routes.ts || { echo "FALHOU: registro de revisão (pendentes.jsonl) ausente no servidor"; exit 1; }
grep -q "anexarManualArmeiro" client/src/api.ts || { echo "FALHOU: api.anexarManualArmeiro ausente"; exit 1; }
# 15 marcas distintas nos dados (Taurus, Boito, IMBEL, Mossberg, CBC,
# Ruger, Glock, Beretta, Rossi, IWI, CZ, Winchester, Springfield
# Armory, Remington, Canik).
MARCAS=$(grep -hoP 'fabricante: "[^"]+"' client/src/armeiro-*.ts | sort -u | wc -l | tr -d ' ')
[ "$MARCAS" = "15" ] || { echo "FALHOU: esperado 15 marcas, achei $MARCAS"; exit 1; }
echo "anexar manual + 15 marcas como categorias OK"

# 5. Guia ligada em App.tsx como 11ª guia, sem quebrar a barra.
grep -q '"armeiro"' client/src/App.tsx || { echo "FALHOU: guia armeiro ausente em App.tsx"; exit 1; }
grep -q "<ArmeiroView />" client/src/App.tsx || { echo "FALHOU: ArmeiroView não renderizada"; exit 1; }

# 6. No bundle compilado: guia e modelos dos dois níveis.
# (O texto do estado vazio continua no código, mas só aparece se a
# lista ficar vazia — por isso não se testa a ausência da string aqui.)
grep -q "Armeiro" "$BUNDLE" || { echo "FALHOU: 'Armeiro' ausente no bundle"; exit 1; }
grep -q "Ver vista explodida no manual oficial" "$BUNDLE" || { echo "FALHOU: botão da vista explodida ausente no bundle"; exit 1; }
grep -q "Anexar Manual" "$BUNDLE" || { echo "FALHOU: botão 'Anexar Manual' ausente no bundle"; exit 1; }
grep -q "Alguns manuais estão em inglês" "$BUNDLE" || { echo "FALHOU: aviso de manual em inglês ausente no bundle"; exit 1; }
grep -q "Caso tenha mais armas pra adicionar aqui" "$BUNDLE" || { echo "FALHOU: texto do Anexar Manual ausente no bundle"; exit 1; }
grep -q "fotoUrl" "$BUNDLE" || { echo "FALHOU: 'fotoUrl' ausente no bundle"; exit 1; }
for s in "imbel-ia2-556" "glock-g17-gen5" "boito-pump-g" "taurus-gx4" "winchester-1895" "cz-shadow-2" "iwi-jericho-941" "ruger-security-380" "mossberg-940-pro" "remington-870-dm"; do
  grep -q "$s" "$BUNDLE" || { echo "FALHOU: '$s' ausente no bundle"; exit 1; }
done
for s in "masada-9mm" "rt66-357" "puma-38spl" "pump-12-5862"; do
  grep -q "$s" "$BUNDLE" && { echo "FALHOU: '$s' ainda presente no bundle"; exit 1; }
done
echo "OK: guia do Armeiro — 80 modelos (Nível A + Nível B), 5117 linhas de peças."
