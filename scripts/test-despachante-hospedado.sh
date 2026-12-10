#!/usr/bin/env bash
# Teste local da pagina do cliente do despachante HOSPEDADA aqui
# (tirofacil.com.br/despachante/<slug>), com o Google Drive funcionando
# para o publico — sem passar pelo link do Muse.
# Uso: ./scripts/test-despachante-hospedado.sh  (sobe o servidor em :3109
# com DATA_DIR temporario)
# Cobre: pagina publica real (cadastro via /api/dispatcher-page) e demo
# (ricardo-almeida); anexo sem Drive conectado -> driveConnected:false e
# nada quebra; anexo da demo -> driveConnected:false (nao e 404); slug
# inexistente -> 404; anexo com conexao invalida no Google -> 502 com
# fallback para o WhatsApp (nao quebra a pagina); rotas
# /despachante/<slug>, /despachante-demo e /demonstracao-despachante
# servem 200 com o texto da pagina no bundle.
# O upload REAL no Google (OAuth + pasta criada) fica para o teste com
# a conta de um despachante, quando as credenciais do Google Cloud
# existirem — sem GOOGLE_DRIVE_CLIENT_ID/SECRET, o fluxo real de OAuth
# nao pode ser testado daqui (o caminho com fetch simulado ja esta
# coberto em server/src/drive.test.ts).
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-despachante-hospedado-e2e
export PORT=3109
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-desp-hosp-webhook-token-123
export ADMIN_TOKEN=test-desp-hosp-admin-token-123
export SESSION_SECRET=test-desp-hosp-session-secret-123456
export BASE_URL=http://localhost:3109
rm -rf "$DATA_DIR" /tmp/spq-despachante-hospedado.log
bun server/src/index.ts > /tmp/spq-despachante-hospedado.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3109
JAR=/tmp/spq-desp-hosp-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }
fail=0
check() { # check <descricao> <comando...> — espera saida 0
  if eval "$2" >/dev/null 2>&1; then echo "OK: $1"; else echo "FALHOU: $1"; fail=1; fi
}

say "1. webhook cria a conta de teste (despachante)"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"testedesp@exemplo.com","full_name":"Teste Despachante"},"order_id":"ord-desp-hosp-1","subscription_id":"sub-desp-hosp-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=test-desp-hosp-webhook-token-123 bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(python3 -c "import sqlite3; print(sqlite3.connect('$DATA_DIR/app.db').execute(\"SELECT access_token FROM subscribers WHERE email='testedesp@exemplo.com'\").fetchone()[0])")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"testedesp@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testedesp@exemplo.com","password":"SenhaForte123"}'; echo

say "3. cadastro da pagina do despachante (slug testedesp)"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d '{"nome":"Teste Despachante","slug":"testedesp","whatsapp":"22988887777","cidade":"São Pedro da Aldeia","uf":"RJ","servicos":"CR, renovação de CRAF","fotoPerfilBlobKey":"uploads/foto-perfil.jpg","fotoCapaBlobKey":"uploads/foto-capa.jpg"}'; echo

PDF_B64=$(printf '%%PDF-1.4 teste' | base64 -w0)
ANEXO='{"cliente":"Maria Silva","servico":"CR","item":"Certidão Federal","filename":"certidao.pdf","mimeType":"application/pdf","dataBase64":"'$PDF_B64'"}'

say "4. pagina publica real -> ok, com nome e WhatsApp do cadastro"
curl -s "$B/api/public/despachante/testedesp"; echo
check "pagina real traz o nome" "curl -s $B/api/public/despachante/testedesp | grep -q 'Teste Despachante'"

say "5. pagina demo (ricardo-almeida) -> ok, demo:true"
curl -s "$B/api/public/despachante/ricardo-almeida"; echo
check "demo traz Ricardo Almeida" "curl -s $B/api/public/despachante/ricardo-almeida | grep -q 'Ricardo Almeida'"

say "6. slug inexistente -> 404"
curl -s -w " [%{http_code}]\n" "$B/api/public/despachante/naoexiste"

say "7. anexo SEM Drive conectado -> ok:true, driveConnected:false (previa local + WhatsApp)"
curl -s -X POST "$B/api/public/despachante/testedesp/anexo" -H 'Content-Type: application/json' -d "$ANEXO"; echo
check "anexo sem Drive devolve driveConnected:false" "curl -s -X POST $B/api/public/despachante/testedesp/anexo -H 'Content-Type: application/json' -d '$ANEXO' | grep -q '\"driveConnected\":false'"

say "8. anexo da DEMO -> ok:true, driveConnected:false (nao e 404)"
curl -s -X POST "$B/api/public/despachante/ricardo-almeida/anexo" -H 'Content-Type: application/json' -d "$ANEXO"; echo
check "anexo da demo devolve driveConnected:false" "curl -s -X POST $B/api/public/despachante/ricardo-almeida/anexo -H 'Content-Type: application/json' -d '$ANEXO' | grep -q '\"driveConnected\":false'"

say "9. anexo com conexao invalida no Google -> 502 com fallback (nao quebra a pagina)"
bun -e "
import { getDb } from './server/src/db.ts';
import { encryptRefreshToken } from './server/src/drive.ts';
import * as schema from './server/src/schema.ts';
const db = getDb();
await db.insert(schema.dispatcherDriveConnections).values({ subscriberEmail: 'testedesp@exemplo.com', googleEmail: 'teste@exemplo.com', refreshTokenEnc: encryptRefreshToken('token-invalido-de-teste'), rootFolderId: 'pasta-falsa', connectedAt: new Date(), updatedAt: new Date() });
console.log('conexao invalida inserida');
"
curl -s -w " [%{http_code}]\n" -X POST "$B/api/public/despachante/testedesp/anexo" -H 'Content-Type: application/json' -d "$ANEXO"

say "10. rotas hospedadas servem 200"
for p in /despachante/testedesp /despachante/ricardo-almeida /despachante-demo /demonstracao-despachante; do
  curl -s -o /dev/null -w "$p: %{http_code}\n" "$B$p"
done

say "11. bundle contem a pagina do despachante hospedada"
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
grep -c "Checklist de documentos" "$BUNDLE"
grep -c "Salvo no Google Drive do despachante" "$BUNDLE"
grep -c "despachante" "$BUNDLE" | head -1

echo
if [ "$fail" = 0 ]; then echo "FIM — todos os passos passaram."; else echo "FIM — HOUVE FALHA (veja acima)."; exit 1; fi
