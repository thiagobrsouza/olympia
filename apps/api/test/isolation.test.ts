import { todayInSaoPaulo } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from './helpers.ts';
import { expectIsolated, uncoveredRoutes, type IsolationCase, type TestUser } from './isolation.ts';

const today = todayInSaoPaulo();
/**
 * Corpos dos PUT/POST com um alimento oficial. O id do alimento só existe depois que o
 * banco sobe, então o create() de cada caso preenche estes objetos antes das requisições.
 */
const foodLogBody = { date: today, meal: 'lunch', foodId: '', quantity: 100 };
const templateBody = { name: 'Café', items: [{ foodId: '', quantity: 100 }] };
const logTemplateBody = { date: today, meal: 'breakfast', ids: [randomUUID()] };
const workoutBody = {
  date: today,
  durationMin: 30,
  exercises: [{ exerciseId: '', sets: [{ reps: 10, loadKg: 20 }] }],
};

/** Exercício da dona (e perfil com peso, para o gasto do treino). */
async function ownerExercise(ctx: TestContext, owner: TestUser) {
  await ctx.app.inject({
    method: 'PUT',
    url: '/api/v1/profile',
    headers: bearer(owner.accessToken),
    payload: {
      sex: 'female',
      birthDate: '1990-01-01',
      heightCm: 165,
      weightKg: 60,
      activityLevel: 'light',
      goal: 'maintain',
    },
  });
  const response = await ctx.app.inject({
    method: 'POST',
    url: '/api/v1/exercises',
    headers: bearer(owner.accessToken),
    payload: { name: 'Supino', type: 'strength', met: 3.5 },
  });
  const id = response.json().id as string;
  workoutBody.exercises[0]!.exerciseId = id;
  return id;
}

async function officialFoodId(ctx: TestContext, user: TestUser) {
  const response = await ctx.app.inject({
    method: 'GET',
    url: '/api/v1/foods?scope=official&pageSize=1',
    headers: bearer(user.accessToken),
  });
  const id = response.json().items[0].id as string;
  foodLogBody.foodId = id;
  templateBody.items[0]!.foodId = id;
  return id;
}

/** PUT com ID gerado no app (consumo, água): cria para a dona e devolve o id. */
const putCreate =
  (path: string, body: () => object) => async (ctx: TestContext, owner: TestUser) => {
    await officialFoodId(ctx, owner);
    const id = randomUUID();
    await ctx.app.inject({
      method: 'PUT',
      url: `/api/v1/${path}/${id}`,
      headers: bearer(owner.accessToken),
      payload: body(),
    });
    return id;
  };

/** Registro de recursos com rotas /:id. Cada funcionalidade nova com :id entra aqui. */
const ISOLATION_CASES: IsolationCase[] = [
  {
    resource: 'alimento próprio',
    create: async (ctx, owner) => {
      const response = await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/foods',
        headers: bearer(owner.accessToken),
        payload: {
          name: 'Bolo da vó',
          unit: 'g',
          servingSize: 80,
          kcal100: 350,
          protein100: 5,
          carbs100: 50,
          fat100: 14,
        },
      });
      return response.json().id;
    },
    routes: [
      { method: 'GET', url: '/api/v1/foods/:id' },
      { method: 'PATCH', url: '/api/v1/foods/:id', payload: { name: 'Bolo da Ana' } },
      { method: 'DELETE', url: '/api/v1/foods/:id' },
    ],
  },
  {
    resource: 'consumo',
    create: putCreate('food-logs', () => foodLogBody),
    routes: [
      { method: 'PUT', url: '/api/v1/food-logs/:id', payload: foodLogBody },
      { method: 'DELETE', url: '/api/v1/food-logs/:id' },
    ],
  },
  {
    resource: 'água',
    create: putCreate('water-logs', () => ({ date: today, amountMl: 300 })),
    routes: [
      { method: 'PUT', url: '/api/v1/water-logs/:id', payload: { date: today, amountMl: 500 } },
      { method: 'DELETE', url: '/api/v1/water-logs/:id' },
    ],
  },
  {
    resource: 'refeição padrão',
    create: async (ctx, owner) => {
      await officialFoodId(ctx, owner);
      const response = await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/meal-templates',
        headers: bearer(owner.accessToken),
        payload: templateBody,
      });
      logTemplateBody.ids = [randomUUID()];
      return response.json().id;
    },
    routes: [
      { method: 'GET', url: '/api/v1/meal-templates/:id' },
      { method: 'PUT', url: '/api/v1/meal-templates/:id', payload: templateBody },
      { method: 'POST', url: '/api/v1/meal-templates/:id/log', payload: logTemplateBody },
      { method: 'DELETE', url: '/api/v1/meal-templates/:id' },
    ],
  },
  {
    resource: 'exercício',
    create: ownerExercise,
    routes: [
      { method: 'GET', url: '/api/v1/exercises/:id' },
      { method: 'GET', url: '/api/v1/exercises/:id/history' },
      { method: 'PATCH', url: '/api/v1/exercises/:id', payload: { met: 4 } },
      { method: 'DELETE', url: '/api/v1/exercises/:id' },
    ],
  },
  {
    resource: 'treino',
    create: async (ctx, owner) => {
      await ownerExercise(ctx, owner);
      const id = randomUUID();
      await ctx.app.inject({
        method: 'PUT',
        url: `/api/v1/workouts/${id}`,
        headers: bearer(owner.accessToken),
        payload: workoutBody,
      });
      return id;
    },
    routes: [
      { method: 'GET', url: '/api/v1/workouts/:id' },
      { method: 'PUT', url: '/api/v1/workouts/:id', payload: workoutBody },
      { method: 'DELETE', url: '/api/v1/workouts/:id' },
    ],
  },
  {
    resource: 'check-in',
    create: async (ctx, owner) => {
      await ownerExercise(ctx, owner);
      const response = await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/check-ins',
        headers: bearer(owner.accessToken),
        payload: { weightKg: 59 },
      });
      return response.json().checkIn.id;
    },
    routes: [
      { method: 'GET', url: '/api/v1/check-ins/:id' },
      { method: 'PATCH', url: '/api/v1/check-ins/:id', payload: { weightKg: 58 } },
      { method: 'DELETE', url: '/api/v1/check-ins/:id' },
    ],
  },
];

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

describe('isolamento por usuário (ADR-008/009)', () => {
  it('toda rota com :id está coberta por um caso de isolamento', () => {
    expect(uncoveredRoutes(ctx, ISOLATION_CASES)).toEqual([]);
  });

  it.each(ISOLATION_CASES.map((c) => [c.resource, c] as const))(
    '%s: outra pessoa recebe 404',
    async (_name, isolationCase) => {
      await expectIsolated(ctx, isolationCase);
    },
  );

  it('GET /me devolve só os dados de quem está logado', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const response = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: bearer(bia.accessToken),
    });
    expect(response.json().id).toBe(bia.id);
    expect(response.body).not.toContain(ana.email);
  });

  it('perfil e metas: cada pessoa vê e altera só os próprios', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const profile = {
      sex: 'female',
      birthDate: '1990-03-15',
      heightCm: 165,
      weightKg: 61,
      activityLevel: 'light',
      goal: 'maintain',
    };
    await ctx.app.inject({
      method: 'PUT',
      url: '/api/v1/profile',
      headers: bearer(ana.accessToken),
      payload: profile,
    });
    const asBia = (method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) =>
      ctx.app.inject({
        method,
        url: `/api/v1${url}`,
        headers: bearer(bia.accessToken),
        ...(payload ? { payload } : {}),
      });
    expect((await asBia('GET', '/profile')).statusCode).toBe(404);
    const targets = { kcal: 1800, proteinG: 100, carbsG: 200, fatG: 60, waterMl: 2000 };
    expect((await asBia('PUT', '/profile/targets', targets)).statusCode).toBe(404);
    expect((await asBia('POST', '/profile/targets/auto')).statusCode).toBe(404);

    const own = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/profile',
      headers: bearer(ana.accessToken),
    });
    expect(own.json()).toMatchObject({ heightCm: 165, weightKg: 61, targetsMode: 'auto' });
  });

  it('sair com o refresh token de outra pessoa não encerra a sessão dela', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const logout = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(bia.accessToken),
      payload: { refreshToken: ana.refreshToken },
    });
    expect(logout.statusCode).toBe(204);
    const refresh = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: ana.refreshToken },
    });
    expect(refresh.statusCode).toBe(200);
  });
});

describe('helper de isolamento', () => {
  it('acusa rota com :id sem caso e valida um recurso de exemplo', async () => {
    const local = await createTestApp();
    // Rota de exemplo que respeita a posse do recurso: só a dona vê.
    const owners = new Map<string, string>();
    local.app.get('/_test/notes/:id', async (request, reply) => {
      const { id } = request.params as { id: string };
      const header = request.headers.authorization ?? '';
      const userId = await (async () => {
        const me = await local.app.inject({
          method: 'GET',
          url: '/api/v1/me',
          headers: { authorization: header },
        });
        return me.statusCode === 200 ? (me.json().id as string) : null;
      })();
      if (!userId || owners.get(id) !== userId) return reply.code(404).send();
      return { id };
    });
    const exampleCase: IsolationCase = {
      resource: 'nota de exemplo',
      create: async (_ctx, owner) => {
        const id = crypto.randomUUID();
        owners.set(id, owner.id);
        return id;
      },
      routes: [{ method: 'GET', url: '/_test/notes/:id' }],
    };
    expect(uncoveredRoutes(local, ISOLATION_CASES)).toEqual(['GET /_test/notes/:id']);
    expect(uncoveredRoutes(local, [...ISOLATION_CASES, exampleCase])).toEqual([]);
    await expectIsolated(local, exampleCase);
    await local.close();
  });
});
