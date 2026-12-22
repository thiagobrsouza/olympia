# 12. Repositório Git

> Começar do zero ou a partir de um repositório existente, em qualquer servidor Git (GitHub, GitLab interno, Azure DevOps...).

## Ponto de partida

Repositório novo, criado do zero nesta pasta

## Onde o repositório remoto fica (ou vai ficar)

GitHub. [ADR-022](../decisoes.md#adr-022-git-versionamento-e-organização-do-código)

## URL do repositório remoto

https://github.com/thiagobrsouza/olympia.git

## Branch principal

main

## Fluxo de branches

Commits direto na branch principal (projeto solo)

## Padrão de mensagens de commit

Conventional Commits (feat:, fix:, docs:...)

## O agente pode fazer commits?

Sim, um commit ao fim de cada tarefa concluída

## O agente pode enviar (push) para o remoto?

Só depois de eu autorizar

## Diretrizes para o agente

- Inicialize o repositório com git init, .gitignore adequado à stack, .gitattributes e um README inicial.
