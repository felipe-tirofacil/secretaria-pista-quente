#!/bin/bash
# Regressão 2026-12-10: toda mensagem enviada ao cliente pelo WhatsApp
# termina com o rodapé exato "Mensagem emitida por tirofacil.com.br"
# (pedido do Felipe, 10/12/2026, ampliado para a página inteira).
# Lugares cobertos: status do processo, lembrete de turma, plano de
# treino, link do termo do clube (via waMeLink), mensagem do
# simulado/laudo ao aluno, posts de marketing, ranking, ficha do
# despachante e compartilhamento da página de laudo.
# Fora do escopo de propósito: Modelos prontos (ficha/termo/contrato/
# autorização) são documentos para imprimir, com linhas de assinatura —
# não são mensagens de WhatsApp. O Termo de autorização gov.br gera
# PDF e também envia o link pelo WhatsApp (fluxo igual ao do termo do
# clube), com a mensagem se apresentando com o nome do(a) despachante.
# Personalização do remetente (pedido do Felipe, 10/12/2026 às 12:36,
# ampliado): as mensagens 1:1 se apresentam com o nome de quem envia —
# "Aqui é o [assinante]" no status do processo, no link do termo gov.br
# (nome do(a) despachante fixado), na mensagem do simulado/laudo, no
# lembrete de turma e no plano de treino; "Aqui é da secretaria do
# [clube]" no link do termo do clube. As partes dos termos (cliente e
# despachante/clube) já são específicas; a Tiro Fácil só aparece como
# emissora do documento/rodapé, o que está certo e não muda.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
DISP=client/src/DispatcherClientView.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"
RODAPE="Mensagem emitida por tirofacil.com.br"

# 1. Helper central existe e não duplica o rodapé.
grep -q 'const RODAPE_TIRO_FACIL = "Mensagem emitida por tirofacil.com.br"' "$SRC" || {
  echo "FALHOU: constante do rodapé ausente em App.tsx"; exit 1; }
grep -q "function comRodapeTiroFacil" "$SRC" || {
  echo "FALHOU: helper comRodapeTiroFacil ausente"; exit 1; }
grep -q "if (t.includes(RODAPE_TIRO_FACIL)) return t;" "$SRC" || {
  echo "FALHOU: helper não protege contra rodapé duplicado"; exit 1; }

# 2. Cada texto de WhatsApp passa pelo helper ou traz o rodapé literal.
grep -q "return comRodapeTiroFacil(linhas.join" "$SRC" || {
  echo "FALHOU: mensagemStatusWhatsApp sem rodapé"; exit 1; }
grep -q "encodeURIComponent(comRodapeTiroFacil(text))" "$SRC" || {
  echo "FALHOU: waMeLink sem rodapé (lembrete, plano e termo do clube)"; exit 1; }
grep -q "return comRodapeTiroFacil(" "$SRC" || {
  echo "FALHOU: studentMessage sem rodapé"; exit 1; }
SHARE=$(grep -c "comRodapeTiroFacil(\`Agende seu laudo de tiro comigo:" "$SRC")
[ "$SHARE" -eq 2 ] || {
  echo "FALHOU: compartilhamento da página de laudo sem rodapé nos 2 lugares (achados: $SHARE)"; exit 1; }
POSTS=$(grep -c "— Mensagem emitida por tirofacil.com.br\`," "$SRC")
[ "$POSTS" -ge 4 ] || {
  echo "FALHOU: posts de marketing sem rodapé nos 4 textos (achados: $POSTS)"; exit 1; }
grep -q 'return `🏆 \*RANKING' "$SRC" || {
  echo "FALHOU: textoRankingWhatsApp ausente"; exit 1; }
grep -q "— Mensagem emitida por tirofacil.com.br\`;" "$SRC" || {
  echo "FALHOU: ranking sem rodapé"; exit 1; }
if grep -q "🎯 tirofacil.com.br\`;" "$SRC"; then
  echo "FALHOU: ranking ainda termina com o domínio solto em vez do rodapé"; exit 1
fi
grep -q "— Mensagem emitida por tirofacil.com.br" "$DISP" || {
  echo "FALHOU: ficha do despachante sem rodapé"; exit 1; }

# 3. No bundle compilado: o rodapé está presente.
grep -q "$RODAPE" "$BUNDLE" || {
  echo "FALHOU: rodapé ausente no bundle"; exit 1; }

# 4. Personalização do remetente (pedido do Felipe, 10/12/2026 às
# 12:36, ampliado): nenhuma mensagem 1:1 se apresenta como
# "da Tiro Fácil" — quem fala é o assinante/despachante/clube.
grep -q "Aqui é o " "$BUNDLE" || {
  echo "FALHOU: saudação 'Aqui é o [nome]' ausente no bundle (status, termo gov.br, simulado, lembrete, plano)"; exit 1; }
grep -q "Aqui é da secretaria do " "$BUNDLE" || {
  echo "FALHOU: saudação 'Aqui é da secretaria do [clube]' ausente no bundle (link do termo do clube)"; exit 1; }
if grep -q "Aqui é da Tiro Fácil" "$BUNDLE"; then
  echo "FALHOU: ainda há mensagem se apresentando como 'da Tiro Fácil'"; exit 1
fi

echo "OK: rodapé 'Mensagem emitida por tirofacil.com.br' em todas as mensagens de WhatsApp (processos, turma, plano, termo, simulado, posts, ranking, ficha do despachante e página de laudo)"
