# 06. Banco de dados

> Onde e como os dados são guardados. As entidades listadas aqui viram o modelo de dados inicial.

## Banco de dados principal

PostgreSQL 18. [ADR-004](../decisoes.md#adr-004-banco-de-dados-postgresql-18)

## ORM ou acesso a dados

Drizzle ORM + drizzle-kit (migrações SQL versionadas em `apps/api/drizzle/`). [ADR-005](../decisoes.md#adr-005-drizzle-orm-com-migrações-geradas-pelo-drizzle-kit)

## Entidades principais e seus dados

- Como o agente irá propor o banco de dados, não vou informas as tabelas, pois caso o banco seja nosql, as coisas mudam um pouco. Também referente a relações entre tabelas
- Proposta do agente (detalhada em `erDiagram` no plano técnico, Fase 2): usuários, aceites de termos, sessões/refresh tokens, tokens de e-mail, perfil, metas, check-ins (com medidas), alimentos (oficiais TACO e próprios), refeições padrão e seus itens, registros de consumo, registros de água, exercícios, treinos e séries.

## Versionar o banco com migrações?

Sim (recomendado)

## Cache

Não precisa agora

## Fila / mensageria

Não precisa agora

## Armazenamento de arquivos (uploads)

Não há uploads

## Volume de dados esperado

Até 1 mil registros no primeiro ano

## Backup e retenção

Sem retenção legal de dados. Backup diário com `pg_dump` no VPS, rotação de 7 dias. [ADR-023](../decisoes.md#adr-023-backup-diário-com-rotação-de-7-dias)

## Diretrizes para o agente

- Documente o modelo de dados (diagrama Mermaid erDiagram) em .ohana/specs/06-dados.md antes de criar as migrações.
- Toda mudança de esquema deve ser feita por migração versionada, nunca alterando o banco manualmente.
