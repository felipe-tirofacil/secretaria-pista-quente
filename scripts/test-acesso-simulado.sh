#!/usr/bin/env bash
# Teste local do acesso ao simulado com codigo por compra.
# Uso: ./scripts/test-acesso-simulado.sh  (sobe o servidor em :3107 com DATA_DIR temporario)
# Cobre: webhook de compra aprovada de simulado registra a compra e NAO
# cria conta de assinante; acesso valido com e-mail + codigo abre os
# produtos comprados; codigo/e-mail errado e recusado; Combo libera os
# 3; reembolso revoga; compra de antes do sistema entra pelo admin.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-simulado-e2e
export PORT=3107
export EMAIL_PROVIDER=log
# Tokens de teste: reutiliza os mesmos do test-configuracoes.sh (sem
# copiar os valores para ca).
export KIWIFY_WEBHOOK_TOKEN=$(grep '^export KIWIFY_WEBHOOK_TOKEN=' scripts/test-configuracoes.sh | cut -d= -f2-)
export ADMIN_TOKEN=$(grep '^export ADMIN_TOKEN=' scripts/test-configuracoes.sh | cut -d= -f2-)
export SESSION_SECRET=$(grep '^export SESSION_SECRET=' scripts/test-configuracoes.sh | cut -d= -f2-)
export BASE_URL=http://localhost:3107
rm -rf "$DATA_DIR" /tmp/spq-simulado.log
bun server/src/index.ts > /tmp/spq-simulado.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3107
say() { echo; echo "== $1 =="; }
sign() { KIWIFY_WEBHOOK_TOKEN="$KIWIFY_WEBHOOK_TOKEN" bun scripts/sign-webhook.ts "$1"; }

say "1. webhook Essencial aprovado (order_ref UOcHGBY) -> compra registrada, sem conta de assinante"
BODY='{"webhook_event_type":"order_approved","order_id":"ord-sim-1","order_ref":"UOcHGBY","order_status":"paid","Product":{"product_id":"prod-ess","product_name":"Simulado Essencial — 250 Questões"},"Customer":{"email":"aluno@exemplo.com","full_name":"Aluno Teste"}}'
SIG=$(sign "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo
echo "login como assinante deve dar nao_encontrado (nao criou conta):"
curl -s -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"aluno@exemplo.com","password":"qualquer123"}'; echo
echo "e-mail com o codigo (log do servidor):"
grep -o "Seu código de acesso[^<]*" /tmp/spq-simulado.log | head -2
grep -o "UOCHGBY" /tmp/spq-simulado.log | head -1

say "2. acesso valido (e-mail + codigo) -> so o Essencial"
curl -s -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"aluno@exemplo.com","codigo":"UOcHGBY"}'; echo
echo "acesso com o ID do pedido tambem vale:"
curl -s -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"aluno@exemplo.com","codigo":"ord-sim-1"}'; echo

say "3. codigo errado e e-mail errado -> compra nao encontrada (404)"
curl -s -w " [%{http_code}]\n" -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"aluno@exemplo.com","codigo":"ERRADO1"}'
curl -s -w " [%{http_code}]\n" -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"outro@exemplo.com","codigo":"UOcHGBY"}'

say "4. webhook Combo aprovado -> acesso libera os 3 produtos"
BODY='{"webhook_event_type":"order_approved","order_id":"ord-sim-2","order_ref":"COMBO99","order_status":"paid","Product":{"product_id":"prod-combo","product_name":"Combo Tiro Fácil — Simulado Completo + Vídeo"},"Customer":{"email":"combo@exemplo.com","full_name":"Combo Teste"}}'
SIG=$(sign "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo
curl -s -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"combo@exemplo.com","codigo":"COMBO99"}'; echo

say "5. reembolso do Essencial -> acesso revogado"
BODY='{"webhook_event_type":"order_refunded","order_id":"ord-sim-1","order_status":"refunded","Product":{"product_id":"prod-ess","product_name":"Simulado Essencial — 250 Questões"},"Customer":{"email":"aluno@exemplo.com","full_name":"Aluno Teste"}}'
SIG=$(sign "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo
curl -s -w " [%{http_code}]\n" -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"aluno@exemplo.com","codigo":"UOcHGBY"}'

say "6. compra de antes do sistema pelo admin (Edgard, Essencial, 08/12) -> recebe codigo e acessa"
curl -s -X POST "$B/api/admin/simulado/compra" -H "x-admin-token: $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"email":"edgard@exemplo.com","nome":"Edgard de Castro Neto","produto":"Simulado Essencial — 250 Questões","orderId":"EKGZTCN","orderRef":"EDGARD1"}'; echo
curl -s -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"edgard@exemplo.com","codigo":"EDGARD1"}'; echo
echo "admin sem token -> 401:"
curl -s -o /dev/null -w "%{http_code}\n" -X POST "$B/api/admin/simulado/compra" -H 'Content-Type: application/json' -d '{"email":"x@exemplo.com","produto":"Simulado Essencial — 250 Questões","orderId":"ord-x"}'

say "7. assinatura continua criando conta (nao virou compra de simulado)"
BODY='{"webhook_event_type":"order_approved","order_id":"ord-ass-1","order_status":"paid","Product":{"product_id":"prod-ass","product_name":"Página de Agendamentos Tiro Fácil"},"Customer":{"email":"instrutor@exemplo.com","full_name":"Instrutor Teste"}}'
SIG=$(sign "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo
curl -s -w " [%{http_code}]\n" -X POST "$B/api/simulado/acesso" -H 'Content-Type: application/json' -d '{"email":"instrutor@exemplo.com","codigo":"ord-ass-1"}'

echo
echo "FIM — deve mostrar: Essencial registrado sem conta, acesso ok so com Essencial, 404 nos errados, Combo com 3 produtos, reembolso revoga, Edgard pelo admin acessa, assinatura nao vira simulado."
