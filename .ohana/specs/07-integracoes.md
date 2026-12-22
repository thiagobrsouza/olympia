# 07. Autenticação e integrações

> Como os usuários entram no sistema, o que cada perfil pode fazer e com quais serviços externos o sistema conversa.

## Forma de login

- Login social (Google, Microsoft, GitHub...)
- E-mail e senha

Detalhes: Argon2id, JWT de acesso (15 min) + refresh token rotativo (30 dias); social = somente Google nesta versão ([ADR-026](../decisoes.md#adr-026-login-social-só-com-google-nesta-versão)). [ADR-007](../decisoes.md#adr-007-autenticação-e-mail-e-senha--login-social-pelo-google)

## Controle de acesso

Papel único `user`; autorização por posse (todo registro pessoal tem `user_id`, vindo sempre do token). Catálogo oficial somente leitura. [ADR-008](../decisoes.md#adr-008-controle-de-acesso-por-posse-do-recurso-perfil-único)

## Vários clientes/empresas no mesmo sistema (multi-tenant)?

Sim, dados separados por empresa. **Interpretação:** o "inquilino" é o próprio usuário (não há empresas no produto); todo dado pessoal é isolado por `user_id`, com testes que provam o isolamento. [ADR-009](../decisoes.md#adr-009-multi-tenant-por-empresa-interpretado-como-isolamento-por-usuário)

## Estilo de API

REST JSON em `/api/v1`, documentado em OpenAPI (`/docs` em desenvolvimento). [ADR-006](../decisoes.md#adr-006-api-rest-com-documentação-openapi)

## Integrações externas (serviço: para quê)

- Sem integrações de negócio. Integrações técnicas necessárias, cada uma atrás de um adapter com versão falsa: login Google (OIDC) [ADR-007](../decisoes.md#adr-007-autenticação-e-mail-e-senha--login-social-pelo-google) e SMTP [ADR-018](../decisoes.md#adr-018-e-mail-via-smtp-próprio-com-adapter-mailpit-no-desenvolvimento).

## Envio de e-mails

SMTP próprio

## Diretrizes para o agente

- Isole cada integração externa atrás de uma interface própria (adapter), com implementação falsa para testes e desenvolvimento local.
- Isolamento entre empresas é requisito de segurança: toda consulta deve filtrar pela empresa, com testes que provem isso.
