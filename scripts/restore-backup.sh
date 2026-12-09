#!/usr/bin/env bash
# Restaurar o banco da Secretaria Pista Quente a partir de um backup.
#
# Uso (na Railway, pelo terminal do servico, ou localmente):
#   ./scripts/restore-backup.sh                 # lista os backups disponiveis
#   ./scripts/restore-backup.sh app-2026-12-09-030000.db
#
# O que ele faz, nesta ordem:
#   1. Para o servidor (na Railway: pause o deploy antes de rodar; o
#      script nao para o servidor sozinho).
#   2. Guarda uma copia do app.db atual como app.db.antes-da-restauracao-<data>.
#   3. Copia o backup escolhido por cima de app.db (e remove app.db-wal /
#      app.db-shm, para nao misturar o journal antigo com o banco restaurado).
#   4. Confere a integridade do banco restaurado (PRAGMA integrity_check).
#   5. Voce reinicia o servidor (na Railway: resume o deploy).
#
# DATA_DIR: padrao ./data; na Railway e /data (passe DATA_DIR=/data).
set -u
DATA_DIR="${DATA_DIR:-./data}"
BACKUP_DIR="$DATA_DIR/backups"

if [ ! -d "$BACKUP_DIR" ]; then
  echo "Nenhum backup encontrado em $BACKUP_DIR"
  exit 1
fi

if [ $# -eq 0 ]; then
  echo "Backups disponiveis em $BACKUP_DIR:"
  ls -lh "$BACKUP_DIR"/app-*.db 2>/dev/null || echo "(nenhum backup ainda)"
  echo
  echo "Uso: $0 <nome-do-arquivo.db>"
  exit 0
fi

FILE="$BACKUP_DIR/$1"
if [ ! -f "$FILE" ]; then
  echo "Backup nao encontrado: $FILE"
  exit 1
fi

if [ ! -f "$DATA_DIR/app.db" ]; then
  echo "Aviso: nao existe $DATA_DIR/app.db atual — o backup sera copiado como banco novo."
else
  STAMP=$(date +%Y-%m-%d-%H%M%S)
  cp "$DATA_DIR/app.db" "$DATA_DIR/app.db.antes-da-restauracao-$STAMP"
  echo "Copia do banco atual guardada em app.db.antes-da-restauracao-$STAMP"
fi

cp "$FILE" "$DATA_DIR/app.db"
rm -f "$DATA_DIR/app.db-wal" "$DATA_DIR/app.db-shm"
echo "Backup $1 restaurado como app.db."

bun -e "
import { Database } from 'bun:sqlite';
const db = new Database(process.env.DATA_DIR + '/app.db', { readonly: true });
const row = db.query('PRAGMA integrity_check;').get();
console.log('integrity_check:', row.integrity_check);
db.close();
" 2>/dev/null || sqlite3 "$DATA_DIR/app.db" "PRAGMA integrity_check;"

echo "Pronto. Reinicie o servidor para voltar com o banco restaurado."
