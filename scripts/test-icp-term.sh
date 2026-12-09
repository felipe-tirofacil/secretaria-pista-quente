#!/usr/bin/env bash
# Teste local da assinatura digital ICP-Brasil (A1) no Termo de Curso.
# Uso: ./scripts/test-icp-term.sh  (sobe o servidor em :3109 com DATA_DIR temporario)
# EMAIL_PROVIDER=log: o e-mail nao sai de verdade, fica no log do servidor.
# O certificado A1 aqui é de TESTE, gerado por openssl (CN "Felipe Cruz
# Teste ICP") — nunca um certificado real do Felipe.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-icp-e2e
export PORT=3109
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN="token-teste-local"
export ADMIN_TOKEN="admin-teste-local"
export SESSION_SECRET="segredo-teste-local-1234567890"
export BASE_URL=http://localhost:3109
rm -rf "$DATA_DIR" /tmp/spq-icp.log /tmp/spq-icp-test
mkdir -p /tmp/spq-icp-test
bun server/src/index.ts > /tmp/spq-icp.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3109
JAR=/tmp/spq-icp-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }
fail=0
check() { # check <descricao> <condicao-shell>
  if eval "$2"; then echo "OK: $1"; else echo "FALHOU: $1"; fail=1; fi
}

say "0. certificado A1 de teste (.p12, senha de teste)"
openssl req -x509 -newkey rsa:2048 -keyout /tmp/spq-icp-test/key.pem -out /tmp/spq-icp-test/cert.pem -days 365 -nodes -subj "/CN=Felipe Cruz Teste ICP/C=BR" >/dev/null 2>&1
openssl pkcs12 -export -out /tmp/spq-icp-test/test.p12 -inkey /tmp/spq-icp-test/key.pem -in /tmp/spq-icp-test/cert.pem -passout pass:teste123 >/dev/null 2>&1
check "test.p12 gerado" "[ -s /tmp/spq-icp-test/test.p12 ]"

say "1. gerar o PDF do termo e assinar com o A1 de teste (funcoes do cliente)"
bun scripts/test-icp-sign.ts /tmp/spq-icp-test/test.p12 teste123 || fail=1
check "termo-assinado.pdf gerado" "[ -s /tmp/spq-icp-test/termo-assinado.pdf ]"
check "termo-sem-assinar.pdf gerado" "[ -s /tmp/spq-icp-test/termo-sem-assinar.pdf ]"

say "2. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"icp@exemplo.com","full_name":"ICP Teste"},"order_id":"ord-icp-1","subscription_id":"sub-icp-1"}'
SIG=$(bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "3. criar senha e entrar"
TOKEN=$(grep -o 'primeiro-acesso?email=[^&]*&token=[a-z0-9]*' /tmp/spq-icp.log | tail -1 | sed 's/.*token=//')
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"icp@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"icp@exemplo.com","password":"SenhaForte123"}'; echo

say "4. fixar o clube e criar o termo"
curl -s -b $JAR -X POST "$B/api/club/settings" -H 'Content-Type: application/json' -d '{"clube":"Clube de Tiro 7.62","cnpj":"12.345.678/0001-90","cr":"123456"}'; echo
CREATE=$(curl -s -b $JAR -X POST "$B/api/club/terms" -H 'Content-Type: application/json' -d '{"whatsapp":"22988887777"}')
echo "$CREATE"
TERM_TOKEN=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
TERM_ID=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")

say "5. cliente envia o termo com assinatura do dedo (PNG de teste)"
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
png("/tmp/spq-icp-assinatura.png", 100, 40, ink)
png("/tmp/spq-icp-documento.png", 100, 40, {(x, 10) for x in range(10, 90)})
PY
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste ICP" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-icp-documento.png;type=image/png" -F "assinatura=@/tmp/spq-icp-assinatura.png;type=image/png")
echo "$R"
check "envio do termo com assinatura aceito" "echo '$R' | grep -q '\"ok\":true'"

say "6. subir PDF SEM assinatura digital como 'assinado' -> recusado"
R=$(curl -s -b $JAR -X POST "$B/api/club/terms/$TERM_ID/pdf-assinado-icp" -F "file=@/tmp/spq-icp-test/termo-sem-assinar.pdf;type=application/pdf" -F "signerName=Felipe Cruz Teste ICP")
echo "$R"
check "PDF sem assinatura digital recusado" "echo '$R' | grep -q 'não tem assinatura digital'"

say "7. subir o PDF assinado com o A1 de teste -> ok"
R=$(curl -s -b $JAR -X POST "$B/api/club/terms/$TERM_ID/pdf-assinado-icp" -F "file=@/tmp/spq-icp-test/termo-assinado.pdf;type=application/pdf" -F "signerName=Felipe Cruz Teste ICP")
echo "$R"
check "upload do PDF assinado aceito" "echo '$R' | grep -q '\"ok\":true'"

say "8. detalhe do termo traz o PDF assinado e ele baixa igual ao enviado"
DETAIL=$(curl -s -b $JAR "$B/api/club/terms/$TERM_ID")
echo "$DETAIL"
PDF_URL=$(echo "$DETAIL" | python3 -c "import sys,json;print(json.load(sys.stdin).get('pdfAssinadoIcpUrl') or '')")
check "pdfAssinadoIcpUrl presente no detalhe" "[ -n '$PDF_URL' ]"
check "nome do titular no detalhe" "echo '$DETAIL' | grep -q 'Felipe Cruz Teste ICP'"
CT=$(curl -s -o /tmp/spq-icp-baixado.pdf -w "%{http_code} %{content_type}" -b $JAR "$B$PDF_URL")
echo "GET pdf assinado: $CT"
check "PDF assinado baixa como PDF (200)" "echo '$CT' | grep -q '200 application/pdf'"
check "PDF baixado igual ao enviado" "cmp -s /tmp/spq-icp-test/termo-assinado.pdf /tmp/spq-icp-baixado.pdf"

say "9. bundle contem a assinatura ICP"
grep -q "Assinatura digital ICP" client/dist/main-*.js && echo "OK: bundle contem 'Assinatura digital ICP'" || { echo "FALHOU: bundle sem o texto"; fail=1; }
grep -q "certificado A1" client/dist/main-*.js && echo "OK: bundle contem 'certificado A1'" || { echo "FALHOU: bundle sem o texto"; fail=1; }

echo
if [ "$fail" -eq 0 ]; then echo "FIM — todos os passos passaram."; else echo "FIM — HOUVE FALHA(S)."; exit 1; fi
