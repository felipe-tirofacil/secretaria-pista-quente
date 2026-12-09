#!/usr/bin/env bash
# Teste local da notificacao instantanea de cadastro de pagina.
# Uso: ./scripts/test-page-notification.sh  (sobe o servidor em :3106 com DATA_DIR temporario)
# EMAIL_PROVIDER=log: o e-mail nao sai de verdade, fica no log do servidor.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-page-notif-e2e
export PORT=3106
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=token-teste
export ADMIN_TOKEN=admin-teste
export SESSION_SECRET=segredo-teste
export BASE_URL=http://localhost:3106
rm -rf "$DATA_DIR" /tmp/spq-page-notif.log
bun server/src/index.ts > /tmp/spq-page-notif.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3106
JAR=/tmp/spq-page-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"instrutor-notif@exemplo.com","full_name":"Instrutor Notif"},"order_id":"ord-notif-1","subscription_id":"sub-notif-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=token-teste bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-page-notif-e2e/app.db', { readonly: true }); console.log(db.query(\"SELECT access_token FROM subscribers WHERE email='instrutor-notif@exemplo.com'\").get().access_token); db.close();")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"instrutor-notif@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"instrutor-notif@exemplo.com","password":"SenhaForte123"}'; echo

PAGE='{"nome":"Instrutor Notif","slug":"instrutornotif","whatsapp":"22988887777","instagram":"@instrutornotif","portaria":"Port. 1/2026","cidade":"São Pedro da Aldeia","uf":"RJ","clubes":["Clube de Tiro 7.62"],"armas":[{"nome":"Pistola Israelense IWI MASSADA","fotoBlobKey":""}],"termoAceito":true}'
count_notif() { grep -c 'Novo cadastro de página' /tmp/spq-page-notif.log; }

say "3. concluir o cadastro -> 1 notificacao no log"
curl -s -b $JAR -X POST "$B/api/page" -H 'Content-Type: application/json' -d "$PAGE"; echo
echo "notificacoes no log: $(count_notif) (esperado: 1)"

say "4. reenviar o mesmo cadastro sem mudanca -> continua 1 (sem duplicata)"
curl -s -b $JAR -X POST "$B/api/page" -H 'Content-Type: application/json' -d "$PAGE"; echo
echo "notificacoes no log: $(count_notif) (esperado: 1)"

say "5. mudar a cidade e concluir de novo -> 2 notificacoes"
PAGE2=$(echo "$PAGE" | sed 's/São Pedro da Aldeia/Cabo Frio/')
curl -s -b $JAR -X POST "$B/api/page" -H 'Content-Type: application/json' -d "$PAGE2"; echo
echo "notificacoes no log: $(count_notif) (esperado: 2)"

say "6. pendentes no admin (com data/hora da conclusao e da notificacao)"
curl -s "$B/api/admin/page-requests" -H 'x-admin-token: admin-teste'; echo
curl -s "$B/api/admin/page-requests" | head -c 200; echo " <- sem token, esperado: nao autorizado"

say "7. GET /api/page traz cadastroConcluidoEm e notificacaoCadastroEnviadaEm"
curl -s -b $JAR "$B/api/page"; echo

echo
echo "FIM — esperado: 1 notificacao na conclusao, sem duplicata no reenvio igual, 2a notificacao ao mudar a cidade, pendente listado no admin."
