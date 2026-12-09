#!/usr/bin/env bash
# Teste local das Configuracoes do perfil (X no cartao de seguranca,
# trocar senha, mostrar o aviso de novo).
# Uso: ./scripts/test-configuracoes.sh  (sobe o servidor em :3106 com DATA_DIR temporario)
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-config-e2e
export PORT=3106
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=token-teste
export ADMIN_TOKEN=admin-teste
export SESSION_SECRET=segredo-teste
export BASE_URL=http://localhost:3106
rm -rf "$DATA_DIR" /tmp/spq-config.log
bun server/src/index.ts > /tmp/spq-config.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3106
JAR=/tmp/spq-config-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"testeconfig@exemplo.com","full_name":"Teste Config"},"order_id":"ord-cfg-1","subscription_id":"sub-cfg-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=token-teste bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha (token lido do banco) e login"
TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-config-e2e/app.db', { readonly: true }); console.log(db.query(\"SELECT access_token FROM subscribers WHERE email='testeconfig@exemplo.com'\").get().access_token); db.close();")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"testeconfig@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testeconfig@exemplo.com","password":"SenhaForte123"}'; echo

say "3. /api/me mostra securityCardDismissed=false"
curl -s -b $JAR "$B/api/me"; echo

say "4. dispensar o cartao (X) -> /api/me mostra true"
curl -s -b $JAR -X POST "$B/api/me/dismiss-security-card"; echo
curl -s -b $JAR "$B/api/me"; echo

say "5. mostrar o aviso de novo -> /api/me mostra false"
curl -s -b $JAR -X POST "$B/api/me/show-security-card"; echo
curl -s -b $JAR "$B/api/me"; echo

say "6. trocar senha com senha atual errada -> 400"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/me/change-password" -H 'Content-Type: application/json' -d '{"currentPassword":"errada123","newPassword":"NovaSenha456"}'

say "7. trocar senha com senha nova curta -> 400"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/me/change-password" -H 'Content-Type: application/json' -d '{"currentPassword":"SenhaForte123","newPassword":"curta"}'

say "8. trocar senha certa -> ok; login com a senha antiga falha, com a nova entra"
curl -s -b $JAR -X POST "$B/api/me/change-password" -H 'Content-Type: application/json' -d '{"currentPassword":"SenhaForte123","newPassword":"NovaSenha456"}'; echo
echo "login senha antiga (deve dar ok:false):"
curl -s -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testeconfig@exemplo.com","password":"SenhaForte123"}'; echo
echo "login senha nova (deve dar ok:true):"
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testeconfig@exemplo.com","password":"NovaSenha456"}'; echo

say "9. trocar o nome -> /api/me mostra o nome novo; nome curto -> 400"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/me/nome" -H 'Content-Type: application/json' -d '{"nome":"Jo"}'
curl -s -b $JAR -X POST "$B/api/me/nome" -H 'Content-Type: application/json' -d '{"nome":"João da Silva"}'; echo
curl -s -b $JAR "$B/api/me"; echo

say "10. sem login, dispensar/trocar senha -> 401"
curl -s -o /dev/null -w "dismiss sem login: %{http_code}\n" -X POST "$B/api/me/dismiss-security-card"
curl -s -o /dev/null -w "troca sem login: %{http_code}\n" -X POST "$B/api/me/change-password" -H 'Content-Type: application/json' -d '{"currentPassword":"x","newPassword":"NovaSenha789"}'
curl -s -o /dev/null -w "nome sem login: %{http_code}\n" -X POST "$B/api/me/nome" -H 'Content-Type: application/json' -d '{"nome":"Fulano"}'

echo
echo "FIM — tudo acima deve mostrar: dismissed false->true->false, 400 senha errada/curta, troca ok, login so com a senha nova, nome salvo 'João da Silva', 401 sem login."
