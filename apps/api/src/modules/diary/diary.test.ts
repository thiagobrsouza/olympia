import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from '../../../test/helpers.ts';
import { bornYearsAgo } from '../../../test/dates.ts';

let ctx: TestContext;
type User = Awaited<ReturnType<typeof createUser>>;
let rice: { id: string; kcal100: number };
let egg: { id: string };
const today = todayInSaoPaulo();
const yesterday = shiftDate(today, -1);

beforeAll(async () => {
  ctx = await createTestApp();
  const ana = await createUser(ctx);
  const search = async (q: string) =>
    (
      await ctx.app.inject({
        method: 'GET',
        url: `/api/v1/foods?scope=official&q=${encodeURIComponent(q)}`,
        headers: bearer(ana.accessToken),
      })
    ).json().items[0];
  rice = await search('arroz tipo 1 cozido');
  egg = await search('ovo galinha inteiro cozido');
});
afterAll(() => ctx.close());

const call = (
  user: User,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  url: string,
  payload?: object,
) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });

/** Pessoa com onboarding feito (exemplo da H06: 2.759 kcal, 2.800 ml). */
async function personWithTargets() {
  const user = await createUser(ctx);
  await call(user, 'PUT', '/profile', {
    sex: 'male',
    birthDate: bornYearsAgo(30),
    heightCm: 180,
    weightKg: 80,
    activityLevel: 'moderate',
    goal: 'maintain',
  });
  await call(user, 'POST', '/profile/targets/auto');
  return user;
}

const logFood = (user: User, id: string, body: Record<string, unknown> = {}) =>
  call(user, 'PUT', `/food-logs/${id}`, {
    date: today,
    meal: 'lunch',
    foodId: rice.id,
    quantity: 150,
    ...body,
  });

describe('H09: registrar o que comi', () => {
  it('registra com cópia dos nutrientes e repetir o envio não duplica', async () => {
    const user = await createUser(ctx);
    const id = randomUUID();
    const first = await logFood(user, id);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({
      id,
      date: today,
      meal: 'lunch',
      foodId: rice.id,
      foodName: 'Arroz, tipo 1, cozido',
      unit: 'g',
      quantity: 150,
      kcal: 192.39,
      proteinG: 3.78,
      carbsG: 42.09,
      fatG: 0.35,
      fiberG: 2.34,
    });
    const again = await logFood(user, id);
    expect(again.statusCode).toBe(200);
    const list = await call(user, 'GET', `/food-logs?date=${today}`);
    expect(list.json()).toHaveLength(1);
  });

  it('editar a quantidade recalcula; excluir tira do dia', async () => {
    const user = await createUser(ctx);
    const id = randomUUID();
    await logFood(user, id);
    const edited = await logFood(user, id, { quantity: 100, meal: 'dinner' });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toMatchObject({ quantity: 100, meal: 'dinner', kcal: 128.26 });
    expect((await call(user, 'DELETE', `/food-logs/${id}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', '/food-logs')).json()).toEqual([]);
    expect((await call(user, 'DELETE', `/food-logs/${id}`)).statusCode).toBe(404);
  });

  it('um dia anterior não mistura com hoje; o futuro é recusado', async () => {
    const user = await createUser(ctx);
    await logFood(user, randomUUID(), { date: yesterday });
    expect((await call(user, 'GET', `/food-logs?date=${yesterday}`)).json()).toHaveLength(1);
    expect((await call(user, 'GET', '/food-logs')).json()).toHaveLength(0);
    const future = await logFood(user, randomUUID(), { date: shiftDate(today, 1) });
    expect(future.statusCode).toBe(400);
    expect(future.json().errors[0]).toEqual({
      field: 'date',
      message: 'Escolha hoje ou um dia anterior.',
    });
  });

  it.each([0, -5, 5001])('quantidade %s é recusada e nada é gravado', async (quantity) => {
    const user = await createUser(ctx);
    expect((await logFood(user, randomUUID(), { quantity })).statusCode).toBe(400);
    expect((await call(user, 'GET', '/food-logs')).json()).toEqual([]);
  });

  it('alimento inexistente ou de outra pessoa dá 404', async () => {
    const ana = await createUser(ctx);
    const bia = await createUser(ctx);
    const created = await call(bia, 'POST', '/foods', {
      name: 'Bolo da Bia',
      unit: 'g',
      servingSize: 80,
      kcal100: 350,
      protein100: 5,
      carbs100: 50,
      fat100: 14,
    });
    const response = await logFood(ana, randomUUID(), { foodId: created.json().id });
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe('food_not_found');
  });

  it('excluir meu alimento não muda o registro e ainda posso ajustar a quantidade', async () => {
    const user = await createUser(ctx);
    const food = (
      await call(user, 'POST', '/foods', {
        name: 'Pão da padaria',
        unit: 'g',
        servingSize: 50,
        kcal100: 280,
        protein100: 9,
        carbs100: 55,
        fat100: 3,
      })
    ).json();
    const id = randomUUID();
    await logFood(user, id, { foodId: food.id, quantity: 50 });
    await call(user, 'DELETE', `/foods/${food.id}`);
    const [log] = (await call(user, 'GET', '/food-logs')).json();
    expect(log).toMatchObject({ foodId: null, foodName: 'Pão da padaria', kcal: 140 });
    const edited = await logFood(user, id, { foodId: null, quantity: 100 });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toMatchObject({ foodId: null, quantity: 100, kcal: 280, proteinG: 9 });
    // Sem alimento, só dá para editar um registro que já existe.
    const fresh = await logFood(user, randomUUID(), { foodId: null });
    expect(fresh.statusCode).toBe(404);
  });

  it('o banco recusa quantidade e refeição inválidas mesmo sem passar pela API', async () => {
    const user = await createUser(ctx);
    const insert = (quantity: number, meal: string) =>
      ctx.database
        .sql`insert into food_logs (id, user_id, date, meal, food_name, unit, quantity, kcal, protein_g, carbs_g, fat_g)
        values (${randomUUID()}, ${user.id}, ${today}, ${meal}, 'x', 'g', ${quantity}, 1, 1, 1, 1)`;
    await expect(insert(0, 'lunch')).rejects.toThrow(/food_logs_quantity_check/);
    await expect(insert(10, 'brunch')).rejects.toThrow(/food_logs_meal_check/);
  });
});

describe('H11: registrar água', () => {
  it('soma o dia; repetir não duplica; desfazer corrige o total', async () => {
    const user = await createUser(ctx);
    const first = randomUUID();
    expect(
      (await call(user, 'PUT', `/water-logs/${first}`, { date: today, amountMl: 300 })).statusCode,
    ).toBe(201);
    expect(
      (await call(user, 'PUT', `/water-logs/${first}`, { date: today, amountMl: 300 })).statusCode,
    ).toBe(200);
    const second = randomUUID();
    await call(user, 'PUT', `/water-logs/${second}`, { date: today, amountMl: 500 });
    const day = (await call(user, 'GET', '/water-logs')).json();
    expect(day.totalMl).toBe(800);
    expect(day.items).toHaveLength(2);
    expect((await call(user, 'DELETE', `/water-logs/${second}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', '/water-logs')).json().totalMl).toBe(300);
    expect((await call(user, 'DELETE', `/water-logs/${second}`)).statusCode).toBe(404);
  });

  it.each([0, -200, 5001])('%s ml é recusado', async (amountMl) => {
    const user = await createUser(ctx);
    const response = await call(user, 'PUT', `/water-logs/${randomUUID()}`, {
      date: today,
      amountMl,
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('H12: ver meu dia', () => {
  it('dia sem registros: metas, nada consumido e saldo igual à meta', async () => {
    const user = await personWithTargets();
    const response = await call(user, 'GET', '/dashboard');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      date: today,
      targets: { kcal: 2759, proteinG: 128, carbsG: 389, fatG: 77, waterMl: 2800 },
      consumed: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      burnedKcal: 0,
      balanceKcal: 2759,
      water: { totalMl: 0, targetMl: 2800, items: [] },
      meals: { breakfast: [], lunch: [], snack: [], dinner: [], supper: [] },
      workouts: [],
      checkInDue: false,
    });
  });

  it('soma refeições e água do dia escolhido e calcula o saldo', async () => {
    const user = await personWithTargets();
    await logFood(user, randomUUID(), { meal: 'lunch', quantity: 200 });
    await logFood(user, randomUUID(), { meal: 'breakfast', foodId: egg.id, quantity: 100 });
    await logFood(user, randomUUID(), { date: yesterday, quantity: 500 });
    await call(user, 'PUT', `/water-logs/${randomUUID()}`, { date: today, amountMl: 500 });
    const day = (await call(user, 'GET', `/dashboard?date=${today}`)).json();
    const kcal = Math.round((256.52 + 145.7) * 100) / 100;
    expect(day.consumed.kcal).toBeCloseTo(kcal, 2);
    expect(day.balanceKcal).toBe(Math.round(2759 - kcal));
    expect(day.meals.lunch).toHaveLength(1);
    expect(day.meals.breakfast[0].foodName).toMatch(/^Ovo, de galinha/);
    expect(day.water.totalMl).toBe(500);
    const before = (await call(user, 'GET', `/dashboard?date=${yesterday}`)).json();
    expect(before.consumed.kcal).toBeCloseTo(641.3, 1);
  });

  it('data futura é 400 e sem perfil as metas vêm vazias', async () => {
    const user = await createUser(ctx);
    expect((await call(user, 'GET', `/dashboard?date=${shiftDate(today, 1)}`)).statusCode).toBe(
      400,
    );
    expect((await call(user, 'GET', '/dashboard?date=2026-02-30')).statusCode).toBe(400);
    const empty = (await call(user, 'GET', '/dashboard')).json();
    expect(empty).toMatchObject({ targets: null, balanceKcal: null, water: { targetMl: null } });
  });
});

describe('H10: refeições padrão', () => {
  const breakfast = () => ({
    name: 'Café de sempre',
    items: [
      { foodId: egg.id, quantity: 100 },
      { foodId: rice.id, quantity: 50 },
    ],
  });

  it('cria com totais, lista, edita e exclui', async () => {
    const user = await createUser(ctx);
    const created = await call(user, 'POST', '/meal-templates', breakfast());
    expect(created.statusCode).toBe(201);
    const template = created.json();
    expect(template).toMatchObject({ name: 'Café de sempre', needsReview: false });
    expect(template.items.map((item: { quantity: number }) => item.quantity)).toEqual([100, 50]);
    expect(template.totals.kcal).toBeCloseTo(145.7 + 64.13, 2);
    expect((await call(user, 'GET', '/meal-templates')).json()).toHaveLength(1);

    const edited = await call(user, 'PUT', `/meal-templates/${template.id}`, {
      name: 'Café reforçado',
      items: [{ foodId: rice.id, quantity: 200 }],
    });
    expect(edited.json()).toMatchObject({ name: 'Café reforçado', totals: { kcal: 256.52 } });
    expect(edited.json().items).toHaveLength(1);

    expect((await call(user, 'DELETE', `/meal-templates/${template.id}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', `/meal-templates/${template.id}`)).statusCode).toBe(404);
    expect(
      (await call(user, 'PUT', `/meal-templates/${template.id}`, breakfast())).statusCode,
    ).toBe(404);
  });

  it('sem nome, sem alimentos ou com alimento inválido dá erro', async () => {
    const user = await createUser(ctx);
    expect((await call(user, 'POST', '/meal-templates', { name: 'x', items: [] })).statusCode).toBe(
      400,
    );
    expect(
      (await call(user, 'POST', '/meal-templates', { ...breakfast(), name: '' })).statusCode,
    ).toBe(400);
    const unknown = await call(user, 'POST', '/meal-templates', {
      name: 'x',
      items: [{ foodId: randomUUID(), quantity: 10 }],
    });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().code).toBe('food_not_found');
  });

  it('registra todos os itens de uma vez, sem duplicar ao repetir', async () => {
    const user = await createUser(ctx);
    const template = (await call(user, 'POST', '/meal-templates', breakfast())).json();
    const body = { date: yesterday, meal: 'breakfast', ids: [randomUUID(), randomUUID()] };
    const logged = await call(user, 'POST', `/meal-templates/${template.id}/log`, body);
    expect(logged.statusCode).toBe(201);
    expect(logged.json().foodLogs).toHaveLength(2);
    await call(user, 'POST', `/meal-templates/${template.id}/log`, body);
    const day = (await call(user, 'GET', `/food-logs?date=${yesterday}`)).json();
    expect(day).toHaveLength(2);
    expect(day.every((log: { meal: string }) => log.meal === 'breakfast')).toBe(true);

    const wrongIds = await call(user, 'POST', `/meal-templates/${template.id}/log`, {
      ...body,
      ids: [randomUUID()],
    });
    expect(wrongIds.statusCode).toBe(409);
  });

  it('alimento meu excluído aparece como removido e pede revisão antes de registrar', async () => {
    const user = await createUser(ctx);
    const food = (
      await call(user, 'POST', '/foods', {
        name: 'Granola caseira',
        unit: 'g',
        servingSize: 40,
        kcal100: 450,
        protein100: 10,
        carbs100: 60,
        fat100: 18,
      })
    ).json();
    const template = (
      await call(user, 'POST', '/meal-templates', {
        name: 'Lanche',
        items: [
          { foodId: food.id, quantity: 40 },
          { foodId: rice.id, quantity: 100 },
        ],
      })
    ).json();
    await call(user, 'DELETE', `/foods/${food.id}`);
    const opened = (await call(user, 'GET', `/meal-templates/${template.id}`)).json();
    expect(opened.needsReview).toBe(true);
    expect(opened.items[0]).toMatchObject({
      foodId: null,
      foodName: 'Granola caseira',
      removed: true,
      nutrients: null,
    });
    expect(opened.totals.kcal).toBe(128.26);
    const response = await call(user, 'POST', `/meal-templates/${template.id}/log`, {
      date: today,
      meal: 'snack',
      ids: [randomUUID(), randomUUID()],
    });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('food_removed');
    expect((await call(user, 'GET', '/food-logs')).json()).toEqual([]);
  });
});
