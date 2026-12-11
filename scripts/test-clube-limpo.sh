#!/usr/bin/env bash
# Teste estático da guia Clube de Tiro — pedido do Felipe em 11/12/2026:
# tirar o texto introdutório e deixar o layout limpo: só o título
# "Clube de Tiro" e os 3 cartões das ferramentas, sem texto explicativo
# e sem o cartão externo "Painel do clube". Uso: ./scripts/test-clube-limpo.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'EOF'
src = open("client/src/App.tsx").read()

# Recortar só o ClubeView (começa na função e termina na próxima função).
start = src.index("function ClubeView()")
end = src.index("\nfunction ", start + 10)
bloco = src[start:end]

erros = []
def check(cond, msg):
    if not cond:
        erros.append(msg)

check("Ferramentas do clube: envie o Termo de Curso" not in bloco,
      "texto introdutório da guia Clube de Tiro ainda está na tela")
check("Painel do clube — menu" not in bloco,
      "cartão externo 'Painel do clube' ainda está na tela")
check(">Painel do clube<" not in bloco,
      "título 'Painel do clube' ainda está visível na tela")
check("Nenhuma ferramenta aberta" not in bloco,
      "texto 'Nenhuma ferramenta aberta' ainda está na tela")
check("Clube de Tiro" in bloco, "falta o título 'Clube de Tiro'")
for titulo in ("Termo de Curso de Fundamentos Práticos",
               "Acervo de competições",
               "Criar minha página de despachante"):
    check(titulo in bloco, f"falta o cartão '{titulo}'")

# Botões mais bonitos (pedido do Felipe, 11/12/2026): mesmo padrão dos
# botões de credenciados da Guia — cartão azul-marinho cheio, ícone em
# círculo laranja em cima e título branco centralizado. Recorta só o
# menu (do comentário do painel até o botão "Voltar ao menu").
mstart = bloco.index("Painel do clube:")
mend = bloco.index("Voltar ao menu do painel")
menu = bloco[mstart:mend]
check("bg-[#0b2239]" in menu, "menu sem cartão azul-marinho cheio")
check("bg-[var(--brand-orange)]" in menu, "menu sem círculo laranja no ícone")
check("flex-col items-center" in menu, "menu sem layout vertical centralizado")
check("bg-[var(--surface)]" not in menu, "menu ainda usa o cartão branco antigo")

if erros:
    print("FALHOU:")
    for e in erros:
        print(" -", e)
    raise SystemExit(1)
print("OK: guia Clube de Tiro limpa — só título e os 3 cartões, sem texto explicativo.")
EOF
