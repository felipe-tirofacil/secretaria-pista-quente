#!/usr/bin/env bash
# Teste local da guia Clube de Tiro: logo do clube, CNPJ e CR do clube e
# assinatura cadastrada do Clube/Instrutor no Termo de Curso.
# Uso: ./scripts/test-clube-logo-assinatura.sh  (sobe o servidor em :3109 com DATA_DIR temporario)
# EMAIL_PROVIDER=log: o e-mail nao sai de verdade, fica no log do servidor.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-clube-logo-e2e
export PORT=3109
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-token-despachante
export ADMIN_TOKEN=admin-teste-despachante
export SESSION_SECRET=segredo-teste-despachante
export BASE_URL=http://localhost:3109
rm -rf "$DATA_DIR" /tmp/spq-clube-logo.log
bun server/src/index.ts > /tmp/spq-clube-logo.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3109
JAR=/tmp/spq-clube-logo-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }
fail=0
check() { # check <descricao> <condicao-shell>
  if eval "$2"; then echo "OK: $1"; else echo "FALHOU: $1"; fail=1; fi
}

# PNG valido (100x40, fundo branco com um traco preto — imita logo/assinatura)
python3 - <<'PY'
import struct, zlib
def png(path, w, h, ink):
    raw = b""
    for y in range(h):
        raw += b"\x00" + b"".join(bytes((0,0,0)) if (x,y) in ink else bytes((255,255,255)) for x in range(w))
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    data = b"\x89PNG\r\n\x1a\n"
    data += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    data += chunk(b"IDAT", zlib.compress(raw))
    data += chunk(b"IEND", b"")
    open(path, "wb").write(data)
ink = {(x, 20 + (x % 7) - 3) for x in range(10, 90)}
png("/tmp/spq-clube-logo.png", 100, 40, {(x, 10) for x in range(10, 90)})
png("/tmp/spq-assinatura-instrutor.png", 100, 40, ink)
png("/tmp/spq-assinatura-aluno.png", 100, 40, ink)
png("/tmp/spq-documento.png", 100, 40, {(x, 10) for x in range(10, 90)})
PY

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"clube-logo@exemplo.com","full_name":"Clube Logo"},"order_id":"ord-clube-logo-1","subscription_id":"sub-clube-logo-1"}'
SIG=$(bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(grep -o 'primeiro-acesso[^"]*token=[A-Za-z0-9]*' /tmp/spq-clube-logo.log | head -1 | sed 's/.*token=//')
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"clube-logo@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"clube-logo@exemplo.com","password":"SenhaForte123"}'; echo

say "3. fixar nome + CNPJ + CR do clube"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings" -H 'Content-Type: application/json' -d '{"clube":"Clube de Tiro 7.62","cnpj":"12.345.678/0001-90","cr":"CR 123456 — PF"}')
echo "$R"
check "settings devolve cnpj e cr" "echo '$R' | grep -q '12.345.678/0001-90' && echo '$R' | grep -q 'CR 123456'"

say "4. enviar a logo do clube"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/logo" -F "logo=@/tmp/spq-clube-logo.png;type=image/png")
echo "$R"
LOGO_URL=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('logoUrl') or '')")
check "logoUrl presente" "[ -n '$LOGO_URL' ]"
CT=$(curl -s -o /tmp/spq-clube-logo-baixada.png -w "%{http_code} %{content_type}" -b $JAR "$B$LOGO_URL")
echo "GET logo: $CT"
check "logo baixa como PNG (200)" "echo '$CT' | grep -q '200 image/png'"
check "logo baixada igual a enviada" "cmp -s /tmp/spq-clube-logo.png /tmp/spq-clube-logo-baixada.png"

say "5. salvar a assinatura cadastrada do instrutor/clube"
B64=$(base64 -w0 /tmp/spq-assinatura-instrutor.png)
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinatura" -H 'Content-Type: application/json' -d "{\"dataBase64\":\"$B64\"}")
echo "$R"
SIG_URL=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin).get('assinaturaInstrutorUrl') or '')")
check "assinaturaInstrutorUrl presente" "[ -n '$SIG_URL' ]"
CT=$(curl -s -o /tmp/spq-assinatura-instrutor-baixada.png -w "%{http_code} %{content_type}" -b $JAR "$B$SIG_URL")
echo "GET assinatura do instrutor: $CT"
check "assinatura do instrutor baixa como PNG (200)" "echo '$CT' | grep -q '200 image/png'"
check "assinatura do instrutor igual a enviada" "cmp -s /tmp/spq-assinatura-instrutor.png /tmp/spq-assinatura-instrutor-baixada.png"

say "6. GET settings traz tudo junto"
R=$(curl -s -b $JAR "$B/api/club/settings")
echo "$R"
check "settings traz cnpj/cr/logo/assinatura" "echo '$R' | grep -q '12.345.678/0001-90' && echo '$R' | grep -q 'CR 123456' && echo '$R' | grep -q 'logoUrl' && echo '$R' | grep -q 'assinaturaInstrutorUrl'"

say "7. criar o termo e conferir o link publico com os dados do clube"
CREATE=$(curl -s -b $JAR -X POST "$B/api/club/terms" -H 'Content-Type: application/json' -d '{"whatsapp":"22988887777"}')
echo "$CREATE"
TERM_TOKEN=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
TERM_ID=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
R=$(curl -s "$B/api/public/term/$TERM_TOKEN")
echo "$R"
check "link publico traz cnpj/cr/logo do clube" "echo '$R' | grep -q '12.345.678/0001-90' && echo '$R' | grep -q 'CR 123456' && echo '$R' | grep -q 'clubeLogoUrl'"

say "8. cliente preenche e envia (com assinatura do aluno)"
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-documento.png;type=image/png" -F "assinatura=@/tmp/spq-assinatura-aluno.png;type=image/png")
echo "$R"
check "envio do termo aceito" "echo '$R' | grep -q '\"ok\":true'"

say "9. detalhe no painel traz logo, cnpj, cr e as duas assinaturas"
DETAIL=$(curl -s -b $JAR "$B/api/club/terms/$TERM_ID")
echo "$DETAIL"
check "detalhe traz clubeCnpj e clubeCr" "echo '$DETAIL' | grep -q '12.345.678/0001-90' && echo '$DETAIL' | grep -q 'CR 123456'"
check "detalhe traz clubeLogoUrl e assinaturaInstrutorUrl" "echo '$DETAIL' | grep -q 'clubeLogoUrl' && echo '$DETAIL' | grep -q 'assinaturaInstrutorUrl'"
check "detalhe traz assinaturaUrl do aluno" "echo '$DETAIL' | grep -q 'assinaturaUrl'"
DET_SIG=$(echo "$DETAIL" | python3 -c "import sys,json;print(json.load(sys.stdin).get('assinaturaInstrutorUrl') or '')")
check "assinatura do instrutor no detalhe e a cadastrada" "[ '$DET_SIG' = '$SIG_URL' ]"

say "10. remover logo e assinatura cadastrada"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/logo" -F "remover=1")
echo "$R"
check "logo removida (logoUrl null)" "echo '$R' | grep -q '\"logoUrl\":null'"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinatura" -H 'Content-Type: application/json' -d '{"remover":true}')
echo "$R"
check "assinatura removida (null)" "echo '$R' | grep -q '\"assinaturaInstrutorUrl\":null'"
R=$(curl -s -b $JAR "$B/api/club/settings")
check "settings apos remover nao tem logo nem assinatura" "! echo '$R' | grep -q 'clube/'"

say "11. bundle contem os novos campos"
grep -q "CNPJ do clube" client/dist/main-*.js && echo "OK: bundle contem 'CNPJ do clube'" || { echo "FALHOU: bundle sem 'CNPJ do clube'"; fail=1; }
grep -q "Assinatura do clube / instrutor" client/dist/main-*.js && echo "OK: bundle contem 'Assinatura do clube / instrutor'" || { echo "FALHOU: bundle sem a assinatura do clube"; fail=1; }
grep -q "Logo do clube" client/dist/main-*.js && echo "OK: bundle contem 'Logo do clube'" || { echo "FALHOU: bundle sem 'Logo do clube'"; fail=1; }
grep -q "clubeLogoUrl" client/dist/main-*.js && echo "OK: bundle contem 'clubeLogoUrl'" || { echo "FALHOU: bundle sem 'clubeLogoUrl'"; fail=1; }

echo
if [ "$fail" -eq 0 ]; then echo "FIM — todos os passos passaram."; else echo "FIM — HOUVE FALHA(S)."; exit 1; fi
