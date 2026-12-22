import { todayInSaoPaulo } from '@olympia/shared';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from '../../../test/helpers.ts';
import { checkIns, profiles } from '../../db/schema.ts';
import { createFieldCipher, DecryptionError } from '../../lib/security/field-cipher.ts';
import { randomBytes } from 'node:crypto';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

/** Nascimento para ter exatamente `age` anos hoje. */
const bornYearsAgo = (age: number) => {
  const [year] = todayInSaoPaulo().split('-');
  return `${Number(year) - age}-01-01`;
};

/** Dados do exemplo da H06: homem, 30 anos, 180 cm, 80 kg, moderado. */
const h06 = (overrides: Record<string, unknown> = {}) => ({
  sex: 'male',
  birthDate: bornYearsAgo(30),
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderate',
  ...overrides,
});

type User = Awaited<ReturnType<typeof createUser>>;
const call = (user: User, method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });
const step = async (user: User) => (await call(user, 'GET', '/me')).json().onboardingStep;

describe('H05: meus dados (onboarding)', () => {
  it('passo 1 salva os dados, cria o primeiro check-in e segue para o objetivo', async () => {
    const user = await createUser(ctx);
    expect(await step(user)).toBe('profile');
    expect((await call(user, 'GET', '/profile')).statusCode).toBe(404);

    const response = await call(user, 'PUT', '/profile', h06({ measurements: { waistCm: 85 } }));
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      sex: 'male',
      heightCm: 180,
      weightKg: 80,
      goal: null,
      targets: null,
      bmr: 1780,
      onboardingStep: 'goal',
      lastCheckInDate: todayInSaoPaulo(),
      checkInDue: false,
    });
    expect(await step(user)).toBe('goal');
    const rows = await ctx.database.db.select().from(checkIns).where(eq(checkIns.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.measurementsEnc).not.toBeNull();
  });

  it.each([
    ['altura fora da faixa', { heightCm: 99 }, 'heightCm'],
    ['peso fora da faixa', { weightKg: 301 }, 'weightKg'],
    ['menor de 18 anos', { birthDate: bornYearsAgo(17) }, 'birthDate'],
    ['acima de 120 anos', { birthDate: bornYearsAgo(121) }, 'birthDate'],
    ['medida fora da faixa', { measurements: { bodyFatPct: 80 } }, 'measurements.bodyFatPct'],
  ])('recusa %s com erro no campo', async (_case, change, field) => {
    const user = await createUser(ctx);
    const response = await call(user, 'PUT', '/profile', h06(change));
    expect(response.statusCode).toBe(400);
    expect(response.json().errors.map((e: { field: string }) => e.field)).toContain(field);
    expect(await step(user)).toBe('profile');
  });

  it('o primeiro preenchimento exige o peso', async () => {
    const user = await createUser(ctx);
    const response = await call(user, 'PUT', '/profile', h06({ weightKg: undefined }));
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('weight_required');
  });

  it('voltar ao passo 1 durante o onboarding corrige o primeiro check-in', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06());
    const response = await call(user, 'PUT', '/profile', h06({ weightKg: 82.5 }));
    expect(response.json()).toMatchObject({ weightKg: 82.5, onboardingStep: 'goal' });
    const rows = await ctx.database.db.select().from(checkIns).where(eq(checkIns.userId, user.id));
    expect(rows).toHaveLength(1);
  });

  it('editar os dados no perfil recalcula as metas automáticas', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06({ goal: 'maintain' }));
    await call(user, 'POST', '/profile/targets/auto');
    const response = await call(
      user,
      'PUT',
      '/profile',
      h06({ weightKg: undefined, activityLevel: 'sedentary', goal: 'maintain' }),
    );
    expect(response.json()).toMatchObject({ onboardingStep: 'done', targets: { kcal: 2136 } });
  });

  it('depois do onboarding, peso só muda por check-in', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06({ goal: 'maintain' }));
    await call(user, 'POST', '/profile/targets/auto');
    const response = await call(user, 'PUT', '/profile', h06({ goal: 'maintain' }));
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('weight_by_check_in');
  });
});

describe('H06: objetivo e metas', () => {
  it('reproduz o exemplo da H06 e conclui o onboarding', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06());
    const goal = await call(user, 'PUT', '/profile', h06({ goal: 'maintain' }));
    expect(goal.json()).toMatchObject({
      onboardingStep: 'targets',
      targetsMode: 'auto',
      targets: { kcal: 2759, proteinG: 128, fatG: 77, carbsG: 389, waterMl: 2800 },
    });
    expect(await step(user)).toBe('targets');

    const done = await call(user, 'POST', '/profile/targets/auto');
    expect(done.json().onboardingStep).toBe('done');
    expect(await step(user)).toBe('done');
  });

  it('metas manuais ficam fixadas e não são recalculadas; um toque volta ao automático', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06({ goal: 'maintain' }));
    const manual = { kcal: 2500, proteinG: 150, carbsG: 300, fatG: 70, waterMl: 3000 };
    const fixed = await call(user, 'PUT', '/profile/targets', manual);
    expect(fixed.json()).toMatchObject({
      targetsMode: 'manual',
      targets: manual,
      onboardingStep: 'done',
    });

    const edited = await call(user, 'PUT', '/profile', h06({ weightKg: undefined, goal: 'lose' }));
    expect(edited.json().targets).toEqual(manual);

    const auto = await call(user, 'POST', '/profile/targets/auto');
    expect(auto.json()).toMatchObject({ targetsMode: 'auto', targets: { kcal: 2207 } });
  });

  it('meta abaixo da TMB pede confirmação antes de gravar', async () => {
    const user = await createUser(ctx);
    await call(user, 'PUT', '/profile', h06({ goal: 'lose' }));
    const low = { kcal: 1500, proteinG: 150, carbsG: 120, fatG: 50, waterMl: 2800 };
    const refused = await call(user, 'PUT', '/profile/targets', low);
    expect(refused.statusCode).toBe(422);
    expect(refused.json().code).toBe('below_bmr');
    expect((await call(user, 'GET', '/profile')).json().targetsMode).toBe('auto');

    const confirmed = await call(user, 'PUT', '/profile/targets', {
      ...low,
      confirmBelowBmr: true,
    });
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json().targets.kcal).toBe(1500);
  });

  it('metas exigem perfil e objetivo', async () => {
    const user = await createUser(ctx);
    const targets = { kcal: 2000, proteinG: 100, carbsG: 200, fatG: 60, waterMl: 2000 };
    expect((await call(user, 'PUT', '/profile/targets', targets)).statusCode).toBe(404);
    expect((await call(user, 'POST', '/profile/targets/auto')).statusCode).toBe(404);
    await call(user, 'PUT', '/profile', h06());
    const noGoal = await call(user, 'PUT', '/profile/targets', targets);
    expect(noGoal.statusCode).toBe(409);
    expect(noGoal.json().code).toBe('goal_required');
    expect((await call(user, 'POST', '/profile/targets/auto')).statusCode).toBe(409);
  });

  it('rotas de perfil exigem sessão', async () => {
    const response = await ctx.app.inject({ method: 'GET', url: '/api/v1/profile' });
    expect(response.statusCode).toBe(401);
  });
});

describe('T023: dados de saúde cifrados no banco', () => {
  it('o banco guarda sexo, nascimento, peso e medidas ilegíveis sem a chave', async () => {
    const user = await createUser(ctx);
    const birthDate = bornYearsAgo(30);
    await call(user, 'PUT', '/profile', h06({ birthDate, measurements: { waistCm: 85.5 } }));

    const [profile] = await ctx.database.sql<
      { sex_enc: Buffer; birth_date_enc: Buffer }[]
    >`select sex_enc, birth_date_enc from profiles where user_id = ${user.id}`;
    const [checkIn] = await ctx.database.sql<
      { weight_kg_enc: Buffer; measurements_enc: Buffer }[]
    >`select weight_kg_enc, measurements_enc from check_ins where user_id = ${user.id}`;
    const stored = [
      profile!.sex_enc,
      profile!.birth_date_enc,
      checkIn!.weight_kg_enc,
      checkIn!.measurements_enc,
    ];
    for (const plain of ['male', birthDate, '80', '85.5', 'waistCm']) {
      for (const value of stored) expect(value.toString('latin1')).not.toContain(plain);
    }

    const otherKey = createFieldCipher(randomBytes(32));
    for (const value of stored) expect(() => otherKey.decrypt(value)).toThrow(DecryptionError);

    // A exclusão da conta apaga perfil e check-ins (cascata).
    const { users } = await import('../../db/schema.ts');
    await ctx.database.db.delete(users).where(eq(users.id, user.id));
    expect(
      await ctx.database.db.select().from(profiles).where(eq(profiles.userId, user.id)),
    ).toEqual([]);
    expect(
      await ctx.database.db.select().from(checkIns).where(eq(checkIns.userId, user.id)),
    ).toEqual([]);
  });
});
