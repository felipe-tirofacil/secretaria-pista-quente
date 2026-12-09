#!/usr/bin/env bash
# Smoke test local do servidor (sem cliente, sem Kiwify real).
# Uso: DATA_DIR=./data-test KIWIFY_WEBHOOK_TOKEN=token-teste EMAIL_PROVIDER=log bun server/src/index.ts &
#      ./scripts/test-end-to-end.sh
# Requer: jq (opcional, so para leitura bonita) e o servidor rodando em :3000.
set -u
BASE="${BASE:-http://localhost:3000}"
TOKEN="${KIWIFY_WEBHOOK_TOKEN:-token-teste}"

echo "== 1. healthz =="
curl -s "$BASE/healthz"; echo

echo "== 2. webhook sem assinatura (esperado: 401) =="
curl -s -X POST "$BASE/webhooks/kiwify" -H 'Content-Type: application/json' \
  -d '{"webhook_event_type":"order_approved","Customer":{"email":"joice@teste.com"},"order_id":"ord_1"}'; echo

echo "== 3. webhook order_approved com assinatura valida (esperado: ok) =="
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"joice@teste.com","full_name":"Joice Teste"},"order_id":"ord_1","subscription_id":"sub_1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN="$TOKEN" bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$BASE/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

echo "== 4. mesmo webhook de novo (esperado: duplicado, sem reaplicar) =="
curl -s -X POST "$BASE/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

echo "== 5. login antes de criar a senha (esperado: aguardando_primeiro_acesso) =="
curl -s -X POST "$BASE/api/login" -H 'Content-Type: application/json' \
  -d '{"email":"joice@teste.com","password":"qualquer123"}'; echo

echo "== 6. webhook subscription_canceled SEM access_until (esperado: cancelada) =="
BODY2='{"webhook_event_type":"subscription_canceled","Customer":{"email":"joice@teste.com"},"order_id":"ord_2"}'
SIG2=$(KIWIFY_WEBHOOK_TOKEN="$TOKEN" bun scripts/sign-webhook.ts "$BODY2")
curl -s -X POST "$BASE/webhooks/kiwify?signature=$SIG2" -H 'Content-Type: application/json' -d "$BODY2"; echo

echo "== 7. webhook subscription_canceled COM access_until futuro (esperado: cancelada, mas login continua ate a data — conferir no /api/me apos criar senha) =="
BODY3='{"webhook_event_type":"subscription_canceled","Customer":{"email":"joice2@teste.com"},"order_id":"ord_3","customer_access":{"access_until":"2027-01-08T00:00:00Z"}}'
SIG3=$(KIWIFY_WEBHOOK_TOKEN="$TOKEN" bun scripts/sign-webhook.ts "$BODY3")
curl -s -X POST "$BASE/webhooks/kiwify?signature=$SIG3" -H 'Content-Type: application/json' -d "$BODY3"; echo

echo "Fim. Para o fluxo completo (criar senha -> login -> /api/me -> salvar pagina -> gerar pagina), ver README.md, secao 'Teste de ponta a ponta'."
