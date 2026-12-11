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

# Explicação só no Termo de Curso (pedido do Felipe, 11/12/2026):
# "O cliente preenche o formulário que vai pro WhatsApp dele e você
# só baixa e imprime." — nos outros cartões, nada de texto explicativo.
# A string vive na definição dos itens (antes do recorte do menu), por
# isso é conferida no bloco inteiro; o menu só precisa renderizá-la.
explicacao = "O cliente preenche o formulário que vai pro WhatsApp dele e você só baixa e imprime."
check(explicacao in bloco, "falta a explicação no cartão do Termo de Curso")
check(bloco.count(explicacao) == 1, "explicação aparece mais de uma vez (só o Termo pode ter)")
check(bloco.count("O cliente preenche") == 1, "texto explicativo em outro cartão além do Termo")
termo_item = bloco[bloco.index('id: "termo"'):bloco.index('id: "competicoes"')]
check(explicacao in termo_item, "explicação não está associada ao item do Termo")
check("{item.descricao}" in menu, "menu não renderiza a descrição do item")

if erros:
    print("FALHOU:")
    for e in erros:
        print(" -", e)
    raise SystemExit(1)
print("OK: guia Clube de Tiro limpa — só título e os 3 cartões, sem texto explicativo.")
EOF
