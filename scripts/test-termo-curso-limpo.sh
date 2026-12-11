#!/usr/bin/env bash
# Teste estático da tela do Termo de Curso (guia Clube de Tiro) — pedido do
# Felipe em 11/12/2026: tela limpa, só o WhatsApp para digitar; os dados do
# clube ficam atrás do botão "Editar dados do clube", igual ao termo de
# autorização do despachante. Uso: ./scripts/test-termo-curso-limpo.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'EOF'
src = open("client/src/App.tsx").read()

# O bloco do Termo de Curso começa no cartão da ferramenta e termina no
# Painel de termos; recortar para não confundir com o termo do despachante.
start = src.index('aria-label="Termo de Curso de Fundamentos Práticos"')
end = src.index("Painel de termos", start)
bloco = src[start:end]

erros = []
def check(cond, msg):
    if not cond:
        erros.append(msg)

check("Editar dados do clube" in bloco, "falta o botão 'Editar dados do clube'")
check("mostrarDadosClube" in bloco, "falta o estado mostrarDadosClube")
check("Informe só o WhatsApp do cliente e toque em criar o termo" not in bloco,
      "texto explicativo longo do termo ainda está na tela")
check("Abre a prévia do formulário que o cliente responde" not in bloco,
      "texto explicativo da prévia ainda está na tela")
check("Os termos preenchidos voltam para cá" not in bloco,
      "texto explicativo do Painel de termos ainda está na tela")
check("Link único pelo WhatsApp do cliente; o termo preenchido volta" not in bloco,
      "subtítulo do cartão do termo ainda está na tela")

# Os campos de dados do clube só aparecem dentro do condicional.
pos_cond = bloco.index("{mostrarDadosClube && (")
for campo in ("termo-clube-fixo", "termo-clube-cnpj", "termo-clube-cr",
              "termo-clube-logo", "termo-instrutor-nome", "termo-clube-rotulo"):
    check(bloco.index(campo) > pos_cond, f"campo {campo} fora do bloco 'Editar dados do clube'")

# O WhatsApp fica fora do condicional (antes do botão ou depois do fecho).
pos_fecho = bloco.index(")}\n        <div className=\"mt-4 flex flex-col gap-3\">")
check(bloco.index("termo-whatsapp") > pos_fecho, "campo WhatsApp dentro do bloco escondido")
check("Criar termo do curso" in bloco, "falta o botão 'Criar termo do curso'")

if erros:
    print("FALHOU:")
    for e in erros:
        print(" -", e)
    raise SystemExit(1)
print("OK: Termo de Curso limpo — só WhatsApp visível; dados do clube atrás de 'Editar dados do clube'.")
EOF
