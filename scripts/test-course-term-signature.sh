#!/usr/bin/env bash
# Teste local do Termo de Curso com assinatura manual (guia Clube de Tiro).
# Uso: ./scripts/test-course-term-signature.sh  (sobe o servidor em :3108 com DATA_DIR temporario)
# EMAIL_PROVIDER=log: o e-mail nao sai de verdade, fica no log do servidor.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-term-sig-e2e
export PORT=3108
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-token-despachante
export ADMIN_TOKEN=admin-teste-despachante
export SESSION_SECRET=segredo-teste-despachante
export BASE_URL=http://localhost:3108
rm -rf "$DATA_DIR" /tmp/spq-term-sig.log
bun server/src/index.ts > /tmp/spq-term-sig.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3108
JAR=/tmp/spq-term-sig-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }
fail=0
check() { # check <descricao> <condicao-shell>
  if eval "$2"; then echo "OK: $1"; else echo "FALHOU: $1"; fail=1; fi
}

# PNG valido (100x40, fundo branco com um traco preto — imita a assinatura)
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
png("/tmp/spq-assinatura.png", 100, 40, ink)
png("/tmp/spq-documento.png", 100, 40, {(x, 10) for x in range(10, 90)})
PY

say "1. webhook cria a conta de teste"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"termo-sig@exemplo.com","full_name":"Termo Sig"},"order_id":"ord-term-sig-1","subscription_id":"sub-term-sig-1"}'
SIG=$(bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(grep -o 'primeiro-acesso?email=[^&]*&token=[a-z0-9]*' /tmp/spq-term-sig.log | tail -1 | sed 's/.*token=//')
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"termo-sig@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"termo-sig@exemplo.com","password":"SenhaForte123"}'; echo

say "3. fixar o clube e criar o termo"
curl -s -b $JAR -X POST "$B/api/club/settings" -H 'Content-Type: application/json' -d '{"clube":"Clube de Tiro 7.62"}'; echo
CREATE=$(curl -s -b $JAR -X POST "$B/api/club/terms" -H 'Content-Type: application/json' -d '{"whatsapp":"22988887777"}')
echo "$CREATE"
TERM_TOKEN=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
TERM_ID=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
check "token criado (48 caracteres)" "[ ${#TERM_TOKEN} -eq 48 ]"

say "4. link publico valido e pendente"
curl -s "$B/api/public/term/$TERM_TOKEN"; echo

say "5. enviar SEM assinatura -> recusado"
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-documento.png;type=image/png")
echo "$R"
check "recusa sem assinatura" "echo '$R' | grep -q 'Assine com o dedo'"

say "6. enviar COM assinatura -> ok"
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-documento.png;type=image/png" -F "assinatura=@/tmp/spq-assinatura.png;type=image/png")
echo "$R"
check "envio com assinatura aceito" "echo '$R' | grep -q '\"ok\":true'"

say "7. detalhe no painel traz assinaturaUrl e o arquivo abre"
DETAIL=$(curl -s -b $JAR "$B/api/club/terms/$TERM_ID")
echo "$DETAIL"
SIG_URL=$(echo "$DETAIL" | python3 -c "import sys,json;print(json.load(sys.stdin).get('assinaturaUrl') or '')")
check "assinaturaUrl presente no detalhe" "[ -n '$SIG_URL' ]"
CT=$(curl -s -o /tmp/spq-assinatura-baixada.png -w "%{http_code} %{content_type}" -b $JAR "$B$SIG_URL")
echo "GET assinatura: $CT"
check "assinatura baixa como PNG (200)" "echo '$CT' | grep -q '200 image/png'"
check "PNG baixado e igual ao enviado" "cmp -s /tmp/spq-assinatura.png /tmp/spq-assinatura-baixada.png"

say "8. link de uso unico: reenviar no mesmo token -> recusado"
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-documento.png;type=image/png" -F "assinatura=@/tmp/spq-assinatura.png;type=image/png")
echo "$R"
check "reuso do token recusado" "echo '$R' | grep -q 'já foi preenchido'"

say "9. bundle no ar contem a caixa de assinatura"
grep -q "Caixa de assinatura" client/dist/main-*.js && echo "OK: bundle contem 'Caixa de assinatura'" || { echo "FALHOU: bundle sem a caixa"; fail=1; }
grep -q "Assine com o dedo" client/dist/main-*.js && echo "OK: bundle contem 'Assine com o dedo'" || { echo "FALHOU: bundle sem o texto"; fail=1; }
grep -q "Baixar PDF do termo + documento" client/dist/main-*.js && echo "OK: bundle contem o botao 'Baixar PDF do termo + documento'" || { echo "FALHOU: bundle sem o botao de baixar o PDF"; fail=1; }
grep -q "print-termo" client/dist/main-*.css && echo "OK: CSS contem 'print-termo'" || { echo "FALHOU: CSS sem 'print-termo'"; fail=1; }

echo
if [ "$fail" -eq 0 ]; then echo "FIM — todos os passos passaram."; else echo "FIM — HOUVE FALHA(S)."; exit 1; fi
