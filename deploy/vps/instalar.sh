#!/usr/bin/env bash
# Instala o Olympia num servidor Linux com Docker. Pode rodar de novo: nunca altera senhas nem dados.
# Uso: sudo bash deploy/vps/instalar.sh <endereço> [--porta [IP:]PORTA]
set -Eeuo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP=/srv/apps/olympia
SEGREDOS=/srv/secrets/olympia

falhar() {
  echo "ERRO: $*" >&2
  exit 1
}
uso() {
  falhar 'uso: sudo bash deploy/vps/instalar.sh olympia.seudominio.com.br [--porta 8080]'
}

[ "$(id -u)" -eq 0 ] || falhar 'rode com sudo.'
ENDERECO="${1:-}"
PORTA=''
case "$#" in
  1) ;;
  3)
    [ "$2" = '--porta' ] || uso
    PORTA="$3"
    ;;
  *) uso ;;
esac

# Sem http(s)://, assume HTTPS (entregue pelo túnel).
[[ "$ENDERECO" == *://* ]] || ENDERECO="https://$ENDERECO"
ENDERECO="${ENDERECO%/}"
[[ "$ENDERECO" =~ ^https?://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$ ]] || uso
if [ -n "$PORTA" ]; then
  [[ "$PORTA" =~ ^(([0-9]{1,3}\.){3}[0-9]{1,3}:)?[0-9]{1,5}$ ]] || uso
  # Só a porta: acessível apenas de dentro do servidor.
  [[ "$PORTA" == *:* ]] || PORTA="127.0.0.1:$PORTA"
fi

command -v openssl >/dev/null || falhar 'o openssl não está instalado.'
docker info >/dev/null 2>&1 || falhar 'o Docker não está instalado ou não está rodando.'
compose="$(docker compose version --short 2>/dev/null || true)"
compose="${compose#v}"
[ -n "$compose" ] && [ "$(printf '2.30\n%s\n' "$compose" | sort -V | head -n 1)" = 2.30 ] ||
  falhar "é preciso Docker Compose 2.30 ou superior (encontrado: ${compose:-nenhum})."

# Pastas que já existem ficam com o dono e as permissões que têm.
[ -d /srv/apps ] || install -d -m 755 /srv/apps
[ -d /srv/data ] || install -d -m 711 /srv/data
[ -d /srv/secrets ] || install -d -m 700 /srv/secrets
[ -d /srv/backups ] || install -d -m 700 /srv/backups
[ -d "$APP" ] || install -d -m 750 -o "$(stat -c '%U' /srv/apps)" -g "$(stat -c '%G' /srv/apps)" "$APP"
install -d -m 755 /srv/data/olympia /srv/data/olympia/postgres /srv/data/olympia/caddy
install -d -m 700 "$SEGREDOS" /srv/backups/olympia
docker network inspect proxy >/dev/null 2>&1 || docker network create proxy >/dev/null

if [ ! -f "$SEGREDOS/api.env" ]; then
  [ ! -e "$SEGREDOS/db_password" ] || falhar "existe $SEGREDOS/db_password sem api.env; confira antes de continuar."
  dominio="${ENDERECO#*://}"
  dominio="${dominio%%:*}"
  senha="$(openssl rand -hex 32)"
  (
    umask 077
    printf '%s' "$senha" >"$SEGREDOS/db_password"
    cat >"$SEGREDOS/api.env" <<ENV
# Configuração do Olympia. Não use aspas: o valor é lido exatamente como está.
# Depois de mudar: cd $APP && sudo docker compose up -d
# (O endereço e o Client ID web do Google vão para a web: depois de mudar, rode o atualizar.sh.)
NODE_ENV=production
TZ=America/Sao_Paulo
LOG_LEVEL=info
PORT=3000
# Endereço que as pessoas usam (links dos e-mails, CORS e a web).
APP_URL=$ENDERECO
CORS_ORIGINS=$ENDERECO
DATABASE_URL=postgresql://olympia:$senha@olympia-db:5432/olympia
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')
# Guarde esta chave no gerenciador de senhas: sem ela, os dados de saúde (e os backups) ficam ilegíveis.
ENCRYPTION_KEY=$(openssl rand -base64 32)

# E-mail de saída (confirmar cadastro, nova senha). Porta 587: SMTP_SECURE=false. 465: true.
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM=Olympia <nao-responda@$dominio>

# Entrar com Google (opcional, veja o README). Todos os Client IDs separados por vírgula.
GOOGLE_CLIENT_IDS=
# Client ID do tipo "Aplicativo da Web" (vai para a web; não é segredo).
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
ENV
  )
  chmod 444 "$SEGREDOS/db_password"
  echo "Senhas geradas em $SEGREDOS"
else
  echo "Configuração já existia em $SEGREDOS: mantida."
  grep -qxF "APP_URL=$ENDERECO" "$SEGREDOS/api.env" ||
    echo "AVISO: o APP_URL do api.env é diferente de $ENDERECO. Se mudou de endereço, edite o arquivo."
fi

# Mantém a versão em uso; só troca a forma de acesso.
versao="$(grep '^OLYMPIA_VERSION=' "$APP/.env" 2>/dev/null || true)"
{
  [ -z "$versao" ] || echo "$versao"
  if [ -n "$PORTA" ]; then
    echo 'COMPOSE_FILE=compose.yaml:compose.porta.yaml'
    echo "OLYMPIA_PORTA=$PORTA"
  else
    echo 'COMPOSE_FILE=compose.yaml'
  fi
} >"$APP/.env.novo"
mv "$APP/.env.novo" "$APP/.env"

bash "$AQUI/atualizar.sh"

cat <<FIM

Olympia instalado. Próximos passos:
  1. No túnel do cloudflared (na rede Docker "proxy"), adicione a rota para http://olympia:80${PORTA:+ (ou use a porta $PORTA)}
  2. Preencha o SMTP em $SEGREDOS/api.env e rode: cd $APP && sudo docker compose up -d
  3. Guarde a ENCRYPTION_KEY de $SEGREDOS/api.env no gerenciador de senhas.
FIM
