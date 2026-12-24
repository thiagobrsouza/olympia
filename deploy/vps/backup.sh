#!/usr/bin/env bash
# Cópia do banco do Olympia. Usado pela rotina de backup do servidor e antes de cada atualização.
# Os dados de saúde ficam cifrados no dump: guarde também a ENCRYPTION_KEY (api.env).
# Uso: sudo /srv/apps/olympia/backup.sh <pasta de destino>
set -euo pipefail
umask 077
cd /srv/apps/olympia
docker compose exec -T olympia-db pg_dump -U olympia -Fc olympia >"$1/olympia.dump.tmp"
mv "$1/olympia.dump.tmp" "$1/olympia.dump"
