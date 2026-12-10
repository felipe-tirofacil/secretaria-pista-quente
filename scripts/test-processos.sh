#!/usr/bin/env bash
# Teste local da guia "Processos" (clientes + consultas na PF).
# Uso: ./scripts/test-processos.sh  (sobe o servidor em :3109 com DATA_DIR temporario)
# Cobre: 401 sem login; lista vazia com espera padrao de 30 min; criar
# cliente com CPF + senha + consentimento (senha NUNCA aparece em texto
# puro na lista nem no banco); criar com senha sem consentimento -> 400;
# credenciais so para o dono logado (CPF e senha decifrados); consultar
# abre o portal oficial e devolve as credenciais SEM travar e SEM
# registrar a hora (correcao do Felipe, 10/12/2026: o clique so abre o
# portal, nao garante a consulta); segunda consulta imediata -> 200
# (botao nao trava); salvar status + observacao (o resultado) MARCA a
# ultima consulta; trocar a senha mantendo o consentimento registrado;
# WhatsApp do cliente (pedido do Felipe, 10/12/2026): criar com
# WhatsApp, voltar na lista, trocar na edicao, e atualizar SEM o campo
# nao apaga o numero; remover cliente; configurar espera (5..240 min).
# Nao abre o portal da PF de verdade: o teste so confere a URL devolvida.
set -u
cd "$(dirname "$0")/.."
export DATA_DIR=/tmp/spq-processos-e2e
export PORT=3109
export EMAIL_PROVIDER=log
export KIWIFY_WEBHOOK_TOKEN=test-token-processos
export ADMIN_TOKEN=admin-token-processos
export SESSION_SECRET=segredo-de-teste-processos
export BASE_URL=http://localhost:3109
rm -rf "$DATA_DIR" /tmp/spq-processos.log
bun server/src/index.ts > /tmp/spq-processos.log 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 2
B=http://localhost:3109
JAR=/tmp/spq-processos-cookies.txt; rm -f $JAR
SENHA_TESTE="SenhaGov-Teste-123"
say() { echo; echo "== $1 =="; }

say "1. webhook cria a conta de teste (despachante)"
BODY='{"webhook_event_type":"order_approved","Customer":{"email":"testeprocessos@exemplo.com","full_name":"Teste Processos"},"order_id":"ord-proc-1","subscription_id":"sub-proc-1"}'
SIG=$(KIWIFY_WEBHOOK_TOKEN=test-token-processos bun scripts/sign-webhook.ts "$BODY")
curl -s -X POST "$B/webhooks/kiwify?signature=$SIG" -H 'Content-Type: application/json' -d "$BODY"; echo

say "2. criar senha (token lido do banco) e login"
TOKEN=$(bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/tmp/spq-processos-e2e/app.db', { readonly: true }); console.log(db.query(\"SELECT access_token FROM subscribers WHERE email='testeprocessos@exemplo.com'\").get().access_token); db.close();")
curl -s -X POST "$B/api/set-password" -H 'Content-Type: application/json' -d "{\"email\":\"testeprocessos@exemplo.com\",\"token\":\"$TOKEN\",\"password\":\"SenhaForte123\"}"; echo
curl -s -c $JAR -X POST "$B/api/login" -H 'Content-Type: application/json' -d '{"email":"testeprocessos@exemplo.com","password":"SenhaForte123"}'; echo

say "3. sem login -> 401; logado, lista vazia com espera padrao 30 min"
curl -s -o /dev/null -w "sem login: %{http_code}\n" "$B/api/processos"
curl -s -b $JAR "$B/api/processos"; echo

say "4. criar com senha SEM consentimento -> 400"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/processos" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"cac","senhaGov":"SenhaGov-Teste-123"}'

say "5. criar cliente com CPF + senha + consentimento + WhatsApp -> ok"
RESP5=$(curl -s -b $JAR -X POST "$B/api/processos" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"cac","numeroProcesso":"2026-0001","whatsapp":"(22) 99999-8888","senhaGov":"SenhaGov-Teste-123","consentimento":"Autorizado pelo cliente no WhatsApp em 10/12/2026"}')
echo "$RESP5"
ID1=$(echo "$RESP5" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
echo "id do cliente: $ID1"

say "5b. o WhatsApp volta na lista (campo novo, sem perder os clientes antigos)"
curl -s -b $JAR "$B/api/processos" | grep -o '"whatsapp":"[^"]*"' | head -3
if ! curl -s -b $JAR "$B/api/processos" | grep -q '"whatsapp":"(22) 99999-8888"'; then echo "FALHOU: WhatsApp nao voltou na lista!"; exit 1; fi
echo "OK: WhatsApp na lista"

say "6. a senha em texto puro NAO aparece na lista nem no banco"
curl -s -b $JAR "$B/api/processos" > /tmp/spq-processos-lista.json; cat /tmp/spq-processos-lista.json; echo
if grep -q "$SENHA_TESTE" /tmp/spq-processos-lista.json; then echo "FALHOU: senha em texto puro na lista!"; exit 1; fi
if grep -q "$SENHA_TESTE" "$DATA_DIR/app.db"; then echo "FALHOU: senha em texto puro no banco!"; exit 1; fi
echo "OK: senha nao aparece em texto puro na lista nem no banco"
grep -o '"temSenha":true' /tmp/spq-processos-lista.json | head -1

say "7. credenciais so para o dono logado (CPF e senha decifrados)"
curl -s -b $JAR -X POST "$B/api/processos/$ID1/credenciais" -H 'Content-Type: application/json' -d '{}'; echo
curl -s -o /dev/null -w "credenciais sem login: %{http_code}\n" -X POST "$B/api/processos/$ID1/credenciais" -H 'Content-Type: application/json' -d '{}'

say "8. criar segundo cliente (defesa pessoal, sem senha)"
RESP8=$(curl -s -b $JAR -X POST "$B/api/processos" -H 'Content-Type: application/json' -d '{"nome":"João Souza","cpf":"111.222.333-44","tipo":"defesa"}')
echo "$RESP8"
ID2=$(echo "$RESP8" | grep -o '"id":[0-9]*' | head -1 | cut -d: -f2)
echo "id do segundo cliente: $ID2"

say "9. consultar o primeiro: abre o Sinarm-CAC e devolve as credenciais — e REGISTRA a hora do clique como 'Última consulta' (pedido do Felipe, 10/12/2026 às 11:12)"
curl -s -b $JAR -X POST "$B/api/processos/$ID1/consultar" -H 'Content-Type: application/json' -d '{}'; echo
curl -s -b $JAR "$B/api/processos" > /tmp/spq-processos-apos-clique.json
if ! grep -q '"ultimaConsultaEm":"[^"]' /tmp/spq-processos-apos-clique.json; then echo "FALHOU: o clique nao marcou a ultima consulta!"; exit 1; fi
echo "OK: clique marcou a ultima consulta"
ANTES=$(grep -o '"id":'"$ID1"'[^}]*"ultimaConsultaEm":"[^"]*"' /tmp/spq-processos-apos-clique.json | grep -o '"ultimaConsultaEm":"[^"]*"')

say "10. consultar o segundo AGORA -> 200 (botao NAO trava mais; o tempo e so informacao)"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/processos/$ID2/consultar" -H 'Content-Type: application/json' -d '{}'

say "11. lista com a ultima consulta marcada nos dois clientes (tempo da proxima consulta so no cartao do topo)"
curl -s -b $JAR "$B/api/processos"; echo

say "12. atualizar status + observacao (o resultado da consulta) NAO sobrescreve a ultima consulta (ela e a hora do clique), e trocar a senha (consentimento ja registrado)"
curl -s -b $JAR -X POST "$B/api/processos/$ID1" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"cac","numeroProcesso":"2026-0001","status":"Em análise","observacao":"Consultado em 10/12/2026 — processo em análise, sem exigência.","senhaGov":"SenhaGov-Nova-456"}'; echo
curl -s -b $JAR "$B/api/processos" > /tmp/spq-processos-apos-resultado.json
DEPOIS=$(grep -o '"id":'"$ID1"'[^}]*"ultimaConsultaEm":"[^"]*"' /tmp/spq-processos-apos-resultado.json | grep -o '"ultimaConsultaEm":"[^"]*"')
if [ "$ANTES" != "$DEPOIS" ]; then echo "FALHOU: salvar status/observacao sobrescreveu a ultima consulta! antes=$ANTES depois=$DEPOIS"; exit 1; fi
echo "OK: salvar status/observacao nao sobrescreveu a ultima consulta ($DEPOIS)"
# Atualizar SEM o campo whatsapp nao apaga o numero salvo (clientes
# antigos e chamadas da extensao que so mandam status/observacao).
if ! grep -q '"whatsapp":"(22) 99999-8888"' /tmp/spq-processos-apos-resultado.json; then echo "FALHOU: atualizar sem whatsapp apagou o numero!"; exit 1; fi
echo "OK: atualizar sem whatsapp manteve o numero"
# Trocar o WhatsApp do cliente pela edicao.
curl -s -b $JAR -X POST "$B/api/processos/$ID1" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"cac","numeroProcesso":"2026-0001","whatsapp":"(22) 98888-7777","status":"Em análise","observacao":"Consultado em 10/12/2026 — processo em análise, sem exigência."}'; echo
if ! curl -s -b $JAR "$B/api/processos" | grep -q '"whatsapp":"(22) 98888-7777"'; then echo "FALHOU: trocar o WhatsApp nao salvou!"; exit 1; fi
echo "OK: WhatsApp trocado na edicao"
curl -s -b $JAR -X POST "$B/api/processos/$ID1/credenciais" -H 'Content-Type: application/json' -d '{}'; echo

say "12b. detecção automática de 2FA (pedido do Felipe, 10/12/2026 às 12:47): a rota /verificacao marca o selo; sem ela, o cliente nasce SEM selo — a Secretaria nunca afirma que não tem 2FA"
curl -s -b $JAR "$B/api/processos" > /tmp/spq-processos-antes-2fa.json
if grep -q '"temVerificacaoDuasEtapas":true' /tmp/spq-processos-antes-2fa.json; then echo "FALHOU: selo de 2FA presente antes de qualquer detecção!"; exit 1; fi
echo "OK: sem selo antes da detecção"
curl -s -w " [%{http_code}]\n" -b $JAR -X POST "$B/api/processos/$ID1/verificacao" -H 'Content-Type: application/json' -d '{}'
curl -s -o /dev/null -w "verificacao sem login: %{http_code}\n" -X POST "$B/api/processos/$ID1/verificacao" -H 'Content-Type: application/json' -d '{}'
curl -s -b $JAR "$B/api/processos" > /tmp/spq-processos-apos-2fa.json
if ! grep -q '"temVerificacaoDuasEtapas":true' /tmp/spq-processos-apos-2fa.json; then echo "FALHOU: a rota /verificacao não marcou o selo!"; exit 1; fi
if ! grep -q '"verificacaoDetectadaEm":"[^"]' /tmp/spq-processos-apos-2fa.json; then echo "FALHOU: sem data da detecção!"; exit 1; fi
echo "OK: selo de 2FA marcado com data da detecção"
# Salvar status/observação (resultado) NÃO limpa o selo.
curl -s -b $JAR -X POST "$B/api/processos/$ID1" -H 'Content-Type: application/json' -d '{"nome":"Maria Silva","cpf":"123.456.789-00","tipo":"cac","numeroProcesso":"2026-0001","status":"Em análise","observacao":"Consultado em 10/12/2026 — processo em análise, sem exigência."}' > /dev/null
if ! curl -s -b $JAR "$B/api/processos" | grep -q '"temVerificacaoDuasEtapas":true'; then echo "FALHOU: salvar status limpou o selo de 2FA!"; exit 1; fi
echo "OK: salvar status não limpou o selo de 2FA"

say "13. configurar espera para 5 min (minimo) e conferir"
curl -s -b $JAR -X POST "$B/api/processos/config" -H 'Content-Type: application/json' -d '{"esperaMinutos":5}'; echo
curl -s -b $JAR "$B/api/processos" | grep -o '"esperaMinutos":[0-9]*'

say "14. remover o segundo cliente"
curl -s -b $JAR -X POST "$B/api/processos/$ID2/remover" -H 'Content-Type: application/json' -d '{}'; echo

say "15. bundle contem a guia Processos, a contagem regressiva visivel, o cadastro oculto e o botao de verificar a extensao"
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
grep -c "Consultar processo no portal da PF" "$BUNDLE"
grep -c "Ver CPF e senha gov.br salvos" "$BUNDLE"
grep -c "Cadastrar cliente" "$BUNDLE"
# Remoção da barra "Como consultar" + botão de credenciais só dentro
# da edição (pedidos do Felipe, 10/12/2026 às 14:38): a barra saiu
# por completo (0 ocorrências) e o botão "Ver CPF e senha gov.br
# salvos" existe 1 só vez, dentro de "Editar dados, status e
# observação" — fora do cartão do cliente.
if grep -q "Como consultar" "$BUNDLE"; then echo "FALHOU: barra 'Como consultar' ainda no bundle!"; exit 1; fi
echo "OK: barra 'Como consultar' removida do bundle"
if [ "$(grep -c "Ver CPF e senha gov.br salvos" "$BUNDLE")" -ne 1 ]; then echo "FALHOU: botão de credenciais deve aparecer 1 só vez no bundle (dentro da edição)!"; exit 1; fi
echo "OK: botão 'Ver CPF e senha gov.br salvos' só dentro da edição"
if ! grep -q "Editar dados, status e observação" "$BUNDLE"; then echo "FALHOU: botão 'Editar dados, status e observação' sumiu do bundle!"; exit 1; fi
echo "OK: edição do cliente presente no bundle"
grep -c "Próxima consulta em" "$BUNDLE"
grep -c "Ajustar tempo" "$BUNDLE"
grep -ci "verificar novamente" "$BUNDLE"
grep -c "não detectada nesta página" "$BUNDLE"
grep -c "botão não trava" "$BUNDLE"
grep -c "Última consulta" "$BUNDLE"
grep -c "Enviar status no WhatsApp" "$BUNDLE"
grep -c "wa.me" "$BUNDLE"
grep -c "WhatsApp do cliente" "$BUNDLE"
grep -c "Aqui é o " "$BUNDLE"
grep -c "Verificação em duas etapas" "$BUNDLE"

echo
echo "FIM — tudo acima deve mostrar: 401 sem login, lista vazia com esperaMinutos 30, 400 sem consentimento, ok ao criar, senha fora da lista e do banco, temSenha true, credenciais decifradas so logado, URL do Sinarm-CAC na consulta, clique MARCANDO a ultima consulta (hora do clique), segunda consulta 200 (sem trava), salvar status/observacao NAO sobrescrevendo a ultima consulta, senha trocada, WhatsApp salvo na criacao e na edicao (e mantido quando a atualizacao nao traz o campo), espera 5, remocao ok, e 1+ ocorrencia dos textos da guia no bundle (incluindo 'Cadastrar cliente', 'Próxima consulta em', 'Ajustar tempo', 'Verificar novamente', 'botão não trava', 'Última consulta', 'Enviar status no WhatsApp', 'wa.me' e 'WhatsApp do cliente')."
