# 15. CLI do projeto

> Os comandos simples que qualquer pessoa usa para rodar o projeto: iniciar, testar, construir. O agente cria essa CLI na fundação do projeto.

## Formato da CLI

Script Node.js sem dependências (`scripts/run.mjs`) com atalhos `run` (Linux: `./run <comando>`) e `run.cmd` (Windows/PowerShell: `.\run <comando>`). [ADR-020](../decisoes.md#adr-020-cli-run-em-nodejs-sem-dependências-com-atalhos-para-windows-e-linux)

## Nome do comando

run

## Comandos

- setup
- start
- dev
- test
- lint
- build
- help

## Comandos extras (nome: o que faz)

- stop: derruba os contêineres locais
- logs: mostra os logs dos contêineres
- format: aplica o formatador
- db:migrate: aplica as migrações
- db:seed: carrega os dados de exemplo (só dev). O catálogo TACO entra pelas migrações ([ADR-033](../decisoes.md#adr-033-catálogo-taco-entra-por-migração-de-dados))
- db:reset: recria o banco local do zero (só dev, pede confirmação)
- build:android: gera o APK Android localmente ([ADR-028](../decisoes.md#adr-028-distribuição-web-no-vps--apk-android))

[ADR-020](../decisoes.md#adr-020-cli-run-em-nodejs-sem-dependências-com-atalhos-para-windows-e-linux)


## Contrato da CLI

Formato: script Node.js (`scripts/run.mjs`) com atalhos `run` e `run.cmd`. Nome do comando: `run`.

| Comando | O que faz |
|---|---|
| `setup` | Prepara o ambiente do zero: verifica pré-requisitos, instala dependências, cria `.env` a partir de `.env.example` e prepara o banco. |
| `start` | Sobe a aplicação completa como em produção (local). |
| `dev` | Sobe em modo desenvolvimento, com recarga automática. |
| `test` | Roda TODAS as verificações: lint, tipos, testes e cobertura. Sai com erro se algo falhar. |
| `lint` | Roda o linter e a checagem de tipos. |
| `build` | Gera os artefatos de produção (e a imagem Docker, se houver). |
| `help` | Lista todos os comandos com uma descrição curta (também é o padrão sem argumentos). |

Regras da CLI:

- Sem argumentos ou com `help`, lista os comandos.
- Mensagens claras em português; erros explicam o que fazer.
- Código de saída diferente de zero quando algo falha (o CI depende disso).
- O README documenta todos os comandos.
- Pipelines de CI chamam estes mesmos comandos.
