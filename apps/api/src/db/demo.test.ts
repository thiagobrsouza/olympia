// Dados de exemplo (H19): conta demo completa em dev e nada em produção.
import { createFieldCipher } from '../lib/security/field-cipher.ts';
import { and, countDistinct, eq, isNotNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  bearer,
  createTestApp,
  testConfig,
  uniqueEmail,
  uniqueIp,
  type TestContext,
} from '../../test/helpers.ts';
import { DEMO_DAYS, seedDemo } from './demo.ts';
import { foodLogs, foods, users, waterLogs, workouts } from './schema.ts';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const cipher = createFieldCipher(testConfig().encryptionKey);

describe('Dados de exemplo (H19)', () => {
  it(
    'cria a conta demo com 30+ dias de registros, 2 check-ins, alimentos, refeição, exercícios e treinos',
    { timeout: 120_000 },
    async () => {
      const credentials = { email: uniqueEmail('demo'), password: 'demo-senha-1' };
      const { userId } = await seedDemo({
        database: ctx.database,
        cipher,
        credentials,
        env: 'development',
      });
      const { db } = ctx.database;

      const login = await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: credentials,
        remoteAddress: uniqueIp(),
      });
      expect(login.statusCode).toBe(200);
      const auth = bearer(login.json().accessToken);
      const get = async (url: string) =>
        (await ctx.app.inject({ method: 'GET', url: `/api/v1${url}`, headers: auth })).json();

      const [dayCount] = await db
        .select({ days: countDistinct(foodLogs.date) })
        .from(foodLogs)
        .where(eq(foodLogs.userId, userId));
      expect(dayCount?.days).toBe(DEMO_DAYS);
      expect(DEMO_DAYS).toBeGreaterThanOrEqual(30);
      const [waterCount] = await db
        .select({ waterDays: countDistinct(waterLogs.date) })
        .from(waterLogs)
        .where(eq(waterLogs.userId, userId));
      expect(waterCount?.waterDays).toBe(DEMO_DAYS);
      const workoutRows = await db.select().from(workouts).where(eq(workouts.userId, userId));
      expect(workoutRows.length).toBeGreaterThanOrEqual(15);

      const checkIns = await get('/check-ins');
      expect(checkIns).toHaveLength(2);
      expect(checkIns[0].sinceFirst.weightKg).toBe(-1.5);

      const profile = await get('/profile');
      expect(profile).toMatchObject({ onboardingStep: 'done', goal: 'lose', weightKg: 66.9 });
      const own = await db
        .select()
        .from(foods)
        .where(and(eq(foods.ownerId, userId), isNotNull(foods.ownerId)));
      expect(own.map((food) => food.name).sort()).toEqual([
        'Granola caseira',
        'Iogurte natural (rótulo)',
      ]);
      expect(await get('/meal-templates')).toHaveLength(1);
      expect(await get('/exercises')).toHaveLength(3);

      const today = await get(`/dashboard?date=${checkIns[0].date}`);
      expect(today.consumed.kcal).toBeGreaterThan(1000);
      expect(today.workouts.length + today.water.items.length).toBeGreaterThan(0);

      // Rodar de novo recria a conta, sem duplicar.
      await seedDemo({ database: ctx.database, cipher, credentials, env: 'development' });
      const accounts = await db.select().from(users).where(eq(users.email, credentials.email));
      expect(accounts).toHaveLength(1);
      expect(accounts[0]!.id).not.toBe(userId);
    },
  );

  it('em produção recusa e não cria nada', async () => {
    const credentials = { email: uniqueEmail('demo'), password: 'demo-senha-1' };
    await expect(
      seedDemo({ database: ctx.database, cipher, credentials, env: 'production' }),
    ).rejects.toThrow(/nunca entram em produção/);
    const accounts = await ctx.database.db
      .select()
      .from(users)
      .where(eq(users.email, credentials.email));
    expect(accounts).toEqual([]);
  });
});
