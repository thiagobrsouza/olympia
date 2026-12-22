# 08. Requisitos não funcionais

> Desempenho, disponibilidade, escala e observabilidade. São as qualidades que o sistema precisa ter, além das funções.

## Usuários simultâneos esperados

1 no início, 50 no futuro

## Tempo de resposta esperado

Até 500 ms para 95% das requisições comuns

## Disponibilidade

99,5% (cerca de 3,6 h fora do ar por mês)

## Observabilidade

- Logs estruturados (JSON)
- Health check (/health)

## Idiomas da interface

- Português (Brasil)

## Fuso horário, moeda e formatos

America/Sao_Paulo, BRL, datas dd/mm/aaaa

## Navegadores / plataformas suportados

Últimas 2 versões de Chrome, Edge, Firefox e Safari

## Precisa funcionar offline?

Sim, parcialmente: leitura dos dados já carregados + registro de consumo, água e treino em fila local, enviada ao reconectar. Cadastro, login, check-in, perfil e exclusão exigem conexão. [ADR-013](../decisoes.md#adr-013-offline-parcial-leitura-em-cache--fila-de-registros-do-diário)

## Diretrizes para o agente

- Centralize os textos da interface (arquivo de mensagens) para facilitar tradução futura.
