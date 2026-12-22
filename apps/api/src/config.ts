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
