# Imagem de produção da API (contexto de build: raiz do repositório).
# Multi-stage, usuário não-root, healthcheck. TypeScript roda nativo no Node 26 (ADR-030).

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# Só os workspaces da API: o "npm ci --workspace" ainda traria os pacotes do app (Expo,
# Babel, jsdom...). As versões continuam as do package-lock.json.
RUN node -e "const fs=require('fs');const p=JSON.parse(fs.readFileSync('package.json'));p.workspaces=['packages/shared','apps/api'];fs.writeFileSync('package.json',JSON.stringify(p))" \
  && npm install --omit=dev --no-audit --no-fund --ignore-scripts \
  && npm cache clean --force

FROM node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/api/src apps/api/src
COPY apps/api/drizzle apps/api/drizzle
RUN find apps/api/src packages/shared/src -name '*.test.ts' -delete
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health > /dev/null || exit 1
# Aplica migrações pendentes e sobe o servidor.
CMD ["sh", "-c", "node apps/api/src/db/migrate.ts && exec node apps/api/src/server.ts"]
