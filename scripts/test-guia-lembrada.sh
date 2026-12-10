#!/bin/bash
# Regressão 2026-12-10: a Secretaria tem que lembrar a guia ativa ao
# atualizar a página (F5). O Felipe estava em Despachantes, atualizava
# e voltava para a Guia. A guia ativa fica guardada neste aparelho
# (localStorage "iat-tab") e é restaurada ao carregar — só o nome da
# guia, nada de dados de clientes.
set -e
cd "$(dirname "$0")/.."
SRC=client/src/App.tsx
BUNDLE=$(ls -t client/dist/main-*.js | head -1)
echo "bundle: $BUNDLE"

# 1. A guia inicial lê a guia salva e só aceita uma guia válida.
grep -q 'localStorage.getItem("iat-tab")' "$SRC" || {
  echo "FALHOU: App.tsx não lê a guia salva (iat-tab) ao carregar"
  exit 1
}
grep -q 'ALL_TABS.some' "$SRC" || {
  echo "FALHOU: guia salva não é validada contra ALL_TABS"
  exit 1
}

# 2. Cada troca de guia grava a guia nova.
grep -q 'localStorage.setItem("iat-tab", tab)' "$SRC" || {
  echo "FALHOU: troca de guia não grava iat-tab"
  exit 1
}

# 3. Sem volta forçada para "guia" na inicialização.
grep -q 'useState<Tab>("guia")' "$SRC" && {
  echo "FALHOU: estado inicial ainda é sempre 'guia'"
  exit 1
}

# 4. No bundle compilado: a chave iat-tab e a leitura ao carregar.
grep -q "iat-tab" "$BUNDLE" || {
  echo "FALHOU: 'iat-tab' ausente no bundle"
  exit 1
}

echo "OK: guia ativa lembrada ao atualizar (iat-tab, restaurada e validada)"
