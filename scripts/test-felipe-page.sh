#!/usr/bin/env bash
# Teste local: a pagina premium do Felipe ja existe (tirofacil.com.br/
# instrutorfelipecruz) — a Minha pagina dele na Secretaria tem que
# aparecer como pronta, com o link e a previa, sem ele precisar
# concluir o cadastro de novo nem enviar as fotos de novo. Nenhum
# outro instrutor pode ser afetado.
# Uso: ./scripts/test-felipe-page.sh  (sobe o servidor em :3106 com DATA_DIR temporario)
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-felipe-page-e2e
export PORT=3106
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=token-teste
export ADMIN_TOKEN=admin-teste
export SESSION_SECRET=segredo-teste
export BASE_URL=http://localhost:3106
rm -rf "$DATA_DIR" /tmp/spq-felipe-page.log
bun server/src/index.ts > /tmp/spq-felipe-page.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3106
JAR=/tmp/spq-felipe-cookies.txt; rm -f $JAR
JAR2=/tmp/spq-outro-cookies.txt; rm -f $JAR2
FAIL=0
check() { # check <descricao> <comando...> — o comando deve imprimir algo contendo o esperado
  local desc="$1"; shift
  local out
  out="$("$@")"
  echo "$out"
  if echo "$out" | grep -q "$EXPECTED"; then echo "OK: $desc"; else echo "FALHOU: $desc (esperava conter: $EXPECTED)"; FAIL=1; fi
}
say() { echo; echo "== $1 =="; }

cria_conta() { # cria_conta <email> <nome> <ordem>
  local BODY="{\"webhook_event_type\":\"order_approved\",\"Customer\":{\"email\":\"$1\",\"full_name\":\"$2\"},\"order_id\":\"$3\",\"subscription_id\":\"sub-$3\"}"
  local SIG
  SIG=$(KIWIFY_WEBHOOK_TOKEN=token-teste bun scripts/sign-webhook.ts "$BODY")
  curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY" > /dev/null
  local TOKEN
  TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database(process.env.DATA_DIR + '/app.db', { readonly: true }); const row = db.query(\"SELECT access_token FROM subscribers WHERE email='$1'\").get(); console.log(row ? row.access_token : ''); db.close();")
  curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}" > /dev/null
}

say "1. conta do Felipe via webhook + senha"
cria_conta "iatfelipecruz@gmail.com" "Felipe Cruz" "ord-felipe-1"
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"iatfelipecruz@gmail.com","password":"SenhaForte123"}'; echo

say "2. GET /api/page do Felipe SEM cadastro salvo: tem que vir pronta, link da premium, paginaExistente"
EXPECTED='"status":"publicada"'
check "status publicada" curl -s -b $JAR "$B/api/page"
EXPECTED='tirofacil.com.br/instrutorfelipecruz'
check "link da premium" curl -s -b $JAR "$B/api/page"
EXPECTED='"creationStatus":"pronta"'
check "creationStatus pronta" curl -s -b $JAR "$B/api/page"
EXPECTED='"paginaExistente":true'
check "paginaExistente true" curl -s -b $JAR "$B/api/page"
EXPECTED='Clube de Tiro 7.62'
check "dados pre-preenchidos" curl -s -b $JAR "$B/api/page"

say "3. POST /api/page do Felipe (atualizar dados, sem fotos): continua publicada, nao volta para em_preparacao"
EXPECTED='"status":"publicada"'
check "POST mantem publicada" curl -s -b $JAR -X POST "$B/api/page" -H 'Content-Type: application/json' -d '{"nome":"Felipe Cruz","slug":"instrutorfelipecruz","whatsapp":"22 98838-8160","instagram":"@instrutorfelipecruz","portaria":"Port. 164/2026 DREX/SR/PF/RJ","cidade":"São Pedro da Aldeia","uf":"RJ","clubes":["Clube de Tiro 7.62"],"armas":[{"nome":"Pistola Israelense IWI MASSADA","fotoBlobKey":""}],"termoAceito":true}'
EXPECTED='"creationStatus":"pronta"'
check "GET depois do POST continua pronta" curl -s -b $JAR "$B/api/page"

say "4. request-creation do Felipe NAO gera pagina de template nem troca o link"
EXPECTED='tirofacil.com.br/instrutorfelipecruz'
check "request-creation devolve a premium" curl -s -b $JAR -X POST "$B/api/page/request-creation" -H 'Content-Type: application/json' -d '{}'
EXPECTED='"creationStatus":"pronta"'
check "GET depois do request-creation continua pronta" curl -s -b $JAR "$B/api/page"

say "5. controle: outro instrutor NAO e afetado"
cria_conta "outro@exemplo.com" "Outro Instrutor" "ord-outro-1"
curl -s -c $JAR2 -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"outro@exemplo.com","password":"SenhaForte123"}'; echo
EXPECTED='"page":null'
check "outro instrutor sem pagina" curl -s -b $JAR2 "$B/api/page"
EXPECTED='"status":"em_preparacao"'
check "POST do outro fica em_preparacao" curl -s -b $JAR2 -X POST "$B/api/page" -H 'Content-Type: application/json' -d '{"nome":"Outro Instrutor","slug":"outroinstrutor","whatsapp":"22 98888-7777","instagram":"","portaria":"Port. 1/2026","cidade":"São Pedro da Aldeia","uf":"RJ","clubes":["Clube de Tiro 7.62"],"armas":[{"nome":"Pistola Israelense IWI MASSADA","fotoBlobKey":""}],"fotoPerfilBlobKey":"fotos/x.jpg","fotoCapaBlobKey":"fotos/y.jpg","termoAceito":true}'

echo
if [ "$FAIL" = "0" ]; then echo "FIM — todos os checks passaram."; else echo "FIM — HOUVE FALHA(S)."; exit 1; fi
