// Entrar com Google (H04), com o verificador falso do Google.
import { TERMS_VERSION } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../../db/schema.ts';
import type { GoogleIdentity } from '../../lib/google/id-token.ts';
import {
  bearer,
  createTestApp,
  createUser,
  testConfig,
  uniqueEmail,
  uniqueIp,
  type TestContext,
} from '../../../test/helpers.ts';
import { createDatabase } from '../../db/client.ts';
import { buildApp } from '../../app.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

/** Cadastra no Google falso uma pessoa e devolve o ID token dela. */
function googleAccount(overrides: Partial<GoogleIdentity> = {}) {
  const token = `token-${randomUUID()}`;
  const identity = {
    sub: randomUUID(),
    email: uniqueEmail('google'),
    name: 'Bia Lima',
    ...overrides,
  };
  ctx.google.identities[token] = identity;
  return { token, identity };
}

const signIn = (idToken: string, client: 'native' | 'web' = 'native') =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/google',
    headers: { 'x-client': client },
    payload: { idToken },
    remoteAddress: uniqueIp(),
  });

const me = (accessToken: string) =>
  ctx.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(accessToken) });

describe('Entrar com Google (H04)', () => {
  it('primeiro acesso cria a conta sem senha, com e-mail verificado, e pede os aceites', async () => {
    const { token, identity } = googleAccount();
    const response = await signIn(token);
    expect(response.statusCode).toBe(200);
    const session = response.json();
    expect(session).toMatchObject({ needsConsent: true, refreshToken: expect.any(String) });

    const account = (await me(session.accessToken)).json();
    expect(account).toMatchObject({
      name: 'Bia Lima',
      email: identity.email,
      emailVerified: true,
      hasPassword: false,
      onboardingStep: 'profile',
      consents: [],
    });

    // Depois dos aceites, não pede mais.
    for (const kind of ['terms', 'health_data']) {
      await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/me/consents',
        headers: bearer(session.accessToken),
        payload: { kind, version: TERMS_VERSION },
      });
    }
    const again = await signIn(token, 'web');
    expect(again.json()).toMatchObject({ needsConsent: false });
    expect(again.json().refreshToken).toBeUndefined();
    expect(again.cookies.find((cookie) => cookie.name === 'olympia_refresh')).toBeDefined();
    const [row] = await ctx.database.db.select().from(users).where(eq(users.email, identity.email));
    expect(row).toMatchObject({ googleSub: identity.sub, passwordHash: null });
  });

  it('conta com o mesmo e-mail é vinculada e mantém os dados e a senha', async () => {
    const user = await createUser(ctx, { verified: false });
    const { token } = googleAccount({ email: user.email });
    const response = await signIn(token);
    expect(response.statusCode).toBe(200);
    expect(response.json().needsConsent).toBe(false);
    const account = (await me(response.json().accessToken)).json();
    // O Google já verificou o e-mail.
    expect(account).toMatchObject({ id: user.id, emailVerified: true, hasPassword: true });

    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: user.email, password: user.password },
      remoteAddress: uniqueIp(),
    });
    expect(login.statusCode).toBe(200);
  });

  it('e-mail já ligado a outra conta Google não é tomado', async () => {
    const { token, identity } = googleAccount();
    await signIn(token);
    const intruder = googleAccount({ email: identity.email });
    const response = await signIn(intruder.token);
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('google_conflict');
  });

  it('token inválido, vazio ou Google não configurado', async () => {
    const invalid = await signIn('token-que-nao-existe');
    expect(invalid.statusCode).toBe(401);
    expect(invalid.json()).toMatchObject({
      code: 'google_failed',
      detail: 'Não deu para entrar com o Google.',
    });
    expect((await signIn('')).statusCode).toBe(400);

    const config = testConfig();
    const database = createDatabase(config.databaseUrl, { max: 1 });
    const app = await buildApp({
      config: { ...config, googleClientIds: [] },
      database,
      logger: false,
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/google',
        payload: { idToken: 'x' },
      });
      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe('google_unavailable');
    } finally {
      await app.close();
      await database.close();
    }
  });
});

describe('Excluir conta só com Google (H17)', () => {
  async function googleOnlyUser() {
    const account = googleAccount();
    const session = (await signIn(account.token)).json<{ accessToken: string }>();
    return { ...account, accessToken: session.accessToken };
  }
  const remove = (accessToken: string, payload: object) =>
    ctx.app.inject({
      method: 'DELETE',
      url: '/api/v1/me',
      headers: bearer(accessToken),
      payload,
      remoteAddress: uniqueIp(),
    });

  it('confirma com um novo login na mesma conta Google', async () => {
    const user = await googleOnlyUser();
    const other = googleAccount();
    const mismatch = await remove(user.accessToken, { googleIdToken: other.token });
    expect(mismatch.statusCode).toBe(403);
    expect(mismatch.json().code).toBe('google_mismatch');
    const invalid = await remove(user.accessToken, { googleIdToken: 'token-invalido' });
    expect(invalid.json()).toMatchObject({ code: 'google_failed' });

    const ok = await remove(user.accessToken, { googleIdToken: user.token });
    expect(ok.statusCode).toBe(204);
    const left = await ctx.database.db
      .select()
      .from(users)
      .where(eq(users.email, user.identity.email));
    expect(left).toEqual([]);
  });

  it('conta com senha não pode ser apagada só com o Google', async () => {
    const user = await createUser(ctx);
    const google = googleAccount();
    const response = await remove(user.accessToken, { googleIdToken: google.token });
    expect(response.statusCode).toBe(403);
    expect(response.json().code).toBe('google_mismatch');
  });
});
