#!/usr/bin/env bash
# Teste local do cadastro de pagina de despachante (guia Clube de Tiro).
# Uso: ./scripts/test-dispatcher-page.sh  (sobe o servidor em :3107 com DATA_DIR temporario)
# EMAIL_PROVIDER=log: o e-mail nao sai de verdade, fica no log do servidor.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-dispatcher-e2e
export PORT=3107
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-token-despachante
export ADMIN_TOKEN=admin-teste-despachante
export SESSION_SECRET=segredo-teste-despachante
export BASE_URL=http://localhost:3107
rm -rf "$DATA_DIR" /tmp/spq-dispatcher.log
bun server/src/index.ts > /tmp/spq-dispatcher.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3107
JAR=/tmp/spq-desp-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"despachante-notif@exemplo.com","full_name":"Despachante Notif"},"order_id":"ord-desp-1","subscription_id":"sub-desp-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=test-token-despachante bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(grep -o 'primeiro-acesso?email=[^&]*&token=[a-z0-9]*' /tmp/spq-dispatcher.log | tail -1 | sed 's/.*token=//')
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"despachante-notif@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"despachante-notif@exemplo.com","password":"SenhaForte123"}'; echo

say "3. sem foto de perfil -> recusado (campo obrigatorio)"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d '{"nome":"Despachante Notif","slug":"despachantenotif","whatsapp":"22988887777","cidade":"São Pedro da Aldeia","uf":"RJ","servicos":"CR e CRAF","fotoPerfilBlobKey":"","fotoCapaBlobKey":""}'; echo

PAGE='{"nome":"Despachante Notif","slug":"despachantenotif","whatsapp":"22988887777","instagram":"@despachantenotif","cidade":"São Pedro da Aldeia","uf":"RJ","servicos":"CR, CRAF e renovação","linkAfiliado":"https://dashboard.kiwify.com/join/affiliate/TESTE","observacoes":"Atendo toda a Região dos Lagos.","fotoPerfilBlobKey":"fotos/perfil.jpg","fotoCapaBlobKey":"fotos/capa.jpg"}'
count_notif() { grep -c 'Novo cadastro de página de despachante' /tmp/spq-dispatcher.log; }

say "4. concluir o cadastro -> 1 notificacao no log"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d "$PAGE"; echo
echo "notificacoes no log: $(count_notif) (esperado: 1)"

say "5. reenviar o mesmo cadastro sem mudanca -> continua 1 (sem duplicata)"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d "$PAGE"; echo
echo "notificacoes no log: $(count_notif) (esperado: 1)"

say "6. mudar a cidade e concluir de novo -> 2 notificacoes"
PAGE2=$(echo "$PAGE" | sed 's/São Pedro da Aldeia/Cabo Frio/')
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d "$PAGE2"; echo
echo "notificacoes no log: $(count_notif) (esperado: 2)"

say "7. GET /api/dispatcher-page traz o cadastro salvo com status em_preparacao"
curl -s -b $JAR "$B/api/dispatcher-page"; echo

say "8. pendentes de despachante no admin"
curl -s "$B/api/admin/dispatcher-page-requests" -H 'x-admin-token: admin-teste-despachante'; echo
curl -s "$B/api/admin/dispatcher-page-requests" | head -c 200; echo " <- sem token, esperado: nao autorizado"

say "9. pendentes de instrutor nao misturam com os de despachante"
curl -s "$B/api/admin/page-requests" -H 'x-admin-token: admin-teste-despachante'; echo

say "10. marcar a pagina como pronta (admin) sem token -> recusado"
curl -s -X POST "$B/api/dispatcher-page/report-creation" -H 'Content-Type: application/json' -d '{"email":"despachante-notif@exemplo.com","creationStatus":"pronta","createdPageUrl":"http://localhost:3107/paginas/despachantenotif/"}'; echo " <- sem token, esperado: nao autorizado"

say "11. marcar a pagina como pronta (admin) -> GET mostra publicada + pronta + URL"
curl -s -X POST "$B/api/dispatcher-page/report-creation" -H "x-admin-token: $ADMIN_TOKEN" -H 'Content-Type: application/json' -d '{"email":"despachante-notif@exemplo.com","creationStatus":"pronta","createdPageUrl":"http://localhost:3107/paginas/despachantenotif/","creationNote":"Pagina criada no modelo oficial."}'; echo
curl -s -b $JAR "$B/api/dispatcher-page"; echo

say "12. concluir o cadastro de novo -> volta para em_preparacao (pendente ate recriar)"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d "$PAGE"; echo
curl -s -b $JAR "$B/api/dispatcher-page"; echo

echo
echo "FIM — esperado: recusa sem foto, 1 notificacao na conclusao, sem duplicata no reenvio igual, 2a notificacao ao mudar a cidade, cadastro salvo em_preparacao e pendente listado no admin, report-creation sem token recusado, pagina marcada pronta (publicada) e, ao concluir de novo, volta para em_preparacao."
