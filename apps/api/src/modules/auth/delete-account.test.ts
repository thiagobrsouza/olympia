import { TERMS_VERSION, todayInSaoPaulo } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from '../../../test/helpers.ts';
import { bornYearsAgo } from '../../../test/dates.ts';

let ctx: TestContext;
type User = Awaited<ReturnType<typeof createUser>>;
const today = todayInSaoPaulo();

beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const call = (
  user: User,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });

/** Pessoa com um pouco de tudo: perfil, check-ins, diário, água, alimentos, refeições e treinos. */
async function personWithEverything() {
  const user = await createUser(ctx);
  await call(user, 'PUT', '/profile', {
    sex: 'female',
    birthDate: bornYearsAgo(28),
    heightCm: 165,
    weightKg: 62,
    measurements: { waistCm: 70 },
    activityLevel: 'light',
    goal: 'maintain',
  });
  await call(user, 'POST', '/profile/targets/auto');
  await call(user, 'POST', '/check-ins', { weightKg: 61.5 });
  const food = (
    await call(user, 'POST', '/foods', {
      name: 'Bolo da vó',
      unit: 'g',
      servingSize: 80,
      kcal100: 350,
      protein100: 5,
      carbs100: 50,
      fat100: 14,
    })
  ).json();
  await call(user, 'PUT', `/food-logs/${randomUUID()}`, {
    date: today,
    meal: 'snack',
    foodId: food.id,
    quantity: 80,
  });
  await call(user, 'PUT', `/water-logs/${randomUUID()}`, { date: today, amountMl: 300 });
  await call(user, 'POST', '/meal-templates', {
    name: 'Lanche',
    items: [{ foodId: food.id, quantity: 80 }],
  });
  const exercise = (
    await call(user, 'POST', '/exercises', { name: 'Supino', type: 'strength', met: 3.5 })
  ).json();
  await call(user, 'PUT', `/workouts/${randomUUID()}`, {
    date: today,
    durationMin: 40,
    exercises: [{ exerciseId: exercise.id, sets: [{ reps: 10, loadKg: 20 }] }],
  });
  await call(user, 'POST', '/me/consents', { kind: 'terms', version: TERMS_VERSION });
  return user;
}

/** Linhas que ainda apontam para a pessoa, em toda tabela com user_id ou owner_id. */
async function leftovers(userId: string) {
  const columns = await ctx.database.db.execute<{ table_name: string; column_name: string }>(sql`
    select table_name, column_name from information_schema.columns
    where table_schema = 'public' and column_name in ('user_id', 'owner_id')
  `);
  const found: Record<string, number> = {};
  for (const { table_name, column_name } of columns) {
    const [row] = await ctx.database.db.execute<{ count: number }>(
      sql`select count(*)::int as count from ${sql.identifier(table_name)} where ${sql.identifier(column_name)} = ${userId}`,
    );
    found[table_name] = row!.count;
  }
  const [user] = await ctx.database.db.execute<{ count: number }>(
    sql`select count(*)::int as count from users where id = ${userId}`,
  );
  found.users = user!.count;
  return found;
}

describe('H17: excluir minha conta e meus dados', () => {
  it('com a senha certa apaga tudo, encerra a sessão e avisa por e-mail', async () => {
    const user = await personWithEverything();
    const before = await leftovers(user.id);
    // O teste só prova algo se a pessoa tinha dados em várias tabelas.
    expect(Object.values(before).filter((count) => count > 0).length).toBeGreaterThanOrEqual(10);

    const sent = ctx.mailer.outbox.length;
    const response = await call(user, 'DELETE', '/me', { password: user.password });
    expect(response.statusCode).toBe(204);

    const after = await leftovers(user.id);
    expect(
      Object.values(after).every((count) => count === 0),
      JSON.stringify(after),
    ).toBe(true);
    expect(ctx.mailer.outbox.length).toBe(sent + 1);
    expect(ctx.mailer.outbox.at(-1)).toMatchObject({
      to: user.email,
      subject: 'Sua conta no Olympia foi excluída',
    });

    // Entrar de novo é como uma conta que não existe.
    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: user.email, password: user.password },
    });
    expect(login.statusCode).toBe(401);
    expect((await call(user, 'GET', '/me')).statusCode).toBe(401);
    const refresh = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      headers: { 'x-client': 'native' },
      payload: { refreshToken: user.refreshToken },
    });
    expect(refresh.statusCode).toBe(401);
  });

  it('com a senha errada nada é apagado', async () => {
    const user = await personWithEverything();
    const before = await leftovers(user.id);
    const response = await call(user, 'DELETE', '/me', { password: 'senha-errada-1' });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({
      code: 'wrong_password',
      detail: 'Senha incorreta. Nada foi apagado.',
    });
    expect(await leftovers(user.id)).toEqual(before);

    const empty = await call(user, 'DELETE', '/me', { password: '' });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().errors[0].message).toBe('Informe sua senha.');
  });

  it('conta sem senha (só Google) pede novo login no Google', async () => {
    const user = await createUser(ctx);
    await ctx.database.db.execute(sql`update users set password_hash = null where id = ${user.id}`);
    const response = await call(user, 'DELETE', '/me', { password: 'qualquer-coisa' });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('google_reauth_required');
  });
});

describe('Aceites (ADR-017)', () => {
  it('registra o aceite da versão vigente e recusa versão antiga', async () => {
    const user = await createUser(ctx);
    const accepted = await call(user, 'POST', '/me/consents', {
      kind: 'health_data',
      version: TERMS_VERSION,
    });
    expect(accepted.statusCode).toBe(201);
    const consents = (await call(user, 'GET', '/me')).json().consents;
    expect(consents.filter((c: { kind: string }) => c.kind === 'health_data')).toHaveLength(2);

    const old = await call(user, 'POST', '/me/consents', { kind: 'terms', version: '2020-01-01' });
    expect(old.statusCode).toBe(400);
    expect(old.json().errors[0].message).toBe('Esta versão dos termos não está mais em vigor.');
  });
});
