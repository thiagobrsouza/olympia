# Imagem de produção da web (contexto de build: raiz do repositório).
# Etapa 1: gera o site estático com o Expo. Etapa 2: Caddy serve o site e faz proxy da API.

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/app/package.json apps/app/
RUN npm config set fetch-retries 5 && npm config set fetch-retry-maxtimeout 120000 \
  && npm ci --workspace=@olympia/app --no-audit --no-fund
COPY packages/shared packages/shared
COPY apps/app apps/app
# Endereço público da API visto pelo navegador (mesma origem servida pelo Caddy).
ARG EXPO_PUBLIC_API_URL=http://localhost:8080
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL}
# Client ID do Google para a web (opcional; não é segredo).
ARG EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
ENV EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=${EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID}
RUN npm run build --workspace=@olympia/app

FROM caddy:2-alpine AS runtime
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/app/dist /srv
EXPOSE 80 443
HEALTHCHECK --interval=15s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ > /dev/null || exit 1
