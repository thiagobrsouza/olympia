#!/bin/sh
# Backup diário do banco (ADR-023): pg_dump comprimido ao subir e todo dia às BACKUP_HOUR
# (horário de São Paulo), guardando só os BACKUP_KEEP mais recentes (padrão: 7).
set -eu

DIR=/backups
KEEP="${BACKUP_KEEP:-7}"
HOUR="${BACKUP_HOUR:-3}"
export PGPASSWORD="$POSTGRES_PASSWORD"

dump() {
  file="$DIR/olympia-$(date +%Y-%m-%d_%H%M%S).dump"
  if pg_dump -h db -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --file="$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "backup: $file ($(du -h "$file" | cut -f1))"
  else
    rm -f "$file.tmp"
    echo "backup: FALHOU, tento de novo no próximo horário" >&2
  fi
  # Rotação: os nomes têm data e hora, então a ordem alfabética é a cronológica.
  ls -1 "$DIR"/olympia-*.dump 2>/dev/null | sort -r | tail -n +"$((KEEP + 1))" | while read -r old; do
    rm -f "$old"
    echo "backup: removido $old (rotação de $KEEP)"
  done
}

# Segundos até o próximo BACKUP_HOUR:00.
until_next() {
  h=$(date +%H); m=$(date +%M); s=$(date +%S)
  h=${h#0}; m=${m#0}; s=${s#0}
  wait=$(( ((HOUR - h + 24) % 24) * 3600 - m * 60 - s ))
  [ "$wait" -le 0 ] && wait=$((wait + 86400))
  echo "$wait"
}

mkdir -p "$DIR"
dump
# "once": um backup na hora e sai (ex.: antes de atualizar o servidor).
[ "${1:-}" = "once" ] && exit 0
while true; do
  sleep "$(until_next)"
  dump
done
