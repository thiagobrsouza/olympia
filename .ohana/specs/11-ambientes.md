# 11. Docker e ambientes

> Como o projeto roda na máquina do desenvolvedor e nos servidores. Com Docker, qualquer pessoa sobe o projeto com um comando.

## Usar Docker?

Sim, para desenvolvimento e produção

## Docker Compose para subir tudo localmente?

Sim

## Dev Container (ambiente de desenvolvimento pronto no VS Code)?

Não

## Ambientes

- Desenvolvimento (local)
- Produção

## Sistemas operacionais dos desenvolvedores

- Windows
- Linux

## Particularidades da rede (proxy corporativo, registry interno, certificados)

Nenhuma. Se surgir, usar `HTTP_PROXY`/`HTTPS_PROXY` e `NODE_EXTRA_CA_CERTS`. [ADR-021](../decisoes.md#adr-021-docker-e-ambientes)

## Diretrizes para o agente

- Dockerfile multi-stage, imagem final enxuta, usuário não-root e health check.
- Um único comando da CLI deve subir todo o ambiente local com docker compose, com dados de exemplo quando previsto.
- Há desenvolvedores no Windows: tudo precisa funcionar no PowerShell (cuidado com fim de linha CRLF, caminhos e permissões; configure .gitattributes).
