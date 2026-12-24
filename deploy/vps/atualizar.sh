#!/usr/bin/env bash
# Monta as imagens a partir do código desta pasta e sobe. Se a versão nova falhar, volta para a anterior.
# Uso (depois de atualizar o código): sudo bash deploy/vps/atualizar.sh
set -Eeuo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
AQUI="$RAIZ/deploy/vps"
APP=/srv/apps/olympia
SEGREDOS=/srv/secrets/olympia
COPIAS=/srv/backups/olympia/antes-de-atualizar

falhar() {
  echo "ERRO: $*" >&2
  exit 1
}

[ "$(id -u)" -eq 0 ] || falhar 'rode com sudo.'
[ -f "$APP/.env" ] && [ -f "$SEGREDOS/api.env" ] ||
  falhar 'o Olympia ainda não foi instalado. Rode antes o deploy/vps/instalar.sh.'
exec 9>/run/lock/olympia.lock
flock -n 9 || falhar 'já existe uma atualização em andamento.'

# Versão do produto + data e hora da montagem.
VERSAO="$(sed -n 's/^  "version": "\([0-9A-Za-z.-]*\)".*/\1/p' "$RAIZ/package.json" | head -n 1)-$(date +%Y%m%d-%H%M%S)"
ANTERIOR="$(sed -n 's/^OLYMPIA_VERSION=//p' "$APP/.env")"
# A web leva o endereço e o Client ID web do Google embutidos no build.
ENDERECO="$(sed -n 's/^APP_URL=//p' "$SEGREDOS/api.env" | head -n 1)"
GOOGLE_WEB="$(sed -n 's/^EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=//p' "$SEGREDOS/api.env" | head -n 1)"
[ -n "$ENDERECO" ] || falhar "defina APP_URL em $SEGREDOS/api.env."

LOG="$(mktemp)"
GUARDADO="$(mktemp -d)"
trap 'rm -rf "$LOG" "$GUARDADO"' EXIT
montar() {
  if ! docker build --progress=plain -f "$RAIZ/apps/$1/Dockerfile" -t "olympia-$2:$VERSAO" "${@:3}" "$RAIZ" >"$LOG" 2>&1; then
    tail -n 40 "$LOG" >&2
    falhar "não consegui montar a imagem olympia-$2 (motivo acima). A versão em uso não foi alterada. Tente de novo; se repetir, confira a memória livre e o acesso à internet."
  fi
}
echo "==> Montando a versão $VERSAO (pode levar alguns minutos)"
# Uma por vez, para gastar menos memória.
montar api api
montar app web --build-arg "EXPO_PUBLIC_API_URL=$ENDERECO" --build-arg "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=$GOOGLE_WEB"

cd "$APP"
if [ -f compose.yaml ] && [ -n "$ANTERIOR" ] && [ -n "$(docker compose ps -q --status running olympia-db)" ]; then
  echo '==> Copiando o banco antes de atualizar'
  destino="$COPIAS/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$destino"
  bash "$APP/backup.sh" "$destino" || falhar 'a cópia do banco falhou. A versão em uso não foi alterada.'
  # Guarda as 7 mais recentes.
  find "$COPIAS" -mindepth 1 -maxdepth 1 -type d | sort -r | tail -n +8 | xargs -r rm -rf --
fi

for arquivo in compose.yaml compose.porta.yaml backup.sh; do
  [ ! -f "$arquivo" ] || cp -p "$arquivo" "$GUARDADO/"
done
install -m 644 "$AQUI/compose.yaml" "$AQUI/compose.porta.yaml" .
install -m 755 "$AQUI/backup.sh" backup.sh

subir() {
  {
    grep -v '^OLYMPIA_VERSION=' .env || true
    echo "OLYMPIA_VERSION=$1"
  } >.env.novo
  mv .env.novo .env
  docker compose up -d --remove-orphans --wait --wait-timeout 240
}

# Apaga as imagens do Olympia que não são nenhuma das duas versões informadas.
limpar() {
  local imagem
  docker image ls --format '{{.Repository}}:{{.Tag}}' | while read -r imagem; do
    [[ "$imagem" =~ ^olympia-(api|web):[0-9] ]] || continue
    case "${imagem#*:}" in
      "$1" | "$2") ;;
      *) docker image rm "$imagem" >/dev/null 2>&1 || true ;;
    esac
  done
}

echo '==> Subindo'
if subir "$VERSAO"; then
  limpar "$VERSAO" "$ANTERIOR"
  docker compose ps --format 'table {{.Service}}\t{{.Status}}'
  echo "OK: Olympia na versão $VERSAO"
  exit 0
fi

docker compose ps -a --format 'table {{.Service}}\t{{.Status}}' || true
docker compose logs --no-log-prefix --tail 30 olympia-api >&2 || true
if [ -n "$ANTERIOR" ]; then
  echo "==> Voltando para a versão $ANTERIOR" >&2
  cp -p "$GUARDADO"/* .
  subir "$ANTERIOR" || falhar "a versão nova falhou e a anterior também não subiu. Há uma cópia do banco em $COPIAS."
  limpar "$ANTERIOR" "$ANTERIOR"
  falhar 'a versão nova falhou. A anterior voltou ao ar (as migrações do banco não são desfeitas).'
fi
falhar 'o Olympia não subiu. O motivo está nas mensagens acima.'
