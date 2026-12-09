#!/usr/bin/env bash
# Teste local das MULTIPLAS assinaturas do Termo de Curso (guia Clube de Tiro):
# ate 5 instrutores + 1 do clube, migracao da assinatura unica antiga, limite de 5.
# Uso: ./scripts/test-multiplas-assinaturas.sh  (sobe o servidor em :3108 com DATA_DIR temporario)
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
# A porta pode ainda estar ocupada pela rodada anterior encerrando:
# espera liberar (ate 10s) antes de subir o servidor desta rodada.
for _ in $(seq 1 20); do (echo > /dev/tcp/127.0.0.1/3108) 2>/dev/null || break; sleep 0.5; done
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
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"multi-sig@exemplo.com","full_name":"Multi Sig"},"order_id":"ord-multi-sig-1","subscription_id":"sub-multi-sig-1"}'
SIG=$(bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha e entrar"
TOKEN=$(grep -o 'primeiro-acesso?email=[^&]*&token=[a-z0-9]*' /tmp/spq-term-sig.log | tail -1 | sed 's/.*token=//')
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"multi-sig@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"multi-sig@exemplo.com","password":"SenhaForte123"}'; echo

say "3. fixar o clube"
curl -s -b $JAR -X POST "$B/api/club/settings" -H 'Content-Type: application/json' -d '{"clube":"Clube de Tiro 7.62"}'; echo

B64=$(python3 -c "import base64;print(base64.b64encode(open('/tmp/spq-assinatura.png','rb').read()).decode())")
say "4. assinatura unica antiga (rota legada) -> vira o 1o instrutor"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinatura" -H 'Content-Type: application/json' -d "{\"dataBase64\":\"$B64\"}")
echo "$R"
check "rota legada aceita" "echo '$R' | grep -q '\"ok\":true'"
check "rota legada devolve assinaturaInstrutorUrl" "echo '$R' | grep -q 'assinaturaInstrutorUrl'"
check "rota legada devolve 1 instrutor" "echo '$R' | python3 -c \"import sys,json;sys.exit(0 if len(json.load(sys.stdin)['assinaturasInstrutores'])==1 else 1)\""

say "5. migracao preguicosa: apaga a tabela nova e o GET recria a partir da coluna legada"
bun -e 'const {Database}=require("bun:sqlite");const db=new Database(process.env.DATA_DIR+"/app.db");db.exec("DELETE FROM club_signatures");console.log("linhas restantes:",db.query("SELECT COUNT(*) c FROM club_signatures").get().c);'
R=$(curl -s -b $JAR "$B/api/club/settings")
echo "$R"
check "GET recria o instrutor a partir da coluna legada, com o nome do assinante (Multi Sig) em vez do genérico" "echo '$R' | python3 -c \"import sys,json;d=json.load(sys.stdin);sys.exit(0 if len(d['assinaturasInstrutores'])==1 and d['assinaturasInstrutores'][0]['nome']=='Multi Sig' else 1)\""
ID1=$(echo "$R" | python3 -c "import sys,json;print(json.load(sys.stdin)['assinaturasInstrutores'][0]['id'])")

say "6. renomear o 1o instrutor para Felipe Cruz"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"id\":$ID1,\"kind\":\"instrutor\",\"nome\":\"Felipe Cruz\",\"dataBase64\":\"$B64\"}")
echo "$R"
check "renomear ok" "echo '$R' | python3 -c \"import sys,json;d=json.load(sys.stdin);sys.exit(0 if d['assinaturasInstrutores'][0]['nome']=='Felipe Cruz' else 1)\""

say "7. adicionar mais 4 instrutores (total 5)"
for NOME in "Ana Souza" "Bruno Lima" "Carla Mendes" "Diego Rocha"; do
  R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"kind\":\"instrutor\",\"nome\":\"$NOME\",\"dataBase64\":\"$B64\"}")
  echo "$NOME: $R" | head -c 200; echo
  check "adicionar $NOME" "echo '$R' | grep -q '\"ok\":true'"
done
R=$(curl -s -b $JAR "$B/api/club/settings")
N=$(echo "$R" | python3 -c "import sys,json;print(len(json.load(sys.stdin)['assinaturasInstrutores']))")
check "5 instrutores cadastrados" "[ \"$N\" -eq 5 ]"
ID_DIEGO=$(echo "$R" | python3 -c "import sys,json;print([i['id'] for i in json.load(sys.stdin)['assinaturasInstrutores'] if i['nome']=='Diego Rocha'][0])")

say "8. 6o instrutor -> recusado (maximo 5)"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"kind\":\"instrutor\",\"nome\":\"Extra\",\"dataBase64\":\"$B64\"}")
echo "$R"
check "6o instrutor recusado" "echo '$R' | grep -q 'Já há 5 assinaturas'"

say "9. assinatura do clube (com rotulo)"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"kind\":\"clube\",\"rotulo\":\"Assinatura do clube\",\"dataBase64\":\"$B64\"}")
echo "$R"
check "clube salvo" "echo '$R' | python3 -c \"import sys,json;d=json.load(sys.stdin);sys.exit(0 if d['assinaturaClube'] and d['assinaturaClube']['rotulo']=='Assinatura do clube' else 1)\""
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"kind\":\"clube\",\"rotulo\":\"Assinatura do clube\",\"dataBase64\":\"$B64\"}")
check "2a assinatura do clube substitui (continua 1)" "echo '$R' | python3 -c \"import sys,json;d=json.load(sys.stdin);sys.exit(0 if d['assinaturaClube'] else 1)\""

say "10. remover 1 instrutor e adicionar outro (vaga volta)"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas/remover" -H 'Content-Type: application/json' -d "{\"id\":$ID_DIEGO}")
check "remover Diego ok" "echo '$R' | python3 -c \"import sys,json;sys.exit(0 if len(json.load(sys.stdin)['assinaturasInstrutores'])==4 else 1)\""
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas/remover" -H 'Content-Type: application/json' -d '{"id":999999}')
check "remover id inexistente -> 404" "echo '$R' | grep -q 'não encontrada'"
R=$(curl -s -b $JAR -X POST "$B/api/club/settings/assinaturas" -H 'Content-Type: application/json' -d "{\"kind\":\"instrutor\",\"nome\":\"Diego Rocha\",\"dataBase64\":\"$B64\"}")
check "re-adicionar Diego ok" "echo '$R' | python3 -c \"import sys,json;sys.exit(0 if len(json.load(sys.stdin)['assinaturasInstrutores'])==5 else 1)\""

say "11. criar termo, enviar e conferir o detalhe com as 5 + clube"
CREATE=$(curl -s -b $JAR -X POST "$B/api/club/terms" -H 'Content-Type: application/json' -d '{"whatsapp":"22988887777"}')
echo "$CREATE"
TERM_TOKEN=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])")
TERM_ID=$(echo "$CREATE" | python3 -c "import sys,json;print(json.load(sys.stdin)['id'])")
R=$(curl -s -X POST "$B/api/public/term/$TERM_TOKEN/submit" -F "nome=Cliente Teste" -F "cpf=123.456.789-09" -F "aceite=true" -F "documento=@/tmp/spq-documento.png;type=image/png" -F "assinatura=@/tmp/spq-assinatura.png;type=image/png")
check "envio do termo com assinatura aceito" "echo '$R' | grep -q '\"ok\":true'"
DETAIL=$(curl -s -b $JAR "$B/api/club/terms/$TERM_ID")
echo "$DETAIL" | head -c 1200; echo
check "detalhe traz 5 instrutores" "echo '$DETAIL' | python3 -c \"import sys,json;sys.exit(0 if len(json.load(sys.stdin)['assinaturasInstrutores'])==5 else 1)\""
check "detalhe traz os 5 nomes" "echo '$DETAIL' | grep -q 'Felipe Cruz' && echo '$DETAIL' | grep -q 'Diego Rocha'"
check "detalhe traz a assinatura do clube" "echo '$DETAIL' | python3 -c \"import sys,json;d=json.load(sys.stdin);sys.exit(0 if d['assinaturaClube'] and d['assinaturaClube']['rotulo']=='Assinatura do clube' else 1)\""
check "detalhe mantem assinaturaInstrutorUrl (compat)" "echo '$DETAIL' | python3 -c \"import sys,json;sys.exit(0 if json.load(sys.stdin)['assinaturaInstrutorUrl'] else 1)\""
URL1=$(echo "$DETAIL" | python3 -c "import sys,json;print(json.load(sys.stdin)['assinaturasInstrutores'][0]['url'])")
CT=$(curl -s -o /dev/null -w "%{http_code} %{content_type}" -b $JAR "$B$URL1")
check "1a assinatura baixa como PNG (200)" "echo '$CT' | grep -q '200 image/png'"
URLC=$(echo "$DETAIL" | python3 -c "import sys,json;print(json.load(sys.stdin)['assinaturaClube']['url'])")
CT=$(curl -s -o /dev/null -w "%{http_code} %{content_type}" -b $JAR "$B$URLC")
check "assinatura do clube baixa como PNG (200)" "echo '$CT' | grep -q '200 image/png'"

say "12. bundle contem os textos novos"
grep -q "Adicionar mais uma assinatura de instrutor" client/dist/main-*.js && echo "OK: bundle contem o botao de adicionar instrutor" || { echo "FALHOU: bundle sem o botao"; fail=1; }
grep -q "Assinatura do clube" client/dist/main-*.js && echo "OK: bundle contem 'Assinatura do clube'" || { echo "FALHOU: bundle sem 'Assinatura do clube'"; fail=1; }
grep -q "assinaturasInstrutores" client/dist/main-*.js && echo "OK: bundle contem 'assinaturasInstrutores'" || { echo "FALHOU: bundle sem 'assinaturasInstrutores'"; fail=1; }

echo
if [ "$fail" -eq 0 ]; then echo "FIM — todos os passos passaram."; else echo "FIM — HOUVE FALHA(S)."; exit 1; fi
