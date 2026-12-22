// H01: criar conta com e-mail e senha. Cada critério de aceite vira um teste.
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createTestApp,
  registerBody,
  tokenFromMail,
  uniqueEmail,
  type TestContext,
} from '../../../test/helpers.ts';
import { consents, emailTokens, users } from '../../db/schema.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const register = (payload: Record<string, unknown>, ip = '10.0.0.1') =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload, remoteAddress: ip });

const findUser = async (email: string) =>
  (await ctx.database.db.select().from(users).where(eq(users.email, email)))[0];

describe('POST /api/v1/auth/register (H01)', () => {
  it('cria a conta com os dois aceites versionados e envia o e-mail de confirmação', async () => {
    const body = registerBody();
    const response = await register(body, '10.1.0.1');
    expect(response.statusCode).toBe(202);
    expect(response.json().message).toBe(
      'Se este e-mail puder ser usado, você vai receber um e-mail.',
    );

    const user = await findUser(body.email);
    expect(user?.name).toBe('Ana Souza');
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user?.emailVerifiedAt).toBeNull();
    const accepted = await ctx.database.db
      .select()
      .from(consents)
      .where(eq(consents.userId, user!.id));
    expect(accepted.map((c) => c.kind).sort()).toEqual(['health_data', 'terms']);
    expect(accepted.every((c) => c.version === body.termsVersion)).toBe(true);

    const mail = ctx.mailer.lastTo(body.email);
    expect(mail?.subject).toBe('Confirma seu e-mail no Olympia');
    expect(mail?.text).toMatch(/http:\/\/app\.test\/verify-email\?token=/);
    // O banco guarda só o hash do token, nunca o token.
    const [stored] = await ctx.database.db
      .select()
      .from(emailTokens)
      .where(eq(emailTokens.userId, user!.id));
    expect(stored?.tokenHash).not.toBe(tokenFromMail(mail?.text));
  });

  it('e-mail já cadastrado: mesma resposta genérica, nada gravado e nenhum e-mail novo', async () => {
    const body = registerBody();
    await register(body, '10.2.0.1');
    const sent = ctx.mailer.outbox.length;
    const again = await register(
      { ...body, name: 'Outra Pessoa', email: body.email.toUpperCase() },
      '10.2.0.2',
    );
    expect(again.statusCode).toBe(202);
    expect(again.json().message).toBe(
      'Se este e-mail puder ser usado, você vai receber um e-mail.',
    );
    expect((await findUser(body.email))?.name).toBe('Ana Souza');
    expect(ctx.mailer.outbox.length).toBe(sent);
  });

  it.each([
    ['acceptTerms', false],
    ['acceptHealthData', false],
    ['isAdult', false],
  ])('sem %s: recusa com o campo indicado e nada é gravado', async (field, value) => {
    const body = registerBody({ [field]: value });
    const response = await register(body, '10.3.0.1');
    expect(response.statusCode).toBe(400);
    expect(response.json().errors.map((e: { field: string }) => e.field)).toContain(field);
    expect(await findUser(body.email)).toBeUndefined();
  });

  it.each([
    ['password', '1234567', 'A senha precisa ter pelo menos 8 caracteres.'],
    ['email', 'ana@', 'Esse e-mail não parece válido.'],
  ])('%s inválido: erro ao lado do campo', async (field, value, message) => {
    const response = await register(registerBody({ [field]: value }), '10.4.0.1');
    expect(response.statusCode).toBe(400);
    expect(response.json().errors).toContainEqual({ field, message });
  });

  it('termos desatualizados pedem novo aceite', async () => {
    const response = await register(registerBody({ termsVersion: '2000-01-01' }), '10.5.0.1');
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('terms_outdated');
  });

  it('mais de 5 cadastros do mesmo IP em 15 min: 429 com mensagem clara', async () => {
    for (let i = 0; i < 5; i++) {
      expect((await register(registerBody(), '10.6.0.1')).statusCode).toBe(202);
    }
    const blocked = await register(registerBody(), '10.6.0.1');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().detail).toBe('Muitas tentativas, tenta de novo em 15 minutos.');
    expect((await register(registerBody(), '10.6.0.2')).statusCode).toBe(202);
  });
});

describe('confirmação de e-mail (H01)', () => {
  it('o link confirma o e-mail uma única vez', async () => {
    const body = registerBody();
    await register(body, '10.7.0.1');
    const token = tokenFromMail(ctx.mailer.lastTo(body.email)?.text);
    const verify = () =>
      ctx.app.inject({ method: 'POST', url: '/api/v1/auth/verify-email', payload: { token } });

    expect((await verify()).statusCode).toBe(204);
    expect((await findUser(body.email))?.emailVerifiedAt).toBeInstanceOf(Date);
    const reused = await verify();
    expect(reused.statusCode).toBe(400);
    expect(reused.json().code).toBe('link_expired');
  });

  it('link vencido (30 min) não confirma', async () => {
    const body = registerBody();
    await register(body, '10.8.0.1');
    const token = tokenFromMail(ctx.mailer.lastTo(body.email)?.text);
    const user = await findUser(body.email);
    await ctx.database.db
      .update(emailTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(emailTokens.userId, user!.id));
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      payload: { token },
    });
    expect(response.statusCode).toBe(400);
  });

  it('reenviar invalida o link anterior; e-mail desconhecido tem a mesma resposta', async () => {
    const body = registerBody();
    await register(body, '10.9.0.1');
    const first = tokenFromMail(ctx.mailer.lastTo(body.email)?.text);
    const resend = (email: string) =>
      ctx.app.inject({
        method: 'POST',
        url: '/api/v1/auth/resend-verification',
        payload: { email },
        remoteAddress: '10.9.0.2',
      });

    expect((await resend(body.email)).statusCode).toBe(202);
    const second = tokenFromMail(ctx.mailer.lastTo(body.email)?.text);
    expect(second).not.toBe(first);
    const old = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      payload: { token: first },
    });
    expect(old.statusCode).toBe(400);

    const unknown = await resend(uniqueEmail('ninguem'));
    expect(unknown.statusCode).toBe(202);
    expect(unknown.json()).toEqual((await resend(body.email)).json());
  });
});
