// H03: recuperar a senha por link de uso único (30 min) que encerra todas as sessões.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  createUser,
  tokenFromMail,
  uniqueEmail,
  type TestContext,
} from '../../../test/helpers.ts';
import { emailTokens } from '../../db/schema.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const forgot = (email: string, ip = '10.30.0.1') =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/forgot-password',
    payload: { email },
    remoteAddress: ip,
  });
const reset = (token: string, password: string) =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/reset-password',
    payload: { token, password },
  });
const login = (email: string, password: string) =>
  ctx.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password },
    remoteAddress: '10.30.9.9',
  });

describe('recuperar a senha (H03)', () => {
  it('sempre a mesma mensagem; só quem tem conta recebe o link', async () => {
    const user = await createUser(ctx);
    const known = await forgot(user.email);
    const unknownEmail = uniqueEmail('ninguem');
    const unknown = await forgot(unknownEmail);
    expect(known.statusCode).toBe(202);
    expect(unknown.json()).toEqual(known.json());
    expect(ctx.mailer.lastTo(user.email)?.text).toMatch(
      /http:\/\/app\.test\/reset-password\?token=/,
    );
    expect(ctx.mailer.lastTo(unknownEmail)).toBeUndefined();
  });

  it('link válido troca a senha, encerra todas as sessões e entra com a nova', async () => {
    const user = await createUser(ctx);
    await forgot(user.email, '10.31.0.1');
    const token = tokenFromMail(ctx.mailer.lastTo(user.email)?.text);

    expect((await reset(token, 'nova-senha-123')).statusCode).toBe(204);
    const oldSession = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: user.refreshToken },
    });
    expect(oldSession.statusCode).toBe(401);
    expect((await login(user.email, user.password)).statusCode).toBe(401);
    expect((await login(user.email, 'nova-senha-123')).statusCode).toBe(200);
  });

  it('link já usado ou vencido: "Esse link expirou"', async () => {
    const user = await createUser(ctx);
    await forgot(user.email, '10.32.0.1');
    const token = tokenFromMail(ctx.mailer.lastTo(user.email)?.text);
    await reset(token, 'nova-senha-123');
    const reused = await reset(token, 'outra-senha-123');
    expect(reused.statusCode).toBe(400);
    expect(reused.json()).toMatchObject({
      code: 'link_expired',
      detail: 'Esse link expirou ou já foi usado. Peça outro, por favor.',
    });

    await forgot(user.email, '10.32.0.1');
    const second = tokenFromMail(ctx.mailer.lastTo(user.email)?.text);
    await ctx.database.db
      .update(emailTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(emailTokens.userId, user.id));
    expect((await reset(second, 'outra-senha-123')).statusCode).toBe(400);
  });

  it('nova senha fraca é recusada sem gastar o link', async () => {
    const user = await createUser(ctx);
    await forgot(user.email, '10.33.0.1');
    const token = tokenFromMail(ctx.mailer.lastTo(user.email)?.text);
    expect((await reset(token, 'curta')).statusCode).toBe(400);
    expect((await reset(token, 'agora-sim-123')).statusCode).toBe(204);
  });

  it('5 pedidos para o mesmo e-mail e IP em 15 min: 429', async () => {
    const email = uniqueEmail();
    for (let i = 0; i < 5; i++) expect((await forgot(email, '10.34.0.1')).statusCode).toBe(202);
    expect((await forgot(email, '10.34.0.1')).statusCode).toBe(429);
  });
});
