# Plano técnico: Olympia

> Fase 2 do PROMPT-INICIAL. Baseado nas specs e nos ADRs aceitos em 22/12/2026. Se algo aqui conflitar com `specs/`, as specs vencem e este plano é corrigido.

## 1. Arquitetura

```mermaid
flowchart LR
  subgraph Cliente["App Expo (um código só)"]
    AND[Android APK]
    IOS[iOS - só dev / Expo Go]
    WEB[Web estática]
    LS[(Armazenamento local:<br/>SecureStore / AsyncStorage<br/>cache + fila offline)]
    AND & IOS & WEB --- LS
  end

  subgraph VPS["VPS - docker compose (produção)"]
    CADDY[Caddy<br/>HTTPS automático<br/>serve a web + proxy /api]
    API[API Fastify<br/>/api/v1 · /health]
    DB[(PostgreSQL 18<br/>volume em disco criptografado)]
    BKP[backup<br/>pg_dump diário · 7 dias]
    CADDY -->|/api/*| API
    API --> DB
    BKP --> DB
  end

  WEB -->|HTTPS| CADDY
  AND -->|HTTPS| CADDY
  IOS -->|HTTPS| CADDY
  API -->|SMTP TLS| SMTP[Servidor SMTP próprio]
  API -->|chaves públicas JWKS| GOOGLE[Google OIDC]
  AND & IOS & WEB -->|login Google| GOOGLE
```

**Como as peças conversam**

- O app fala só com a API (REST JSON, `Authorization: Bearer <access token>`).
- O app nativo guarda o refresh token no `expo-secure-store`. A web recebe o refresh token em cookie `HttpOnly; Secure; SameSite=Strict` no caminho `/api/v1/auth`.
- O login Google acontece no app (`expo-auth-session`), que envia o **ID token** à API. A API valida assinatura, `aud` e `iss` com as chaves públicas do Google e emite a sessão própria.
- Desenvolvimento (ADR-029, ADR-030): `compose.yaml` sobe `db` e `mailpit`; a API (`node --watch`) e o Expo rodam direto na máquina (`run dev`). Docker nativo ou via WSL.
- Observabilidade: logs JSON (Pino) com `requestId`, rota, status e duração; dados sensíveis redigidos. `GET /health` checa a API e o banco (usado pelo healthcheck do Docker).

## 2. Estrutura de pastas

```text
olympia/
├── run                     # atalho da CLI (Linux/macOS): ./run <comando>
├── run.cmd                 # atalho da CLI (Windows/PowerShell): .\run <comando>
├── scripts/
│   └── run.mjs             # implementação da CLI (Node puro, sem dependências)
├── apps/
│   ├── api/                # backend Fastify
│   │   ├── src/
│   │   │   ├── app.ts          # monta o Fastify (plugins, rotas) - usado pelos testes
│   │   │   ├── server.ts       # sobe o servidor (entrada de produção)
│   │   │   ├── config.ts       # lê e valida variáveis de ambiente (Zod)
│   │   │   ├── db/             # conexão, esquema Drizzle, seed (TACO + demo)
│   │   │   ├── plugins/        # auth (JWT), erros (problem+json), rate limit, segurança
│   │   │   ├── lib/            # crypto (AES-GCM), hash de senha, datas (fuso SP)
│   │   │   ├── adapters/       # mailer (SMTP/memória), google (OIDC/falso)
│   │   │   └── modules/        # uma pasta por funcionalidade:
│   │   │       ├── auth/  me/  profile/  check-ins/  foods/
│   │   │       ├── meal-templates/  food-logs/  water-logs/
│   │   │       └── exercises/  workouts/  dashboard/  health/
│   │   │           (cada uma: routes.ts, service.ts, repository.ts, schemas.ts, *.test.ts)
│   │   ├── drizzle/            # migrações SQL versionadas (drizzle-kit)
│   │   ├── data/taco/          # arquivo-fonte da TACO + script de conversão
│   │   ├── test/               # setup do banco de teste e fábricas de dados
│   │   └── Dockerfile          # multi-stage, não-root, healthcheck
│   └── app/                # Expo (Android, iOS, web)
│       ├── app/                # rotas do Expo Router (mapa de telas, 03-design.md)
│       │   ├── (auth)/  (tabs)/  onboarding/  log/  foods/  meals/
│       │   ├── exercises/  profile/  legal/
│       │   └── _design.tsx     # catálogo de design (só em desenvolvimento)
│       ├── src/
│       │   ├── theme/          # tokens (cores, fontes, espaços, raios, sombras)
│       │   ├── ui/             # componentes base (Button, TextField, Card, Modal, Toast...)
│       │   ├── features/       # lógica por funcionalidade (hooks de dados, formulários)
│       │   ├── api/            # cliente HTTP, renovação de token, fila offline
│       │   ├── i18n/pt-BR.ts   # todos os textos da interface
│       │   └── lib/            # formatos (datas dd/mm/aaaa, números pt-BR)
│       ├── assets/brand/logo.svg  # placeholder do logo
│       └── Dockerfile          # build web estático + Caddy
├── packages/
│   └── shared/             # schemas Zod, tipos, cálculos (TMB, metas, macros, MET)
├── deploy/
│   ├── Caddyfile
│   └── backup.sh           # pg_dump + rotação de 7 dias
├── compose.yaml            # desenvolvimento
├── compose.prod.yaml       # produção
├── .env.example  .gitignore  .gitattributes  .nvmrc  .editorconfig
├── eslint.config.mjs  .prettierrc  tsconfig.base.json
├── package.json  package-lock.json   # npm workspaces
├── CHANGELOG.md  README.md
└── .ohana/                 # specs, decisões, plano, tarefas
```

Observação: o caminho do logo na spec é `assets/brand/logo.svg`. Ele fica em `apps/app/assets/brand/logo.svg`, que é onde o app empacota os assets. A spec 04 é atualizada na Fase 3 para o caminho completo.

## 3. Modelo de dados

Campos marcados com `*_enc` são criptografados na aplicação (AES-256-GCM, ADR-016) e guardados como `bytea`. Todo dado pessoal tem `user_id` com `ON DELETE CASCADE` (exclusão da conta, H17). Registros do diário guardam **cópia dos valores nutricionais** do momento do registro (H08: editar um alimento não muda o passado).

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

**Índices principais:** `food_logs (user_id, date)`, `water_logs (user_id, date)`, `workouts (user_id, date)`, `check_ins (user_id, date)`, `foods (owner_id)`, índice trigram (`pg_trgm`) em `foods.search_name` para a busca.

**Gasto do treino:** `kcal = peso do último check-in × (duration_min / 60) × média dos MET dos exercícios do treino`, calculado ao salvar e guardado. Simples, transparente e alinhado ao ADR-011 (detalhamento por exercício não foi pedido). MET padrão e sugestões: [ADR-034](decisoes.md#adr-034-met-padrão-e-sugestões-de-exercícios).

Este diagrama é copiado para `specs/06-dados.md` (diretriz da spec) antes da primeira migração.

## 4. Contratos da API

Base `/api/v1`. JSON em UTF-8. Datas de dia em `YYYY-MM-DD` (o app converte para dd/mm/aaaa). Rotas marcadas com 🔒 exigem `Authorization: Bearer`.

**Erros (RFC 9457, `application/problem+json`):** `{ type, title, status, detail, errors?: [{ field, message }] }`.

| Status | Quando |
|---|---|
| 400 | Validação (Zod), com `errors` por campo |
| 401 | Sem token, token inválido/expirado, credencial errada |
| 403 | E-mail não confirmado após 7 dias; tentar alterar alimento oficial |
| 404 | Recurso não existe **ou é de outro usuário** (não revela existência) |
| 409 | Conflito (ex.: ID já usado com conteúdo diferente) |
| 429 | Rate limit, com cabeçalho `Retry-After` |
| 500 | Erro inesperado (mensagem genérica, detalhe só no log) |

### Saúde

| Método | Caminho | Entrada | Saída |
|---|---|---|---|
| GET | `/health` | — | `200 {status:"ok", db:"ok"}` · `503` se o banco cair |

### Autenticação (H01–H04)

| Método | Caminho | Entrada | Saída | Erros |
|---|---|---|---|---|
| POST | `/auth/register` | `{name, email, password, isAdult:true, acceptTerms:true, acceptHealthData:true, termsVersion}` | `202 {message}` (mesma resposta se o e-mail existir) | 400, 429 |
| POST | `/auth/verify-email` | `{token}` | `204` | 400 (inválido/expirado) |
| POST | `/auth/resend-verification` | `{email}` | `202` | 429 |
| POST | `/auth/login` | `{email, password}` + `X-Client: native\|web` | `200 {accessToken, expiresIn, user, refreshToken?}` (web: refresh em cookie) | 401, 403, 429 |
| POST | `/auth/google` | `{idToken}` + `X-Client` | `200` igual ao login + `needsConsent` (true enquanto faltar aceitar os termos vigentes). Acha pelo `sub` do Google; senão vincula a conta com o mesmo e-mail; senão cria a conta sem senha e com e-mail verificado | 400, 401 `google_failed`, 409 `google_conflict` (e-mail já ligado a outro Google), 503 `google_unavailable` (sem `GOOGLE_CLIENT_IDS`) |
| POST | `/auth/refresh` | `{refreshToken}` (nativo) ou cookie (web) | `200 {accessToken, refreshToken?}` (rotação; reuso revoga a família) | 401 |
| POST | `/auth/logout` 🔒 | refresh atual | `204` | — |
| POST | `/auth/forgot-password` | `{email}` | `202` (sempre) | 429 |
| POST | `/auth/reset-password` | `{token, password}` | `204` (encerra todas as sessões) | 400 |

### Conta e LGPD (H01, H17)

| Método | Caminho | Entrada | Saída | Erros |
|---|---|---|---|---|
| GET | `/me` 🔒 | — | `{id, name, email, emailVerified, hasPassword, onboardingStep, consents[]}` | 401 |
| PATCH | `/me` 🔒 | `{name}` | `200` (a conta) | 400 |
| POST | `/auth/change-password` 🔒 | `{currentPassword?, newPassword, refreshToken?}` (sem a atual só a conta só com Google) | `204` (encerra as outras sessões, avisa por e-mail) | 400, 403 `wrong_password`; limite de 5 a cada 15 min |
| POST | `/me/email` 🔒 | `{newEmail, password}` | `202` (link no e-mail novo, aviso no antigo; igual se o e-mail já tiver conta) | 400 (mesmo e-mail), 403 `wrong_password`, 409 `google_account` |
| POST | `/auth/confirm-email-change` | `{token}` | `204` | 400 `link_expired` |
| POST | `/me/consents` 🔒 | `{kind, version}` (só a versão vigente) | `201` | 400 |
| DELETE | `/me` 🔒 | `{password}` ou `{googleIdToken}` (novo login na mesma conta Google) | `204` (apaga tudo, envia e-mail, limpa o cookie) | 400, 403 `wrong_password` (não 401, para o app não tentar renovar a sessão), 403 `google_failed`/`google_mismatch`, 409 `google_reauth_required`; limite de 5 tentativas a cada 15 min |

### Perfil, metas e check-ins (H05, H06, H15, H16)

| Método | Caminho | Entrada | Saída | Erros |
|---|---|---|---|---|
| GET | `/profile` 🔒 | — | perfil + metas + `checkInDue` (bool) | 404 se sem onboarding |
| PUT | `/profile` 🔒 | `{sex, birthDate, heightCm, activityLevel, goal, weightKg?}` (peso só no 1º preenchimento: vira check-in) | perfil + metas recalculadas | 400 (inclui menor de 18) |
| PUT | `/profile/targets` 🔒 | `{kcal, proteinG, carbsG, fatG, waterMl, confirmBelowBmr?}` | metas (modo `manual`) | 400, 422 se abaixo da TMB sem confirmação |
| POST | `/profile/targets/auto` 🔒 | — | metas recalculadas (modo `auto`) | — |
| GET | `/check-ins` 🔒 | — | lista do mais recente, com `isFirst`, `sincePrevious` e `sinceFirst` (peso e cada medida) | — |
| GET | `/check-ins/:id` 🔒 | — | check-in | 404 |
| POST | `/check-ins` 🔒 | `{date?, weightKg, activityLevel?, measurements?}` (data até hoje) | `201 {checkIn, profile}` (perfil com metas recalculadas; o nível de atividade do check-in mais recente vira o do perfil) | 400, 409 `profile_required` |
| PATCH | `/check-ins/:id` 🔒 | campos parciais (medidas enviadas substituem as anteriores) | `{checkIn, profile}` | 400, 404 |
| DELETE | `/check-ins/:id` 🔒 | — | `204` | 404, 409 `first_check_in` |

### Alimentos e refeições padrão (H07, H08, H10)

| Método | Caminho | Entrada | Saída | Erros |
|---|---|---|---|---|
| GET | `/foods` 🔒 | `?q=&category=&scope=official\|mine\|all&page=&pageSize=` | `{items[], page, total}` | 400 |
| GET | `/foods/:id` 🔒 | — | alimento + fonte | 404 |
| POST | `/foods` 🔒 | `{name, unit, servingSize, kcal100, protein100, carbs100, fat100, fiber100?, confirmMacroMismatch?}` | `201` | 400, 422 (macros incoerentes sem confirmação) |
| PATCH | `/foods/:id` 🔒 | campos parciais | alimento | 403 (oficial), 404 |
| DELETE | `/foods/:id` 🔒 | — | `204` | 403 (oficial), 404 |
| GET | `/meal-templates` 🔒 | — | lista com totais | — |
| POST | `/meal-templates` 🔒 | `{name, items:[{foodId, quantity}]}` (mín. 1 item) | `201` | 400 |
| GET / PUT / DELETE | `/meal-templates/:id` 🔒 | — / igual ao POST / — | refeição / refeição / `204` | 400, 404 |
| POST | `/meal-templates/:id/log` 🔒 | `{date, meal, ids:[uuid]}` (IDs dos registros gerados no app) | `201 {foodLogs[]}` | 404, 409 (item com alimento removido) |

### Diário: consumo, água e treino (H09, H11, H14)

`PUT` com ID gerado no app é **idempotente**: repetir o mesmo envio (fila offline, H18) não duplica.

| Método | Caminho | Entrada | Saída | Erros |
|---|---|---|---|---|
| GET | `/food-logs` 🔒 | `?date=` | lista do dia | 400 |
| PUT | `/food-logs/:id` 🔒 | `{date, meal, foodId, quantity}` (`foodId` nulo só para editar registro cujo alimento foi excluído; quantidade em g/ml; porções convertidas no app; data até hoje) | `201` criado / `200` atualizado | 400, 404 (alimento ou ID de outra pessoa) |
| DELETE | `/food-logs/:id` 🔒 | — | `204` | 404 |
| GET | `/water-logs` 🔒 | `?date=` | lista + total | 400 |
| PUT | `/water-logs/:id` 🔒 | `{date, amountMl}` | `201/200` | 400 |
| DELETE | `/water-logs/:id` 🔒 | — | `204` | 404 |
| GET | `/exercises` 🔒 | — | meus exercícios | — |
| GET | `/exercises/suggestions` 🔒 | — | lista fixa (nome, tipo, MET do Compendium) | — |
| POST / PATCH / DELETE | `/exercises[/:id]` 🔒 | `{name, type, met}` | exercício / `204` | 400, 404 |
| GET | `/exercises/:id/history` 🔒 | — | séries por data | 404 |
| GET | `/workouts` 🔒 | `?from=&to=` (padrão: últimos 30 dias) | lista | 400 |
| GET | `/workouts/:id` 🔒 | — | treino com exercícios e séries | 404 |
| PUT | `/workouts/:id` 🔒 | `{date, durationMin, exercises:[{exerciseId, sets:[{reps?, loadKg?, durationMin?, distanceKm?}]}]}` | `201/200` com `kcalBurned` | 400, 404 (treino de outra pessoa; `exercise_not_found`), 409 `weight_required` (sem peso no perfil) |
| DELETE | `/workouts/:id` 🔒 | — | `204` | 404 |

### Painel (H12)

| Método | Caminho | Entrada | Saída |
|---|---|---|---|
| GET | `/dashboard` 🔒 | `?date=` (padrão: hoje em SP; futuro → 400) | `{date, targets, consumed:{kcal, proteinG, carbsG, fatG}, burnedKcal, balanceKcal, water:{totalMl, targetMl, items[]}, meals:{breakfast:[...],...}, workouts[], checkInDue}` (sem metas ainda: `targets`, `balanceKcal` e `targetMl` nulos) |

**Rate limits (ADR-016):** `register`, `login`, `forgot-password`, `resend-verification`, `google`: 5 por 15 min por IP + e-mail. Demais rotas: 100/min por usuário.

## 5. Dependências principais

Versões consultadas no registro do npm em 22/12/2026 e fixadas no `package-lock.json`. No app, os pacotes do ecossistema Expo são instalados com `npx expo install` (escolhe a versão compatível com o SDK). **Todas são gratuitas e de código aberto.**

### Plataforma

| Item | Versão | Motivo |
|---|---|---|
| Node.js | 26 LTS (26.15.x) | Runtime da API, da CLI e das ferramentas (ADR-001) |
| PostgreSQL | 18 (`postgres:18-alpine`) | Banco (ADR-004) |
| Caddy | 2 (`caddy:2-alpine`) | Web estática + proxy + HTTPS gratuito (ADR-021) |
| Mailpit | `axllent/mailpit` (latest estável) | Captura de e-mails no dev (ADR-018) |
| TypeScript | 6.0.3 | Tipagem. **Não** a 7.1: o `typescript-eslint` ainda só aceita TS < 6.1 |

### API (`apps/api`)

| Pacote | Versão | Motivo |
|---|---|---|
| fastify | 5.12.x | Servidor HTTP (ADR-002) |
| zod | 4.6.x | Validação de entrada (também no app, via shared) |
| fastify-type-provider-zod | 7.0.x | Liga Zod às rotas e ao OpenAPI |
| @fastify/swagger + @fastify/swagger-ui | 9.10.x / 6.1.x | Documentação OpenAPI (`/docs` só em dev) |
| @fastify/helmet | 13.2.x | Cabeçalhos de segurança |
| @fastify/cors | 11.4.x | CORS restrito às origens do app |
| @fastify/rate-limit | 11.3.x | Limite de tentativas |
| @fastify/cookie | 11.1.x | Cookie do refresh token na web |
| pino | 10.4.x | Logs JSON (nativo do Fastify) com redação |
| drizzle-orm + drizzle-kit | 0.45.x / 0.31.x | ORM e migrações (ADR-005) |
| postgres (postgres.js) | 4.3.x | Driver PostgreSQL |
| @node-rs/argon2 | 2.2.x | Hash Argon2id com binários prontos (sem compilar no Windows/Alpine) |
| jose | 6.3.x | Assinar/validar JWT de acesso e validar o ID token do Google via JWKS |
| nodemailer | 11.1.x | Envio SMTP (ADR-018) |
| ~~tsx~~ | — | Substituído pela execução nativa de TypeScript do Node 26 (ADR-030) |

Criptografia AES-256-GCM e geração de tokens usam o módulo `node:crypto` (sem dependência). O ID token do Google é validado com `jose`, sem o `google-auth-library` (mais leve).

### App (`apps/app`)

| Pacote | Versão | Motivo |
|---|---|---|
| expo | SDK 58 (58.1.x) | Base do app (constituição) |
| expo-router | 58.1.x | Rotas por arquivo, iguais em nativo e web |
| react / react-native / react-native-web | 19.3.0 / 0.88.2 / 0.21.x | Versões do SDK 58 (fixadas por `overrides` na raiz para não duplicar o React) |
| react-native-svg | 15.16.x | Gráficos e ícones |
| lucide-react-native | 1.95.x | Ícones (ADR-014) |
| @react-native-async-storage/async-storage | 2.2.x (versão do SDK 58) | Cache e fila offline (ADR-013) |
| @react-native-community/netinfo | 12.0.x (versão do SDK 58) | Detecta online/offline |
| expo-secure-store | 58.0.x | Guarda o refresh token no nativo |
| expo-auth-session + expo-crypto | SDK 58 | Login Google (H04) |
| @expo-google-fonts/inter, /poppins + expo-font | 0.4.x | Fontes empacotadas (offline) |
| react-hook-form + @hookform/resolvers | atuais | Formulários validados com os schemas Zod compartilhados |

Desejáveis (só depois das essenciais): `expo-text-extractor` 2.0.0, `expo-image-picker` e `expo-file-system` (H21, ADR-027 revisado).

### Qualidade e testes

| Pacote | Versão | Motivo |
|---|---|---|
| vitest + @vitest/coverage-v8 | 5.1.x | Testes e cobertura da API e do shared |
| ~~@testcontainers/postgresql~~ | — | Substituído pelo PostgreSQL do compose (ADR-029) |
| jest + jest-expo | 30.5.x / 58.0.x | Testes do app (padrão Expo) |
| @testing-library/react-native | 14.1.x | Testes de componentes e telas |
| eslint + typescript-eslint | 10.17.x / 8.77.x | Linter |
| eslint-plugin-react, eslint-plugin-react-hooks | atuais | Regras de React |
| prettier | 3.10.x | Formatador |

## 6. Estratégia de testes

Comando único: `run test` executa, nesta ordem, e para no primeiro erro: **Prettier (checagem) → ESLint → tsc em todos os pacotes → testes com cobertura (shared, api, app) → `npm audit --audit-level=high`**. A cobertura mínima de **80%** (linhas, ramos, funções, instruções) é configurada em cada pacote; abaixo disso o comando falha.

| Nível | O que testa | Ferramenta | Exemplos |
|---|---|---|---|
| Unitário (shared) | Cálculos puros e schemas | Vitest | TMB/GET/metas/macros/água do exemplo da H06; MET; validações de faixa (H05, H08, H09, H15); conversão de quantidade em nutrientes |
| Unitário (api) | Serviços e utilitários sem I/O | Vitest | Criptografia AES-GCM (ida e volta, adulteração detectada); hash de senha; datas no fuso de SP; montagem do painel |
| Integração (api) | Rotas reais + PostgreSQL 18 real | Vitest + PostgreSQL do compose (banco por worker, ADR-029) + `app.inject()` | Cada critério de aceite das histórias com API: cadastro, login, rate limit (429), refresh com rotação e reuso, CRUDs, idempotência do `PUT`, exclusão em cascata (H17) |
| Isolamento entre usuários | Nenhum dado vaza | Vitest + PostgreSQL do compose | Para **cada** rota com `:id`, o usuário B recebe 404 nos recursos do A; listagens nunca trazem dados de outro |
| Contrato | Documentação bate com a implementação | Vitest | Gera o OpenAPI e valida que toda rota está documentada |
| Componentes (app) | Componentes base e estados de tela | Jest + RNTL | Botão (variantes, desabilitado, acessibilidade), campos com erro, estados carregando/vazio/erro/sucesso |
| Telas e fluxos (app) | Comportamento visível com API simulada | Jest + RNTL (fetch simulado) | Onboarding completo; registrar alimento; painel com totais; fila offline enviando ao reconectar sem duplicar (H18); aviso de check-in (H16) |
| Manual guiado | O que automação não cobre bem | Roteiro no README | Login Google real, APK no celular, contraste e leitor de tela |

Os adapters (mailer, Google) têm versões falsas usadas nos testes. Os e-mails enviados ficam em memória e o teste lê o link de verificação ou de troca de senha dali. Os testes de integração precisam do Docker rodando, e `run test` avisa claramente se ele não estiver.

Testes ponta a ponta com navegador ou emulador **não** estão nas specs (só unitário e integração) e ficam fora.

## 7. Riscos e mitigação

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| 1 | Prazo de 2 semanas para escopo de produção | Alto | Fases em ordem de valor, cada uma demonstrável; login Google e offline no fim das essenciais; desejáveis só se sobrar tempo |
| 2 | Docker não instalado na máquina de desenvolvimento | Alto (bloqueia testes de integração e `run dev`) | Primeira tarefa da Fundação verifica pré-requisitos; `run setup` explica como instalar; tarefas que não dependem do Docker seguem |
| 3 | Dados da TACO: arquivo oficial em planilha, nomes e unidades heterogêneos | Médio | Script de conversão versionado + testes conferindo amostras de itens contra a planilha; itens sem versão "preparada" ficam com o nome real da TACO |
| 4 | Expo/React Native Web com diferenças entre plataformas (fontes, SVG, armazenamento) | Médio | Componentes próprios simples; testar web e Android ao fim de cada fase; catálogo `/_design` |
| 5 | Ferramentas recentes com compatibilidade parcial (ex.: TypeScript 7 × typescript-eslint) | Médio | Versões fixadas e testadas juntas (TS 6.0.3); atualizar só com `run test` verde |
| 6 | Perda da chave de criptografia de campo | Alto (dados de saúde ilegíveis) | README orienta guardar a chave fora do servidor; aplicação recusa subir sem chave válida; chave nunca no git |
| 7 | Backup no mesmo VPS (ADR-023) | Médio | Documentado; cópia externa em "ideias para depois" |
| 8 | Login Google depende de credenciais do responsável | Baixo | Adapter falso no dev; tarefa marcada `[!]` sem travar as demais |
| 9 | Build do APK exige Android SDK/JDK | Baixo | `run build:android` verifica pré-requisitos e explica; web segue independente |
| 10 | Nome "Olympia" × marca "Mr. Olympia" | Médio (só ao publicar) | Responsável consulta o INPI antes de publicar em lojas |
| 11 | Fluxo de refresh com cookie na web + CORS | Médio | Web e API no mesmo domínio via Caddy (sem CORS em produção); testes de integração do cookie |
| 12 | Desempenho p95 < 500 ms | Baixo (volume pequeno) | Índices por `(user_id, date)`; painel numa única ida ao banco; log de duração por requisição |
