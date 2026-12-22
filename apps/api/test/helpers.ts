import { TERMS_VERSION } from '@olympia/shared';
import { eq } from 'drizzle-orm';
import { buildApp, type App } from '../src/app.ts';
import { createFakeGoogleVerifier } from '../src/lib/google/id-token.ts';
import { createDatabase } from '../src/db/client.ts';
import { users } from '../src/db/schema.ts';
import { createMemoryMailer } from '../src/lib/mail/mailer.ts';
import { baseConfig, withDatabase, workerDatabaseName } from './database.ts';

/** Configuração de teste apontando para o banco exclusivo deste worker. */
export function testConfig() {
  const config = baseConfig();
  const databaseUrl = withDatabase(
    config.databaseUrl,
    workerDatabaseName(process.env.VITEST_POOL_ID ?? '1'),
  );
  return { ...config, env: 'test' as const, databaseUrl, appUrl: 'http://app.test' };
}

/** Sobe a aplicação com banco real (sem abrir porta) e e-mail em memória; use app.inject(). */
export async function createTestApp() {
  const config = testConfig();
  const database = createDatabase(config.databaseUrl, { max: 2 });
  const mailer = createMemoryMailer();
  const google = createFakeGoogleVerifier();
  const app = await buildApp({ config, database, logger: false, mailer, google });
  return {
    app,
    database,
    mailer,
    /** Tokens do Google aceitos nos testes: `google.identities[token] = {...}`. */
    google,
    async close() {
      await app.close();
      await database.close();
    },
  };
}

export type TestContext = Awaited<ReturnType<typeof createTestApp>>;

let sequence = 0;
/** E-mail único por teste (os bancos são compartilhados entre os testes de um worker). */
export const uniqueEmail = (prefix = 'pessoa') =>
  `${prefix}-${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2, 8)}@olympia.test`;

export const registerBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Ana Souza',
  email: uniqueEmail(),
  password: 'senha-forte-1',
  isAdult: true,
  acceptTerms: true,
  acceptHealthData: true,
  termsVersion: TERMS_VERSION,
  ...overrides,
});

/** Extrai o token do link enviado por e-mail. */
export function tokenFromMail(text: string | undefined): string {
  const token = text?.match(/token=([\w-]+)/)?.[1];
  if (!token) throw new Error('E-mail sem link com token');
  return token;
}

let ipSequence = 0;
/** IP de origem único, para os limites de tentativas não se somarem entre testes. */
export const uniqueIp = () => {
  ipSequence += 1;
  return `10.250.${Math.floor(ipSequence / 250) % 250}.${(ipSequence % 250) + 1}`;
};

/** Cria uma conta pela API, opcionalmente já confirmada, e devolve uma sessão nativa. */
export async function createUser(
  ctx: TestContext,
  { verified = true, password = 'senha-forte-1' }: { verified?: boolean; password?: string } = {},
) {
  const body = registerBody({ password });
  const remoteAddress = uniqueIp();
  await ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: body,
    remoteAddress,
  });
  if (verified) {
    await ctx.database.db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.email, body.email));
  }
  const login = await ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { 'x-client': 'native' },
    payload: { email: body.email, password },
    remoteAddress,
  });
  const session = login.json<{ accessToken: string; refreshToken: string }>();
  const [user] = await ctx.database.db.select().from(users).where(eq(users.email, body.email));
  return { ...session, email: body.email, password, id: user!.id };
}

export const bearer = (accessToken: string) => ({ authorization: `Bearer ${accessToken}` });

export type { App };
