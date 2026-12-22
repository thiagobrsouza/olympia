# 10. Testes e qualidade

> Como garantir que o que foi feito funciona. Testes são o que permite ao agente trabalhar com autonomia sem quebrar o que já existe.

## Abordagem

Teste junto com cada funcionalidade

## Tipos de teste

- Unitários
- Integração (com banco real em container)

## Cobertura mínima de código

80%

## Ferramentas de teste preferidas

Vitest + PostgreSQL do compose com banco de teste por worker (API e shared, [ADR-029](../decisoes.md#adr-029-docker-via-wsl-banco-de-teste-no-compose-e-api-no-host-durante-o-desenvolvimento)); Jest + jest-expo + React Native Testing Library (app); ESLint + Prettier + tsc; cobertura mínima de 80% por pacote; `npm audit` no `run test`. [ADR-019](../decisoes.md#adr-019-ferramentas-de-teste-e-qualidade)

## Verificações automáticas

- Linter
- Formatador automático
- Checagem de tipos

## Diretrizes para o agente

- Uma tarefa só está pronta quando todos os testes e verificações passam pelo comando de teste da CLI do projeto.
- Mantenha a cobertura de código mínima de 80% e faça o comando de teste falhar abaixo disso.
- Nunca desative, pule ou apague um teste para fazê-lo passar. Se um teste estiver errado, explique e corrija.

## Teste de isolamento por usuário (T020)

Toda rota que recebe um id de recurso (`/recurso/:id`) precisa provar que outra pessoa recebe **404**, sem revelar que o recurso existe (ADR-008/009).

- Helper: `apps/api/test/isolation.ts` (`expectIsolated`).
- Registro: `ISOLATION_CASES` em `apps/api/test/isolation.test.ts`. Cada funcionalidade nova com `:id` adiciona um caso dizendo como criar o recurso e quais rotas testar.
- Rede de segurança: o teste lista as rotas registradas na API e **falha** se alguma rota com `:id` não estiver coberta.
- Rotas de conta (`/me`, sair) têm testes próprios de isolamento no mesmo arquivo.
