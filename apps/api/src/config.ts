// Configuração da API, lida das variáveis de ambiente e validada com Zod.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

/** Em desenvolvimento e testes, carrega o .env da raiz do repositório (em produção, o Docker injeta). */
export function loadDotEnv(file = ROOT_ENV_FILE): void {
  if (process.env.NODE_ENV !== 'production' && existsSync(file)) {
    process.loadEnvFile(file);
  }
}

const configSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.url().optional(),
    POSTGRES_USER: z.string().default('olympia'),
    POSTGRES_PASSWORD: z.string().optional(),
    POSTGRES_DB: z.string().default('olympia'),
    DB_HOST: z.string().default('localhost'),
    DB_PORT: z.coerce.number().int().default(5442),
    CORS_ORIGINS: z.string().default('http://localhost:8081'),
    JWT_SECRET: z
      .string({ error: 'Defina JWT_SECRET (o "run setup" gera um).' })
      .min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres.'),
    ENCRYPTION_KEY: z
      .string({ error: 'Defina ENCRYPTION_KEY (o "run setup" gera uma).' })
      .refine(
        (value) => Buffer.from(value, 'base64').length === 32,
        'ENCRYPTION_KEY precisa ser uma chave de 32 bytes em base64.',
      ),
    /** Endereço do app, usado nos links dos e-mails (confirmar e-mail, nova senha). */
    APP_URL: z.url().default('http://localhost:8081'),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1026),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    /** true = TLS direto (porta 465); false = STARTTLS quando o servidor oferecer. */
    SMTP_SECURE: z.stringbool().default(false),
    MAIL_FROM: z.string().default('Olympia <nao-responda@olympia.local>'),
    /** Client IDs OAuth do Google aceitos no ID token (web, Android, iOS), separados por vírgula. */
    GOOGLE_CLIENT_IDS: z.string().default(''),
  })
  .transform((env, ctx) => {
    let databaseUrl = env.DATABASE_URL;
    if (!databaseUrl) {
      if (!env.POSTGRES_PASSWORD) {
        ctx.addIssue({
          code: 'custom',
          path: ['POSTGRES_PASSWORD'],
          message: 'Defina DATABASE_URL ou POSTGRES_PASSWORD (veja o .env.example).',
        });
        return z.NEVER;
      }
      const user = encodeURIComponent(env.POSTGRES_USER);
      const password = encodeURIComponent(env.POSTGRES_PASSWORD);
      databaseUrl = `postgres://${user}:${password}@${env.DB_HOST}:${env.DB_PORT}/${env.POSTGRES_DB}`;
    }
    return {
      env: env.NODE_ENV,
      host: env.HOST,
      port: env.PORT,
      logLevel: env.LOG_LEVEL,
      databaseUrl,
      corsOrigins: env.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
      jwtSecret: env.JWT_SECRET,
      encryptionKey: Buffer.from(env.ENCRYPTION_KEY, 'base64'),
      appUrl: env.APP_URL.replace(/\/$/, ''),
      googleClientIds: env.GOOGLE_CLIENT_IDS.split(',')
        .map((id) => id.trim())
        .filter(Boolean),
      smtp: {
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? '' } : undefined,
        from: env.MAIL_FROM,
      },
    };
  });

export type Config = z.infer<typeof configSchema>;

export class ConfigError extends Error {}

/** Valida as variáveis de ambiente; lança ConfigError com mensagem clara se algo faltar. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new ConfigError(`Configuração inválida:\n${problems}`);
  }
  return result.data;
}
