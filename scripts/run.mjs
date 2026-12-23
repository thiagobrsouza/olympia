#!/usr/bin/env node
// CLI do projeto Olympia. Uso: ./run <comando> (Linux/macOS) ou .\run <comando> (Windows).
// Node puro, sem dependências (ADR-020). Mensagens em português.

import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';
const REQUIRED_NODE_MAJOR = 26;
const DEV_COMPOSE = ['-f', 'compose.yaml'];
const PROD_COMPOSE = ['-f', 'compose.prod.yaml', '--env-file', '.env'];

const color = (code) => (text) => (process.stdout.isTTY ? `\x1b[${code}m${text}\x1b[0m` : text);
const bold = color('1');
const green = color('32');
const red = color('31');
const yellow = color('33');
const dim = color('2');

class CliError extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}

const step = (message) => console.log(`\n${bold('›')} ${message}`);
const ok = (message) => console.log(`${green('✔')} ${message}`);
const warn = (message) => console.log(`${yellow('!')} ${message}`);

// ---------------------------------------------------------------------------
// Execução de processos
// ---------------------------------------------------------------------------

/** No Windows, npm/npx são .cmd e precisam do shell: monta a linha com aspas (evita DEP0190). */
function prepare(cmd, args) {
  if (!IS_WINDOWS || cmd === 'wsl') return { file: cmd, args, shell: false };
  const quote = (arg) => (/[\s"&|<>^{}]/.test(arg) ? `"${arg.replaceAll('"', '\\"')}"` : arg);
  return { file: [cmd, ...args].map(quote).join(' '), args: [], shell: true };
}

/** Executa um comando herdando a saída. Lança CliError se falhar. */
function exec(cmd, args, { env, cwd = ROOT, hint } = {}) {
  console.log(dim(`$ ${[cmd, ...args].join(' ')}`));
  const p = prepare(cmd, args);
  const result = spawnSync(p.file, p.args, {
    cwd,
    stdio: 'inherit',
    shell: p.shell,
    env: { ...process.env, ...env },
  });
  if (result.error)
    throw new CliError(`Não foi possível executar "${cmd}": ${result.error.message}`, hint);
  if (result.status !== 0)
    throw new CliError(
      `O comando "${[cmd, ...args].join(' ')}" falhou (código ${result.status}).`,
      hint,
    );
}

/** Executa sem mostrar a saída e devolve { ok, stdout }. */
function probe(cmd, args) {
  const p = prepare(cmd, args);
  const result = spawnSync(p.file, p.args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: p.shell,
    timeout: 60_000,
  });
  return { ok: result.status === 0, stdout: (result.stdout ?? '').trim() };
}

const npm = (args, opts) => exec('npm', args, opts);

// ---------------------------------------------------------------------------
// Docker (nativo ou via WSL, ADR-029)
// ---------------------------------------------------------------------------

let dockerCache;
function docker() {
  if (dockerCache) return dockerCache;
  if (probe('docker', ['version', '--format', '{{.Server.Version}}']).ok) {
    dockerCache = ['docker'];
  } else if (
    IS_WINDOWS &&
    probe('wsl', ['-e', 'docker', 'version', '--format', '{{.Server.Version}}']).ok
  ) {
    dockerCache = ['wsl', '-e', 'docker'];
  } else {
    throw new CliError(
      'Docker não encontrado ou parado.',
      IS_WINDOWS
        ? 'Instale o Docker Engine no WSL (Ubuntu) ou o Docker Desktop e garanta que o serviço esteja rodando (no WSL: "sudo service docker start").'
        : 'Instale o Docker Engine e garanta que o serviço esteja rodando ("sudo systemctl start docker").',
    );
  }
  return dockerCache;
}

/**
 * O WSL desliga a distribuição quando não há processos abertos pelo Windows, derrubando o Docker.
 * Enquanto a CLI roda (dev, test), mantém uma sessão "sleep" aberta no WSL (ADR-029).
 */
let keepAlive;
function keepWslAlive() {
  if (keepAlive || docker()[0] !== 'wsl') return;
  keepAlive = spawn('wsl', ['-e', 'sleep', 'infinity'], { stdio: 'ignore', windowsHide: true });
  keepAlive.unref();
  const stop = () => keepAlive && !keepAlive.killed && keepAlive.kill();
  process.on('exit', stop);
}

function compose(fileArgs, args) {
  const [cmd, ...base] = docker();
  exec(cmd, [...base, 'compose', ...fileArgs, ...args]);
}

/** Sobe banco e Mailpit de desenvolvimento e espera o banco ficar saudável. */
function ensureDevServices() {
  ensureEnvFile();
  keepWslAlive();
  step('Subindo banco de dados e Mailpit (Docker)');
  compose(DEV_COMPOSE, ['up', '-d', '--wait', 'db', 'mailpit']);
  ok('Serviços de desenvolvimento no ar.');
}

// ---------------------------------------------------------------------------
// Ambiente (.env)
// ---------------------------------------------------------------------------

function ensureEnvFile() {
  const envPath = join(ROOT, '.env');
  if (existsSync(envPath)) return;
  const examplePath = join(ROOT, '.env.example');
  if (!existsSync(examplePath)) throw new CliError('Arquivo .env.example não encontrado.');
  copyFileSync(examplePath, envPath);
  // Gera segredos locais aleatórios para não usar valores de exemplo.
  const content = readFileSync(envPath, 'utf8')
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('base64url')}`)
    .replace(/^ENCRYPTION_KEY=.*$/m, `ENCRYPTION_KEY=${randomBytes(32).toString('base64')}`)
    .replace(
      /^POSTGRES_PASSWORD=.*$/m,
      `POSTGRES_PASSWORD=${randomBytes(18).toString('base64url')}`,
    );
  writeFileSync(envPath, content);
  ok('Arquivo .env criado a partir do .env.example, com segredos locais gerados.');
}

/** Carrega o .env da raiz no processo da CLI, para a API e o Expo (EXPO_PUBLIC_*) herdarem. */
function loadRootEnv() {
  ensureEnvFile();
  process.loadEnvFile(join(ROOT, '.env'));
}

function checkNode() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < REQUIRED_NODE_MAJOR) {
    throw new CliError(
      `Node.js ${process.versions.node} encontrado; é preciso o ${REQUIRED_NODE_MAJOR} ou mais novo.`,
      'Instale o Node.js 26 LTS (https://nodejs.org) ou use "nvm use" na raiz do projeto.',
    );
  }
  ok(`Node.js ${process.versions.node}`);
}

async function confirm(question) {
  if (process.argv.includes('--yes') || process.argv.includes('-y')) return true;
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${yellow('?')} ${question} (s/N) `);
  rl.close();
  return /^s(im)?$/i.test(answer.trim());
}

/**
 * Auditoria de dependências (ADR-031): falha em vulnerabilidades altas/críticas,
 * exceto as registradas em audit-exceptions.json com justificativa e ainda no prazo.
 */
function auditDependencies() {
  const p = prepare('npm', ['audit', '--json']);
  const result = spawnSync(p.file, p.args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: p.shell,
    maxBuffer: 64 * 1024 * 1024,
  });
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    throw new CliError(
      'Não foi possível ler o resultado do npm audit.',
      'Confira sua conexão e rode de novo.',
    );
  }
  const { exceptions } = JSON.parse(readFileSync(join(ROOT, 'audit-exceptions.json'), 'utf8'));
  const today = new Date().toISOString().slice(0, 10);
  const advisories = new Map();
  for (const vulnerability of Object.values(report.vulnerabilities ?? {})) {
    for (const via of vulnerability.via) {
      if (typeof via === 'object' && ['high', 'critical'].includes(via.severity)) {
        advisories.set(via.url.split('/').pop(), via);
      }
    }
  }
  const blocking = [];
  for (const [id, advisory] of advisories) {
    const exception = exceptions.find((item) => item.id === id);
    if (!exception) blocking.push(`${id} (${advisory.name}): ${advisory.title}`);
    else if (exception.reviewBy < today)
      blocking.push(`${id} (${advisory.name}): exceção vencida em ${exception.reviewBy}`);
    else
      warn(
        `Exceção aceita: ${id} (${advisory.name}) até ${exception.reviewBy}. Motivo: ${exception.reason}`,
      );
  }
  const counts = report.metadata?.vulnerabilities ?? {};
  console.log(
    dim(
      `Total: ${counts.critical ?? 0} críticas, ${counts.high ?? 0} altas, ${counts.moderate ?? 0} moderadas, ${counts.low ?? 0} baixas.`,
    ),
  );
  if (blocking.length) {
    throw new CliError(
      `Vulnerabilidades altas/críticas sem exceção:\n  - ${blocking.join('\n  - ')}`,
      'Atualize a dependência ou, se só afetar ferramentas de build/teste, registre em audit-exceptions.json e em .ohana/decisoes.md.',
    );
  }
  ok('Nenhuma vulnerabilidade alta ou crítica fora das exceções registradas.');
}

// ---------------------------------------------------------------------------
// Comandos
// ---------------------------------------------------------------------------

const commands = {
  help: {
    description: 'Lista os comandos (padrão sem argumentos).',
    run: () => printHelp(),
  },
  setup: {
    description: 'Prepara tudo do zero: pré-requisitos, dependências, .env, banco e dados.',
    run: () => {
      step('Verificando pré-requisitos');
      checkNode();
      const [, ...viaWsl] = docker();
      ok(`Docker disponível${viaWsl.length ? ' (via WSL)' : ''}`);
      ensureEnvFile();
      step('Instalando dependências');
      npm([existsSync(join(ROOT, 'package-lock.json')) ? 'ci' : 'install']);
      ensureDevServices();
      commands['db:migrate'].run({ skipServices: true });
      commands['db:seed'].run({ skipServices: true });
      console.log(`\n${green(bold('Tudo pronto!'))} Rode ${bold('run dev')} para começar.`);
    },
  },
  dev: {
    description: 'Modo desenvolvimento: banco no Docker, API e app com recarga automática.',
    run: async () => {
      ensureDevServices();
      loadRootEnv();
      commands['db:migrate'].run({ skipServices: true });
      step('Iniciando API (http://localhost:3000) e app Expo (tecle "w" para abrir a web)');
      await runParallel([
        ['api', 'npm', ['run', 'dev', '-w', '@olympia/api']],
        ['app', 'npm', ['run', 'dev', '-w', '@olympia/app']],
      ]);
    },
  },
  start: {
    description: 'Sobe a aplicação completa no Docker, como em produção (http://localhost:8080).',
    run: () => {
      ensureEnvFile();
      step('Construindo e subindo os contêineres de produção');
      compose(PROD_COMPOSE, ['up', '-d', '--build', '--wait']);
      ok('Aplicação no ar em http://localhost:8080 (API em /api/v1, saúde em /health).');
      ok('Backup diário do banco em ./backups (7 mais recentes; veja o README para restaurar).');
    },
  },
  stop: {
    description: 'Derruba os contêineres locais (desenvolvimento e produção local).',
    run: () => {
      compose(DEV_COMPOSE, ['down']);
      if (existsSync(join(ROOT, '.env'))) compose(PROD_COMPOSE, ['down']);
      ok('Contêineres parados. Os dados do banco continuam nos volumes.');
    },
  },
  logs: {
    description: 'Mostra os logs dos contêineres (use --prod para os de produção).',
    run: () =>
      compose(process.argv.includes('--prod') ? PROD_COMPOSE : DEV_COMPOSE, [
        'logs',
        '-f',
        '--tail',
        '200',
      ]),
  },
  test: {
    description: 'Roda TUDO: formatação, lint, tipos, testes com cobertura (mín. 80%) e auditoria.',
    run: () => {
      step('1/5 Formatação (Prettier)');
      npm(['run', 'format:check'], { hint: 'Rode "run format" para corrigir.' });
      step('2/5 Linter (ESLint)');
      npm(['run', 'lint:eslint']);
      step('3/5 Tipos (TypeScript)');
      npm(['run', 'typecheck']);
      step('4/5 Testes e cobertura');
      ensureDevServices();
      npm(['run', 'test:coverage', '--workspaces', '--if-present']);
      step('5/5 Auditoria de dependências (npm audit)');
      auditDependencies();
      console.log(`\n${green(bold('Todas as verificações passaram.'))}`);
    },
  },
  lint: {
    description: 'Roda o linter (ESLint) e a checagem de tipos (TypeScript).',
    run: () => {
      npm(['run', 'lint:eslint']);
      npm(['run', 'typecheck']);
      ok('Lint e tipos sem problemas.');
    },
  },
  format: {
    description: 'Formata o código com o Prettier.',
    run: () => npm(['run', 'format']),
  },
  build: {
    description: 'Gera os artefatos de produção (API, web) e as imagens Docker.',
    run: () => {
      loadRootEnv();
      step('Compilando os pacotes');
      npm(['run', 'build', '--workspaces', '--if-present']);
      ensureEnvFile();
      step('Construindo as imagens Docker');
      compose(PROD_COMPOSE, ['build']);
      ok('Build concluído.');
    },
  },
  'build:android': {
    description: 'Gera o APK Android localmente em dist/ (precisa de JDK 17+ e Android SDK).',
    run: () => buildAndroid(),
  },
  'db:migrate': {
    description: 'Aplica as migrações do banco.',
    run: ({ skipServices } = {}) => {
      if (!skipServices) ensureDevServices();
      step('Aplicando migrações');
      npm(['run', 'db:migrate', '-w', '@olympia/api']);
    },
  },
  'db:seed': {
    description:
      'Cria a conta de demonstração (só em desenvolvimento; o catálogo TACO vem das migrações).',
    run: ({ skipServices } = {}) => {
      if (!skipServices) ensureDevServices();
      step('Carregando dados iniciais');
      npm(['run', 'db:seed', '-w', '@olympia/api']);
    },
  },
  'db:reset': {
    description: 'Apaga e recria o banco LOCAL do zero (pede confirmação; --yes para pular).',
    run: async () => {
      const yes = await confirm(
        'Isso APAGA todos os dados do banco local de desenvolvimento. Continuar?',
      );
      if (!yes) {
        warn('Cancelado. Nada foi apagado.');
        return;
      }
      compose(DEV_COMPOSE, ['down', '--volumes']);
      ensureDevServices();
      commands['db:migrate'].run({ skipServices: true });
      commands['db:seed'].run({ skipServices: true });
      ok('Banco recriado.');
    },
  },
};

// ---------------------------------------------------------------------------
// APK Android local (ADR-028): expo prebuild + Gradle, gratuito
// ---------------------------------------------------------------------------

const MIN_JDK = 17;

/** Versão principal do Java (JAVA_HOME primeiro, como o Gradle faz), ou null. */
function javaMajor() {
  const javaHome = process.env.JAVA_HOME;
  const cmd = javaHome ? join(javaHome, 'bin', IS_WINDOWS ? 'java.exe' : 'java') : 'java';
  const result = spawnSync(cmd, ['-version'], { encoding: 'utf8', shell: !javaHome && IS_WINDOWS });
  const match = `${result.stderr ?? ''}${result.stdout ?? ''}`.match(/version "(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return match[1] === '1' ? Number(match[2]) : Number(match[1]);
}

/** Pasta do Android SDK: variável de ambiente ou o lugar padrão do Android Studio. */
function androidSdk() {
  const home = process.env.USERPROFILE ?? process.env.HOME ?? '';
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    IS_WINDOWS && process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    process.platform === 'darwin' && join(home, 'Library', 'Android', 'sdk'),
    join(home, 'Android', 'Sdk'),
  ];
  return candidates.find((dir) => dir && existsSync(join(dir, 'platform-tools'))) ?? null;
}

/** Windows: caminhos com mais de 260 caracteres liberados no sistema (exige admin para ligar). */
function longPathsEnabled() {
  const result = spawnSync(
    'reg',
    ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\FileSystem', '/v', 'LongPathsEnabled'],
    { encoding: 'utf8' },
  );
  return /LongPathsEnabled\s+REG_DWORD\s+0x1\b/.test(result.stdout ?? '');
}

/**
 * Windows: o C++ do React Native gera caminhos com mais de 260 caracteres, e só o ninja 1.12+
 * aceita isso. Devolve a pasta do CMake mais novo do SDK cujo ninja seja 1.12+, ou null.
 */
function cmakeWithLongPaths(sdk) {
  const base = join(sdk, 'cmake');
  if (!existsSync(base)) return null;
  const newer = (a, b) => b.localeCompare(a, undefined, { numeric: true });
  for (const version of readdirSync(base).sort(newer)) {
    const ninja = join(base, version, 'bin', 'ninja.exe');
    const out = spawnSync(ninja, ['--version'], { encoding: 'utf8' }).stdout ?? '';
    const [major, minor] = out.trim().split('.').map(Number);
    if (major > 1 || (major === 1 && minor >= 12)) return join(base, version);
  }
  return null;
}

function buildAndroid() {
  step('Conferindo JDK e Android SDK');
  const java = javaMajor();
  const sdk = androidSdk();
  const missing = [];
  if (java === null) missing.push(`JDK ${MIN_JDK} ou mais novo (nenhum Java encontrado)`);
  else if (java < MIN_JDK)
    missing.push(
      `JDK ${MIN_JDK} ou mais novo (encontrado: Java ${java}; aponte JAVA_HOME para o JDK novo)`,
    );
  if (!sdk) missing.push('Android SDK (com platform-tools)');
  const cmake = IS_WINDOWS && sdk ? cmakeWithLongPaths(sdk) : null;
  if (IS_WINDOWS && sdk && !cmake)
    missing.push(
      'CMake 3.31 ou mais novo no SDK (Android Studio > SDK Manager > SDK Tools > CMake; marque "Show Package Details")',
    );
  if (IS_WINDOWS && !longPathsEnabled())
    missing.push(
      'Caminhos longos do Windows ligados (PowerShell como administrador): New-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force',
    );
  if (missing.length > 0) {
    throw new CliError(
      `Para gerar o APK falta instalar:\n${missing.map((item) => `  - ${item}`).join('\n')}`,
      [
        'Tudo gratuito:',
        '  1. Android Studio (traz o SDK e um JDK): https://developer.android.com/studio',
        '     Na primeira abertura, deixe instalar o "Android SDK" e o "Android SDK Platform-Tools".',
        `  2. Se o Java do PATH for antigo, defina JAVA_HOME com o JDK do Android Studio`,
        IS_WINDOWS
          ? '     (ex.: C:\\Program Files\\Android\\Android Studio\\jbr) ou instale o Temurin 17: https://adoptium.net'
          : '     (ex.: /opt/android-studio/jbr) ou instale o Temurin 17: https://adoptium.net',
        '  3. Se o SDK não estiver no lugar padrão, defina ANDROID_HOME com a pasta dele.',
        '  Depois, rode "run build:android" de novo.',
      ].join('\n'),
    );
  }
  ok(`JDK ${java} e Android SDK em ${sdk}`);
  if (cmake) ok(`CMake em ${cmake} e caminhos longos ligados`);

  // O APK leva o endereço da API embutido: o primeiro que não seja localhost (no celular,
  // localhost é o próprio celular). PUBLIC_URL é o de produção; EXPO_PUBLIC_API_URL, o IP da rede.
  const envPath = join(ROOT, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const isLocal = (url) => /\/\/(localhost|127\.0\.0\.1)\b/.test(url);
  const candidates = [process.env.PUBLIC_URL, process.env.EXPO_PUBLIC_API_URL].filter(Boolean);
  const apiUrl =
    candidates.find((url) => !isLocal(url)) ?? candidates[0] ?? 'http://localhost:3000';
  if (isLocal(apiUrl)) {
    warn(
      `O APK vai procurar a API em ${apiUrl}, que no celular não é o seu computador. Defina PUBLIC_URL no .env com o endereço público (ou EXPO_PUBLIC_API_URL com o IP da sua rede para testar).`,
    );
  }
  // O Android bloqueia http:// em APK de release. Para testar com a API do computador na rede,
  // só este APK libera http (plugin with-test-cleartext). Com https (produção), nada muda.
  const allowHttp = apiUrl.startsWith('http://');
  if (allowHttp) {
    warn(
      `API em ${apiUrl} (http, sem criptografia): este APK é só para teste na sua rede. Para distribuir, use PUBLIC_URL com https.`,
    );
  }
  ok(`API do APK: ${apiUrl}`);

  const appDir = join(ROOT, 'apps', 'app');
  const env = {
    ANDROID_HOME: sdk,
    EXPO_PUBLIC_API_URL: apiUrl,
    OLYMPIA_ALLOW_HTTP: allowHttp ? '1' : '',
    NODE_ENV: 'production',
  };
  step('Gerando o projeto Android (expo prebuild)');
  // --clean: a pasta android/ é gerada (fora do git) e precisa refletir o endereço e o http.
  exec('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', '--clean'], {
    cwd: appDir,
    env,
  });
  const androidDir = join(appDir, 'android');
  if (cmake) {
    // O Gradle usa o CMake 3.22 por padrão, cujo ninja não aceita caminhos longos.
    const dir = (path) => path.replaceAll('\\', '/');
    writeFileSync(
      join(androidDir, 'local.properties'),
      `sdk.dir=${dir(sdk)}\ncmake.dir=${dir(cmake)}\n`,
    );
  }
  // Só arm64-v8a (quase todo celular Android atual): compila 4x menos C++. Para emulador,
  // OLYMPIA_ANDROID_ARCHS=x86_64 (ou uma lista separada por vírgula).
  const archs = process.env.OLYMPIA_ANDROID_ARCHS || 'arm64-v8a';
  step(`Compilando o APK para ${archs} (Gradle; a primeira vez demora)`);
  exec(
    IS_WINDOWS ? 'gradlew.bat' : './gradlew',
    ['assembleRelease', `-PreactNativeArchitectures=${archs}`],
    {
      cwd: androidDir,
      env,
      hint: 'Veja o erro do Gradle acima. Um "run build:android" de novo costuma resolver falhas de download.',
    },
  );

  const version = JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8')).expo.version;
  const apk = join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  const target = join(ROOT, 'dist', `olympia-${version}.apk`);
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  copyFileSync(apk, target);
  ok(`APK pronto: ${target}`);
  console.log(
    'Para instalar: copie para o celular e abra (permita "instalar apps desconhecidos").',
  );
}

function printHelp() {
  const usage = IS_WINDOWS ? '.\\run <comando>' : './run <comando>';
  console.log(`${bold('Olympia')}: CLI do projeto\n\nUso: ${usage}\n\nComandos:`);
  const width = Math.max(...Object.keys(commands).map((name) => name.length));
  for (const [name, { description }] of Object.entries(commands)) {
    console.log(`  ${bold(name.padEnd(width))}  ${description}`);
  }
  console.log(`\nDocumentação completa no README.md.`);
}

/** Roda processos em paralelo; encerra todos se um sair ou com Ctrl+C. */
function runParallel(processes) {
  return new Promise((resolve, reject) => {
    const children = processes.map(([, cmd, args]) => {
      const p = prepare(cmd, args);
      return spawn(p.file, p.args, { cwd: ROOT, stdio: 'inherit', shell: p.shell });
    });
    const stopAll = () => children.forEach((child) => !child.killed && child.kill());
    process.on('SIGINT', () => {
      stopAll();
      resolve();
    });
    children.forEach((child, index) =>
      child.on('exit', (code) => {
        stopAll();
        if (code && code !== 0)
          reject(new CliError(`O processo "${processes[index][0]}" terminou com erro (${code}).`));
        else resolve();
      }),
    );
  });
}

// ---------------------------------------------------------------------------
// Entrada
// ---------------------------------------------------------------------------

const name = process.argv[2] ?? 'help';
const command = commands[name];

if (!command) {
  console.error(`${red('✖')} Comando desconhecido: "${name}".`);
  console.error(`  Rode ${bold(IS_WINDOWS ? '.\\run help' : './run help')} para ver os comandos.`);
  process.exit(1);
}

try {
  await command.run();
} catch (error) {
  console.error(`\n${red('✖')} ${error.message}`);
  if (error.hint) console.error(`  ${yellow('Dica:')} ${error.hint}`);
  process.exit(1);
}
