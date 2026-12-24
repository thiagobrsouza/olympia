# 06. Banco de dados

> Onde e como os dados são guardados. As entidades listadas aqui viram o modelo de dados inicial.

## Banco de dados principal

PostgreSQL 18. [ADR-004](../decisoes.md#adr-004-banco-de-dados-postgresql-18)

## ORM ou acesso a dados

Drizzle ORM + drizzle-kit (migrações SQL versionadas em `apps/api/drizzle/`). [ADR-005](../decisoes.md#adr-005-drizzle-orm-com-migrações-geradas-pelo-drizzle-kit)

## Entidades principais e seus dados

- Como o agente irá propor o banco de dados, não vou informas as tabelas, pois caso o banco seja nosql, as coisas mudam um pouco. Também referente a relações entre tabelas
- Proposta do agente (detalhada em `erDiagram` no plano técnico, Fase 2): usuários, aceites de termos, sessões/refresh tokens, tokens de e-mail, perfil, metas, check-ins (com medidas), alimentos (oficiais TACO e próprios), refeições padrão e seus itens, registros de consumo, registros de água, exercícios, treinos e séries.

## Modelo de dados (fonte da verdade)

Campos `*_enc` são criptografados na aplicação (AES-256-GCM). Todo dado pessoal tem `user_id` com `ON DELETE CASCADE`. Registros do diário guardam cópia dos valores nutricionais. As tabelas são criadas por migração junto com cada funcionalidade (ver `.ohana/tarefas.md`); a primeira migração (`0000_extensions`) só instala `citext`, `pg_trgm` e `unaccent`.

```mermaid
erDiagram
  users ||--o{ consents : aceita
  users ||--o{ refresh_tokens : tem
  users ||--o{ email_tokens : recebe
  users ||--o| profiles : tem
  users ||--o{ check_ins : registra
  users ||--o{ foods : "cadastra (próprios)"
  users ||--o{ meal_templates : cria
  meal_templates ||--|{ meal_template_items : contem
  foods |o--o{ meal_template_items : "usado em"
  users ||--o{ food_logs : registra
  foods |o--o{ food_logs : "origem de"
  users ||--o{ water_logs : registra
  users ||--o{ exercises : cadastra
  users ||--o{ workouts : registra
  workouts ||--|{ workout_exercises : contem
  exercises |o--o{ workout_exercises : "origem de"
  workout_exercises ||--o{ workout_sets : tem

  users {
    uuid id PK
    citext email UK
    text name
    text password_hash "nulo se só Google"
    text google_sub UK "nulo se sem Google"
    timestamptz email_verified_at
    timestamptz created_at
    timestamptz updated_at
  }
  consents {
    uuid id PK
    uuid user_id FK
    text kind "terms | health_data"
    text version
    timestamptz accepted_at
  }
  refresh_tokens {
    uuid id PK
    uuid user_id FK
    uuid family_id "detecta reuso"
    text token_hash UK
    timestamptz expires_at
    timestamptz revoked_at
    timestamptz created_at
  }
  email_tokens {
    uuid id PK
    uuid user_id FK
    text kind "verify_email | reset_password"
    text token_hash UK
    timestamptz expires_at
    timestamptz used_at
  }
  profiles {
    uuid user_id PK, FK
    bytea sex_enc
    bytea birth_date_enc
    int height_cm
    text activity_level "sedentary..very_active"
    text goal "lose | maintain | gain | recomp"
    text onboarding_step
    text targets_mode "auto | manual"
    int target_kcal
    int target_protein_g
    int target_carbs_g
    int target_fat_g
    int target_water_ml
    timestamptz updated_at
  }
  check_ins {
    uuid id PK
    uuid user_id FK
    date date
    bytea weight_kg_enc
    bytea measurements_enc "JSON: cintura, quadril, peito, braço, coxa, panturrilha, % gordura"
    text activity_level
    timestamptz created_at
  }
  foods {
    uuid id PK
    uuid owner_id FK "nulo = oficial TACO"
    text name
    text search_name "sem acento, minúsculo (índice trigram)"
    text category "fruits | tubers_grains | prepared_carbs | proteins_eggs | dairy | nulo"
    text source "taco | user"
    text source_code "código TACO"
    text unit "g | ml"
    numeric serving_size "porção de referência"
    numeric kcal_100
    numeric protein_100
    numeric carbs_100
    numeric fat_100
    numeric fiber_100
    timestamptz created_at
  }
  meal_templates {
    uuid id PK
    uuid user_id FK
    text name
    timestamptz created_at
  }
  meal_template_items {
    uuid id PK
    uuid meal_template_id FK
    uuid food_id FK "SET NULL ao excluir alimento"
    text food_name "cópia"
    numeric quantity
  }
  food_logs {
    uuid id PK "gerado no app (idempotência offline)"
    uuid user_id FK
    date date "fuso America/Sao_Paulo"
    text meal "breakfast | lunch | snack | dinner | supper"
    uuid food_id FK "SET NULL"
    text food_name "cópia"
    numeric quantity
    numeric kcal "cópia calculada"
    numeric protein_g
    numeric carbs_g
    numeric fat_g
    numeric fiber_g
    timestamptz created_at
  }
  water_logs {
    uuid id PK "gerado no app"
    uuid user_id FK
    date date
    int amount_ml
    timestamptz created_at
  }
  exercises {
    uuid id PK
    uuid user_id FK
    text name
    text type "strength | cardio | other"
    numeric met
    timestamptz created_at
  }
  workouts {
    uuid id PK "gerado no app"
    uuid user_id FK
    date date
    int duration_min
    numeric kcal_burned "MET médio x peso x horas"
    timestamptz created_at
  }
  workout_exercises {
    uuid id PK
    uuid workout_id FK
    uuid exercise_id FK "SET NULL"
    text exercise_name "cópia"
    text exercise_type "cópia"
    numeric met "cópia"
    int position
  }
  workout_sets {
    uuid id PK
    uuid workout_exercise_id FK
    int set_number
    int reps
    numeric load_kg
    numeric duration_min
    numeric distance_km
  }
```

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

Sem retenção legal de dados. Backup diário com `pg_dump` no VPS, rotação de 7 dias (na VPS com o padrão `/srv`, pela rotina do servidor via `/srv/apps/olympia/backup.sh`, ADR-035). [ADR-023](../decisoes.md#adr-023-backup-diário-com-rotação-de-7-dias)

## Diretrizes para o agente

- Documente o modelo de dados (diagrama Mermaid erDiagram) em .ohana/specs/06-dados.md antes de criar as migrações.
- Toda mudança de esquema deve ser feita por migração versionada, nunca alterando o banco manualmente.
