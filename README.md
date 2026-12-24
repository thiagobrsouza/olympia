# Olympia

Sistema web e mobile para controle de gasto calórico, alimentação e treino: anote o que comeu, a água que bebeu e o treino que fez, e acompanhe suas metas e sua evolução. Os alimentos vêm da base oficial TACO (NEPA/UNICAMP).

> **Estado atual:** versão 0.1.0 com todas as funcionalidades essenciais (H01 a H19): conta com e-mail ou Google, metas, alimentos TACO e próprios, refeições, água, treino, check-in de 30 dias com evolução, exclusão de conta (LGPD) e uso parcial sem internet. Andamento em [`.ohana/tarefas.md`](.ohana/tarefas.md).

**Para ver rápido:** `run setup`, `run dev`, abra http://localhost:8081 e entre com a conta de demonstração `demo@olympia.local` / `demo-olympia-2026` (35 dias de dados).

## Pré-requisitos

| Ferramenta | Versão | Observação |
|---|---|---|
| [Node.js](https://nodejs.org) | 26 LTS | Fixado em `.nvmrc` |
| Docker + Docker Compose | Engine 29+ / Compose v2+ | No Windows: Docker Engine no **WSL2** (detectado automaticamente) ou Docker Desktop |
| Git | qualquer recente | |
| Android Studio (JDK 17+ e Android SDK) | opcional | Só para gerar o APK (`run build:android`) |

### Windows com Docker no WSL

A CLI usa `wsl -e docker` quando o `docker` não está no PATH do Windows. O WSL desliga a distribuição quando fica ocioso, e o Docker cai junto. O `run dev` e o `run test` mantêm o WSL ativo enquanto rodam. Para o `run start` (que sobe e devolve o terminal) continuar no ar, desligue o desligamento por ociosidade em `%UserProfile%\.wslconfig`:

```ini
[wsl2]
vmIdleTimeout=-1

[general]
instanceIdleTimeout=-1
```

Depois rode `wsl --shutdown` uma vez para aplicar.

## Começando

Windows (PowerShell):

```powershell
.\run setup
.\run dev
```

Linux/macOS:

```sh
./run setup
./run dev
```

- O `setup` confere os pré-requisitos, instala as dependências, cria o `.env` (com segredos locais aleatórios), sobe o banco, aplica as migrações e carrega os dados iniciais.
- O `dev` sobe o banco e o Mailpit no Docker e roda a API (http://localhost:3000) e o Expo com recarga automática. No terminal do Expo, tecle **w** para abrir a web (http://localhost:8081) ou leia o QR code com o **Expo Go** no celular.

> No celular, troque `EXPO_PUBLIC_API_URL` no `.env` pelo IP da sua máquina na rede local (ex.: `http://192.168.0.17:3000`). Com isso, abra a web também pelo IP (`http://192.168.0.17:8081`, não `localhost`): com endereços diferentes, o navegador não manda o cookie da sessão e cada recarga pede login de novo.

## Comandos (`run`)

| Comando | O que faz |
|---|---|
| `help` | Lista os comandos (padrão sem argumentos). |
| `setup` | Prepara tudo do zero: pré-requisitos, dependências, `.env`, banco e dados iniciais. |
| `dev` | Desenvolvimento: banco e Mailpit no Docker; API e app com recarga automática. |
| `start` | Sobe a aplicação completa no Docker, como em produção (http://localhost:8080). |
| `stop` | Derruba os contêineres locais (desenvolvimento e produção local). Os dados ficam nos volumes. |
| `logs` | Mostra os logs dos contêineres (`--prod` para os de produção). |
| `test` | Roda **todas** as verificações: formatação, lint, tipos, testes com cobertura mínima de 80% e auditoria de dependências. Sai com erro se algo falhar. |
| `lint` | Linter (ESLint) e checagem de tipos (TypeScript). |
| `format` | Formata o código com o Prettier. |
| `build` | Gera a web estática e as imagens Docker de produção. |
| `build:android` | Gera o APK Android em `dist/` (precisa de JDK 17+ e Android SDK; veja abaixo). |
| `db:migrate` | Aplica as migrações do banco. |
| `db:seed` | Carrega o catálogo oficial (TACO) e os dados de exemplo (só em desenvolvimento). |
| `db:reset` | Apaga e recria o banco **local** do zero (pede confirmação; `--yes` para pular). |

Todo comando sai com código diferente de zero quando algo falha.

### APK Android

A foto da tabela nutricional (cadastro de alimento) só funciona no APK: o Expo Go não tem o leitor de texto do aparelho e mostra "Não consegui ler a tabela, preenche à mão?".

`run build:android` gera `dist/olympia-<versão>.apk` com `expo prebuild` e Gradle, na sua máquina e de graça (ADR-028). Antes, ele confere o JDK (17 ou mais novo, pelo `JAVA_HOME` ou pelo `PATH`) e o Android SDK (`ANDROID_HOME` ou a pasta padrão do Android Studio) e, se faltar algo, diz o que instalar.

- O APK leva embutido o endereço da API: o primeiro entre `PUBLIC_URL` e `EXPO_PUBLIC_API_URL` que não seja `localhost`. Para testar com a API do computador, deixe `EXPO_PUBLIC_API_URL` com o IP da rede (ex.: `http://192.168.0.10:3000`) e mantenha o `run dev` rodando.
- No Windows, o C++ do React Native gera caminhos com mais de 260 caracteres. É preciso (1) instalar o CMake 3.31+ pelo SDK Manager do Android Studio (SDK Tools > CMake, com "Show Package Details") e (2) ligar os caminhos longos do Windows uma vez, num PowerShell como administrador: `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`. O comando confere os dois antes de compilar.
- O APK sai só para `arm64-v8a` (quase todo celular atual), o que corta bastante o tempo. Para emulador: `OLYMPIA_ANDROID_ARCHS=x86_64`.
- Com endereço `http://` (teste na rede), só esse APK libera tráfego sem criptografia, que o Android bloqueia por padrão. Para distribuir, use `PUBLIC_URL` com `https://`.
- Para entrar com Google no APK, defina também `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`.
- O APK sai assinado com a chave de depuração do Android: serve para instalar manualmente. Publicar na Play Store exige uma chave própria e a conta de desenvolvedor (custo, ADR-028).
- Para instalar: copie o arquivo para o celular e abra (permita "instalar apps desconhecidos").

## Endereços em desenvolvimento

| Serviço | Endereço |
|---|---|
| App web (Expo) | http://localhost:8081 |
| API | http://localhost:3000 (`/health`, `/api/v1/...`) |
| Documentação da API (OpenAPI) | http://localhost:3000/docs |
| Mailpit (e-mails enviados) | http://localhost:8026 |
| PostgreSQL | `localhost:5442` (credenciais no `.env`) |
| Produção local (`run start`) | http://localhost:8080 |

**Conta de demonstração** (só em desenvolvimento; criada por `run setup` e `run db:seed`): e-mail `demo@olympia.local`, senha `demo-olympia-2026` (mudam com `DEMO_EMAIL` e `DEMO_PASSWORD` no `.env`). Tem 35 dias de diário, água e treinos, 2 check-ins, alimentos próprios e uma refeição padrão. Cada `run db:seed` recria a conta com as datas de hoje.

## Testes e qualidade

`run test` executa, em ordem, e para no primeiro erro:

1. **Prettier** (checagem de formatação);
2. **ESLint**;
3. **TypeScript** (`tsc --noEmit` em todos os pacotes);
4. **Testes com cobertura** (mínimo de 80% por pacote):
   - `packages/shared`: Vitest;
   - `apps/api`: Vitest com **PostgreSQL real**, um banco isolado por worker no contêiner do `compose.yaml`;
   - `apps/app`: Jest + jest-expo + React Native Testing Library;
5. **Auditoria de dependências**: falha em vulnerabilidade alta ou crítica, exceto as registradas com justificativa e prazo em [`audit-exceptions.json`](audit-exceptions.json) (ADR-031).

## Estrutura

```text
run, run.cmd          atalhos da CLI (Linux/macOS e Windows)
scripts/run.mjs       implementação da CLI (Node puro)
apps/api/             API Fastify (TypeScript nativo no Node 26)
  src/modules/        uma pasta por funcionalidade (rotas, serviço, repositório, schemas, testes)
  drizzle/            migrações SQL versionadas
  test/               bancos de teste e utilitários
apps/app/             app Expo (Android, iOS e web)
  app/                telas (Expo Router)
  src/theme/          tokens do design system
  src/i18n/pt-BR.ts   todos os textos da interface
  assets/brand/       logo (placeholder: substitua logo.svg mantendo o nome)
packages/shared/      cálculos e validações compartilhados entre API e app
deploy/Caddyfile      servidor web de produção (HTTPS automático)
deploy/vps/           produção na VPS no padrão /srv com cloudflared (ADR-035)
deploy/backup.sh      backup diário do banco com rotação de 7 dias
compose.yaml          desenvolvimento (banco + Mailpit)
compose.prod.yaml     produção (banco + API + web + backup)
.ohana/               especificação, decisões (ADR), plano e tarefas
```

## Variáveis de ambiente

Todas estão em [`.env.example`](.env.example), com comentários. O `run setup` cria o `.env` e gera `JWT_SECRET`, `ENCRYPTION_KEY` e `POSTGRES_PASSWORD` aleatórios. **Nunca versione o `.env`.**

| Variável | Uso |
|---|---|
| `NODE_ENV`, `LOG_LEVEL` | Ambiente e nível dos logs (JSON) |
| `HOST`, `PORT` | Endereço da API |
| `CORS_ORIGINS` | Origens do app autorizadas (separadas por vírgula) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DB_HOST`, `DB_PORT` | Banco (ou `DATABASE_URL`) |
| `JWT_SECRET` | Assinatura dos tokens de acesso |
| `ENCRYPTION_KEY` | Chave AES-256 dos dados de saúde. **Guarde uma cópia segura**: sem ela, esses dados ficam ilegíveis |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `MAILPIT_*` | E-mail (Mailpit em desenvolvimento) |
| `APP_URL` | Endereço do app usado nos links dos e-mails (em produção vem do `PUBLIC_URL`) |
| `EXPO_PUBLIC_API_URL` | Endereço da API visto pelo app (vai para o build; nunca coloque segredos em `EXPO_PUBLIC_*`) |
| `PUBLIC_URL`, `SITE_ADDRESS`, `WEB_BIND`, `WEB_PORT`, `WEB_HTTPS_PORT` | Produção (`run start` / VPS) |
| `GOOGLE_CLIENT_IDS`, `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` | Entrar com Google (opcional; veja abaixo) |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | Conta de demonstração do `run db:seed` (só desenvolvimento) |

### Entrar com Google (opcional)

Sem Client ID, o botão "Entrar com Google" avisa que não está disponível e o resto funciona normalmente. Para ligar (gratuito):

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials), crie um projeto e configure a tela de consentimento OAuth (tipo "Externo", escopos `openid`, `email` e `profile`).
2. Crie um **ID do cliente OAuth** do tipo **Aplicativo da Web**. Em "Origens JavaScript autorizadas" e "URIs de redirecionamento autorizados", coloque o endereço do app (dev: `http://localhost:8081`; produção: o `PUBLIC_URL`).
3. Para o APK, crie também um ID do tipo **Android**, com o pacote do app e a impressão digital SHA-1 da chave de assinatura.
4. No `.env`: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` e `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` com os IDs, e `GOOGLE_CLIENT_IDS` com todos eles separados por vírgula (a API só aceita tokens emitidos para esses IDs). Reinicie o `run dev`.

## Produção na VPS (padrão `/srv` com cloudflared)

Segue o mesmo padrão das outras aplicações do servidor: compose em `/srv/apps/olympia`, banco em `/srv/data/olympia`, senhas em `/srv/secrets/olympia`, cópias em `/srv/backups/olympia`. Nenhuma porta é aberta: o `cloudflared` chega no Olympia pela rede Docker `proxy` e entrega o HTTPS. As imagens são montadas no próprio servidor, a partir do código (arquivos em `deploy/vps/`).

Requisitos: Docker Engine com Compose 2.30 ou superior, Git e OpenSSL.

### 1. Instalar

```sh
git clone <repositório> ~/olympia
cd ~/olympia
sudo bash deploy/vps/instalar.sh olympia.seudominio.com.br
```

O instalador cria as pastas em `/srv` e a rede `proxy` (se ainda não existirem), gera as senhas em `/srv/secrets/olympia`, monta as imagens e sobe tudo, esperando ficar saudável. Pode rodar de novo: nunca altera senhas nem dados. Para testar na rede sem o túnel: `sudo bash deploy/vps/instalar.sh http://IP-DO-SERVIDOR:8080 --porta 0.0.0.0:8080` (sem HTTPS, não use assim em produção).

### 2. Rota no túnel

No Cloudflare (Zero Trust › Networks › Tunnels), em **Published application routes**:

| Campo | Valor |
|---|---|
| Hostname | `olympia.seudominio.com.br` |
| Service | `http://olympia:80` |

O Caddy confia no `X-Forwarded-For` vindo da rede Docker, então a API vê o IP de quem acessa (limite de tentativas), não o do túnel.

### 3. E-mail, Google e chave

- Preencha os `SMTP_*` em `/srv/secrets/olympia/api.env` (sem aspas) e rode `cd /srv/apps/olympia && sudo docker compose up -d`. Sem SMTP, o cadastro não consegue mandar o e-mail de confirmação.
- Google (opcional): `GOOGLE_CLIENT_IDS` e `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` no mesmo arquivo; depois rode o `atualizar.sh` (o Client ID web vai embutido na web).
- **Guarde a `ENCRYPTION_KEY`** do `api.env` no gerenciador de senhas: sem ela, os dados de saúde do banco e dos backups ficam ilegíveis.

### 4. APK apontando para a produção

No computador, defina `PUBLIC_URL=https://olympia.seudominio.com.br` no `.env` e rode `run build:android`. Com `https://` o APK não libera tráfego sem criptografia.

### Atualizar

```sh
cd ~/olympia
git pull
sudo bash deploy/vps/atualizar.sh
```

Monta a versão nova, copia o banco (`/srv/backups/olympia/antes-de-atualizar`, as 7 mais recentes) e só então troca. Se a versão nova não ficar saudável, a anterior volta sozinha. As migrações do banco não são desfeitas.

### Backup

A rotina de backup do servidor encontra `/srv/apps/olympia/backup.sh <destino>`, como nas outras aplicações. Na mão:

```sh
sudo mkdir -p /srv/backups/olympia/manual
sudo /srv/apps/olympia/backup.sh /srv/backups/olympia/manual
```

Guarde as cópias fora do servidor junto com `/srv/secrets/olympia`. Para restaurar (substitui os dados atuais):

```sh
cd /srv/apps/olympia
sudo docker compose stop olympia olympia-api
sudo cat /srv/backups/olympia/manual/olympia.dump | sudo docker compose exec -T olympia-db pg_restore -U olympia -d olympia --clean --if-exists
sudo docker compose up -d
```

### Outros comandos

- **Logs:** `cd /srv/apps/olympia && sudo docker compose logs --tail 100 olympia-api`
- **Estado:** `cd /srv/apps/olympia && sudo docker compose ps`
- **Desligar sem apagar dados:** `cd /srv/apps/olympia && sudo docker compose down`

## Produção sem túnel (Caddy com HTTPS próprio)

Alternativa para um servidor sem cloudflared. Tudo roda em contêineres (`compose.prod.yaml`, o mesmo do `run start`): banco PostgreSQL, API, web estática com o Caddy (HTTPS automático) e backup diário. Precisa só de Docker com Compose e de um domínio apontando para o servidor.

### Primeira instalação

1. Clone o repositório no servidor e crie o `.env` a partir do `.env.example`, com permissão `600` (`chmod 600 .env`).
2. Preencha as variáveis de produção abaixo. Gere segredos fortes: `openssl rand -base64 48` para `JWT_SECRET` e `openssl rand -base64 32` para `ENCRYPTION_KEY` e `POSTGRES_PASSWORD`.
3. Libere as portas 80 e 443 no firewall e rode `./run start`. O Caddy obtém e renova o certificado HTTPS (Let's Encrypt) sozinho.
4. **Guarde uma cópia da `ENCRYPTION_KEY` fora do servidor**: sem ela, os dados de saúde do banco e dos backups ficam ilegíveis.

| Variável | Produção |
|---|---|
| `PUBLIC_URL` | Endereço público com HTTPS (ex.: `https://olympia.seudominio.com.br`); vai para o build do app e para os links dos e-mails |
| `SITE_ADDRESS` | Só o domínio (ex.: `olympia.seudominio.com.br`); com ele, o Caddy ativa o HTTPS |
| `WEB_BIND`, `WEB_PORT`, `WEB_HTTPS_PORT` | `0.0.0.0`, `80` e `443` |
| `POSTGRES_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY` | Segredos fortes, diferentes dos de desenvolvimento |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Servidor de e-mail próprio (ADR-018) |
| `GOOGLE_CLIENT_IDS`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Opcional: entrar com Google (veja acima) |
| `BACKUP_DIR`, `BACKUP_HOUR`, `BACKUP_KEEP` | Opcional: pasta (`./backups`), hora (`3`) e quantidade (`7`) dos backups |
| `LOG_LEVEL` | `info` (os logs não têm dados de saúde nem senhas) |

Não use `DEMO_EMAIL`/`DEMO_PASSWORD` em produção: a conta demo só existe em desenvolvimento.

### Backup e restauração

O contêiner `backup` faz um `pg_dump` ao subir e todo dia às 3h (horário de São Paulo), em `./backups`, e guarda os 7 mais recentes (ADR-023). Os backups ficam no próprio servidor: protegem contra erro e corrupção, não contra perda do servidor. Copie a pasta para outro lugar se quiser essa proteção.

Backup na hora (por exemplo, antes de atualizar):

```sh
docker compose -f compose.prod.yaml exec backup sh /backup.sh once
```

Restaurar um backup (substitui os dados atuais):

```sh
docker compose -f compose.prod.yaml stop api web
docker compose -f compose.prod.yaml exec backup sh -c 'PGPASSWORD=$POSTGRES_PASSWORD pg_restore -h db -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --no-owner /backups/olympia-AAAA-MM-DD_HHMMSS.dump'
docker compose -f compose.prod.yaml start api web
```

### Atualizar

```sh
docker compose -f compose.prod.yaml exec backup sh /backup.sh once
git pull
./run start
```

O `run start` reconstrói as imagens e a API aplica as migrações novas ao subir.

## Documentação do projeto

- Especificação: [`.ohana/specs/`](.ohana/specs/)
- Decisões (ADR): [`.ohana/decisoes.md`](.ohana/decisoes.md)
- Plano técnico: [`.ohana/plano.md`](.ohana/plano.md)
- Tarefas e andamento: [`.ohana/tarefas.md`](.ohana/tarefas.md)
- Mudanças: [`CHANGELOG.md`](CHANGELOG.md)
