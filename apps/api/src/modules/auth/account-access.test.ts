// H22 (ADR-037): alterar nome, senha (com a atual) e e-mail (com confirmação no e-mail novo).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bearer,
  createTestApp,
  createUser,
  tokenFromMail,
  uniqueEmail,
  uniqueIp,
  type TestContext,
} from '../../../test/helpers.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const post = (url: string, accessToken: string | null, payload: unknown) =>
  ctx.app.inject({
    method: 'POST',
    url: `/api/v1${url}`,
    headers: accessToken ? bearer(accessToken) : {},
    payload: payload as Record<string, unknown>,
    remoteAddress: uniqueIp(),
  });
const refresh = (refreshToken: string) => post('/auth/refresh', null, { refreshToken });
const login = (email: string, password: string) => post('/auth/login', null, { email, password });
const me = (accessToken: string) =>
  ctx.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(accessToken) });

describe('alterar o nome (H22)', () => {
  it('muda o nome e devolve a conta; nome vazio é recusado', async () => {
    const user = await createUser(ctx);
    const changed = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: bearer(user.accessToken),
      payload: { name: '  Ana Clara  ' },
    });
    expect(changed.statusCode).toBe(200);
    expect(changed.json().name).toBe('Ana Clara');
    const empty = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/v1/me',
      headers: bearer(user.accessToken),
      payload: { name: ' ' },
    });
    expect(empty.statusCode).toBe(400);
  });
});

describe('alterar a senha (H22)', () => {
  it('senha atual errada: 403 e nada muda', async () => {
    const user = await createUser(ctx);
    const wrong = await post('/auth/change-password', user.accessToken, {
      currentPassword: 'errada-123',
      newPassword: 'nova-senha-123',
      refreshToken: user.refreshToken,
    });
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json().code).toBe('wrong_password');
    expect((await login(user.email, user.password)).statusCode).toBe(200);
  });

  it('sem a senha atual numa conta com senha: 400', async () => {
    const user = await createUser(ctx);
    const missing = await post('/auth/change-password', user.accessToken, {
      newPassword: 'nova-senha-123',
    });
    expect(missing.statusCode).toBe(400);
  });

  it('troca, mantém esta sessão, encerra as outras e avisa por e-mail', async () => {
    const user = await createUser(ctx);
    const other = (await login(user.email, user.password)).json<{ refreshToken: string }>();

    const changed = await post('/auth/change-password', user.accessToken, {
      currentPassword: user.password,
      newPassword: 'nova-senha-123',
      refreshToken: user.refreshToken,
    });
    expect(changed.statusCode).toBe(204);

    expect((await refresh(user.refreshToken)).statusCode).toBe(200);
    expect((await refresh(other.refreshToken)).statusCode).toBe(401);
    expect((await login(user.email, user.password)).statusCode).toBe(401);
    expect((await login(user.email, 'nova-senha-123')).statusCode).toBe(200);
    expect(ctx.mailer.lastTo(user.email)?.subject).toBe('Sua senha do Olympia foi alterada');
  });

  it('conta só com Google cria a primeira senha sem a atual', async () => {
    const token = `token-${randomUUID()}`;
    const email = uniqueEmail('google');
    ctx.google.identities[token] = { sub: randomUUID(), email, name: 'Bia Lima' };
    const session = (await post('/auth/google', null, { idToken: token })).json<{
      accessToken: string;
    }>();
    expect((await me(session.accessToken)).json().hasPassword).toBe(false);

    const created = await post('/auth/change-password', session.accessToken, {
      newPassword: 'minha-senha-1',
    });
    expect(created.statusCode).toBe(204);
    expect((await me(session.accessToken)).json().hasPassword).toBe(true);
    expect((await login(email, 'minha-senha-1')).statusCode).toBe(200);
  });
});

describe('alterar o e-mail (H22)', () => {
  it('só muda depois de confirmar o link no e-mail novo; o antigo recebe aviso', async () => {
    const user = await createUser(ctx);
    const newEmail = uniqueEmail('novo');
    const asked = await post('/me/email', user.accessToken, {
      newEmail,
      password: user.password,
    });
    expect(asked.statusCode).toBe(202);
    expect(ctx.mailer.lastTo(user.email)?.text).toContain(newEmail);
    expect((await me(user.accessToken)).json().email).toBe(user.email);

    const token = tokenFromMail(ctx.mailer.lastTo(newEmail)?.text);
    expect(ctx.mailer.lastTo(newEmail)?.text).toMatch(/http:\/\/app\.test\/confirm-email\?token=/);
    expect((await post('/auth/confirm-email-change', null, { token })).statusCode).toBe(204);
    expect((await me(user.accessToken)).json()).toMatchObject({
      email: newEmail,
      emailVerified: true,
    });
    expect((await login(newEmail, user.password)).statusCode).toBe(200);
    // Uso único.
    expect((await post('/auth/confirm-email-change', null, { token })).statusCode).toBe(400);
  });

  it('senha errada: 403; mesmo e-mail: 400; e-mail de outra conta: resposta igual e sem link', async () => {
    const user = await createUser(ctx);
    const taken = await createUser(ctx);
    expect(
      (await post('/me/email', user.accessToken, { newEmail: uniqueEmail(), password: 'x' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await post('/me/email', user.accessToken, { newEmail: user.email, password: user.password }))
        .statusCode,
    ).toBe(400);
    const before = ctx.mailer.lastTo(taken.email);
    const silent = await post('/me/email', user.accessToken, {
      newEmail: taken.email,
      password: user.password,
    });
    expect(silent.statusCode).toBe(202);
    expect(ctx.mailer.lastTo(taken.email)).toBe(before);
  });

  it('trocar a senha cancela um pedido de troca de e-mail pendente', async () => {
    const user = await createUser(ctx);
    const newEmail = uniqueEmail('novo');
    await post('/me/email', user.accessToken, { newEmail, password: user.password });
    const token = tokenFromMail(ctx.mailer.lastTo(newEmail)?.text);
    await post('/auth/change-password', user.accessToken, {
      currentPassword: user.password,
      newPassword: 'nova-senha-123',
      refreshToken: user.refreshToken,
    });
    expect((await post('/auth/confirm-email-change', null, { token })).statusCode).toBe(400);
  });

  it('conta só com Google não troca o e-mail', async () => {
    const token = `token-${randomUUID()}`;
    ctx.google.identities[token] = { sub: randomUUID(), email: uniqueEmail('g'), name: 'Bia' };
    const session = (await post('/auth/google', null, { idToken: token })).json<{
      accessToken: string;
    }>();
    const result = await post('/me/email', session.accessToken, {
      newEmail: uniqueEmail(),
      password: 'qualquer-1',
    });
    expect(result.statusCode).toBe(409);
  });
});
