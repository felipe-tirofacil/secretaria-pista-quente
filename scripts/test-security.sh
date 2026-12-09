#!/usr/bin/env bash
# Teste local dos 3 reforcos (2FA, bloqueio de login, backup).
# Uso: ./scripts/test-security.sh  (sobe o servidor em :3105 com DATA_DIR temporario)
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-security-e2e
export PORT=3105
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=token-teste
export ADMIN_TOKEN=admin-teste
export SESSION_SECRET=segredo-teste
export BASE_URL=http://localhost:3105
rm -rf "$DATA_DIR" /tmp/spq-security.log
bun server/src/index.ts > /tmp/spq-security.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3105
JAR=/tmp/spq-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"teste2fa@exemplo.com","full_name":"Teste 2FA"},"order_id":"ord-sec-1","subscription_id":"sub-sec-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=token-teste bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha (token lido do banco)"
TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-security-e2e/app.db', { readonly: true }); console.log(db.query(\"SELECT access_token FROM subscribers WHERE email='teste2fa@exemplo.com'\").get().access_token); db.close();")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"teste2fa@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo

say "3. 5 senhas erradas -> bloqueio 429"
for i in 1 2 3 4 5; do curl -s -o /dev/null -w "tentativa $i: %{http_code}\n" -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","password":"errada123"}'; done
curl -s -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","password":"errada123"}'; echo

say "4. libera o bloqueio (simula tempo passando) e login certo entra"
bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-security-e2e/app.db'); db.exec(\"UPDATE login_attempts SET locked_until = NULL, failed_count = 0;\"); db.close();"
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","password":"SenhaForte123"}'; echo

say "5. ativar 2FA (codigo sai no log do servidor)"
curl -s -b $JAR -X POST "$B/api/2fa/enable" -H 'Content-Type: application/json' -d '{"password":"SenhaForte123"}'; echo
sleep 1
CODE=$(grep -o 'letter-spacing: 6px;">[0-9]\{6\}' /tmp/spq-security.log | tail -1 | grep -o '[0-9]\{6\}$')
echo "codigo de ativacao lido do log: $CODE"
curl -s -b $JAR -X POST "$B/api/2fa/confirm" -H 'Content-Type: application/json' -d "{\"code\":\"$CODE\"}"; echo
curl -s -b $JAR "$B/api/me"; echo

say "6. login agora pede 2FA; codigo errado falha, codigo certo entra"
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","password":"SenhaForte123"}'; echo
curl -s -X POST "$B/api/login/verify-2fa" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","code":"000000"}'; echo
sleep 1
CODE2=$(grep -o 'letter-spacing: 6px;">[0-9]\{6\}' /tmp/spq-security.log | tail -1 | grep -o '[0-9]\{6\}$')
echo "codigo de login lido do log: $CODE2"
curl -s -c $JAR -X POST "$B/api/login/verify-2fa" -H 'Content-Type: application/json' -d "{\"email\":\"teste2fa@exemplo.com\",\"code\":\"$CODE2\"}"; echo
curl -s -b $JAR "$B/api/me"; echo

say "7. desativar 2FA e login volta a ser so senha"
curl -s -b $JAR -X POST "$B/api/2fa/disable" -H 'Content-Type: application/json' -d '{"password":"SenhaForte123"}'; echo
curl -s -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"teste2fa@exemplo.com","password":"SenhaForte123"}'; echo

say "8. backup via admin"
curl -s -X POST "$B/api/admin/backup" -H 'x-admin-token: admin-teste'; echo
curl -s "$B/api/admin/backups" -H 'x-admin-token: admin-teste'; echo
ls -lh /tmp/spq-security-e2e/backups/
echo
echo "FIM — tudo acima deve mostrar: bloqueio 429, 2FA ativado, login com codigo, backup ok."
