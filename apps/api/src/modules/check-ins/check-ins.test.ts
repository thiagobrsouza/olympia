import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkIns } from '../../db/schema.ts';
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
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  payload?: object,
) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });

/** Pessoa do exemplo da H06 (80 kg, moderado, manter: 2.759 kcal), com cintura no 1º check-in. */
async function person() {
  const user = await createUser(ctx);
  await call(user, 'PUT', '/profile', {
    sex: 'male',
    birthDate: bornYearsAgo(30),
    heightCm: 180,
    weightKg: 80,
    measurements: { waistCm: 90 },
    activityLevel: 'moderate',
    goal: 'maintain',
  });
  await call(user, 'POST', '/profile/targets/auto');
  return user;
}

const list = async (user: User) =>
  (await call(user, 'GET', '/check-ins')).json<
    {
      id: string;
      date: string;
      weightKg: number;
      isFirst: boolean;
      sincePrevious: Record<string, number>;
      sinceFirst: Record<string, number>;
    }[]
  >();

describe('H16: check-in e evolução', () => {
  it('só com o peso é aceito, recalcula as metas automáticas e revisa a atividade', async () => {
    const user = await person();
    const before = (await call(user, 'GET', '/profile')).json();

    const created = await call(user, 'POST', '/check-ins', { weightKg: 76 });
    expect(created.statusCode).toBe(201);
    const body = created.json();
    expect(body.checkIn).toMatchObject({ date: today, weightKg: 76, measurements: null });
    expect(body.profile.weightKg).toBe(76);
    expect(body.profile.activityLevel).toBe('moderate');
    expect(body.profile.targets.kcal).toBeLessThan(before.targets.kcal);

    const active = await call(user, 'POST', '/check-ins', {
      weightKg: 76,
      activityLevel: 'very_active',
    });
    expect(active.json().profile.activityLevel).toBe('very_active');
    expect(active.json().profile.targets.kcal).toBeGreaterThan(body.profile.targets.kcal);
  });

  it('metas fixadas à mão não mudam com o check-in', async () => {
    const user = await person();
    await call(user, 'PUT', '/profile/targets', {
      kcal: 2500,
      proteinG: 150,
      carbsG: 280,
      fatG: 70,
      waterMl: 3000,
    });
    const response = await call(user, 'POST', '/check-ins', { weightKg: 70 });
    expect(response.json().profile.targets.kcal).toBe(2500);
    expect(response.json().profile.weightKg).toBe(70);
  });

  it('o aviso aparece com 30 dias e some com o novo check-in', async () => {
    const user = await person();
    const [first] = await list(user);
    await call(user, 'PATCH', `/check-ins/${first!.id}`, { date: shiftDate(today, -29) });
    expect((await call(user, 'GET', '/profile')).json().checkInDue).toBe(false);

    await call(user, 'PATCH', `/check-ins/${first!.id}`, { date: shiftDate(today, -30) });
    expect((await call(user, 'GET', '/profile')).json().checkInDue).toBe(true);
    expect((await call(user, 'GET', `/dashboard?date=${today}`)).json().checkInDue).toBe(true);

    await call(user, 'POST', '/check-ins', { weightKg: 79 });
    expect((await call(user, 'GET', '/profile')).json().checkInDue).toBe(false);
  });

  it('lista do mais recente com variação ao anterior e ao primeiro', async () => {
    const user = await person();
    const [first] = await list(user);
    await call(user, 'PATCH', `/check-ins/${first!.id}`, { date: shiftDate(today, -60) });
    await call(user, 'POST', '/check-ins', {
      date: shiftDate(today, -30),
      weightKg: 78.5,
      measurements: { waistCm: 88, bodyFatPct: 20 },
    });
    await call(user, 'POST', '/check-ins', { weightKg: 77.6, measurements: { waistCm: 87.5 } });

    const items = await list(user);
    expect(items.map((item) => [item.date, item.weightKg, item.isFirst])).toEqual([
      [today, 77.6, false],
      [shiftDate(today, -30), 78.5, false],
      [shiftDate(today, -60), 80, true],
    ]);
    expect(items[0]).toMatchObject({
      sincePrevious: { weightKg: -0.9, waistCm: -0.5 },
      sinceFirst: { weightKg: -2.4, waistCm: -2.5 },
    });
    expect(items[1]!.sinceFirst).toEqual({ weightKg: -1.5, waistCm: -2 });
    expect(items[2]).toMatchObject({ sincePrevious: {}, sinceFirst: {} });
    expect((await call(user, 'GET', `/check-ins/${items[1]!.id}`)).json()).toMatchObject({
      weightKg: 78.5,
      measurements: { waistCm: 88, bodyFatPct: 20 },
    });
  });

  it('editar e excluir recalculam; o primeiro só pode ser editado', async () => {
    const user = await person();
    const [first] = await list(user);
    const second = (await call(user, 'POST', '/check-ins', { weightKg: 70 })).json();
    expect(second.profile.weightKg).toBe(70);

    const deleteFirst = await call(user, 'DELETE', `/check-ins/${first!.id}`);
    expect(deleteFirst.statusCode).toBe(409);
    expect(deleteFirst.json().code).toBe('first_check_in');

    const edited = await call(user, 'PATCH', `/check-ins/${first!.id}`, {
      weightKg: 81,
      measurements: { hipCm: 100 },
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json().checkIn).toMatchObject({ weightKg: 81, measurements: { hipCm: 100 } });

    expect((await call(user, 'DELETE', `/check-ins/${second.checkIn.id}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', '/profile')).json().weightKg).toBe(81);
    expect((await call(user, 'GET', `/check-ins/${second.checkIn.id}`)).statusCode).toBe(404);
    expect((await call(user, 'DELETE', `/check-ins/${second.checkIn.id}`)).statusCode).toBe(404);
    expect((await call(user, 'PATCH', `/check-ins/${randomUUID()}`, {})).statusCode).toBe(404);
  });

  it('peso e medidas ficam cifrados no banco', async () => {
    const user = await person();
    await call(user, 'POST', '/check-ins', { weightKg: 77.3, measurements: { calfCm: 37.7 } });
    const rows = await ctx.database.db.select().from(checkIns).where(eq(checkIns.userId, user.id));
    for (const row of rows) {
      const raw = Buffer.concat([row.weightKgEnc, row.measurementsEnc ?? Buffer.alloc(0)]);
      expect(raw.toString('latin1')).not.toMatch(/77\.3|37\.7|calfCm|80/);
    }
  });
});

describe('H15: medidas opcionais', () => {
  it('recusa medidas fora de faixa, data futura e check-in sem perfil', async () => {
    const user = await person();
    const waist = await call(user, 'POST', '/check-ins', {
      weightKg: 80,
      measurements: { waistCm: 5 },
    });
    expect(waist.statusCode).toBe(400);
    expect(waist.json().errors[0].message).toBe('Use um valor entre 10 e 300 cm.');
    const fat = await call(user, 'POST', '/check-ins', {
      weightKg: 80,
      measurements: { bodyFatPct: 1 },
    });
    expect(fat.json().errors[0].message).toBe('Use um valor entre 2 e 70 %.');
    const future = await call(user, 'POST', '/check-ins', {
      weightKg: 80,
      date: shiftDate(today, 1),
    });
    expect(future.json().errors[0].message).toBe('Escolha hoje ou um dia anterior.');

    const newcomer = await createUser(ctx);
    const noProfile = await call(newcomer, 'POST', '/check-ins', { weightKg: 80 });
    expect(noProfile.statusCode).toBe(409);
    expect(noProfile.json().code).toBe('profile_required');
    expect((await call(newcomer, 'GET', '/check-ins')).json()).toEqual([]);
  });
});
