# 14. Convenções de código

> Padrões que mantêm o código consistente, não importa quem (ou qual agente) escreva.

## Idioma do código (variáveis, funções, classes)

Inglês

## Idioma da documentação e dos commits

Português

## Organização interna do código

Por funcionalidade: `apps/api/src/modules/<funcionalidade>/` (routes, service, repository, schemas e testes juntos); no app, rotas em `app/` e código em `src/features/<funcionalidade>/`; cálculos puros em `packages/shared`. [ADR-022](../decisoes.md#adr-022-git-versionamento-e-organização-do-código)

## Guia de estilo

Padrão oficial da comunidade de cada linguagem, aplicado pelo formatador

## Documentação a manter

- README com como rodar
- Registro de decisões (ADR)
- Documentação da API

## Outras regras da equipe

Sem `any` sem justificativa; textos da interface em `apps/app/src/i18n/pt-BR.ts`; tokens de design em `apps/app/src/theme/`; SemVer + CHANGELOG (Keep a Changelog). [ADR-022](../decisoes.md#adr-022-git-versionamento-e-organização-do-código)

## Diretrizes para o agente

- Prefira código simples e legível a soluções engenhosas. Não crie abstrações antes de precisar delas.
- Siga o formatador e o linter configurados; nunca os desative para passar.
