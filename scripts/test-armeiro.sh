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

# 3. Todos os modelos têm link para o manual oficial.
SEM_URL=$(grep -h 'manualUrl: ""' client/src/armeiro-*.ts | wc -l | tr -d ' ')
[ "$SEM_URL" = "0" ] || { echo "FALHOU: $SEM_URL modelos sem manualUrl"; exit 1; }

# 4. Aviso fixo de armeiro qualificado e busca de modelo na view.
grep -q "AVISO_ARMEIRO" "$VIEW" || { echo "FALHOU: aviso de armeiro qualificado ausente"; exit 1; }
grep -q "Troca de peça e desmontagem total, só por armeiro qualificado" "$SRC" || { echo "FALHOU: texto do aviso ausente em armeiro.ts"; exit 1; }
grep -q "Buscar arma" "$VIEW" || { echo "FALHOU: busca de modelo ausente na view"; exit 1; }

# 5. Guia ligada em App.tsx como 11ª guia, sem quebrar a barra.
grep -q '"armeiro"' client/src/App.tsx || { echo "FALHOU: guia armeiro ausente em App.tsx"; exit 1; }
grep -q "<ArmeiroView />" client/src/App.tsx || { echo "FALHOU: ArmeiroView não renderizada"; exit 1; }

# 6. No bundle compilado: guia e modelos dos dois níveis.
# (O texto do estado vazio continua no código, mas só aparece se a
# lista ficar vazia — por isso não se testa a ausência da string aqui.)
grep -q "Armeiro" "$BUNDLE" || { echo "FALHOU: 'Armeiro' ausente no bundle"; exit 1; }
for s in "imbel-ia2-556" "glock-g17-gen5" "boito-pump-g" "taurus-gx4" "winchester-1895" "cz-shadow-2" "iwi-jericho-941" "ruger-security-380" "mossberg-940-pro" "remington-870-dm"; do
  grep -q "$s" "$BUNDLE" || { echo "FALHOU: '$s' ausente no bundle"; exit 1; }
done
for s in "masada-9mm" "rt66-357" "puma-38spl" "pump-12-5862"; do
  grep -q "$s" "$BUNDLE" && { echo "FALHOU: '$s' ainda presente no bundle"; exit 1; }
done
echo "OK: guia do Armeiro — 80 modelos (Nível A + Nível B), 5117 linhas de peças."
