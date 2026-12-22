# Tarefas: Olympia

> Mantido pelo agente. Legenda: `[ ]` pendente · `[~]` em andamento · `[x]` concluída · `[!]` bloqueada (com motivo)
> Cada tarefa: ID · descrição · histórias (H..) · dependências · **pronto quando**. Toda tarefa só fecha com `run test` verde e um commit.

## Andamento do PROMPT-INICIAL

- [x] Fase 0: leitura e diagnóstico. Lacunas decididas em `decisoes.md` (ADR-001 a ADR-024).
- [x] Fase 1: especificação refinada. Histórias H01–H21 em `specs/02-funcionalidades.md`; mapa de telas em `specs/03-design.md`.
- [x] Especificação aprovada em 2026-12-22 (ADR-025 a ADR-028).
- [x] Fase 2: plano técnico em `.ohana/plano.md`, aprovado em 2026-12-22.
- [x] Fase 3: tarefas (este arquivo).
- [~] Fase 4: execução.
- [ ] Fase 5: entrega.

## Fase 1: Fundação ("esqueleto que anda") ✔ concluída e aprovada em 2026-12-22

- [x] **T001** Repositório git: `git init` (branch `main`), `.gitignore`, `.gitattributes` (LF; CRLF só em `.cmd`), `.editorconfig`, `.nvmrc` (26), `README.md` inicial, `CHANGELOG.md`, remoto `origin`. · H: — · Dep: — · **Pronto quando:** `git status` limpo após o primeiro commit; `git remote -v` mostra o GitHub. ✔ Feito: git init (main), arquivos base, remoto origin; identidade local "Thiago Souza"; pasta do kit `ohana/` ignorada.
- [x] **T002** CLI `run`: `scripts/run.mjs` + atalhos `run` e `run.cmd`; `help` (padrão), verificação de pré-requisitos (Node 26, Docker nativo **ou via WSL**), mensagens em português, saída ≠ 0 em erro. · Dep: T001 · **Pronto quando:** `.\run` e `.\run help` listam todos os comandos; comando desconhecido sai com código 1 e dica. ✔ Feito: `scripts/run.mjs` + `run`/`run.cmd`; help, pré-requisitos, Docker nativo ou via WSL; testado no PowerShell (help = 0, comando inválido = 1).
- [x] **T003** Monorepo npm workspaces (`apps/*`, `packages/*`), `tsconfig.base.json` estrito, ESLint (flat) + Prettier na raiz. · Dep: T001 · **Pronto quando:** `npm install` gera um único `package-lock.json`; `run lint` roda sem erros. ✔ Feito: npm workspaces, tsconfig estrito, ESLint 10 (sem eslint-plugin-react, incompatível) + Prettier; `run lint` verde.
- [x] **T004** `packages/shared`: pacote TS com Vitest e cobertura mínima de 80%; primeira função real (cálculo da TMB Mifflin-St Jeor, ADR-011) com testes. · H06 · Dep: T003 · **Pronto quando:** testes e cobertura do shared passam em `run test`. ✔ Feito: `@olympia/shared` rodando TS nativo (ADR-030), TMB Mifflin-St Jeor com 3 testes, cobertura 100%.
- [x] **T005** `apps/api` esqueleto: config validada com Zod, Fastify com Pino (JSON, redação de dados sensíveis), helmet, CORS, rate limit global, erros `problem+json`, OpenAPI em `/docs` (só dev), `GET /health`. · Dep: T003 · **Pronto quando:** testes com `app.inject()` cobrem `/health`, 404 e erro de validação em formato problem+json. ✔ Feito: Fastify + Zod + Pino com redação, helmet, CORS, rate limit (429), problem+json, OpenAPI (`/docs` só em dev), `/health`.
- [x] **T006** Banco: `compose.yaml` (db PostgreSQL 18 e mailpit, portas configuráveis), Drizzle + primeira migração (extensões `citext`, `pg_trgm`, `unaccent`), `run db:migrate`, `/health` checando o banco, infraestrutura de teste de integração (banco de teste por worker no PostgreSQL do compose, ADR-029). · Dep: T005 · **Pronto quando:** teste de integração prova `/health` com `db: "ok"` contra o PostgreSQL real. ✔ Feito: compose (PostgreSQL 18.7, Mailpit 1.35.1, portas 5442/1026/8026), Drizzle, migração de extensões, bancos de teste por worker; CLI mantém o WSL ativo durante dev/test. 20 testes, cobertura API 97%. Obs.: `npm audit` acusa 4 vulnerabilidades moderadas no esbuild antigo do drizzle-kit (só dev).
- [x] **T007** `apps/app` esqueleto Expo SDK 58 + Expo Router + web; tokens de tema (03-design), fontes Inter/Poppins, `i18n/pt-BR.ts`, logo placeholder; tela inicial "olá mundo" que chama `/health` e mostra "API ok · banco ok"; Jest + jest-expo + RNTL com cobertura de 80%. · Dep: T003, T006 · **Pronto quando:** teste de tela passa; `run dev` abre a web mostrando o status vindo da API e do banco. ✔ Feito: Expo SDK 58 + Router + web, tokens com teste de contraste WCAG, Inter/Poppins, textos centralizados, logo placeholder via expo-image; tela chama `/health` e mostra "API ok · banco ok" (verificado no navegador). 18 testes, cobertura 100% linhas. React fixado por `overrides`; auditoria com exceções (ADR-031).
- [x] **T008** Docker de produção: Dockerfile da API (multi-stage, não-root, healthcheck), Dockerfile web (build estático + Caddy), `compose.prod.yaml`, `deploy/Caddyfile`. · Dep: T006, T007 · **Pronto quando:** `run build` gera as imagens e `run start` sobe tudo; `http://localhost:8080/health` responde e a web abre em `http://localhost:8080`. ✔ Feito: imagens API (Node 26 alpine, não-root, migra e sobe, healthcheck) e web (export Expo + Caddy com cabeçalhos de segurança); `run build` e `run start` verificados, web e `/health` ok em http://localhost:8080. Imagens: API 379 MB, web 107 MB.
- [x] **T009** CLI completa: `setup`, `start`, `dev`, `test`, `lint`, `build`, `stop`, `logs`, `format`, `db:migrate`, `db:seed`, `db:reset`; `.env.example` completo; `run test` = format check + lint + tipos + testes com cobertura + `npm audit`. · Dep: T002–T008 · **Pronto quando:** cada comando executado ao menos uma vez com sucesso nesta máquina (saídas no resumo da fase). ✔ Feito: os 14 comandos executados nesta máquina (help, setup, dev, start, stop, logs, test, lint, format, build, build:android, db:migrate, db:seed, db:reset); `run test` = Prettier + ESLint + tsc + testes com cobertura + auditoria com exceções (ADR-031).
- [x] **T010** Documentação da fundação: README (pré-requisitos, comandos, estrutura, variáveis), `erDiagram` copiado para `specs/06-dados.md`, caminho do logo na spec 04, ADR-029. · Dep: T009 · **Pronto quando:** README cobre todos os comandos da CLI. ✔ Feito: README completo (pré-requisitos, WSL, comandos, endereços, testes, estrutura, variáveis, produção); erDiagram em `specs/06-dados.md`; caminho do logo na spec 04; ADR-029 a 031.

## Fase 2: Design system e casca de navegação (demonstrável: catálogo `/_design` e abas) ✔ concluída e aprovada em 2026-12-22

- [x] **T011** Componentes base: Button (primário, secundário, fantasma, perigo), TextField, Select, Checkbox, Card, Badge, PageHeader, Toast, ConfirmModal, EmptyState, ErrorState, Loading, Pagination; acessíveis (rótulos, foco, 44 pt). · H: todas · Dep: T007 · **Pronto quando:** testes RNTL de cada componente (variantes, desabilitado, acessibilidade). ✔ Feito: Text, Button (4 variantes, carregando), TextField, Select (modal), Checkbox, Card, Badge, PageHeader, Toast (provider), ConfirmModal, Loading/EmptyState/ErrorState, DataList, Pagination em `src/ui`; ícones Lucide; tokens `primarySoft`, `dangerSoft`, `overlay`; 37 testes.
- [x] **T012** Catálogo `/_design` (só em dev) com cores, tipografia, espaçamentos e todos os componentes. · Dep: T011 · **Pronto quando:** rota existe em dev e é bloqueada em produção (teste). ✔ Feito: `app/_design.tsx` + `DesignCatalog` (cores com contraste, tipografia, espaçamento, todos os componentes e interações); redireciona para `/` fora do dev; verificado no navegador; ToastProvider no layout raiz.
- [x] **T013** Navegação: grupos `(auth)`, `onboarding`, `(tabs)` (Início, Alimentos, Exercícios, Perfil); barra lateral na web ≥ 1024 px; guarda de rota por sessão. · Dep: T011 · **Pronto quando:** testes de navegação para usuário sem sessão, com sessão sem onboarding e com onboarding. ✔ Feito: grupos `(auth)`, `onboarding`, `(tabs)` com telas provisórias; `SessionProvider` + `resolveRedirect` + `AreaGate` (sem login → /login; onboarding pendente → passo; feito → /); abas viram barra lateral na web ≥ 1024 px; sessão simulada no `/_design`; 13 testes de navegação/guarda; verificado no navegador (lateral e celular).

## Fase 3: Conta e autenticação (demonstrável: criar conta, confirmar e-mail, entrar, sair, recuperar senha) ✔ concluída e aprovada em 2026-12-22

- [x] **T014** Esquema e migrações: `users`, `consents`, `refresh_tokens`, `email_tokens`. · H01–H03 · Dep: T006 · **Pronto quando:** migração aplica e reverte do zero em teste. ✔ Feito: `users` (e-mail citext único), `consents` (check de tipo), `refresh_tokens` (família), `email_tokens` com cascata; migração `0001_auth`; teste aplica num banco vazio, desfaz o esquema e reaplica do zero (o Drizzle não gera migração de volta). Deps argon2, jose e nodemailer instaladas.
- [x] **T015** Bibliotecas de segurança: Argon2id, tokens aleatórios com hash, AES-256-GCM, JWT (jose). · H01, H02 · Dep: T005 · **Pronto quando:** testes unitários (incluindo adulteração detectada). ✔ Feito: `src/lib/security/` com Argon2id (parâmetros OWASP + verificação simulada contra enumeração por tempo), tokens opacos com hash SHA-256, AES-256-GCM versionado e JWT HS256 de 15 min; config exige JWT_SECRET ≥ 32 e chave de 32 bytes; testes de adulteração, chave errada e token vencido.
- [x] **T016** Adapter de e-mail (SMTP + memória) e modelos de e-mail em português. · H01, H03, H17 · Dep: T005 · **Pronto quando:** teste envia para o Mailpit (integração) e para a memória (unitário). ✔ Feito: interface `Mailer` com SMTP (Nodemailer) e memória; modelos de confirmação, nova senha e conta excluída (texto + HTML escapado); teste de integração confere a entrega no Mailpit; SMTP_*, MAIL_FROM e APP_URL no `.env.example` e no compose de produção.
- [x] **T017** `POST /auth/register` + `verify-email` + `resend-verification` com aceites versionados e rate limit. · H01 · Dep: T014–T016 · **Pronto quando:** todos os critérios da H01 viram testes de integração verdes. ✔ Feito: `POST /auth/register` (resposta genérica, aceites versionados com `TERMS_VERSION` do shared, 5/15 min por IP), `verify-email` (uso único, 30 min) e `resend-verification`; schemas e mensagens no `shared`; 12 testes da H01.
- [x] **T018** `login`, `refresh` (rotação + detecção de reuso), `logout`, `GET /me`, regra dos 7 dias sem confirmação; cookie na web. · H02 · Dep: T017 · **Pronto quando:** critérios da H02 testados, incluindo 429. ✔ Feito: `login` (mensagem única, 5/15 min por IP+e-mail), `refresh` com rotação e revogação da família no reuso, `logout`, `GET /me`, regra dos 7 dias (403 `email_not_verified`), cookie HttpOnly/Secure/SameSite=Strict na web com checagem de origem; 11 testes da H02.
- [x] **T019** `forgot-password` + `reset-password` (encerra sessões). · H03 · Dep: T018 · **Pronto quando:** critérios da H03 testados. ✔ Feito: `forgot-password` (resposta igual sempre, 5/15 min) e `reset-password` (link de uso único, 30 min, encerra todas as sessões); 5 testes da H03.
- [x] **T020** Teste de isolamento genérico (helper que, para cada rota com `:id`, prova 404 para outro usuário). · ADR-008/009 · Dep: T018 · **Pronto quando:** helper usado pelas rotas de conta e documentado para as próximas. ✔ Feito: `test/isolation.ts` (`expectIsolated`) + registro `ISOLATION_CASES` que falha se alguma rota com `:id` ficar sem caso; isolamento de `/me` e sair; documentado em `10-testes.md`.
- [x] **T021** App: cliente HTTP (renovação automática de token, SecureStore no nativo, cookie na web), telas Entrar, Criar conta, Recuperar/Nova senha, Termos e Privacidade (rascunho para revisão jurídica). · H01–H03 · Dep: T013, T019 · **Pronto quando:** testes de tela dos fluxos felizes e de erro. ✔ Feito: cliente HTTP (token de acesso em memória, refresh no SecureStore ou cookie, renovação única no 401), sessão restaurada ao abrir o app, telas Entrar, Criar conta, Recuperar senha, Nova senha (`/reset`, fora do grupo de login), Confirmar e-mail (`/verify-email`), Termos e Privacidade (rascunho), Sair no Perfil e aviso de e-mail não confirmado; 38 testes de tela; ponta a ponta no navegador com Mailpit. Componentes passaram a usar `aria-*` (estado não aparecia na web). Rotas tipadas desligadas (ADR-032).

## Fase 4: Perfil, objetivo e metas (demonstrável: onboarding completo com metas calculadas) ✔ concluída e aprovada em 2026-12-22

- [x] **T022** Shared: GET, meta por objetivo, macros, água, MET, validações de faixa (Zod) de perfil e check-in. · H05, H06, H15 · Dep: T004 · **Pronto quando:** exemplo da H06 (1.780 / 2.759 / 128 / 77 / 389 / 2.800) é teste verde. ✔ Feito: TMB, gasto diário, meta por objetivo (nunca abaixo da TMB), macros, água, gasto do treino por MET, idade e data no fuso de SP, vencimento do check-in; schemas Zod de perfil, medidas, metas e check-in com mensagens em português; exemplo da H06 é teste verde.
- [x] **T023** Migrações `profiles` e `check_ins` (campos criptografados). · H05, H16 · Dep: T014, T015 · **Pronto quando:** teste confirma que o banco guarda os campos ilegíveis sem a chave. ✔ Feito: migração `0002_profile` com `profiles` (sexo e nascimento cifrados, metas e modo auto/manual, passo do onboarding) e `check_ins` (peso e medidas cifrados), restrições e cascata; teste lê o banco cru e prova que os campos não aparecem e não abrem com outra chave.
- [x] **T024** API `GET/PUT /profile` (18+, primeiro check-in), `PUT /profile/targets`, `POST /profile/targets/auto`. · H05, H06 · Dep: T022, T023 · **Pronto quando:** critérios da H05/H06 testados + isolamento. ✔ Feito: `GET/PUT /profile` (primeiro preenchimento exige peso e vira check-in; no onboarding o passo 1 pode ser corrigido; depois, peso só por check-in), `PUT /profile/targets` (fixa; abaixo da TMB devolve 422 `below_bmr` sem confirmação), `POST /profile/targets/auto` (volta ao cálculo e conclui o onboarding); `/me` passa a informar o passo real; 17 testes + isolamento.
- [x] **T025** App: onboarding (meus dados → objetivo → minhas metas), retomada de onde parou, edição em Perfil > Meus dados e metas. · H05, H06 · Dep: T021, T024 · **Pronto quando:** testes de tela do onboarding e da edição de metas. ✔ Feito: onboarding em 3 passos (meus dados com máscara de data e faixas validadas no aparelho; 4 cartões de objetivo; metas com aviso de estimativa, edição manual com confirmação abaixo da TMB e "Usar essas metas"), retomada pelo passo salvo na API, Perfil com resumo e `/profile/data` (editar dados e objetivo; peso só por check-in; voltar ao automático); 30 testes de tela; ponta a ponta no navegador. Achado no navegador: CORS não liberava PUT/PATCH/DELETE (corrigido, com teste).

## Fase 5: Alimentos (demonstrável: catálogo oficial TACO + meus alimentos)

- [x] **T026** Obter a planilha da TACO 4ª ed. (NEPA/UNICAMP) e versionar em `apps/api/data/taco/`. · H07 · Dep: — · **Pronto quando:** arquivo no repositório com origem e data documentadas. _Exige autorização de download do responsável._ ✔ Feito: `Taco-4a-Edicao.xlsx` baixada do site do NEPA/UNICAMP (autorizada em 2026-12-22), sem macros, em `apps/api/data/taco/` com README de origem, data e SHA-256.
- [x] **T027** Migração `foods` + script de conversão TACO → seed das categorias pedidas (com código TACO) + `run db:seed`. · H07 · Dep: T026, T014 · **Pronto quando:** testes conferem amostras contra a planilha e as 5 categorias têm itens. ✔ Feito: tabela `foods` (oficial × próprio, busca por trigram, restrições) e migração de dados `0004_taco_foods` com 148 itens nas 5 categorias, gerada por `npm run taco:generate` com leitor de .xlsx próprio (sem dependência); regras de seleção objetivas; itens "*" da TACO (leites de vaca líquidos) ficam de fora; carboidrato negativo por diferença vira 0; 24 testes (amostras conferidas na planilha, migração igual à gerada). Catálogo por migração, não por seed (ADR-033).
- [x] **T028** API `GET /foods` (busca sem acento, categoria, escopo, paginação), `GET /foods/:id`, CRUD de alimentos próprios (403 em oficiais, aviso de macros incoerentes). · H07, H08 · Dep: T027 · **Pronto quando:** critérios da H07/H08 testados + isolamento. ✔ Feito: `GET /foods` (cada palavra sem acento precisa aparecer, prefixo primeiro, categoria, escopo all/official/mine, paginação até 100), `GET /foods/:id`, `POST/PATCH/DELETE` de alimentos próprios (403 `official_food` em oficiais; 422 `macro_mismatch` sem confirmação quando 4P+4C+9G > kcal + 20%); validações no shared; 11 testes + caso de isolamento.
- [~] **T029** App: aba Alimentos (Oficiais por categoria, Meus alimentos), detalhe com fonte TACO, formulário de alimento próprio. · H07, H08 · Dep: T025, T028 · **Pronto quando:** testes de tela, incluindo busca sem resultado.

## Fase 6: Diário e tela inicial (demonstrável: registrar comida e água e ver o dia)

- [ ] **T030** Migrações `food_logs`, `water_logs`, `meal_templates`, `meal_template_items`. · H09–H11 · Dep: T027 · **Pronto quando:** migração testada.
- [ ] **T031** API de consumo (`PUT` idempotente com ID do app, cópia dos nutrientes, data no fuso SP). · H09 · Dep: T030 · **Pronto quando:** critérios da H09 testados, incluindo repetição sem duplicar.
- [ ] **T032** API de água. · H11 · Dep: T030 · **Pronto quando:** critérios da H11 testados.
- [ ] **T033** API de refeições padrão + registrar refeição (alimento removido → 409). · H10 · Dep: T031 · **Pronto quando:** critérios da H10 testados.
- [ ] **T034** API `GET /dashboard` (metas, consumido, água, treinos, saldo, `checkInDue`). · H12 · Dep: T031, T032 · **Pronto quando:** critérios da H12 testados, incluindo dia sem registros e data futura (400).
- [ ] **T035** App: Início (anel, saldo, macros, água com atalhos e desfazer, refeições do dia, seletor de data), modais Registrar alimento e Registrar água. · H09, H11, H12 · Dep: T029, T034 · **Pronto quando:** testes de tela com estados vazio, erro e preenchido.
- [ ] **T036** App: Minhas refeições (criar, editar, registrar). · H10 · Dep: T033, T035 · **Pronto quando:** testes de tela.

## Fase 7: Exercícios e treinos (demonstrável: registrar treino e ver gasto no saldo)

- [ ] **T037** Migrações `exercises`, `workouts`, `workout_exercises`, `workout_sets` + lista fixa de sugestões (MET do Compendium). · H13, H14 · Dep: T023 · **Pronto quando:** migração testada.
- [ ] **T038** API de exercícios (CRUD, sugestões, histórico de cargas). · H13, H14 · Dep: T037 · **Pronto quando:** critérios da H13 testados + isolamento.
- [ ] **T039** API de treinos (`PUT` idempotente, cálculo do gasto) e inclusão no painel. · H14 · Dep: T038, T034 · **Pronto quando:** critérios da H14 testados.
- [ ] **T040** App: aba Exercícios, formulário de exercício, histórico, Registrar treino. · H13, H14 · Dep: T035, T039 · **Pronto quando:** testes de tela.

## Fase 8: Check-in, evolução e privacidade (demonstrável: check-in, gráfico de evolução, excluir conta)

- [ ] **T041** API de check-ins (CRUD, variações, recálculo de metas, primeiro não pode ser excluído). · H15, H16 · Dep: T024 · **Pronto quando:** critérios da H15/H16 testados.
- [ ] **T042** App: Check-in, Histórico e evolução (gráfico de peso), aviso de 30 dias no Início e no Perfil. · H15, H16 · Dep: T041, T035 · **Pronto quando:** testes de tela.
- [ ] **T043** API `DELETE /me` (confirmação, cascata, e-mail) + `POST /me/consents`. · H17 · Dep: T018 · **Pronto quando:** teste prova que nenhuma linha do usuário sobra em nenhuma tabela.
- [ ] **T044** App: Perfil, Privacidade e excluir conta. · H17 · Dep: T043, T042 · **Pronto quando:** testes de tela.

## Fase 9: Offline, Google e dados de exemplo (demonstrável: usar sem internet; entrar com Google)

- [ ] **T045** App: cache persistido, aviso "Você está offline", fila de registros (consumo, água, treino) com envio ao reconectar e tratamento de recusa. · H18 · Dep: T035, T040 · **Pronto quando:** critérios da H18 testados.
- [ ] **T046** API `POST /auth/google` (validação OIDC via JWKS, vínculo por e-mail verificado, adapter falso). · H04 · Dep: T018 · **Pronto quando:** critérios da H04 testados com o adapter falso.
- [ ] **T047** App: botão "Entrar com Google" (expo-auth-session) e aceites no primeiro acesso. · H04 · Dep: T046, T021 · **Pronto quando:** testes de tela; teste real `[!]` até o responsável fornecer o Client ID.
- [ ] **T048** Seed de demonstração (conta demo, 30+ dias de registros, 2 check-ins) só em dev. · H19 · Dep: T041, T039 · **Pronto quando:** critérios da H19 testados (produção não cria demo).

## Fase 10: Entrega

- [ ] **T049** Produção: backup diário com rotação de 7 dias, variáveis de produção documentadas, HTTPS via Caddy; enxugar a imagem da API (o `npm ci --workspace` traz ~30 MB de pacotes do app). · ADR-021/023 · Dep: T008 · **Pronto quando:** `run start` local com backup gerando arquivo.
- [ ] **T050** `run build:android` (APK local) com verificação de Android SDK/JDK. · ADR-028 · Dep: T045 · **Pronto quando:** APK gerado ou mensagem clara do que falta instalar.
- [ ] **T051** Fase 5 do PROMPT-INICIAL: todos os comandos do zero, README completo, conferência dos critérios de aceite, relatório final. · Dep: todas · **Pronto quando:** relatório entregue.

## Fase 11: Desejáveis (só depois de todas as essenciais)

- [ ] **T052** Visualização aproximada do corpo. · H20
- [ ] **T053** Foto da tabela nutricional com leitura no aparelho. · H21

## Bloqueios e pendências do responsável

1. Docker: resolvido (Docker Engine no WSL, acessado via `wsl -e docker`). **Pendente:** desativar o desligamento por ociosidade do WSL em `%UserProfile%\.wslconfig` (ver README), senão o `run start` cai quando o terminal fecha.
2. Credenciais OAuth do Google e SMTP de produção: necessárias só para produção (T047, T049).
3. Autorizar o download da planilha pública da TACO (NEPA/UNICAMP): T026.
4. Revisão jurídica dos Termos de Uso e da Política de Privacidade (rascunho na T021).
5. Android SDK/JDK para gerar o APK: T050, gratuitos.
6. Consultar o INPI sobre o nome "Olympia" antes de publicar em lojas.
