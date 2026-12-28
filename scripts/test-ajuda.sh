#!/bin/bash
# Regressão 2026-12-11: botão flutuante de Ajuda em todas as guias.
# O botão abre o painel com como usar cada ferramenta e o formulário do
# SAC (bug / correção de informação / sugestão de melhoria) para
# suporte@tirofacil.com.br.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
API=client/src/api.ts
ROUTES=server/src/routes.ts
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. Botão flutuante renderizado na área do assinante (depois do main).
grep -q "<AjudaButton />" "$SRC" || { echo "FALHOU: <AjudaButton /> não renderizado no App"; exit 1; }
grep -q "fixed bottom-24 right-4" "$SRC" || { echo "FALHOU: botão flutuante sem posição fixa acima da barra inferior"; exit 1; }

# 2. Painel com as 11 guias e o formulário do SAC.
for g in Guia Credenciamento Estudos Cursos "Clube de Tiro" Despachante "Minha página" Simulado Marketing Circulares Armeiro; do
  grep -q "\"$g\"" "$SRC" || { echo "FALHOU: guia '$g' ausente no painel de Ajuda"; exit 1; }
done
for t in "Falar com o SAC" "Bug — algo não funciona" "Correção de informação" "Sugestão de melhoria" "suporte@tirofacil.com.br" "Enviar ao SAC"; do
  grep -q "$t" "$SRC" || { echo "FALHOU: '$t' ausente no painel de Ajuda"; exit 1; }
done

# 2b. SAC só por e-mail (pedido do Felipe, 11/12/2026): sem exemplo de
# telefone de armeiro (não podemos alterar lista oficial) e sem WhatsApp.
grep -q "telefone do armeiro" "$SRC" && { echo "FALHOU: exemplo de telefone de armeiro ainda no SAC"; exit 1; }
grep -q "Seu WhatsApp ou e-mail" "$SRC" && { echo "FALHOU: campo de WhatsApp ainda no SAC"; exit 1; }
grep -q "Seu e-mail (opcional)" "$SRC" || { echo "FALHOU: campo de e-mail do SAC ausente"; exit 1; }
grep -q "O SAC só responde por e-mail" "$SRC" "$ROUTES" || { echo "FALHOU: aviso de SAC só por e-mail ausente"; exit 1; }
grep -q 'type="email"' "$SRC" || { echo "FALHOU: campo de contato do SAC sem type=email"; exit 1; }

# 3. Cliente e servidor ligados.
grep -q "enviarAjudaSac" "$API" || { echo "FALHOU: api.enviarAjudaSac ausente"; exit 1; }
grep -q '"/api/ajuda/sac"' "$API" "$ROUTES" || { echo "FALHOU: rota /api/ajuda/sac ausente"; exit 1; }
grep -q "suporte@tirofacil.com.br" "$ROUTES" || { echo "FALHOU: SAC sem destino suporte@tirofacil.com.br"; exit 1; }

# 4. No bundle compilado.
for t in "Ajuda" "Falar com o SAC" "Enviar ao SAC"; do
  grep -q "$t" "$BUNDLE" || { echo "FALHOU: '$t' ausente no bundle"; exit 1; }
done

# 5. Instalação na tela inicial (auditoria 28/12/2026): item na Ajuda a
# partir da página aberta, botão direto do Android e manifesto completo.
for t in "Instalar no celular (tela inicial)" "Adicionar à Tela de Início" "Instalar agora" "beforeinstallprompt" "barra inferior do Safari" "Já instalado neste aparelho"; do
  grep -q "$t" "$SRC" || { echo "FALHOU: '$t' ausente na Ajuda"; exit 1; }
done
grep -q '"short_name": "Secretaria"' client/public/manifest.webmanifest || { echo "FALHOU: manifesto sem short_name Secretaria"; exit 1; }
grep -q '"start_url": "/"' client/public/manifest.webmanifest || { echo "FALHOU: manifesto sem start_url"; exit 1; }

echo "OK: botão flutuante de Ajuda com como usar cada ferramenta, instalação na tela inicial e formulário do SAC"
