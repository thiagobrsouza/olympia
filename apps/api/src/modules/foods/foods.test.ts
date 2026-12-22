import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from '../../../test/helpers.ts';

let ctx: TestContext;
let ana: Awaited<ReturnType<typeof createUser>>;
let bia: Awaited<ReturnType<typeof createUser>>;

beforeAll(async () => {
  ctx = await createTestApp();
  ana = await createUser(ctx);
  bia = await createUser(ctx);
});
afterAll(() => ctx.close());

type User = typeof ana;
const call = (
  user: User,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });
const search = async (user: User, query: string) => {
  const response = await call(user, 'GET', `/foods?${query}`);
  if (response.statusCode !== 200) throw new Error(`${response.statusCode} ${response.body}`);
  return response.json();
};
const names = (body: { items: { name: string }[] }) => body.items.map((item) => item.name);

const myFood = (overrides: Record<string, unknown> = {}) => ({
  name: 'Iogurte grego da Ana',
  unit: 'g',
  servingSize: 100,
  kcal100: 120,
  protein100: 8,
  carbs100: 5,
  fat100: 7,
  ...overrides,
});

describe('H07: consultar alimentos oficiais', () => {
  it('lista por categoria com kcal por 100 g, paginado', async () => {
    const body = await search(ana, 'category=prepared_carbs&scope=official&pageSize=5');
    expect(body.total).toBe(12);
    expect(body.items).toHaveLength(5);
    expect(body.page).toBe(1);
    expect(body.items[0]).toMatchObject({
      name: 'Arroz, integral, cozido',
      category: 'prepared_carbs',
      source: 'taco',
      sourceCode: '1',
      mine: false,
      kcal100: 123.53,
    });
    const page3 = await search(ana, 'category=prepared_carbs&scope=official&pageSize=5&page=3');
    expect(page3.items).toHaveLength(2);
  });

  it('busca sem diferenciar acento e maiúscula; cada palavra precisa aparecer', async () => {
    expect(names(await search(ana, 'q=PAO%20frances'))).toEqual(['Pão, trigo, francês']);
    expect(names(await search(ana, 'q=frango%20grelhado'))).toEqual([
      'Frango, coração, grelhado',
      'Frango, peito, sem pele, grelhado',
    ]);
    const banana = names(await search(ana, 'q=banana&pageSize=100'));
    expect(banana).toHaveLength(7);
    expect(banana.every((name) => name.startsWith('Banana'))).toBe(true);
  });

  it('curingas do LIKE são texto comum e busca sem resultado volta vazia', async () => {
    expect((await search(ana, 'q=%25')).total).toBe(0);
    expect((await search(ana, 'q=_')).total).toBe(0);
    expect((await search(ana, 'q=xyzzy')).items).toEqual([]);
  });

  it('detalhe traz macros, fibra e a fonte (código TACO)', async () => {
    const [rice] = (await search(ana, 'q=arroz%20tipo%201')).items;
    const detail = await call(ana, 'GET', `/foods/${rice.id}`);
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      name: 'Arroz, tipo 1, cozido',
      source: 'taco',
      sourceCode: '3',
      kcal100: 128.26,
      protein100: 2.52,
      carbs100: 28.06,
      fat100: 0.23,
      fiber100: 1.56,
    });
  });

  it('alimento oficial não pode ser alterado nem excluído (403)', async () => {
    const [rice] = (await search(ana, 'q=arroz')).items;
    const patch = await call(ana, 'PATCH', `/foods/${rice.id}`, { kcal100: 1 });
    expect(patch.statusCode).toBe(403);
    expect(patch.json().code).toBe('official_food');
    expect((await call(ana, 'DELETE', `/foods/${rice.id}`)).statusCode).toBe(403);
    expect((await call(ana, 'GET', `/foods/${rice.id}`)).json().kcal100).toBe(rice.kcal100);
  });

  it('valida a consulta e exige sessão', async () => {
    expect((await call(ana, 'GET', '/foods?category=doces')).statusCode).toBe(400);
    expect((await call(ana, 'GET', '/foods?pageSize=101')).statusCode).toBe(400);
    expect((await call(ana, 'GET', '/foods?page=0')).statusCode).toBe(400);
    expect((await call(ana, 'GET', '/foods/nao-e-um-id')).statusCode).toBe(400);
    expect((await ctx.app.inject({ method: 'GET', url: '/api/v1/foods' })).statusCode).toBe(401);
  });
});

describe('H08: meus alimentos', () => {
  it('cadastra, aparece em "Meus" e na busca marcado como meu', async () => {
    const created = await call(ana, 'POST', '/foods', myFood());
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      name: 'Iogurte grego da Ana',
      source: 'user',
      sourceCode: null,
      category: null,
      mine: true,
      fiber100: null,
    });
    const mine = await search(ana, 'scope=mine');
    expect(names(mine)).toContain('Iogurte grego da Ana');
    expect(mine.items.every((item: { mine: boolean }) => item.mine)).toBe(true);
    expect(names(await search(ana, 'q=iogurte%20grego'))).toContain('Iogurte grego da Ana');
    expect(names(await search(ana, 'q=iogurte%20grego&scope=official'))).toEqual([]);
  });

  it('nunca mostra os alimentos de outra pessoa', async () => {
    await call(bia, 'POST', '/foods', myFood({ name: 'Granola caseira da Bia' }));
    expect(names(await search(ana, 'q=granola%20caseira'))).toEqual([]);
    expect(names(await search(bia, 'q=granola%20caseira'))).toEqual(['Granola caseira da Bia']);
  });

  it('recusa negativos e vazios com erro no campo', async () => {
    const response = await call(ana, 'POST', '/foods', myFood({ kcal100: -5, name: '' }));
    expect(response.statusCode).toBe(400);
    const fields = response.json().errors.map((error: { field: string }) => error.field);
    expect(fields).toEqual(expect.arrayContaining(['kcal100', 'name']));
  });

  it('macros incoerentes pedem confirmação (422) e aceitam depois de confirmar', async () => {
    const incoherent = myFood({
      name: 'Rótulo estranho',
      kcal100: 50,
      protein100: 20,
      carbs100: 20,
    });
    const refused = await call(ana, 'POST', '/foods', incoherent);
    expect(refused.statusCode).toBe(422);
    expect(refused.json().code).toBe('macro_mismatch');
    const confirmed = await call(ana, 'POST', '/foods', {
      ...incoherent,
      confirmMacroMismatch: true,
    });
    expect(confirmed.statusCode).toBe(201);
  });

  it('edita e exclui os próprios; a edição também confere os macros', async () => {
    const { id } = (await call(ana, 'POST', '/foods', myFood({ name: 'Pão caseiro' }))).json();
    const edited = await call(ana, 'PATCH', `/foods/${id}`, {
      name: 'Pão caseiro integral',
      fiber100: 6,
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json()).toMatchObject({
      name: 'Pão caseiro integral',
      fiber100: 6,
      kcal100: 120,
    });
    expect(names(await search(ana, 'q=caseiro%20integral'))).toEqual(['Pão caseiro integral']);

    const mismatch = await call(ana, 'PATCH', `/foods/${id}`, { kcal100: 10 });
    expect(mismatch.statusCode).toBe(422);
    const noFiber = await call(ana, 'PATCH', `/foods/${id}`, { fiber100: null });
    expect(noFiber.json().fiber100).toBeNull();

    expect((await call(ana, 'DELETE', `/foods/${id}`)).statusCode).toBe(204);
    expect((await call(ana, 'GET', `/foods/${id}`)).statusCode).toBe(404);
    expect((await call(ana, 'PATCH', `/foods/${id}`, { name: 'x' })).statusCode).toBe(404);
    expect((await call(ana, 'DELETE', `/foods/${id}`)).statusCode).toBe(404);
  });
});
