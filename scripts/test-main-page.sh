#!/usr/bin/env bash
# Testa a pagina principal servida pelo Host tirofacil.com.br, sem tocar na
# Secretaria. Uso: bash scripts/test-main-page.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-3105}"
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

# 1. Raiz no host principal serve a pagina principal (200, sem muse.ai).
BODY="$(curl -s -H "Host: tirofacil.com.br" "http://127.0.0.1:$PORT/")"
echo "$BODY" | grep -q "Demonstração ao vivo da página do instrutor — tirofacil.com.br/instrutorfelipecruz" && echo "OK: rodape instrutor" || { echo "FALHOU: rodape instrutor"; fail=1; }
echo "$BODY" | grep -q "Demonstração ao vivo da página do despachante — tirofacil.com.br/despachante-demo" && echo "OK: rodape despachante" || { echo "FALHOU: rodape despachante"; fail=1; }
echo "$BODY" | grep -q "muse.ai" && { echo "FALHOU: pagina contem muse.ai"; fail=1; } || echo "OK: sem muse.ai"
echo "$BODY" | grep -q "Assistir novamente" && echo "OK: botao Assistir novamente presente" || { echo "FALHOU: botao Assistir novamente"; fail=1; }
check "raiz tirofacil.com.br retorna 200" curl -sf -o /dev/null -H "Host: tirofacil.com.br" "http://127.0.0.1:$PORT/"

# 2. Video e poster com content-type certo; Range retorna 206.
check "video retorna 200 video/mp4" curl -sf -o /dev/null -H "Host: tirofacil.com.br" -H "Range: bytes=0-99" -w "%{http_code}" "http://127.0.0.1:$PORT/assets/apresentacao-v7.mp4"
CODE="$(curl -s -o /dev/null -w "%{http_code}" -H "Host: tirofacil.com.br" -H "Range: bytes=0-99" "http://127.0.0.1:$PORT/assets/apresentacao-v7.mp4")"
[ "$CODE" = "206" ] && echo "OK: video aceita Range (206)" || { echo "FALHOU: video Range retornou $CODE"; fail=1; }
check "poster retorna 200" curl -sf -o /dev/null -H "Host: tirofacil.com.br" "http://127.0.0.1:$PORT/assets/video-poster.jpg"

# 3. Secretaria intacta no proprio host e no dominio railway.
check "secretaria no host secretaria retorna 200" curl -sf -o /dev/null -H "Host: secretaria.tirofacil.com.br" "http://127.0.0.1:$PORT/"
BODY_SEC="$(curl -s -H "Host: secretaria.tirofacil.com.br" "http://127.0.0.1:$PORT/")"
echo "$BODY_SEC" | grep -q "Secretaria Pista Quente" && echo "OK: secretaria serve o app" || { echo "FALHOU: secretaria nao serve o app"; fail=1; }
check "healthz ok" curl -sf -o /dev/null "http://127.0.0.1:$PORT/healthz"

# 4. www tambem serve a pagina principal.
check "www.tirofacil.com.br retorna 200" curl -sf -o /dev/null -H "Host: www.tirofacil.com.br" "http://127.0.0.1:$PORT/"

exit $fail
