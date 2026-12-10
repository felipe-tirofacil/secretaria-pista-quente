#!/usr/bin/env bash
# Testa a pagina premium de Felipe Cruz HOSPEDADA aqui
# (tirofacil.com.br/instrutorfelipecruz, servida de felipe-page/), sem
# redirecionamento para o muse.ai e sem tocar na Secretaria.
# Uso: bash scripts/test-felipe-page-hospedada.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-3110}"
TMP="$(mktemp -d)"
export DATA_DIR="$TMP/data" EMAIL_PROVIDER=log PORT="$PORT"

cd "$ROOT"
bun server/src/index.ts > "$TMP/server.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; rm -rf "$TMP"' EXIT
for _ in $(seq 1 30); do curl -sf "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1 && break; sleep 1; done

fail=0
check() { # check <descricao> <comando...>
  local desc="$1"; shift
  if "$@" >/dev/null 2>&1; then echo "OK: $desc"; else echo "FALHOU: $desc"; fail=1; fi
}
# Comparacao por substring em bash (sem pipe): com pipefail, o
# `printf | grep -q` morre com SIGPIPE quando o corpo (79 KB) excede o
# buffer do pipe e o grep sai no primeiro match.
must_contain() { # must_contain <descricao> <corpo> <texto>
  if [[ "$2" == *"$3"* ]]; then echo "OK: $1"; else echo "FALHOU: $1 (falta: $3)"; fail=1; fi
}
must_not_contain() { # must_not_contain <descricao> <corpo> <texto>
  if [[ "$2" == *"$3"* ]]; then echo "FALHOU: $1 (contem: $3)"; fail=1; else echo "OK: $1"; fi
}

B="http://127.0.0.1:$PORT"
H="Host: tirofacil.com.br"

# 1. /instrutorfelipecruz no host principal serve a premium (200, sem muse.ai).
BODY="$(curl -s -H "$H" "$B/instrutorfelipecruz")"
check "/instrutorfelipecruz retorna 200" curl -sf -o /dev/null -H "$H" "$B/instrutorfelipecruz"
must_not_contain "pagina sem muse.ai" "$BODY" "muse.ai"
must_contain "nome do instrutor" "$BODY" "Felipe Cruz"
must_contain "arma Masada" "$BODY" "IWI MASSADA"
must_contain "arma RT66" "$BODY" "TAURUS RT66"
must_contain "arma Puma" "$BODY" "CBC PUMA 24 Polegadas"
must_contain "arma Espingarda" "$BODY" "Espingarda CAL.12"
must_contain "checklist presente" "$BODY" "checklist"
must_contain "FAQ presente" "$BODY" "Perguntas frequentes"
must_contain "apostila Cartilha" "$BODY" "cartilha-de-armamento-e-tiro.pdf"
must_contain "apostila Sintese 111p" "$BODY" "sintese-de-temas-para-avaliacao-de-capacidade-tecnica-30-12-2020.pdf"
must_contain "prateleira simulado Essencial" "$BODY" "pay.kiwify.com.br/GXoQADC"
must_contain "prateleira simulado Avancado" "$BODY" "pay.kiwify.com.br/kbCeZsX"
must_contain "prateleira video dia da prova" "$BODY" "pay.kiwify.com.br/VX1sM6k"
must_contain "prateleira combo" "$BODY" "pay.kiwify.com.br/AsA5kxZ"
must_contain "WhatsApp do instrutor" "$BODY" "5522988388160"
must_contain "botao enviar p/ instrutor" "$BODY" "Enviar direto para o Instrutor Credenciado na PF"
must_contain "botao enviar p/ despachante" "$BODY" "Enviar para meu despachante"
must_contain "ficha via wa.me no JS" "$BODY" "wa.me/"
must_contain "Instagram" "$BODY" "@instrutorfelipecruz"
must_contain "clube 7.62" "$BODY" "Clube de Tiro 7.62"
must_contain "assets com caminho absoluto" "$BODY" "/instrutorfelipecruz/assets/foto-de-perfil.jpg"

# 2. Com barra final tambem serve a mesma pagina.
BODY_SLASH="$(curl -s -H "$H" "$B/instrutorfelipecruz/")"
check "/instrutorfelipecruz/ retorna 200" curl -sf -o /dev/null -H "$H" "$B/instrutorfelipecruz/"
must_contain "barra final serve a premium" "$BODY_SLASH" "Felipe Cruz"

# 3. Os 5 assets carregam (200, content-type de imagem).
for a in foto-de-perfil.jpg foto-de-capa.jpg masada-icon.png rt66-icon.png puma-icon.png; do
  check "asset $a retorna 200" curl -sf -o /dev/null -H "$H" "$B/instrutorfelipecruz/assets/$a"
done
CT="$(curl -s -o /dev/null -w "%{content_type}" -H "$H" "$B/instrutorfelipecruz/assets/foto-de-perfil.jpg")"
[ "$CT" = "image/jpeg" ] && echo "OK: content-type foto-de-perfil image/jpeg" || { echo "FALHOU: content-type foto-de-perfil ($CT)"; fail=1; }

# 4. Pagina principal e Secretaria intactas.
check "raiz tirofacil.com.br continua 200" curl -sf -o /dev/null -H "$H" "$B/"
BODY_MAIN="$(curl -s -H "$H" "$B/")"
must_contain "raiz ainda e a pagina principal" "$BODY_MAIN" "instrutorfelipecruz"
check "secretaria no proprio host retorna 200" curl -sf -o /dev/null -H "Host: secretaria.tirofacil.com.br" "$B/"
BODY_SEC="$(curl -s -H "Host: secretaria.tirofacil.com.br" "$B/")"
echo "$BODY_SEC" | grep -q "Secretaria Pista Quente" && echo "OK: secretaria serve o app" || { echo "FALHOU: secretaria nao serve o app"; fail=1; }
# A premium NAO vaza para o host da Secretaria.
BODY_SEC_FP="$(curl -s -H "Host: secretaria.tirofacil.com.br" "$B/instrutorfelipecruz")"
echo "$BODY_SEC_FP" | grep -q "Felipe Cruz" && { echo "FALHOU: premium servida no host da secretaria"; fail=1; } || echo "OK: premium so no host principal"
check "www.tirofacil.com.br/instrutorfelipecruz retorna 200" curl -sf -o /dev/null -H "Host: www.tirofacil.com.br" "$B/instrutorfelipecruz"
check "healthz ok" curl -sf -o /dev/null "$B/healthz"

exit $fail
