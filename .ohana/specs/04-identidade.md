# 04. Identidade visual e logo

> Cores, tipografia, tom de voz e logo. Se ainda não houver logo, o kit gera um prompt pronto para criar um.

## Já existe logo?

Não, vou gerar com o prompt do kit

## Caminho do logo no projeto

`apps/app/assets/brand/logo.svg` (o app empacota os assets a partir da sua pasta; hoje é um placeholder: substitua o arquivo mantendo o nome)

## Personalidade da marca

- Acolhedora

## Estilo do logo

Só símbolo / ícone

## Ideias, símbolos ou elementos para o logo

Algo que remeta a prática de esportes, fitness, musculação e alimentação

## O que evitar (cores, símbolos, estilos)

Anéis olímpicos, louros e tochas (marcas protegidas do COI); balança ou fita métrica; corpos estereotipados; vermelho dominante; gradientes complexos. [ADR-015](../decisoes.md#adr-015-logo-placeholder-e-o-que-evitar)

## Cor primária

#e16614

## Cor secundária

#e48807

## Tipografia

Inter para textos, popping para títulos

## Tom de voz dos textos da interface

Informal e próximo

## Diretrizes para o agente

- O logo ainda não existe: use um placeholder em assets/brand/logo.svg e mantenha o caminho, para que o arquivo final só substitua o placeholder.
- Use as cores da marca como tokens de design (ex.: --color-primary), nunca valores repetidos no código.
