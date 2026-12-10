#!/usr/bin/env bash
# Cartão do tempo de consulta enxuto (pedidos do Felipe, 10/12/2026
# às 13:14 e 13:15): SOMENTE "Próxima consulta em" + tempo, num
# cartão bem pequenininho no canto superior direito; o texto de
# orientação e o campo "Esperar entre uma consulta e outra" ficam
# dentro do botão "Ajustar tempo", fechado por padrão.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js 2>/dev/null | head -1 || true)
fail=0
check() { if [ "$2" = "ok" ]; then echo "OK: $1"; else echo "FALHOU: $1"; fail=1; fi; }

grep -q "Próxima consulta em" "$SRC" && check "chip mostra Próxima consulta em" ok || check "chip mostra Próxima consulta em" fail
grep -q "formatarContagem(faltaSegundos)" "$SRC" && check "chip mostra o tempo MM:SS" ok || check "chip mostra o tempo MM:SS" fail
! grep -q "Pode consultar agora" "$SRC" && check "chip sem outro texto (só Próxima consulta em + tempo)" ok || check "chip sem outro texto (só Próxima consulta em + tempo)" fail
grep -q "shrink-0 rounded-xl" "$SRC" && check "cartão bem pequenininho no canto superior direito" ok || check "cartão bem pequenininho no canto superior direito" fail
! grep -q "text-5xl font-extrabold tabular-nums" "$SRC" && check "sem o relógio gigante (text-5xl) do cartão antigo" ok || check "sem o relógio gigante (text-5xl) do cartão antigo" fail
grep -q "Ajustar tempo" "$SRC" && check "botão Ajustar tempo existe" ok || check "botão Ajustar tempo existe" fail
grep -q "mostrarAjusteTempo" "$SRC" && check "painel de ajuste abre só pelo botão (fechado por padrão)" ok || check "painel de ajuste abre só pelo botão (fechado por padrão)" fail
! grep -q "<details" "$SRC" && check "ajuste não é mais <details> — é botão" ok || check "ajuste não é mais <details> — é botão" fail
grep -q "Esperar entre uma consulta e outra (minutos)" "$SRC" && check "campo de minutos dentro do painel de ajuste" ok || check "campo de minutos dentro do painel de ajuste" fail
grep -q "Última consulta" "$SRC" && check "Última consulta ao lado do status mantida" ok || check "Última consulta ao lado do status mantida" fail
[ -n "$BUNDLE" ] && grep -q "Ajustar tempo" "$BUNDLE" && check "bundle mais recente contém o botão Ajustar tempo" ok || check "bundle mais recente contém o botão Ajustar tempo" fail
exit $fail
