# 05. Linguagem e framework

> A base técnica. Escolha o que você ou sua equipe sabem manter. Na dúvida, deixe o agente propor: ele justifica e pede aprovação.

## Arquitetura geral

Frontend e backend separados

## Linguagem do backend

TypeScript em Node.js 26 LTS. [ADR-002](../decisoes.md#adr-002-backend-em-nodejs--typescript-com-fastify)

## Framework do backend

Fastify 5 + Zod (validação) + Pino (logs JSON) + @fastify/swagger (OpenAPI). [ADR-002](../decisoes.md#adr-002-backend-em-nodejs--typescript-com-fastify)

## Frontend

Um único app Expo (React Native + React Native Web + Expo Router) para Android, iOS e web; a web é publicada como site estático. [ADR-003](../decisoes.md#adr-003-um-único-app-expo-para-mobile-e-web-react-native-web--expo-router)

## Mobile

React Native (Expo)

## Versões

Usar a versão LTS/estável mais recente de cada tecnologia

## Gerenciador de pacotes

npm workspaces (package-lock.json versionado; Node fixado em .nvmrc). [ADR-001](../decisoes.md#adr-001-monorepo-com-npm-workspaces-nodejs-26-lts-e-typescript-em-tudo)

## Organização do código

Monorepo: `apps/api`, `apps/app`, `packages/shared`; organização por funcionalidade dentro de cada app. [ADR-001](../decisoes.md#adr-001-monorepo-com-npm-workspaces-nodejs-26-lts-e-typescript-em-tudo) · [ADR-022](../decisoes.md#adr-022-git-versionamento-e-organização-do-código)

## Restrições técnicas da empresa ou do cliente

Precisa rodar principalmente em mobile, porém ter a opção web também

## Diretrizes para o agente

- Há escolhas técnicas em aberto: proponha até 2 opções para cada, com prós e contras, recomende uma e registre em .ohana/decisoes.md antes de criar código.
- Fixe as versões usadas (arquivos de lock, .nvmrc, .python-version, global.json etc.) para builds reproduzíveis.
