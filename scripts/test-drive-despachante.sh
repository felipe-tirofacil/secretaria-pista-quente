#!/usr/bin/env bash
# Teste local do Google Drive do despachante.
# Uso: ./scripts/test-drive-despachante.sh  (sobe o servidor em :3108 com DATA_DIR temporario)
# Cobre: status sem login (401); status logado sem credenciais Google
# (configured:false, connected:false); connect sem credenciais (503);
# callback com state invalido (redireciona para ?drive=erro); upload do
# anexo sem conexao (driveConnected:false, nada quebra); mime nao
# permitido (400); slug inexistente (404); desconectar sem conexao (ok).
# Nao toca no Google de verdade: sem GOOGLE_DRIVE_CLIENT_ID/SECRET no
# ambiente de teste, o fluxo real de OAuth fica para o Felipe criar as
# credenciais (ver .env.example).
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-drive-e2e
export PORT=3108
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-drive-webhook-token-123
export ADMIN_TOKEN=test-drive-admin-token-123
export SESSION_SECRET=test-drive-session-secret-123456
export BASE_URL=http://localhost:3108
rm -rf "$DATA_DIR" /tmp/spq-drive.log
bun server/src/index.ts > /tmp/spq-drive.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3108
JAR=/tmp/spq-drive-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste (despachante)"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"testedrive@exemplo.com","full_name":"Teste Drive"},"order_id":"ord-drv-1","subscription_id":"sub-drv-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=test-drive-webhook-token-123 bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e login"
TOKEN=$(python3 -c "import sqlite3; print(sqlite3.connect('$DATA_DIR/app.db').execute(\"SELECT access_token FROM subscribers WHERE email='testedrive@exemplo.com'\").fetchone()[0])")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"testedrive@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testedrive@exemplo.com","password":"SenhaForte123"}'; echo

say "3. status sem login -> 401; logado sem credenciais Google -> configured:false, connected:false"
curl -s -o /dev/null -w "status sem login: %{http_code}\n" "$B/api/drive/status"
curl -s -b $JAR "$B/api/drive/status"; echo

say "4. connect sem credenciais Google -> 503 (nada quebra, botao mostra 'em configuracao')"
curl -s -w " [%{http_code}]\n" -b $JAR "$B/api/drive/connect"

say "5. callback com state invalido -> redireciona para ?drive=erro"
curl -s -o /dev/null -w "callback state invalido: %{http_code} -> %{redirect_url}\n" "$B/api/drive/callback?code=abc&state=lixo"

say "6. cadastro da pagina do despachante (slug testedrive)"
curl -s -b $JAR -X POST "$B/api/dispatcher-page" -H 'Content-Type: application/json' -d '{"nome":"Teste Drive","slug":"testedrive","whatsapp":"22988887777","cidade":"São Pedro da Aldeia","uf":"RJ","servicos":"CR, renovação de CRAF","fotoPerfilBlobKey":"uploads/foto-perfil.jpg","fotoCapaBlobKey":"uploads/foto-capa.jpg"}'; echo

say "7. anexo do cliente SEM Drive conectado -> ok:true, driveConnected:false (previa local + WhatsApp)"
PDF_B64=$(printf '%%PDF-1.4 teste' | base64 -w0)
curl -s -X POST "$B/api/public/despachante/testedrive/anexo" -H 'Content-Type: application/json' -d "{\"cliente\":\"Maria Silva\",\"servico\":\"CR\",\"item\":\"Certidão Federal\",\"filename\":\"certidao.pdf\",\"mimeType\":\"application/pdf\",\"dataBase64\":\"$PDF_B64\"}"; echo

say "8. mime nao permitido -> 400; slug inexistente -> 404"
curl -s -w " [%{http_code}]\n" -X POST "$B/api/public/despachante/testedrive/anexo" -H 'Content-Type: application/json' -d "{\"cliente\":\"Maria Silva\",\"servico\":\"CR\",\"item\":\"Certidão Federal\",\"filename\":\"x.txt\",\"mimeType\":\"text/plain\",\"dataBase64\":\"$PDF_B64\"}"
curl -s -w " [%{http_code}]\n" -X POST "$B/api/public/despachante/naoexiste/anexo" -H 'Content-Type: application/json' -d "{\"cliente\":\"Maria Silva\",\"servico\":\"CR\",\"item\":\"Certidão Federal\",\"filename\":\"certidao.pdf\",\"mimeType\":\"application/pdf\",\"dataBase64\":\"$PDF_B64\"}"

say "9. desconectar sem conexao -> ok"
curl -s -b $JAR -X POST "$B/api/drive/disconnect"; echo

say "10. bundle contem o botao 'Conectar meu Google Drive'"
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
grep -c "Conectar meu Google Drive" "$BUNDLE"

echo
echo "FIM — tudo acima deve mostrar: 401 sem login, configured:false/connected:false, 503 no connect, redirect para ?drive=erro, driveConnected:false no anexo, 400 mime, 404 slug, ok no disconnect, e 1+ ocorrencia do botao no bundle."
