#!/usr/bin/env python3
"""Gera os dados da Guia do Armeiro a partir das listas aprovadas em
~/workspace/lista-pecas-*.md (Nível A + Nível B, 80 modelos).

Regras (decisões do Felipe, 2026-12-11):
- Só entram modelos com lista completa peça por peça, conferida no manual
  oficial em PDF no ar. Os 4 modelos do laudo (Masada, RT66, Puma,
  Pump 12 586.2) ficam FORA.
- Nada de diagrama desenhado e nada de imagem/PDF do manual reproduzido:
  só a lista digitada + link para o PDF oficial.
- Nomes, códigos e quantidades são os do manual, verbatim (nomes em inglês
  são mantidos em inglês, como impressos no manual).
- Uso: python3 scripts/gerar-armeiro.py  (gera client/src/armeiro-*.ts e
  reescreve o cabeçalho/dados de client/src/armeiro.ts)
"""
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WS = "/home/hatch/workspace"

EXCLUIDOS = {
    "lista-pecas-iwi-masada-9mm.md",
    "lista-pecas-taurus-rt66-357.md",
    "lista-pecas-rossi-puma-38spl.md",
    "lista-pecas-pump-cbc-12-586.2.md",
}

# Contagem esperada de linhas de peças por arquivo (conferida contra o
# relatório ~/workspace/revisao-guia-armeiro.md). O gerador falha se
# qualquer arquivo divergir — é o sinal de que o parser errou.
ESPERADO = {
    "lista-pecas-beretta-90series.md": 65,
    "lista-pecas-beretta-a300-patrol.md": 41,
    "lista-pecas-beretta-a300-ultima.md": 34,
    "lista-pecas-boito-a-680.md": 68,
    "lista-pecas-boito-a-681-defense.md": 70,
    "lista-pecas-boito-a-681.md": 68,
    "lista-pecas-boito-era-2001.md": 79,
    "lista-pecas-boito-miura-i-defense.md": 69,
    "lista-pecas-boito-miura-i-hj.md": 76,
    "lista-pecas-boito-miura-i-hl.md": 67,
    "lista-pecas-boito-miura-ii-bigatilho.md": 71,
    "lista-pecas-boito-miura-ii-hm.md": 71,
    "lista-pecas-boito-pump-g.md": 109,
    "lista-pecas-boito-reuna-rc.md": 33,
    "lista-pecas-boito-reuna-re.md": 37,
    "lista-pecas-canik-tp9-sfx.md": 47,
    "lista-pecas-cbc-7022.md": 59,
    "lista-pecas-cbc-8122.md": 42,
    "lista-pecas-cbc-jade-pro.md": 51,
    "lista-pecas-cbc-jade.md": 55,
    "lista-pecas-cbc-nitro-advanced.md": 57,
    "lista-pecas-cbc-nitro-x-six.md": 57,
    "lista-pecas-cz-p-10.md": 55,
    "lista-pecas-cz-shadow-2.md": 116,
    "lista-pecas-glock-g17-gen4.md": 39,
    "lista-pecas-glock-g17-gen5.md": 37,
    "lista-pecas-glock-g17-gen6.md": 38,
    "lista-pecas-glock-g42.md": 37,
    "lista-pecas-glock-g44.md": 39,
    "lista-pecas-imbel-carabina-762-ia2.md": 109,
    "lista-pecas-imbel-fal-m964.md": 184,
    "lista-pecas-imbel-ia2-556.md": 201,
    "lista-pecas-imbel-pst-380gc-md1.md": 65,
    "lista-pecas-imbel-pst-380gc-md2.md": 65,
    "lista-pecas-imbel-pst-40gc-md7.md": 64,
    "lista-pecas-imbel-pst-40tc-md6.md": 60,
    "lista-pecas-imbel-pst-9gc-md1.md": 64,
    "lista-pecas-imbel-pst-9tc-md6.md": 60,
    "lista-pecas-iwi-jericho-941.md": 129,
    "lista-pecas-iwi-uzi-pro.md": 134,
    "lista-pecas-mossberg-715p.md": 27,
    "lista-pecas-mossberg-940-pro-or-tactical-spx-professional.md": 56,
    "lista-pecas-mossberg-940-pro-or-tactical-thunder-ranch.md": 55,
    "lista-pecas-mossberg-940-pro-or-tactical.md": 52,
    "lista-pecas-mossberg-940-pro.md": 65,
    "lista-pecas-mossberg-mvp-large-action-762.md": 40,
    "lista-pecas-mossberg-mvp-small-action-556.md": 42,
    "lista-pecas-remington-870-dm.md": 82,
    "lista-pecas-rossi-7022.md": 49,
    "lista-pecas-rossi-8122.md": 61,
    "lista-pecas-ruger-new-model-blackhawk.md": 60,
    "lista-pecas-ruger-new-model-flat-top-blackhawk.md": 58,
    "lista-pecas-ruger-no1.md": 76,
    "lista-pecas-ruger-precision-rimfire.md": 71,
    "lista-pecas-ruger-security-380.md": 49,
    "lista-pecas-springfield-1911-ds.md": 100,
    "lista-pecas-taurus-1911-commander.md": 55,
    "lista-pecas-taurus-1911-full-size.md": 55,
    "lista-pecas-taurus-1911-officer.md": 54,
    "lista-pecas-taurus-22tuc.md": 42,
    "lista-pecas-taurus-692.md": 43,
    "lista-pecas-taurus-856-hammerless.md": 39,
    "lista-pecas-taurus-856.md": 37,
    "lista-pecas-taurus-856ul-hammerless.md": 40,
    "lista-pecas-taurus-856ul.md": 38,
    "lista-pecas-taurus-92.md": 62,
    "lista-pecas-taurus-942.md": 40,
    "lista-pecas-taurus-942ul.md": 41,
    "lista-pecas-taurus-deputy.md": 41,
    "lista-pecas-taurus-gx2-ca-ma.md": 57,
    "lista-pecas-taurus-gx2.md": 52,
    "lista-pecas-taurus-gx4.md": 58,
    "lista-pecas-taurus-raging-hunter.md": 51,
    "lista-pecas-taurus-rpc.md": 59,
    "lista-pecas-taurus-th-series.md": 69,
    "lista-pecas-taurus-tx22-gen2.md": 89,
    "lista-pecas-taurus-tx22.md": 91,
    "lista-pecas-taurus-txm-22wmr.md": 65,
    "lista-pecas-taurus-txm-57.md": 62,
    "lista-pecas-winchester-1895.md": 112,
}

FABRICANTE = {
    "beretta": "Beretta", "boito": "Boito", "canik": "Canik",
    "cbc": "CBC", "cz": "CZ", "glock": "Glock", "imbel": "IMBEL",
    "iwi": "IWI", "mossberg": "Mossberg", "remington": "Remington",
    "rossi": "Rossi", "ruger": "Ruger", "springfield": "Springfield Armory",
    "taurus": "Taurus", "winchester": "Winchester",
}

# Tipo por slug (id). Derivado do manual; quando o título é ambíguo,
# o tipo está explícito aqui.
TIPO = {
    "beretta-90series": "Pistola", "beretta-a300-patrol": "Espingarda",
    "beretta-a300-ultima": "Espingarda",
    "boito-a-680": "Espingarda", "boito-a-681-defense": "Espingarda",
    "boito-a-681": "Espingarda", "boito-era-2001": "Espingarda",
    "boito-miura-i-defense": "Espingarda", "boito-miura-i-hj": "Espingarda",
    "boito-miura-i-hl": "Espingarda", "boito-miura-ii-bigatilho": "Espingarda",
    "boito-miura-ii-hm": "Espingarda", "boito-pump-g": "Espingarda",
    "boito-reuna-rc": "Espingarda", "boito-reuna-re": "Espingarda",
    "canik-tp9-sfx": "Pistola", "cbc-7022": "Rifle", "cbc-8122": "Rifle",
    "cbc-jade-pro": "Carabina de pressão", "cbc-jade": "Carabina de pressão",
    "cbc-nitro-advanced": "Carabina de pressão",
    "cbc-nitro-x-six": "Carabina de pressão",
    "cz-p-10": "Pistola", "cz-shadow-2": "Pistola",
    "glock-g17-gen4": "Pistola", "glock-g17-gen5": "Pistola",
    "glock-g17-gen6": "Pistola", "glock-g42": "Pistola",
    "glock-g44": "Pistola",
    "imbel-carabina-762-ia2": "Carabina", "imbel-fal-m964": "Fuzil",
    "imbel-ia2-556": "Fuzil", "imbel-pst-380gc-md1": "Pistola",
    "imbel-pst-380gc-md2": "Pistola", "imbel-pst-40gc-md7": "Pistola",
    "imbel-pst-40tc-md6": "Pistola", "imbel-pst-9gc-md1": "Pistola",
    "imbel-pst-9tc-md6": "Pistola",
    "iwi-jericho-941": "Pistola", "iwi-uzi-pro": "Pistola",
    "mossberg-715p": "Pistola", "mossberg-940-pro-or-tactical-spx-professional": "Espingarda",
    "mossberg-940-pro-or-tactical-thunder-ranch": "Espingarda",
    "mossberg-940-pro-or-tactical": "Espingarda",
    "mossberg-940-pro": "Espingarda",
    "mossberg-mvp-large-action-762": "Rifle",
    "mossberg-mvp-small-action-556": "Rifle",
    "remington-870-dm": "Espingarda",
    "rossi-7022": "Rifle", "rossi-8122": "Rifle",
    "ruger-new-model-blackhawk": "Revólver",
    "ruger-new-model-flat-top-blackhawk": "Revólver",
    "ruger-no1": "Rifle", "ruger-precision-rimfire": "Rifle",
    "ruger-security-380": "Pistola", "springfield-1911-ds": "Pistola",
    "taurus-1911-commander": "Pistola", "taurus-1911-full-size": "Pistola",
    "taurus-1911-officer": "Pistola", "taurus-22tuc": "Pistola",
    "taurus-692": "Revólver", "taurus-856-hammerless": "Revólver",
    "taurus-856": "Revólver", "taurus-856ul-hammerless": "Revólver",
    "taurus-856ul": "Revólver", "taurus-92": "Pistola",
    "taurus-942": "Revólver", "taurus-942ul": "Revólver",
    "taurus-deputy": "Revólver", "taurus-gx2-ca-ma": "Pistola",
    "taurus-gx2": "Pistola", "taurus-gx4": "Pistola",
    "taurus-raging-hunter": "Revólver", "taurus-rpc": "Pistola",
    "taurus-th-series": "Pistola", "taurus-tx22-gen2": "Pistola",
    "taurus-tx22": "Pistola", "taurus-txm-22wmr": "Pistola",
    "taurus-txm-57": "Pistola", "winchester-1895": "Rifle",
}

# Calibre por slug quando o título do arquivo não o traz. São as
# especificações conhecidas do modelo (não extraídas da lista de peças);
# quando o título já traz o calibre, o título manda.
CALIBRE_OVERRIDE = {
    "beretta-90series": "9×19 mm",
    "cz-p-10": "9×19 mm",
    "cz-shadow-2": "9×19 mm",
    "glock-g17-gen4": "9×19 mm", "glock-g17-gen5": "9×19 mm",
    "glock-g17-gen6": "9×19 mm", "glock-g42": ".380 ACP",
    "glock-g44": ".22 LR",
    "imbel-pst-40gc-md7": ".40 S&W", "imbel-pst-40tc-md6": ".40 S&W",
    "imbel-pst-9gc-md1": "9 mm", "imbel-pst-9tc-md6": "9 mm",
    "iwi-jericho-941": "9×19 mm / .40 S&W / .45 ACP",
    "iwi-uzi-pro": "9×19 mm",
    "taurus-1911-commander": ".45 ACP", "taurus-1911-full-size": ".45 ACP",
    "taurus-1911-officer": ".45 ACP", "taurus-22tuc": ".22 LR",
    "taurus-692": ".357 Magnum / .38 SPL",
    "taurus-856-hammerless": ".38 SPL", "taurus-856": ".38 SPL",
    "taurus-856ul-hammerless": ".38 SPL", "taurus-856ul": ".38 SPL",
    "taurus-92": "9×19 mm", "taurus-942": ".22 LR / .22 WMR",
    "taurus-942ul": ".22 LR / .22 WMR", "taurus-deputy": ".45 Colt",
    "taurus-gx2-ca-ma": "9×19 mm", "taurus-gx2": "9×19 mm",
    "taurus-gx4": "9×19 mm", "taurus-raging-hunter": ".44 Magnum",
    "taurus-rpc": "9×19 mm", "taurus-th-series": "9×19 mm / .40 S&W",
    "taurus-tx22-gen2": ".22 LR", "taurus-tx22": ".22 LR",
}

# Nomes de exibição quando dois modelos teriam o mesmo nome.
NOME_OVERRIDE = {
    "boito-miura-i-hj": "Espingarda Boito Miura I (HJ)",
    "boito-miura-i-hl": "Espingarda Boito Miura I (HL)",
    "boito-miura-ii-hm": "Espingarda Boito Miura II",
    "mossberg-mvp-large-action-762": "Mossberg MVP Large Action",
    "mossberg-mvp-small-action-556": "Mossberg MVP Small Action",
}

# Grupos por arquivo: quando o título da seção não descreve o grupo
# (ex.: "Lista de peças (p. 20 do PDF)"), usa-se este mapa por índice
# da tabela no arquivo.
GRUPOS_OVERRIDE = {
    "lista-pecas-taurus-tx22.md": ["TX22 padrão", "TX22 Competition Upper"],
    "lista-pecas-taurus-tx22-gen2.md": ["TX22 Gen2 padrão", "TX22 Gen2 Competition Upper"],
}

# Ressalvas do manual que vão para a ficha (fonteAviso), além do texto base.
AVISOS_EXTRA = {
    "iwi-jericho-941": " O código 00.621.1311 aparece duas vezes no manual com descrições diferentes (itens 41 e 49, Steel) — provável erro do manual, mantido como publicado.",
    "cbc-nitro-x-six": " O manual traz o mesmo código para duas peças distintas — provável erro do manual, mantido como publicado.",
    "boito-miura-ii-hm": " O manual traz duas tabelas oficiais divergentes para este modelo; a lista segue o manual citado e a divergência está registrada no relatório do garimpo.",
    "beretta-90series": " Lista extraída por OCR de página-imagem do PDF oficial; leituras duvidosas foram sinalizadas no arquivo-fonte.",
    "winchester-1895": " Preços de lista de 2013 do documento não foram incluídos na guia.",
    "cbc-nitro-advanced": " O impresso traz uma linha sem número e a chamada 20 duplicada; mantido como publicado.",
}

AVISO_BASE = (
    "Lista extraída do manual oficial do fabricante. Nomes, códigos e "
    "quantidades são os do manual; a vista explodida desenhada é obra do "
    "fabricante e está no PDF oficial, no link acima."
)

SKIP_HEADINGS = {
    "observações", "observacoes", "notas", "nota", "contagem",
    "conferência", "conferencia", "contagem (polymer)",
    "contagem (steel)", "contagem geral (jericho 941)",
}


def norm(s):
    return "".join(
        c for c in unicodedata.normalize("NFD", s or "")
        if unicodedata.category(c) != "Mn"
    ).lower()


def clean(s):
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s or "")
    s = s.replace("`", "").replace("**", "").strip()
    s = re.sub(r"\s+", " ", s)
    return s


def clean_nome(s):
    s = clean(s)
    # Marcador de nota de rodapé do manual (*, †) no fim do nome.
    s = re.sub(r"\s+[\*†]+$", "", s)
    return s


def clean_qtd(s):
    s = clean(s)
    if s in ("", "-", "—", "–"):
        return "—"
    m = re.match(r"^(\d+)\s*(?:x|\*)?$", s, re.I)
    if m:
        return m.group(1)
    return s


def clean_codigo(s):
    s = clean(s)
    return "" if s in ("", "-", "—", "–") else s


def split_row(line):
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    return cells


def is_sep(line):
    return bool(re.match(r"^\|[\s\-\:\|]+\|$", line.strip()))


def parse_tables(txt):
    """Devolve [(titulo_grupo, header, [linhas])] na ordem do arquivo."""
    lines = txt.split("\n")
    tables = []
    heading = None
    i = 0
    while i < len(lines):
        line = lines[i]
        hm = re.match(r"^(#{2,3})\s+(.+?)\s*$", line)
        if hm:
            heading = clean(hm.group(2))
            i += 1
            continue
        if line.strip().startswith("|") and i + 1 < len(lines) and is_sep(lines[i + 1]):
            header = split_row(line)
            rows = []
            j = i + 2
            while j < len(lines) and lines[j].strip().startswith("|"):
                rows.append(split_row(lines[j]))
                j += 1
            tables.append((heading, header, rows))
            i = j
            continue
        i += 1
    return tables


def classify(header):
    """Mapeia cada coluna para um papel: num/nome/original/codigo/qtd/outro."""
    roles = []
    for h in header:
        hn = norm(h)
        if "descricao (pt)" in hn or hn.strip() == "descricao (pt)":
            roles.append("nome")
        elif "descricao (original" in hn or "original" in hn and "descricao" in hn:
            roles.append("original")
        elif "peca (codigo)" in hn or "peca (nº)" in hn or "peca (no)" in hn:
            roles.append("numcodigo")
        elif hn.startswith("ref") or hn in ("pos.", "pos", "nº", "no.", "#", "item"):
            roles.append("num")
        elif "codigo" in hn or "code" in hn or "part #" in hn or "part no" in hn:
            roles.append("codigo")
        elif "qtd" in hn or "qty" in hn or "quant" in hn:
            roles.append("qtd")
        elif "modelo" in hn:
            roles.append("original")
        elif "designa" in hn:
            roles.append("nome")
        elif "peca" in hn or "nome" in hn or "descri" in hn or "part name" in hn or "description" in hn:
            roles.append("nome")
        else:
            roles.append("outro")
    return roles


def parse_model(path):
    fname = os.path.basename(path)
    slug = fname[len("lista-pecas-"):-3]
    txt = open(path, encoding="utf-8").read()

    h1 = re.search(r"^#\s+(.+)$", txt, re.M).group(1)
    nome_bruto = re.sub(r"^Lista de peças (OFICIAL\s+)?—\s*", "", h1).strip()
    # Nome de exibição: corta no " — " quando o resto é descritor
    # (tipo/calibre) e tira parêntese só de tipo/calibre.
    nome = nome_bruto
    if " — " in nome:
        first = nome.split(" — ")[0].strip()
        rest = nome.split(" — ", 1)[1]
        if re.search(r"pistola|revólver|espingarda|rifle|carabina|fuzil|cal\.|mm|ga\b|lever|bolt|pump|ação|single-shot|double-stack|semiautom", rest, re.I):
            nome = first
    m = re.search(r"\(([^()]*)\)\s*$", nome)
    if m:
        conteudo = m.group(1).strip()
        # Só tira o parêntese quando ele é só UM calibre/tipo, sem
        # variantes (ex.: "(.22 LR)"). Parêntese com variantes
        # ("(.22 LR / .17 HMR / .22 WMR)") fica, pois informa o modelo.
        if re.fullmatch(
            r"(\.?\d+[\.,]?\d*\s*(?:LR|WMR|HMR|GA|mm|Win|SPRG)?|cal\.\s*\d+|"
            r"espingarda semiautomática, 12 GA|pump action, carregador destacável)",
            conteudo, re.I):
            nome = nome[: m.start()].strip()
    nome = nome.replace("®", "").replace("™", "").strip()
    nome = re.sub(r"\s+", " ", nome)
    if slug in NOME_OVERRIDE:
        nome = NOME_OVERRIDE[slug]

    # Calibre: todos os tokens de calibre do título.
    cal_pats = [
        (r"(?<!\d)\.22\s*LR", ".22 LR"),
        (r"(?<!\d)\.22\s*WMR", ".22 WMR"),
        (r"(?<!\d)\.17\s*HMR", ".17 HMR"),
        (r"(?<!\d)9\s?×\s?19\s*mm", "9×19 mm"),
        (r"(?<!\d)9\s*mm", "9 mm"),
        (r"(?<!\d)\.380\s*ACP", ".380 ACP"),
        (r"(?<!\d)\.380\b", ".380"),
        (r"(?<!\d)\.40\s*S&W", ".40 S&W"),
        (r"(?<!\d)\.45\s*ACP", ".45 ACP"),
        (r"(?<!\d)12\s*GA", "12 GA"),
        (r"(?<!\d)\b12\b", "12"),
        (r"(?<!\d)5,56", "5,56 mm"),
        (r"(?<!\d)7,62", "7,62 mm"),
        (r"(?<!\d)\.270\s*Win", ".270 Win"),
        (r"(?<!\d)\.30-06", ".30-06"),
        (r"(?<!\d)\.405\s*Win", ".405 Win"),
        (r"(?<!\d)5\.7x28", "5.7x28"),
        (r"(?<!\d)\.38\s*SPL", ".38 SPL"),
        (r"(?<!\d)\.357\s*Magnum", ".357 Magnum"),
    ]
    cals = []
    for p, rotulo in cal_pats:
        if re.search(p, h1, re.I) and rotulo not in cals:
            cals.append(rotulo)
    # Tira token que é substring de outro (ex.: "12" dentro de "12 GA").
    cals = [c for c in cals if not any(c != o and c in o for o in cals)]
    calibre = " / ".join(cals) if cals else CALIBRE_OVERRIDE.get(slug, "")

    prefix = slug.split("-")[0]
    fabricante = FABRICANTE.get(prefix, prefix.title())
    tipo = TIPO.get(slug, "")
    if not tipo:
        raise SystemExit(f"tipo ausente para {slug}")

    # Metadados do manual.
    # ATENÇÃO: a URL pode conter ")" dentro do nome do arquivo
    # (ex.: "...rev%200%20(Web).pdf" e "...(REV%200426).pdf") — o regex
    # antigo cortava a URL no primeiro ")", deixando o link quebrado.
    def extrair_url(texto):
        u = re.search(r"https?://\S+", texto)
        if not u:
            return ""
        cand = u.group(0).rstrip(".,")
        if ".pdf" in cand:
            cand = cand[: cand.index(".pdf") + 4]
        else:
            cand = cand.rstrip(")")
        return cand
    url = ""
    for line in txt.split("\n"):
        if re.search(r"fonte|url oficial", line, re.I):
            url = extrair_url(line)
            if url:
                break
    if not url:
        url = extrair_url(txt)
    manual_titulo = ""
    mt = re.search(r"^\s*-\s*\*\*Manual:\*\*\s*(.+)$", txt, re.M)
    if mt:
        manual_titulo = clean(mt.group(1))
    else:
        ft = re.search(r"^\*\*Fonte:\*\*\s*\*([^*]+)\*", txt, re.M)
        manual_titulo = clean(ft.group(1)) if ft else "Manual do proprietário"
    manual_titulo = re.sub(r"\s+", " ", manual_titulo).strip()
    edicao = ""
    for pat in (r"Revisão do manual:\*\*\s*(.+)$", r"Revisão:\*\*\s*(.+)$"):
        em = re.search(pat, txt, re.M)
        if em:
            edicao = clean(em.group(1))
            break
    dm = re.search(r"Data do manual:\*\*\s*(.+)$", txt, re.M)
    if dm:
        edicao = (edicao + " — " + clean(dm.group(1))).strip(" —")
    if not edicao:
        edicao = "Verificado em 2026-12-11"
    dominio = re.sub(r"^https?://(www\.)?", "", url).split("/")[0] if url else ""
    rotulo = f"PDF oficial — {dominio}" if dominio else "PDF oficial no site do fabricante"
    aviso = AVISO_BASE + AVISOS_EXTRA.get(slug, "")

    tables = parse_tables(txt)
    grupos = []
    for idx, (heading, header, rows) in enumerate(tables):
        titulo = heading
        if titulo is None or norm(titulo) in SKIP_HEADINGS:
            titulo = "Lista de peças"
        if fname in GRUPOS_OVERRIDE:
            titulo = GRUPOS_OVERRIDE[fname][idx]
        roles = classify(header)
        pecas = []
        for cells in rows:
            cells = cells + [""] * (len(header) - len(cells))
            d = {}
            for role, val in zip(roles, cells):
                if role != "outro":
                    d.setdefault(role, val)
            num = clean(d.get("num", "") or d.get("numcodigo", ""))
            codigo = clean_codigo(d.get("codigo", "") or d.get("numcodigo", ""))
            nome_p = clean_nome(d.get("nome", ""))
            original = clean(d.get("original", ""))
            qtd = clean_qtd(d.get("qtd", ""))
            if not nome_p and not num:
                continue
            pecas.append(
                {
                    "num": num,
                    "nome": nome_p,
                    "original": original,
                    "codigo": codigo,
                    "qtd": qtd,
                }
            )
        grupos.append({"titulo": titulo, "pecas": pecas})

    total = sum(len(g["pecas"]) for g in grupos)
    esperado = ESPERADO.get(fname)
    if esperado is not None and total != esperado:
        raise SystemExit(
            f"{fname}: esperado {esperado} linhas, parser achou {total}"
        )
    if not url:
        raise SystemExit(f"{fname}: sem URL oficial do manual")
    if not grupos or total == 0:
        raise SystemExit(f"{fname}: nenhuma peça extraída")

    return {
        "id": slug,
        "fabricante": fabricante,
        "tipo": tipo,
        "modelo": nome,
        "nome": nome,
        "calibre": calibre,
        "capacidade": "",
        "cano": "",
        "peso": "",
        "comprimento": "",
        "foto": "",
        "fotoUrl": "",
        "fotoFonte": "",
        "manualTitulo": manual_titulo,
        "manualEdicao": edicao,
        "manualUrl": url,
        "manualUrlRotulo": rotulo,
        "fonteStatus": "oficial",
        "fonteAviso": aviso,
        "grupos": grupos,
        "outrasPecasCitadas": [],
    }


def ts_str(s):
    return json.dumps(s, ensure_ascii=False)


def modelo_ts(m, indent="  "):
    out = [f'{indent}{{']
    for k in ("id", "fabricante", "tipo", "modelo", "nome", "calibre",
              "capacidade", "cano", "peso", "comprimento", "foto",
              "fotoUrl", "fotoFonte",
              "manualTitulo", "manualEdicao", "manualUrl", "manualUrlRotulo",
              "fonteStatus", "fonteAviso"):
        out.append(f"{indent}  {k}: {ts_str(m[k])},")
    out.append(f"{indent}  grupos: [")
    for g in m["grupos"]:
        out.append(f"{indent}    {{ titulo: {ts_str(g['titulo'])}, pecas: [")
        for p in g["pecas"]:
            out.append(
                f"{indent}      {{ num: {ts_str(p['num'])}, nome: {ts_str(p['nome'])}, "
                f"original: {ts_str(p['original'])}, codigo: {ts_str(p['codigo'])}, "
                f"qtd: {ts_str(p['qtd'])} }},"
            )
        out.append(f"{indent}    ] }},")
    out.append(f"{indent}  ],")
    out.append(f"{indent}  outrasPecasCitadas: [],")
    out.append(f"{indent}}},")
    return "\n".join(out)


GRUPOS_ARQUIVO = [
    ("armeiro-imbel.ts", "ARMAS_ARMEIRO_IMBEL", ["imbel-"]),
    ("armeiro-boito.ts", "ARMAS_ARMEIRO_BOITO", ["boito-"]),
    ("armeiro-cbc-rossi.ts", "ARMAS_ARMEIRO_CBC_ROSSI", ["cbc-", "rossi-"]),
    ("armeiro-taurus.ts", "ARMAS_ARMEIRO_TAURUS", ["taurus-"]),
    ("armeiro-outros.ts", "ARMAS_ARMEIRO_OUTROS",
     ["beretta-", "canik-", "cz-", "glock-", "iwi-", "mossberg-",
      "remington-", "ruger-", "springfield-", "winchester-"]),
]


def main():
    arquivos = sorted(
        f for f in os.listdir(WS)
        if f.startswith("lista-pecas-") and f.endswith(".md")
        and f not in EXCLUIDOS
    )
    if len(arquivos) != 80:
        raise SystemExit(f"esperado 80 arquivos aprovados, achei {len(arquivos)}")
    modelos = [parse_model(os.path.join(WS, f)) for f in arquivos]
    # Fotos oficiais (decisão do Felipe, 2026-12-11: pode usar a foto
    # oficial, assumindo o risco): URLs conferidas com curl, direto do
    # site oficial do fabricante, com crédito/fonte em cada ficha.
    # 73/80 modelos têm foto; os 7 sem foto oficial acessível ficam
    # com fotoUrl vazio ("Foto em breve" na tela).
    with open(os.path.join(WS, "fotos-armeiro-todas.json"), encoding="utf-8") as fh:
        fotos = json.load(fh)
    if set(fotos) != {m["id"] for m in modelos}:
        raise SystemExit("fotos-armeiro-todas.json não cobre os 80 modelos")
    for m in modelos:
        m["fotoUrl"] = fotos[m["id"]].get("fotoUrl") or ""
        m["fotoFonte"] = fotos[m["id"]].get("fotoFonte") or ""
    ids = [m["id"] for m in modelos]
    if len(set(ids)) != len(ids):
        raise SystemExit("ids duplicados")
    for ex in ("masada-9mm", "rt66-357", "puma-38spl", "pump-12-5862"):
        if ex in ids:
            raise SystemExit(f"modelo excluído presente: {ex}")

    src_dir = os.path.join(ROOT, "client", "src")
    for fname, const, prefixes in GRUPOS_ARQUIVO:
        subset = [m for m in modelos if any(m["id"].startswith(p) for p in prefixes)]
        body = [
            "// Guia do Armeiro — dados gerados por scripts/gerar-armeiro.py",
            "// a partir das listas aprovadas em ~/workspace/lista-pecas-*.md",
            "// (manuais oficiais dos fabricantes, 2026-12-11). Não editar à mão:",
            "// rode o gerador de novo após qualquer correção nas listas.",
            'import type { ArmaArmeiro } from "./armeiro";',
            "",
            f"export const {const}: ArmaArmeiro[] = [",
        ]
        for m in subset:
            body.append(modelo_ts(m))
        body.append("];")
        body.append("")
        with open(os.path.join(src_dir, fname), "w", encoding="utf-8") as fh:
            fh.write("\n".join(body))
        print(f"{fname}: {len(subset)} modelos, "
              f"{sum(len(g['pecas']) for m in subset for g in m['grupos'])} peças")

    # Reescreve armeiro.ts: mantém tipos + aviso, agrega os dados.
    header = """// Guia do Armeiro — listas de peças extraídas dos manuais oficiais,
// 2026-12-11. NADA de diagrama desenhado (decisão do Felipe,
// 2026-12-11: ele não confia no desenho) e nenhuma imagem de manual
// reproduzida — só a lista digitada + link para o manual oficial.
//
// REGRA DO FELIPE (2026-12-11): "Muito ruim, quero que entre lá
// somente armas que tenha o detalhamento completo". Critério aplicado
// com rigor: só entra o modelo com lista completa peça por peça,
// conferida em fonte oficial, sem lacuna e sem nenhum dado
// pendente de confirmação. Se tiver lacuna, "a confirmar" ou fonte não oficial,
// sai.
//
// PUBLICADO EM 2026-12-11, a pedido do Felipe ("Publique pra eu ver" +
// "publique o Nível B TAMBÉM"): 80 modelos aprovados no garimpo —
// 31 do Nível A (lista completa COM códigos) + 49 do Nível B
// (lista completa numerada, sem códigos — o manual do fabricante
// não publica códigos). FOTOS (decisão do Felipe, 2026-12-11, assumindo
// o risco): foto oficial da arma montada na capa de cada modelo, direto
// do site oficial do fabricante (fotoUrl, com crédito em fotoFonte);
// 73/80 têm foto, 7 sem foto oficial acessível ficam "Foto em breve".
// Os 4 modelos do laudo dele continuam FORA:
// Masada (só 6 conjuntos), RT66 (sem PDF oficial), Puma (sem códigos,
// 2 quantidades "a confirmar") e Pump 12 586.2 (descontinuada, PDF fora
// do ar). Dados gerados por scripts/gerar-armeiro.py a partir de
// ~/workspace/lista-pecas-*.md — ver ~/workspace/revisao-guia-armeiro.md.

import { ARMAS_ARMEIRO_IMBEL } from "./armeiro-imbel";
import { ARMAS_ARMEIRO_BOITO } from "./armeiro-boito";
import { ARMAS_ARMEIRO_CBC_ROSSI } from "./armeiro-cbc-rossi";
import { ARMAS_ARMEIRO_TAURUS } from "./armeiro-taurus";
import { ARMAS_ARMEIRO_OUTROS } from "./armeiro-outros";

export type PecaArmeiro = { num: string; nome: string; original: string; codigo: string; qtd: string };
export type GrupoPecas = { titulo: string; pecas: PecaArmeiro[] };
export type ArmaArmeiro = {
  id: string; fabricante: string; tipo: string; modelo: string; nome: string;
  calibre: string; capacidade: string; cano: string; peso: string; comprimento: string;
  foto: string; fotoUrl: string; fotoFonte: string; manualTitulo: string; manualEdicao: string; manualUrl: string;
  manualUrlRotulo: string; fonteStatus: "oficial" | "copia-conferencia";
  fonteAviso: string; grupos: GrupoPecas[]; outrasPecasCitadas: string[];
};

export const AVISO_ARMEIRO =
  "Troca de peça e desmontagem total, só por armeiro qualificado. A desmontagem de 1º escalão (limpeza) pode ser feita pelo usuário conforme o manual; qualquer outra desmontagem pode anular a garantia e deve ser feita por armeiro qualificado.";

export const ARMAS_ARMEIRO: ArmaArmeiro[] = [
  ...ARMAS_ARMEIRO_IMBEL,
  ...ARMAS_ARMEIRO_BOITO,
  ...ARMAS_ARMEIRO_CBC_ROSSI,
  ...ARMAS_ARMEIRO_TAURUS,
  ...ARMAS_ARMEIRO_OUTROS,
];
"""
    with open(os.path.join(src_dir, "armeiro.ts"), "w", encoding="utf-8") as fh:
        fh.write(header)
    total = sum(len(g["pecas"]) for m in modelos for g in m["grupos"])
    print(f"TOTAL: {len(modelos)} modelos, {total} linhas de peças")
    # Resumo para conferência humana.
    with open(os.path.join(ROOT, "scripts", "armeiro-resumo.txt"), "w", encoding="utf-8") as fh:
        for m in modelos:
            n = sum(len(g["pecas"]) for g in m["grupos"])
            fh.write(f"{m['id']} | {m['fabricante']} | {m['tipo']} | {m['nome']} | {m['calibre']} | {n} peças | {m['manualUrl']}\n")
    print("resumo em scripts/armeiro-resumo.txt")


if __name__ == "__main__":
    main()
