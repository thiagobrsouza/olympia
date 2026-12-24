# Registro de decisões (ADR): Olympia

> Cada decisão relevante ganha uma entrada. Nunca apague entradas antigas: marque como "Substituída por ADR-XXX".

## Modelo

### ADR-000: Título curto da decisão
- **Data:** aaaa-mm-dd
- **Status:** Proposta | Aceita | Substituída por ADR-XXX
- **Contexto:** o problema e as restrições.
- **Decisão:** o que foi escolhido.
- **Alternativas consideradas:** e por que não.
- **Consequências:** o que muda, riscos, custos.

---

### ADR-001: Monorepo com npm workspaces, Node.js 26 LTS e TypeScript em tudo
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Frontend e backend separados (constituição), mobile em Expo, prazo de 2 semanas, um desenvolvedor. Gerenciador de pacotes e organização do repositório em aberto.
- **Decisão:** Um único repositório com `apps/api` (backend), `apps/app` (Expo: mobile + web) e `packages/shared` (schemas de validação, tipos e cálculos nutricionais compartilhados). Gerenciador: **npm workspaces** (já vem com o Node). **Node.js 26 LTS** fixado em `.nvmrc` e `engines`, `package-lock.json` versionado. **TypeScript estrito** em todos os pacotes.
- **Alternativas consideradas:** pnpm (mais rápido, mas exige corepack e configuração `node-linker=hoisted` para o Expo funcionar bem); repositórios separados (duplica tipos e validação entre app e API).
- **Consequências:** Uma linguagem só, validação compartilhada (mesma regra no app e na API). Instalação um pouco mais lenta que pnpm, sem impacto real nesse volume.

### ADR-002: Backend em Node.js + TypeScript com Fastify
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Linguagem e framework do backend em aberto. Requisitos: p95 < 500 ms, logs JSON, `/health`, documentação de API, rate limiting.
- **Decisão:** **Fastify 5** com **Zod** para validação (via `fastify-type-provider-zod`), **Pino** para logs JSON (nativo do Fastify), `@fastify/swagger` para OpenAPI, `@fastify/rate-limit`, `@fastify/helmet` e `@fastify/cors`.
- **Alternativas consideradas:** NestJS (estrutura robusta, mas pesada para o escopo e com muita abstração, contrária ao princípio 6); Python + FastAPI (excelente, mas duplica linguagem e impede compartilhar schemas com o app).
- **Consequências:** API leve e rápida; os mesmos schemas Zod validam formulários no app e requisições na API.

### ADR-003: Um único app Expo para mobile e web (React Native Web + Expo Router)
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "Precisa rodar principalmente em mobile, porém ter a opção web também". Mobile fixado em Expo. Frontend web em aberto.
- **Decisão:** O frontend é **um só app Expo** (SDK estável mais recente) com **Expo Router**, publicado como app Android/iOS e como **site web estático** (`expo export --platform web`), servido por contêiner próprio.
- **Alternativas consideradas:** App web separado em React/Next.js (duas bases de telas para manter em 2 semanas: inviável); só mobile (descumpre a restrição de ter web).
- **Consequências:** Uma base de telas. Alguns recursos nativos (câmera/OCR, notificações locais) se comportam diferente na web e serão tratados com alternativas.

### ADR-004: Banco de dados PostgreSQL 18
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Dados fortemente relacionais (usuário → diário → alimentos → refeições padrão; exercícios → treinos → séries), migrações versionadas, volume pequeno (até 1 mil registros/ano), testes de integração com banco real em contêiner.
- **Decisão:** **PostgreSQL 18** (imagem oficial `postgres:18-alpine`).
- **Alternativas consideradas:** MongoDB (relações e agregações por dia ficam mais complicadas, sem ganho aqui); SQLite (simples, mas fraco para um servidor com múltiplos acessos e para o padrão de produção).
- **Consequências:** Integridade referencial e consultas de agregação (totais do dia) simples e rápidas.

### ADR-005: Drizzle ORM com migrações geradas pelo drizzle-kit
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** ORM em aberto; migrações versionadas obrigatórias; consultas parametrizadas (OWASP).
- **Decisão:** **Drizzle ORM** + **drizzle-kit** (migrações SQL versionadas em `apps/api/drizzle/`), driver `postgres` (postgres.js).
- **Alternativas consideradas:** Prisma (ótimo, mas gera cliente e tem camada extra no build/Docker); SQL puro com query builder (mais código repetitivo).
- **Consequências:** Tipos inferidos do esquema, SQL legível nas migrações, imagem Docker enxuta. Todas as consultas são parametrizadas por padrão.

### ADR-006: API REST com documentação OpenAPI
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Estilo de API em aberto; documentação da API exigida (14-convencoes).
- **Decisão:** **REST JSON** versionado em `/api/v1`, documentação OpenAPI gerada a partir dos schemas Zod e exposta em `/docs` (apenas em desenvolvimento; em produção, o arquivo `openapi.json` é gerado no build).
- **Alternativas consideradas:** GraphQL (complexidade desnecessária); tRPC (acopla app e API e não gera documentação pública padrão).
- **Consequências:** Contratos claros e testáveis; o app usa um cliente HTTP fino tipado com os schemas compartilhados.

### ADR-007: Autenticação: e-mail e senha + login social pelo Google
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22). Facebook fora desta versão (ADR-026).
- **Contexto:** 07-integracoes pede login social + e-mail e senha; a tela de login cita "google/facebook". Senhas com Argon2id ou bcrypt.
- **Decisão:**
  - E-mail e senha com **Argon2id**; senha mínima de 8 caracteres; verificação de e-mail e recuperação de senha por link (token de uso único, 30 min).
  - Sessão: **token de acesso JWT de 15 min** + **refresh token opaco rotativo** (30 dias, guardado com hash no banco, revogável). No app nativo, tokens no `expo-secure-store`; na web, refresh em cookie `HttpOnly; Secure; SameSite=Strict` (evita XSS roubar o token) e proteção CSRF pelo SameSite + checagem de origem.
  - Login social **Google** via OpenID Connect (validação do ID token no backend), isolado num adapter com versão falsa para dev/testes. Contas com o mesmo e-mail verificado são vinculadas.
  - **Facebook:** fora desta versão (ADR-026).
- **Alternativas consideradas:** Serviço pronto (Auth0, Clerk, Firebase Auth): pago acima de certos limites ou cria dependência externa; sessão só por cookie (não funciona bem no app nativo).
- **Consequências:** Requer credenciais OAuth do Google (gratuitas) do responsável para produção. Sem elas, o login Google fica marcado `[!]` e o resto segue.

### ADR-008: Controle de acesso por posse do recurso (perfil único)
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Perfil único: "tenho acesso total ao meu perfil". Controle de acesso em aberto.
- **Decisão:** Um único papel (`user`). Toda rota autenticada só lê e escreve registros do próprio usuário (`user_id` vindo do token, nunca do corpo da requisição). Catálogo oficial é somente leitura para todos; só pode ser alterado por migração/seed. Sem painel administrativo.
- **Alternativas consideradas:** RBAC com papéis admin/usuário (não há necessidade descrita).
- **Consequências:** Simples e seguro. Testes de integração provam que um usuário não acessa dados de outro (retorno 404, sem revelar existência).

### ADR-009: "Multi-tenant por empresa" interpretado como isolamento por usuário
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** **Contradição:** 07-integracoes marca "dados separados por empresa", mas o produto é pessoal ("usuário único", "eu uso um e-mail") e não há empresas em nenhuma funcionalidade.
- **Decisão:** O "inquilino" é o **usuário**. Todo dado pessoal tem `user_id` obrigatório e toda consulta filtra por ele (ADR-008), com testes de isolamento. Não existe entidade "empresa".
- **Alternativas consideradas:** Criar entidade empresa/organização (funcionalidade "a mais", fere o princípio 2).
- **Consequências:** Se no futuro houver academias/nutricionistas com vários clientes, entra uma tabela de organização sem reescrever o isolamento.

### ADR-010: Base oficial de alimentos: TACO 4ª edição (NEPA/UNICAMP)
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "Tudo tem que ser feito baseado em dados oficiais de alimentos". Categorias pedidas: frutas, tubérculos, carboidratos preparados, proteínas preparadas, ovos e leite.
- **Decisão:** Usar a **Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada (NEPA/UNICAMP, 2011)**, de uso livre com citação da fonte. Valores por 100 g: energia (kcal), proteína, lipídios, carboidratos e fibra. O seed inclui **somente** os itens das categorias pedidas, cada um com o código TACO de origem, e a fonte é citada na tela de detalhe do alimento. Os dados entram por migração de seed versionada, nunca digitados à mão a partir de memória.
- **Alternativas consideradas:** TBCA/USP (mais completa, porém termos de uso mais restritos para reprodução em massa); USDA FoodData Central (oficial, mas de alimentos americanos).
- **Consequências:** Preciso do arquivo da TACO (planilha pública do NEPA/UNICAMP). Baixar o arquivo exige sua autorização (tarefa marcada na Fase 3). A TACO não tem "grão de bico cozido" e alguns cortes preparados; nesses casos uso o item cru/preparado mais próximo disponível e deixo isso visível no nome.

### ADR-011: Cálculo de gasto energético, metas e macronutrientes
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Objetivos: controlar gasto energético, objetivo claro (perder, ganhar, manter, considerando ganho de massa) e "saber a quantidade básica de macronutrientes". Regras de negócio: "nada específico". "Dicas de treino/prato" estão fora de escopo.
- **Decisão:** Fórmulas de referência amplamente aceitas, com metas sempre **editáveis** pelo usuário:
  - **Taxa metabólica basal (TMB):** Mifflin-St Jeor (sexo, idade, peso, altura).
  - **Gasto diário (GET):** TMB × fator de atividade (sedentário 1,2; leve 1,375; moderado 1,55; intenso 1,725; muito intenso 1,9).
  - **Meta calórica por objetivo:** perder peso −20%; manter 0%; ganhar massa +10%; recomposição corporal (perder gordura mantendo/ganhando massa) −10%.
  - **Macros:** proteína 1,6 g/kg (manter), 2,0 g/kg (perder/recomposição), 1,8 g/kg (ganhar); gordura 25% das kcal; carboidratos = restante. Mínimos de segurança: meta nunca abaixo da TMB.
  - **Água:** 35 ml por kg de peso.
  - **Gasto do treino:** MET (Compendium of Physical Activities) × peso (kg) × duração (h); cada exercício tem um MET padrão editável.
  - O painel mostra o **saldo do dia**: meta + gasto em treinos − consumido.
- **Alternativas consideradas:** Harris-Benedict (menos precisa); exigir % de gordura para Katch-McArdle (dado que nem todos têm).
- **Consequências:** Valores são estimativas; o app exibe o aviso "estimativa, não substitui orientação profissional". Nenhuma dica de dieta ou treino é dada (fora de escopo).

### ADR-012: Check-in a cada 30 dias com lembrete dentro do app
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "A cada 30 dias, o usuário repassa as informações para acompanhar evolução ou declínio".
- **Decisão:** Um **check-in** registra peso e, opcionalmente, medidas corporais. Quando o último check-in tem 30 dias ou mais, o painel e o perfil mostram um aviso "Hora de atualizar suas medidas". Ao concluir, as metas são recalculadas (se o usuário não as fixou manualmente) e o histórico mostra a variação em relação ao check-in anterior e ao primeiro. Check-ins podem ser feitos a qualquer momento.
- **Alternativas consideradas:** Notificação push (exige serviço de push e configuração por loja; fica como ideia para depois); e-mail mensal (gera envio recorrente e incomoda).
- **Consequências:** Sem custo e sem infraestrutura extra.

### ADR-013: Offline parcial: leitura em cache + fila de registros do diário
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "Precisa funcionar offline? Sim, parcialmente".
- **Decisão:** Sem conexão, o app: (1) mostra os dados já carregados (catálogo de alimentos, meus alimentos, refeições padrão, exercícios, painel do dia e perfil), usando um cache persistido no aparelho (AsyncStorage) com a última resposta de cada leitura; (2) permite **registrar consumo de alimentos, água e treinos**, guardando numa fila local com ID gerado no app (UUID), enviada automaticamente ao reconectar (idempotente pelo ID). Cadastro, login, edição de perfil, check-in e exclusão de conta exigem conexão.
- **Alternativas consideradas:** Offline total com sincronização bidirecional e resolução de conflitos (complexo demais para 2 semanas); só leitura (não atende o uso principal, anotar na hora).
- **Consequências:** Na web, o cache fica no armazenamento do navegador e vale enquanto a aba/navegador mantiver os dados.
- **Revisão (2026-12-22, T045):** O app não usa TanStack Query: cada tela já carregava os dados pelo cliente da API. O cache e a fila ficam no próprio cliente (`src/lib/offline/`), o que dá o mesmo resultado sem trocar a forma de carregar de todas as telas nem incluir a dependência. A fila também aceita registrar uma refeição padrão, que no servidor reaproveita o PUT idempotente de cada item. Um registro recusado pelo servidor fica com o motivo e a pessoa escolhe descartar ou corrigir; corrigir abre a tela de registrar do mesmo tipo. Os totais do dia só incluem o registro depois do envio. Sair, excluir a conta ou a sessão expirar apaga o cache e a fila do aparelho.

### ADR-014: Design: navegação, ícones, componentes, fontes, gráficos e contraste
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Navegação, ícones, biblioteca de componentes e referências em aberto. Modelo "Acolhedor", WCAG 2.2 AA. Fonte "popping" para títulos.
- **Decisão:**
  - **Navegação:** barra de abas inferior com 4 itens: Início, Alimentos, Exercícios, Perfil. Na web larga (≥ 1024 px) a mesma navegação vira barra lateral. Ação rápida "+" no Início para registrar alimento, água ou treino.
  - **Ícones:** **Lucide** (`lucide-react-native`): traço arredondado, combina com o estilo acolhedor, gratuito (ISC).
  - **Componentes:** **componentes próprios** sobre os primitivos do React Native, com tokens centralizados em `apps/app/src/theme/`. Sem biblioteca de UI pronta.
  - **Fontes:** Inter (textos) e **Poppins** (títulos). Interpretei "popping" como Poppins. Carregadas via `@expo-google-fonts` e empacotadas no app (funciona offline).
  - **Gráficos:** desenhados com `react-native-svg` (anel de calorias, barras de macros, linha de evolução), sem biblioteca de gráficos pesada.
  - **Referências:** nenhuma externa; a referência é o próprio design system desta spec.
  - **Contraste:** o primário #e16614 tem 3,44:1 sobre branco e não atinge 4,5:1. Criei variações para texto e botões (ver tabela em 03-design.md): `color-primary-strong` #B8500C (5,01:1), `color-success` #15803D, `color-warning` #B45309, `color-info` #0369A1. As cores originais da marca ficam para elementos grandes, ícones e gráficos (onde 3:1 basta).
- **Alternativas consideradas:** Tamagui/gluestack (curva de aprendizado e configuração extra); React Native Paper (visual Material, distante do "acolhedor"); Ionicons (menos consistente em traço).
- **Consequências:** Mais componentes para escrever, mas controle total do visual e da acessibilidade. Catálogo em `/_design` (só em desenvolvimento).

### ADR-015: Logo: placeholder e o que evitar
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Logo ainda não existe; "o que evitar" em aberto.
- **Decisão:** Placeholder simples em `assets/brand/logo.svg` (círculo na cor primária com a inicial "O"). Evitar: **anéis olímpicos e louros/tochas** (marcas protegidas do COI); balança ou fita métrica (associação a cobrança com o corpo, contrária ao tom acolhedor); corpos estereotipados; vermelho como cor dominante (confunde com erro); gradientes complexos. *(Revisto em 2026-12-24: o responsável escolheu o vermelho-terroso #C93612 como cor principal, equilibrado pelo verde #06B885; ver ADR-036.)*
- **Alternativas consideradas:** Gerar um logo definitivo (fora do que foi pedido: o responsável vai gerar pelo prompt do kit).
- **Consequências:** O arquivo final só substitui o placeholder. Ver também o risco de marca do nome "Olympia" no resumo da Fase 1.

### ADR-016: Segurança: segredos, criptografia, minimização e normas
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Dados pessoais e de saúde; gestão de segredos e normas em aberto; rate limiting e análise de dependências pedidos.
- **Decisão:**
  - **Segredos:** `.env` local (fora do git) a partir de `.env.example`; em produção, arquivo `.env` no VPS com permissão 600, lido pelo docker compose. Nada de segredo em imagem Docker.
  - **Criptografia em repouso:** (1) volume do banco em disco criptografado no VPS (LUKS/disco criptografado do provedor); (2) **criptografia de campo AES-256-GCM** na aplicação para os dados de saúde mais sensíveis (data de nascimento, sexo, medidas corporais e peso dos check-ins), com chave em variável de ambiente. Em trânsito: HTTPS obrigatório (TLS no proxy).
  - **Minimização:** **não coletar localização** (nenhuma funcionalidade precisa) nem telefone. Dados coletados: nome, e-mail, data de nascimento, sexo, altura, peso, nível de atividade, objetivo e medidas opcionais.
  - **Rate limiting:** login, cadastro e recuperação de senha 5 tentativas/15 min por IP+e-mail; demais rotas 100 req/min por usuário.
  - **Dependências:** `npm audit --audit-level=high` dentro de `run test`.
  - **Normas:** LGPD e **OWASP ASVS nível 1** como lista de verificação.
  - **Logs:** nunca registram senha, tokens, e-mail completo ou dados de saúde (redação configurada no Pino).
- **Alternativas consideradas:** Gerenciador de segredos (Vault, AWS Secrets Manager): pago ou pesado para 1 VPS; criptografar o banco inteiro só no nível de aplicação (impede agregações).
- **Consequências:** Perder a chave de criptografia torna os campos ilegíveis: a chave precisa de backup seguro pelo responsável.

### ADR-017: LGPD: consentimento versionado e exclusão definitiva
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Consentimento e termos de uso; excluir/anonimizar dados do titular. Dados de saúde são dados sensíveis (LGPD art. 11).
- **Decisão:** No cadastro, aceite **explícito e separado** dos Termos de Uso e do tratamento de dados de saúde (caixa não marcada por padrão), guardando versão e data. Mudança de versão pede novo aceite. "Excluir minha conta" apaga **definitivamente** todos os dados pessoais (cascata no banco), após confirmação com senha ou novo login. Textos dos termos e da política: versão inicial escrita por mim, **marcada para revisão jurídica do responsável**.
- **Alternativas consideradas:** Anonimizar em vez de apagar (não há uso estatístico que justifique manter).
- **Consequências:** Dados apagados não voltam (somem também dos backups após o fim da rotação de 7 dias, ver ADR-023).

### ADR-018: E-mail via SMTP próprio com adapter; Mailpit no desenvolvimento
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "SMTP próprio"; integrações isoladas em adapter com versão falsa.
- **Decisão:** Interface `Mailer` com implementação SMTP (Nodemailer) e implementação em memória para testes. No docker compose de desenvolvimento, **Mailpit** (gratuito) captura os e-mails com interface web.
- **Alternativas consideradas:** Serviço de envio (SendGrid, Resend): pago acima de cotas.
- **Consequências:** Credenciais SMTP de produção ficam pendentes do responsável (`[!]` sem bloquear o desenvolvimento).

### ADR-019: Ferramentas de teste e qualidade
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Unitários + integração com banco real em contêiner; cobertura mínima 80%; linter, formatador, checagem de tipos.
- **Decisão:**
  - API e shared: **Vitest** + cobertura V8; integração com **Testcontainers** (PostgreSQL real) e `fastify.inject` para as rotas.
  - App: **Jest + jest-expo + React Native Testing Library** (padrão suportado pelo Expo).
  - **ESLint** (flat config, typescript-eslint) + **Prettier** + `tsc --noEmit` em todos os pacotes.
  - Cobertura mínima de **80% por pacote** (linhas, funções, ramos, instruções); `run test` falha abaixo disso.
- **Alternativas consideradas:** Jest em tudo (mais lento em TS no backend); Biome no lugar de ESLint+Prettier (ainda com menos regras para React Native).
- **Consequências:** Os testes de integração exigem Docker em execução.

### ADR-020: CLI `run` em Node.js sem dependências, com atalhos para Windows e Linux
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Formato da CLI em aberto; desenvolvedores em Windows (PowerShell) e Linux.
- **Decisão:** Lógica em `scripts/run.mjs` (Node puro, sem dependências) com dois atalhos: `run` (shell POSIX, Linux/macOS: `./run <comando>`) e `run.cmd` (Windows: `.\run <comando>` no PowerShell, sem esbarrar na política de execução de `.ps1`). Comandos extras:
  - `stop`: derruba os contêineres locais.
  - `logs`: mostra os logs dos contêineres.
  - `format`: aplica o formatador.
  - `db:migrate`: aplica as migrações.
  - `db:seed`: carrega os dados de exemplo (o catálogo TACO entra por migração, ADR-033).
  - `db:reset`: recria o banco local do zero (só em desenvolvimento, pede confirmação).
- **Alternativas consideradas:** Makefile (ruim no Windows); scripts PowerShell + Bash duplicados (duas implementações divergindo).
- **Consequências:** Exige apenas Node 26 e Docker como pré-requisitos.

### ADR-021: Docker e ambientes
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Docker em desenvolvimento e produção; ambientes local e produção; rede sem particularidades informadas.
- **Decisão:**
  - `compose.yaml` (dev): `db` (PostgreSQL 18), `mailpit`, `api` (com recarga automática). O app Expo roda fora do contêiner no `run dev` (o Metro e o Expo Go precisam de acesso direto à rede local e do QR code).
  - `compose.prod.yaml`: `db`, `api` (imagem multi-stage, não-root, healthcheck) e `web` (**Caddy** servindo o build web estático e fazendo proxy de `/api` com HTTPS automático via Let's Encrypt, gratuito).
  - **Rede:** sem proxy corporativo, registry interno ou certificados próprios (nada informado); se surgir, entra via variáveis de ambiente padrão (`HTTP_PROXY`, `NODE_EXTRA_CA_CERTS`).
  - `.gitattributes` força LF em scripts e arquivos de código (CRLF só em `.cmd`).
- **Alternativas consideradas:** Nginx + certbot (mais configuração manual que o Caddy); Expo dentro do Docker (QR code e recarga instáveis, especialmente no Windows).
- **Consequências:** Docker precisa estar instalado na máquina de desenvolvimento (hoje **não está**, ver pergunta 5).

### ADR-022: Git, versionamento e organização do código
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Remoto no GitHub (URL informada); organização interna e regras extras em aberto.
- **Decisão:**
  - Remoto `origin` = `https://github.com/thiagobrsouza/olympia.git`; commits direto na `main`; **push só com autorização**.
  - Commits em português no padrão Conventional Commits; SemVer + `CHANGELOG.md` (formato Keep a Changelog).
  - **Organização por funcionalidade** (feature modules). Na API: `src/modules/<funcionalidade>/` com `routes.ts`, `service.ts`, `repository.ts`, `schemas.ts` e testes ao lado. No app: rotas em `app/` (Expo Router) e código em `src/features/<funcionalidade>/`.
  - Regras extras: nada de `any` sem justificativa em comentário; funções puras para cálculos (em `packages/shared`); textos da interface centralizados em `apps/app/src/i18n/pt-BR.ts`.
- **Alternativas consideradas:** Organização por camada (controllers/, services/...): espalha uma funcionalidade por várias pastas.
- **Consequências:** Cada funcionalidade é fácil de achar, testar e remover.

### ADR-023: Backup diário com rotação de 7 dias
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** "Sem retenção de dados", mas disponibilidade de 99,5% e qualidade de produção. Sem backup, uma falha de disco apaga todo o histórico do usuário.
- **Decisão:** Interpretei "sem retenção" como "sem obrigação de guardar dados por prazo legal". Adoto `pg_dump` diário no próprio VPS (contêiner agendado), guardando os **últimos 7 dias**; dados excluídos pelo titular desaparecem dos backups em até 7 dias.
- **Alternativas consideradas:** Nenhum backup (risco alto de perda total); backup externo em nuvem (custo).
- **Consequências:** Custo zero; backup fica no mesmo servidor (protege contra erro humano/corrupção, não contra perda do VPS). Copiar para outro lugar fica como ideia para depois.
- **Implementação (T049):** contêiner `backup` no `compose.prod.yaml` (mesma imagem do PostgreSQL) com `deploy/backup.sh`: `pg_dump --format=custom` ao subir e todo dia às 3h de São Paulo, na pasta `./backups` do servidor, guardando os 7 mais recentes. `sh /backup.sh once` faz um backup na hora. Restauração com `pg_restore --clean` (README).

### ADR-024: Ideias para depois (não implementar agora)
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** Seção "Ideias para depois" em aberto; serve só para não fechar portas na arquitetura.
- **Decisão:** Registrar como ideias: notificações push do check-in; leitura de código de barras; integração com Google Health Connect / Apple Saúde; exportação dos dados (CSV/JSON); tema escuro; outros idiomas; cópia do backup para fora do VPS; compartilhamento com nutricionista/personal (seria o "multi-tenant" real).
- **Alternativas consideradas:** Deixar vazio.
- **Consequências:** Arquitetura mantém textos centralizados (idiomas), tokens de cor (tema escuro) e `user_id` em todos os dados (compartilhamento futuro).

### ADR-025: Idade mínima de 18 anos
- **Data:** 2026-12-22
- **Status:** Aceita (responsável aprovou a recomendação)
- **Contexto:** 09-seguranca marcava "dados de menores de idade". Metas de restrição calórica para menores são risco de saúde e a LGPD (art. 14) exige consentimento específico dos responsáveis legais.
- **Decisão:** Uso permitido só para **maiores de 18 anos**. O cadastro pede confirmação de idade e o onboarding valida a data de nascimento (menor de 18 não conclui e a conta é excluída, com mensagem explicando).
- **Alternativas consideradas:** Permitir 13+ com consentimento dos pais (fluxo de verificação de responsável, fora do prazo e do escopo).
- **Consequências:** O sistema não trata dados de menores.

### ADR-026: Login social só com Google nesta versão
- **Data:** 2026-12-22
- **Status:** Aceita (responsável aprovou a recomendação)
- **Contexto:** A tela de login citava "google/facebook". O Facebook exige app na Meta e revisão para produção.
- **Decisão:** Somente **Google** nesta versão. O adapter de login social fica preparado para outros provedores.
- **Alternativas consideradas:** Google + Facebook agora (trâmite externo arriscado para o prazo).
- **Consequências:** Facebook entra em "ideias para depois".

### ADR-027: Foto da tabela nutricional como desejável, com leitura no aparelho
- **Data:** 2026-12-22
- **Status:** Aceita (responsável aprovou a recomendação)
- **Contexto:** Objetivo "tirar foto de uma tabela nutricional" conflitava com "não há uploads" e não estava nas essenciais.
- **Decisão:** Desejável (H21). Reconhecimento de texto **no próprio aparelho** (ML Kit, gratuito, exige build de desenvolvimento do Expo, não funciona no Expo Go), preenchendo o formulário de alimento próprio. A foto não é enviada nem guardada. Na web, preenchimento manual.
- **Alternativas consideradas:** OCR no servidor (upload de imagem, contraria a spec); serviço de OCR em nuvem (custo).
- **Consequências:** Só depois de todas as essenciais.
- **Revisão (2026-12-23, T053):** O responsável pediu a funcionalidade e disse que na web ela não faz sentido: o botão "Ler tabela nutricional" só aparece no app, ao cadastrar um alimento. Biblioteca: **`expo-text-extractor`** (MIT, gratuita) no lugar de `@react-native-ml-kit/text-recognition`: usa o mesmo ML Kit no Android (e o Vision da Apple no iOS), mas é um módulo Expo, feito para a nova arquitetura do React Native exigida pelo SDK 58; a outra não tinha atualização desde 2025-09. Foto com `expo-image-picker` (só câmera; sem galeria nem microfone) e apagada com `expo-file-system` logo depois da leitura. O módulo nativo é carregado com `requireOptionalNativeModule`: no Expo Go ele não existe e a tela mostra "Não consegui ler a tabela, preenche à mão?". Para testar de verdade é preciso o APK (`run build:android`). A leitura entende o modelo atual de tabela (RDC 429/2020, coluna de 100 g) e o antigo (só porção, convertido para 100).
- **Revisão (2026-12-24):** No primeiro teste com o APK num celular, a foto foi tirada mas a leitura falhou. O responsável pediu para deixar como funcionalidade em desenvolvimento: o botão continua no cadastro (só no app), **desativado**, com o aviso "Beta: a leitura da tabela pela foto ainda está em desenvolvimento." (`SCAN_READY = false` em `scanLabel.ts`). O código e os testes da leitura ficam, para retomar depois.

### ADR-028: Distribuição: web no VPS + APK Android
- **Data:** 2026-12-22
- **Status:** Aceita (responsável aprovou a recomendação)
- **Contexto:** Publicar nas lojas tem custo (Apple US$ 99/ano; Google Play US$ 25 uma vez) e a regra é nunca gerar custo sem aviso.
- **Decisão:** Nesta versão: **web** servida pelo VPS e **APK Android** gerado localmente (`expo prebuild` + Gradle, gratuito) para instalação manual. iOS só em desenvolvimento (Expo Go). Lojas quando o responsável autorizar o custo.
- **Alternativas consideradas:** EAS Build na nuvem (cota gratuita limitada, conta externa); publicar nas lojas já (custo).
- **Consequências:** Gerar o APK exige Android SDK/JDK na máquina de build (gratuitos); vira comando `run build:android`.
- **Complemento (2026-12-23):** O endereço da API do APK é o primeiro entre `PUBLIC_URL` e `EXPO_PUBLIC_API_URL` que não seja localhost. Quando é `http://` (teste com a API do computador na rede), o plugin `apps/app/plugins/with-test-cleartext.js` libera tráfego sem criptografia só nesse APK (o Android bloqueia em release); com `https://` (produção) o manifesto não muda.
- **Complemento (2026-12-23, Windows):** o primeiro build falhou após 38 min com "Filename longer than 260 characters" (ninja 1.10 do CMake 3.22 padrão). O `run build:android` passa a exigir, no Windows, um CMake do SDK com ninja 1.12+ (aponta `cmake.dir` em `local.properties`) e `LongPathsEnabled=1`, conferidos antes de compilar. O APK sai só para `arm64-v8a` por padrão (`OLYMPIA_ANDROID_ARCHS` muda).

### ADR-029: Docker via WSL, banco de teste no compose e API no host durante o desenvolvimento
- **Data:** 2026-12-22
- **Status:** Aceita (ajuste técnico durante a Fase 3; substitui partes do ADR-019 e do ADR-021)
- **Contexto:** A máquina de desenvolvimento usa Docker Engine dentro do WSL2 (Ubuntu), sem Docker Desktop. O Node roda no Windows. O Testcontainers não alcança o socket do Docker do WSL sem expor o daemon por TCP (exige sudo e enfraquece a segurança). Além disso, arquivos do Windows montados no contêiner (`/mnt/c`) não disparam eventos de alteração, então a recarga automática da API dentro do Docker não funciona de forma confiável. Já existem contêineres de outro projeto usando 5432, 1025 e 8025.
- **Decisão:**
  - A CLI detecta o Docker: usa `docker` se estiver no PATH; senão, `wsl docker` (Windows). Mensagem clara se nenhum existir.
  - **Testes de integração** usam o PostgreSQL 18 do `compose.yaml` (contêiner real), criando um **banco de teste isolado por worker** do Vitest (`olympia_test_<n>`), recriado e migrado a cada execução. O Testcontainers não é usado.
  - **`run dev`**: sobe `db` e `mailpit` no Docker e roda a API (`tsx watch`) e o Expo direto no host, com recarga automática. **`run start`** sobe tudo no Docker, como em produção.
  - Portas configuráveis no `.env`, com padrão que não conflita: banco **5442**, Mailpit **1026/8026**, API **3000**, produção local **8080**.
- **Alternativas consideradas:** Testcontainers com `DOCKER_HOST=tcp://localhost:2375` (daemon exposto sem TLS); Node dentro do WSL (dois `node_modules` com binários nativos diferentes na mesma pasta); API em contêiner com polling de arquivos (lento e instável).
- **Consequências:** Funciona igual no Windows (com WSL) e no Linux. Os testes de integração exigem o contêiner `db` no ar, e `run test` o sobe automaticamente.

### ADR-030: TypeScript executado nativamente pelo Node 26 (sem etapa de build na API e no shared)
- **Data:** 2026-12-22
- **Status:** Aceita (ajuste técnico na Fundação)
- **Contexto:** O plano previa `tsx` no desenvolvimento e compilação da API. O Node 26 remove tipos de arquivos `.ts` nativamente, inclusive de pacotes do workspace (o caminho real fica fora de `node_modules`).
- **Decisão:** API e `packages/shared` rodam direto do `.ts` com `node` (`node --watch` no desenvolvimento). Imports usam a extensão `.ts`; `tsconfig` com `allowImportingTsExtensions` e `erasableSyntaxOnly` (sem `enum`, `namespace` ou parameter properties). `tsc --noEmit` só checa os tipos. O `tsx` sai das dependências.
- **Alternativas consideradas:** `tsx` + `tsc` para gerar `dist` (mais uma ferramenta e uma etapa de build); bundler (tsup/esbuild) (dependência extra).
- **Consequências:** Menos dependências e imagem Docker mais simples. Sintaxe TypeScript que gera código (como `enum`) é proibida; o `tsc` acusa se aparecer.

### ADR-031: Auditoria de dependências com exceções registradas e com prazo
- **Data:** 2026-12-22
- **Status:** Aceita
- **Contexto:** O `npm audit --audit-level=high` acusou 16 pacotes altos, todos vindos de **dois** alertas em ferramentas do Expo: `plist` < 5.0.1 (GHSA-rwwr-mcmf-whxp, via `@expo/config-plugins > xcode`, só no build iOS) e `parse5` < 8.1.1 (GHSA-wp8c-jm64-5g84, via `jest-expo > jsdom`, só nos testes). A "correção" do npm seria rebaixar o Expo para o SDK 52. Forçar versões novas quebra dependências (plist 5+ é só ESM; jsdom 26 exige parse5 7). Nenhum dos dois vai para as imagens de produção.
- **Decisão:** O `run test` lê o `npm audit --json` e **falha em qualquer alerta alto ou crítico** que não esteja em `audit-exceptions.json`. Cada exceção tem ID do alerta, caminho, motivo e data de revisão (`reviewBy`, hoje +90 dias). Exceção vencida volta a falhar. Só se aceitam exceções de ferramentas de build/teste, nunca de código de produção.
- **Alternativas consideradas:** `--audit-level=critical` (esconderia alertas novos e reais); `overrides` forçados (quebram o build iOS e os testes web); rebaixar o Expo (contraria a constituição e a stack).
- **Consequências:** A verificação continua ativa e visível; as exceções aparecem como aviso a cada `run test`. Revisar a cada atualização do SDK do Expo.
- **Revisão (2026-12-23, aprovada pelo responsável):** Dois alertas altos do `domutils` (GHSA-42h4-gpjh-8xhf e GHSA-67qx-9g9r-35qr) chegam por `react-native-svg > css-select@5`, uma dependência do app, não uma ferramenta. Não há correção aplicável: `domutils` 4.1 é só ESM e o `css-select` 5, exigido até pelo `react-native-svg` mais novo, usa `require`. A regra passa a aceitar também **dependência do app cujo código vulnerável comprovadamente não entra nos artefatos de produção**, com a prova registrada: os bundles web e Android têm 0 módulos de `css-select`, `domutils` e `css-tree` (o `react-native-svg` só os carrega pelo `SvgCss`, que o app não usa), e o app não processa SVG nem HTML de terceiros. Se o app passar a usar `SvgCss`/`SvgXml` com CSS, a exceção perde a base e deve sair. Prazo: 2027-03-23.

### ADR-032: Rotas do Expo Router sem tipagem gerada
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** A opção experimental `typedRoutes` gera `.expo/types/router.d.ts` só quando o servidor de desenvolvimento roda. O arquivo fica fora do git, desatualiza quando rotas mudam e faz o `run test` dar resultados diferentes em cada máquina. No SDK 58 ele também nomeia o Início como `/index` em vez de `/`.
- **Decisão:** Desligar `typedRoutes`. As rotas são garantidas pelos testes de navegação (`apps/app/test/routes/`), que abrem cada caminho de verdade.
- **Alternativas consideradas:** Gerar os tipos antes do `typecheck` (exige subir o Metro na CLI, lento e frágil); manter e versionar o arquivo gerado (desatualiza fácil).
- **Consequências:** Um caminho digitado errado só é pego pelos testes, não pelo compilador.

### ADR-033: Catálogo TACO entra por migração de dados
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** O ADR-020 dizia que `db:seed` carrega o catálogo TACO, mas `db:seed` só roda em desenvolvimento, e o catálogo oficial precisa existir também em produção. O ADR-010 já previa "migração de seed versionada". A planilha da TACO marca alguns itens com "\*" (análises em reavaliação), sem valores publicados, entre eles os leites de vaca líquidos (integral e desnatado UHT).
- **Decisão:** O catálogo entra pela migração `0004_taco_foods.sql`, gerada por `npm run taco:generate -w @olympia/api` a partir da planilha versionada em `apps/api/data/taco/`. Um teste falha se a migração não bater com o que o script gera. As categorias são escolhidas por regras objetivas (grupo da TACO + palavras do nome), escritas em `src/db/taco/convert.ts`. Itens sem energia ou macros publicados ficam de fora: nenhum valor é inventado. O projeto lê o `.xlsx` com um leitor mínimo próprio (`node:zlib`), sem dependência nova. `db:seed` fica só com os dados de exemplo.
- **Alternativas consideradas:** Rodar o seed também em produção (mistura dados de exemplo com dados reais); biblioteca de planilhas (dependência para uma leitura única); completar os leites com valores de outra tabela (fere o ADR-010).
- **Consequências:** A categoria Leite tem leite de cabra e leites em pó; quem toma leite de vaca líquido cadastra o seu como "alimento meu" (H08). Trocar de versão da TACO = baixar a planilha, rodar o script e criar uma nova migração.

### ADR-034: MET padrão e sugestões de exercícios
- **Data:** 2026-12-22
- **Status:** Aceita (2026-12-22)
- **Contexto:** A H13 pede um MET padrão por tipo e uma lista fixa de sugestões "com nome e MET do Compendium", mas os valores não estavam definidos.
- **Decisão:** Usar o **Compendium of Physical Activities, edição 2024 para adultos** (pacompendium.com, consultado em 22/12/2026), guardando o código de cada atividade em `packages/shared/src/training.ts`. Padrão por tipo: musculação 3,5 (02054, "multiple exercises, 8-15 reps"), cardio 7,3 (02000, "Aerobic, general"), outro 3,8 (02064, "Home exercise, general"). Sugestões: 15 atividades comuns (musculação, agachamento/terra, calistenia, caminhada 5 km/h, corrida 8 e 10 km/h, bicicleta ergométrica, elíptico, remo ergômetro, pular corda, natação leve, HIIT moderado, ioga, pilates, alongamento), só nome, tipo e MET.
- **Gasto do treino:** como no plano, `peso do último check-in × horas × média dos MET dos exercícios do treino`, calculado ao salvar e guardado no treino (editar um exercício depois não muda treinos passados; editar o treino recalcula). Sem peso registrado, a API recusa com 409 `weight_required` (o onboarding sempre registra o peso).
- **Alternativas consideradas:** Compendium 2011 (desatualizado); MET por série ou por exercício ponderado pelo tempo (detalhe não pedido, ADR-011).
- **Consequências:** Os valores são estimativas populacionais; o app mostra o gasto como "estimado".

### ADR-035: Produção na VPS no padrão `/srv` do responsável, atrás do cloudflared
- **Data:** 2026-12-24
- **Status:** Aceita (pedido do responsável)
- **Contexto:** A VPS já tem Docker e `cloudflared` e segue um padrão para todas as aplicações: `/srv/apps/<app>` (compose e `backup.sh`), `/srv/data/<app>`, `/srv/secrets/<app>`, `/srv/backups`; o túnel chega nos contêineres pela rede Docker `proxy`. O `compose.prod.yaml` (Caddy com Let's Encrypt, portas 80/443, segredos no `.env`, contêiner de backup) não segue esse padrão.
- **Decisão:** Arquivos próprios em `deploy/vps/`, no mesmo modelo do projeto Osiris do responsável: `instalar.sh` (pastas, rede `proxy`, senhas geradas com `openssl` em `/srv/secrets/olympia/api.env` e `db_password`), `atualizar.sh` (monta as imagens no servidor, copia o banco antes, volta à versão anterior se a nova não ficar saudável), `compose.yaml` (serviços `olympia`, `olympia-api`, `olympia-db`; sem portas; rede `interna` sem internet e `saida` só para a API), `compose.porta.yaml` (opção `--porta`) e `backup.sh <destino>`, chamado pela rotina de backup do servidor. O Caddy passa a confiar no `X-Forwarded-For` de redes privadas (o túnel), para o limite de tentativas ver o IP real. O `compose.prod.yaml` continua para o `run start` e para servidores sem túnel.
- **Alternativas consideradas:** adaptar o `compose.prod.yaml` com variáveis (misturaria dois modelos de segredo e backup); registro de imagens com CI (fora do escopo: sem CI/CD).
- **Consequências:** Na VPS, o backup diário (ADR-023) é feito pela rotina do servidor via `backup.sh`, não pelo contêiner `backup`; rotação e cópia para fora são do servidor. Testado localmente com o compose isolado (contêineres saudáveis, TACO carregada, acesso pela rede `proxy`, dump gerado).

### ADR-036: Nova paleta: fundo #FAF6F5, principal #C93612 e verde #06B885
- **Data:** 2026-12-24
- **Status:** Aceita (pedido do responsável, com as recomendações aprovadas)
- **Contexto:** Depois de testar o app, o responsável achou as cores simples demais e pediu 4 cores: fundo #FAF6F5, botões principais #C93612, botões secundários #06B885, painel alternando as duas, com uma mescla entre elas.
- **Decisão:** Fundo #FAF6F5; botão primário #C93612 com texto branco (5,22:1); botão secundário **preenchido** em verde, no tom **#04815D** (o #06B885 com texto branco dá 2,56:1, abaixo do mínimo de 4,5:1 da WCAG AA), e o #06B885 fica para superfícies, faixas e decoração. Gráficos: vermelho #C93612, verde #06A97A (um tom abaixo do #06B885 para 3:1) e a mescla âmbar #C38913 (proteína, carboidrato e gordura). Os cartões do Início têm uma faixa de 4 px no topo, alternando vermelho e verde. Logo provisório na cor nova. Substitui o laranja #e16614 e o #e48807.
- **Alternativas consideradas:** botão verde #06B885 com texto escuro (5,80:1; fica diferente do primário); mescla pela média das duas cores (#68775B, um verde-oliva apagado).
- **Consequências:** O ADR-015 evitava vermelho dominante (confusão com erro); o vermelho de erro (#DC2626) continua mais vivo que o da marca e as mensagens de erro têm ícone e texto. Contraste coberto por teste automático.

### ADR-037: Alterar dados de acesso (nome, e-mail e senha)
- **Data:** 2026-12-24
- **Status:** Aceita (responsável aprovou a recomendação)
- **Contexto:** Não havia como alterar nome, e-mail ou senha estando logado.
- **Decisão:** Tela "Dados de acesso" no Perfil (H22). Nome: muda direto. Senha: exige a senha atual, encerra as outras sessões e avisa por e-mail. E-mail: exige a senha atual e só muda depois de confirmar o link enviado ao e-mail novo (token de uso único, 30 min, guardado só como hash, como os demais links); o antigo recebe aviso; resposta igual se o e-mail já tiver conta. Conta só com Google: não troca o e-mail; pode criar uma senha (sem pedir a atual).
- **Alternativas consideradas:** trocar o e-mail na hora (permite sequestro de conta com a sessão aberta e erro de digitação); trocar o e-mail confirmando pelo antigo (quem perdeu o e-mail antigo ficaria preso).
- **Consequências:** Novos e-mails transacionais (confirmar e-mail novo, aviso de troca de e-mail e de senha).

