// H02: entrar e sair. Sessão com token de acesso + refresh rotativo (ADR-007).
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bearer,
  createTestApp,
  createUser,
  uniqueEmail,
  type TestContext,
} from '../../../test/helpers.ts';
import { refreshTokens, users } from '../../db/schema.ts';
import { REFRESH_COOKIE } from './routes.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const login = (payload: object, { ip = '10.20.0.1', client = 'native' } = {}) =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload,
    headers: { 'x-client': client },
    remoteAddress: ip,
  });

const refresh = (refreshToken: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken } });

const me = (accessToken: string) =>
  ctx.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(accessToken) });

describe('POST /api/v1/auth/login (H02)', () => {
  it('conta confirmada entra, recebe tokens e vai para o onboarding pendente', async () => {
    const user = await createUser(ctx);
    const response = await login({ email: user.email.toUpperCase(), password: user.password });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.expiresIn).toBe(900);
    expect(body.refreshToken).toMatch(/^[\w-]{43}$/);

    const profile = await me(body.accessToken);
    expect(profile.statusCode).toBe(200);
    expect(profile.json()).toMatchObject({
      id: user.id,
      email: user.email,
      name: 'Ana Souza',
      emailVerified: true,
      onboardingStep: 'profile',
    });
    expect(profile.json().consents).toHaveLength(2);
  });

  it('e-mail ou senha incorretos: mesma mensagem para os dois casos', async () => {
    const user = await createUser(ctx);
    const wrongPassword = await login(
      { email: user.email, password: 'errada-123' },
      { ip: '10.21.0.1' },
    );
    const unknownEmail = await login(
      { email: uniqueEmail(), password: 'errada-123' },
      { ip: '10.21.0.1' },
    );
    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toMatchObject({
        detail: 'E-mail ou senha incorretos.',
        code: 'invalid_credentials',
      });
    }
  });

  it('5 tentativas para o mesmo e-mail e IP em 15 min: bloqueia com 429', async () => {
    const user = await createUser(ctx);
    for (let i = 0; i < 5; i++) {
      await login({ email: user.email, password: 'errada-123' }, { ip: '10.22.0.1' });
    }
    const blocked = await login(
      { email: user.email, password: user.password },
      { ip: '10.22.0.1' },
    );
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().detail).toBe('Muitas tentativas, tenta de novo em 15 minutos.');
    // Outro e-mail no mesmo IP não é afetado.
    const other = await createUser(ctx);
    expect(
      (await login({ email: other.email, password: other.password }, { ip: '10.22.0.1' }))
        .statusCode,
    ).toBe(200);
  });

  it('sem confirmar o e-mail: entra nos primeiros 7 dias, depois o login pede a confirmação', async () => {
    const user = await createUser(ctx, { verified: false });
    expect(
      (await login({ email: user.email, password: user.password }, { ip: '10.23.0.1' })).statusCode,
    ).toBe(200);
    expect((await me(user.accessToken)).json().emailVerified).toBe(false);

    await ctx.database.db
      .update(users)
      .set({ createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) })
      .where(eq(users.id, user.id));
    const blocked = await login(
      { email: user.email, password: user.password },
      { ip: '10.23.0.1' },
    );
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().code).toBe('email_not_verified');
    // A sessão antiga também deixa de renovar.
    const renewed = await refresh(user.refreshToken);
    expect(renewed.statusCode).toBe(403);
  });

  it('na web o refresh token vai em cookie HttpOnly, Secure e SameSite=Strict', async () => {
    const user = await createUser(ctx);
    const response = await login(
      { email: user.email, password: user.password },
      { client: 'web', ip: '10.24.0.1' },
    );
    expect(response.statusCode).toBe(200);
    expect(response.json().refreshToken).toBeUndefined();
    const cookie = response.cookies.find((c) => c.name === REFRESH_COOKIE);
    expect(cookie).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      path: '/api/v1/auth',
    });

    const renewed = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { 'x-client': 'web', origin: 'http://localhost:8081' },
      cookies: { [REFRESH_COOKIE]: cookie!.value },
    });
    expect(renewed.statusCode).toBe(200);
    expect(renewed.cookies.find((c) => c.name === REFRESH_COOKIE)?.value).not.toBe(cookie!.value);
  });

  it('cookie vindo de outra origem é ignorado (proteção CSRF)', async () => {
    const user = await createUser(ctx);
    const response = await login(
      { email: user.email, password: user.password },
      { client: 'web', ip: '10.25.0.1' },
    );
    const cookie = response.cookies.find((c) => c.name === REFRESH_COOKIE)!;
    const forged = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { 'x-client': 'web', origin: 'https://site-malicioso.test' },
      cookies: { [REFRESH_COOKIE]: cookie.value },
    });
    expect(forged.statusCode).toBe(401);
  });
});

describe('POST /api/v1/auth/refresh (H02: continua logado em até 30 dias)', () => {
  it('troca por um novo par e o token antigo deixa de valer', async () => {
    const user = await createUser(ctx);
    const first = await refresh(user.refreshToken);
    expect(first.statusCode).toBe(200);
    const next = first.json();
    expect(next.refreshToken).not.toBe(user.refreshToken);
    expect((await me(next.accessToken)).statusCode).toBe(200);
  });

  it('reuso de um token já trocado revoga a sessão inteira (roubo detectado)', async () => {
    const user = await createUser(ctx);
    const rotated = (await refresh(user.refreshToken)).json();
    expect((await refresh(user.refreshToken)).statusCode).toBe(401);
    // O token novo, da mesma família, também foi revogado.
    expect((await refresh(rotated.refreshToken)).statusCode).toBe(401);
  });

  it('token vencido ou inventado não renova', async () => {
    const user = await createUser(ctx);
    await ctx.database.db
      .update(refreshTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(refreshTokens.userId, user.id));
    expect((await refresh(user.refreshToken)).statusCode).toBe(401);
    expect((await refresh('x'.repeat(43))).statusCode).toBe(401);
    const empty = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/refresh' });
    expect(empty.statusCode).toBe(401);
  });
});

describe('POST /api/v1/auth/logout e rotas protegidas (H02)', () => {
  it('sair revoga a sessão no servidor e limpa o cookie', async () => {
    const user = await createUser(ctx);
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(user.accessToken),
      payload: { refreshToken: user.refreshToken },
    });
    expect(response.statusCode).toBe(204);
    expect(response.cookies.find((c) => c.name === REFRESH_COOKIE)?.value).toBe('');
    expect((await refresh(user.refreshToken)).statusCode).toBe(401);
  });

  it('sem token, com token inválido ou de conta apagada: 401', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/api/v1/me' })).statusCode).toBe(401);
    expect((await me('lixo')).statusCode).toBe(401);
    const user = await createUser(ctx);
    await ctx.database.db.delete(users).where(eq(users.id, user.id));
    expect((await me(user.accessToken)).statusCode).toBe(401);
    const logout = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/logout' });
    expect(logout.statusCode).toBe(401);
  });
});
