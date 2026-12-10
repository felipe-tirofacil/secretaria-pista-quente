#!/usr/bin/env bash
# Teste local da extensão "Tiro Fácil — Consulta de Processos" + rota
# de resultado da guia Processos.
# Uso: ./scripts/test-extensao.sh
# Cobre: manifest MV3 válido; JS válido (node --check); sem janelinha
# (nada de chrome.windows.create); sem persistência de credencial
# (nada de chrome.storage guardando senha); zip gerado com os arquivos
# certos; rota /api/processos/:id/resultado salva status/observação
# (401 sem login; 400 sem status nem observação; 404 cliente
# inexistente); bundle com os textos da extensão; /extensao/*.zip
# servido 200. Não abre o portal da PF nem o gov.br de verdade: o
# preenchimento/leitua no portal é "melhor esforço" e depende do layout
# do gov.br na hora — se o layout mudar, a extensão avisa e deixa a
# aba aberta para o login manual.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-extensao-e2e
export PORT=3110
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-token-extensao
export ADMIN_TOKEN=admin-token-extensao
export SESSION_SECRET=segredo-de-teste-extensao
export BASE_URL=http://localhost:3110
rm -rf "$DATA_DIR" /tmp/spq-extensao.log
./scripts/build-extensao.sh || exit 1
bun server/src/index.ts > /tmp/spq-extensao.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3110
JAR=/tmp/spq-extensao-cookies.txt; rm -f $JAR
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste e login"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"testeextensao@exemplo.com","full_name":"Teste Extensão"},"order_id":"ord-ext-1","subscription_id":"sub-ext-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=test-token-extensao bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo
TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-extensao-e2e/app.db', { readonly: true }); console.log(db.query(\"SELECT access_token FROM subscribers WHERE email='testeextensao@exemplo.com'\").get().access_token); db.close();")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"testeextensao@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testeextensao@exemplo.com","password":"SenhaForte123"}'; echo

say "2. criar cliente na guia Processos"
RESP=$(curl -s -b $JAR -X POST "$B/api/processos" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"portal","numeroProcesso":"2026-0001","senhaGov":"SenhaGov-Teste-123","consentimento":"Autorizado pelo cliente no WhatsApp em 10/12/2026"}')
echo "$RESP"
ID=$(echo "$RESP" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
echo "id do cliente: $ID"

say "3. resultado sem login -> 401; sem status nem observação -> 400; cliente inexistente -> 404"
curl -s -o /dev/null -w "resultado sem login: %{http_code}\n" -X POST "$B/api/processos/$ID/resultado" -H 'Content-Type: application/json' -d '{"status":"Em análise"}'
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/processos/$ID/resultado" -H 'Content-Type: application/json' -d '{}'
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/processos/99999/resultado" -H 'Content-Type: application/json' -d '{"status":"Em análise"}'

say "4. resultado da extensão salva status + observação — mas NAO marca a ultima consulta (ela e a hora do clique em Consultar, 10/12/2026 às 11:12)"
curl -s -b $JAR -X POST "$B/api/processos/$ID/resultado" -H 'Content-Type: application/json' -d '{"status":"Em análise","observacao":"Consultado em 10/12/2026 às 09:00 — Minhas solicitações: Concessão de CR | Em análise"}'; echo
curl -s -b $JAR "$B/api/processos" | grep -o '"status":"Em análise"'
if curl -s -b $JAR "$B/api/processos" | grep -q '"ultimaConsultaEm":"[^"]*"'; then echo "FALHOU: o resultado sobrescreveu a ultima consulta!"; exit 1; fi
echo "OK: resultado salvou status/observacao sem tocar na ultima consulta"

say "5. zip da extensão servido 200, versão 0.1.5, sem cache (o Felipe baixava o zip velho por cache)"
curl -s -o /dev/null -w "zip: %{http_code} %{content_type}\n" "$B/extensao/tiro-facil-processos.zip"
curl -s -D /tmp/spq-extensao-headers.txt -o /tmp/spq-extensao.zip "$B/extensao/tiro-facil-processos.zip"; unzip -l /tmp/spq-extensao.zip
grep -qi "cache-control: no-store" /tmp/spq-extensao-headers.txt && echo "anti-cache no zip: OK"
unzip -p /tmp/spq-extensao.zip manifest.json | grep -q '"version": "0.1.5"' && echo "versao 0.1.5 no zip: OK"
unzip -l /tmp/spq-extensao.zip | grep -q "icons/icon16.png" && unzip -l /tmp/spq-extensao.zip | grep -q "icons/icon128.png" && echo "icones da logo no zip: OK"
test "$(unzip -l /tmp/spq-extensao.zip | tail -1 | awk '{print $2}')" = "11" && echo "zip com 11 arquivos: OK"

say "6. bundle contém os textos da extensão na guia Processos e o botão de verificar"
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
grep -c "Extensão Tiro Fácil" "$BUNDLE"
grep -c "Consultar processo (extensão)" "$BUNDLE"
grep -c "tiro-facil-processos.zip" "$BUNDLE"
grep -c "tiro-facil-processos.zip?v=0.1.5" "$BUNDLE"
grep -c "tiro-facil-extensao-pronta" "$BUNDLE"
grep -ci "verificar novamente" "$BUNDLE"
grep -c "tiro-facil-verificar-extensao" "$BUNDLE"

say "7. detecção da extensão usa marcador no DOM (não só window, que o mundo isolado do Chrome não vê)"
grep -c "dataset.tiroFacilExtensao" extension/content-secretaria.js
grep -c "tiro-facil-verificar-extensao" extension/content-secretaria.js

say "8. 2FA: a extensão nunca digita nada no campo do código (bug do Felipe em 10/12/2026) — e a guarda NÃO pode abortar na tela normal de login (regressão da v0.1.2, Felipe 11:27 -03: o hCaptcha embutido do gov.br fazia a extensão sair sem digitar nada)"
grep -c "estaNaTelaDeCodigo2FA" extension/content-gov.js
grep -c "TF_GOV_LOGIN_ENVIADO" extension/content-gov.js extension/background.js
grep -c "loginEnviado" extension/background.js
grep -c "temCaptchaVisivel" extension/content-gov.js
# A GUARDA 1 (início de rodar) só pode usar estaNaTelaDeCodigo2FA:
# temVerificacao() na guarda abortava na tela de login, porque o
# gov.br sempre traz o hCaptcha embutido.
GUARDA1=$(awk '/GUARDA 1/{f=1} f && /estaNaTelaDeCodigo2FA/{print; exit}' extension/content-gov.js)
echo "$GUARDA1" | grep -q "temVerificacao" && { echo "ERRO: GUARDA 1 usa temVerificacao — volta a regressão da v0.1.2"; exit 1; }
echo "GUARDA 1 só usa estaNaTelaDeCodigo2FA: OK"
# O seletor genérico que casava com o campo do código não pode voltar
# (só vale fora de comentário — os comentários explicam o bug):
if grep -v "^\s*//" extension/content-gov.js | grep -q "input\[inputmode='numeric'\]" || grep -v "^\s*//" extension/content-gov.js | grep -q "input\[type='text'\]"; then echo "ERRO: seletor generico de CPF presente em content-gov.js"; exit 1; fi
echo "sem seletor generico de CPF em content-gov.js: OK"
node scripts/test-2fa-harness.mjs || exit 1

echo
echo "FIM — tudo acima deve mostrar: zip gerado, 401 sem login, 400 sem status/observação, 404 cliente inexistente, status 'Em análise' salvo (sem tocar na ultima consulta, que é a hora do clique), zip 200 com manifest/background/content/popup/README, 1+ ocorrência dos textos da extensão no bundle (incluindo 'Verificar novamente'), e o marcador dataset.tiroFacilExtensao no content script."

say "9. detecção automática de 2FA: a tela do código manda TF_GOV_PRECISA_2FA e o background marca o cliente (selo ao lado da Última consulta)"
grep -c "TF_GOV_PRECISA_2FA" extension/content-gov.js extension/background.js
grep -c "marcarVerificacaoDuasEtapas" extension/background.js
grep -c '/processos/${clienteId}/verificacao' extension/background.js
grep -c '"verificacao"' server/src/routes.ts
grep -c "temVerificacaoDuasEtapas" server/src/routes.ts server/src/schema.ts client/src/App.tsx
grep -c "Verificação em duas etapas" client/src/App.tsx
# CAPTCHA continua com o tipo genérico e NÃO marca o selo:
grep -c "TF_GOV_PRECISA_VERIFICACAO" extension/content-gov.js extension/background.js

say "10. filtro da leitura (pedido do Felipe, 10/12/2026 às 12:50, refinado às 12:51): só processos protocolados em análise / prontos para análise — nada de menu, rodapé, versão, copyright, processos completos nem aguardando documentos"
grep -c "lerTabelaSolicitacoes" extension/content-gov.js
grep -c "Nenhum processo em andamento" extension/content-gov.js
grep -c "STATUS_EM_ANDAMENTO" extension/content-gov.js
# O despejo cru do texto da página não pode voltar:
if grep -v "^\s*//" extension/content-gov.js | grep -q "trecho.slice(0, 500)"; then echo "ERRO: despejo cru do texto da página voltou em content-gov.js"; exit 1; fi
echo "sem despejo cru do texto da página: OK"
# O harness cobre o filtro (cenários E/F) junto com o 2FA (A-D):
node scripts/test-2fa-harness.mjs | grep -c "OK: E)" | grep -q "7" && echo "harness E (filtro em análise/pronto): OK"
node scripts/test-2fa-harness.mjs | grep -c "OK: F)" | grep -q "4" && echo "harness F (nenhum em andamento): OK"
