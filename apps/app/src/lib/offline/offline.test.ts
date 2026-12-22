// Offline (H18): cache das leituras, fila de registros e sincronização ao reconectar.
import { createApiClient } from '../api/client';
import { ApiError } from '../api/errors';
import { createMemoryTokenStore } from '../api/token-store';
import { createConnectivity, createMemoryStore, createOutbox, createResponseCache } from '.';

type Reply = { status: number; body?: unknown } | 'offline';

/** API falsa: sem internet ou responde pela rota (método + caminho). */
function fakeApi(routes: Record<string, Reply> = {}) {
  const state = { online: true };
  const calls: { key: string; body: unknown }[] = [];
  const impl = jest.fn(async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url.replace('http://api.test/api/v1', '')}`;
    if (!state.online) throw new TypeError('Network request failed');
    calls.push({ key, body: init.body ? JSON.parse(init.body as string) : undefined });
    const reply = routes[key] ?? { status: 200, body: {} };
    if (reply === 'offline') throw new TypeError('Network request failed');
    return {
      ok: reply.status < 300,
      status: reply.status,
      json: async () => reply.body ?? {},
    } as Response;
  });
  return { impl: impl as unknown as typeof fetch, calls, state };
}

function setup(routes: Record<string, Reply> = {}, device = createMemoryStore()) {
  const api = fakeApi(routes);
  const connectivity = createConnectivity();
  const client = createApiClient({
    baseUrl: 'http://api.test',
    platform: 'android',
    store: createMemoryTokenStore('R1'),
    fetchImpl: api.impl,
    cache: createResponseCache(device),
    outbox: createOutbox(device),
    connectivity,
  });
  return { client, api, connectivity, device };
}

const food = {
  date: '2026-12-22',
  meal: 'lunch' as const,
  foodId: crypto.randomUUID(),
  quantity: 100,
};

describe('offline (H18)', () => {
  it('sem internet, as leituras devolvem a última resposta guardada e o app fica offline', async () => {
    const { client, api, connectivity } = setup({
      'GET /dashboard?date=2026-12-22': { status: 200, body: { date: '2026-12-22' } },
    });
    await client.getDashboard('2026-12-22');
    api.state.online = false;
    expect(await client.getDashboard('2026-12-22')).toEqual({ date: '2026-12-22' });
    expect(connectivity.isOnline()).toBe(false);
    // O que nunca foi carregado não tem como aparecer.
    await expect(client.listExercises()).rejects.toMatchObject({ status: 0 });
  });

  it('cache e fila sobrevivem a fechar e abrir o app', async () => {
    const device = createMemoryStore();
    const first = setup({ 'GET /exercises': { status: 200, body: [{ id: 'e1' }] } }, device);
    await first.client.listExercises();
    first.api.state.online = false;
    await first.client.putWaterLog('w1', { date: '2026-12-22', amountMl: 250 });

    const reopened = setup({ 'POST /auth/refresh': 'offline' }, device);
    reopened.api.state.online = false;
    await expect(reopened.client.restore()).rejects.toMatchObject({ status: 0 });
    expect(await reopened.client.listExercises()).toEqual([{ id: 'e1' }]);
    expect(reopened.client.outbox.items()).toHaveLength(1);
  });

  it('registro sem internet entra na fila e é enviado ao reconectar, sem duplicar', async () => {
    const { client, api, connectivity } = setup({
      [`GET /foods/${food.foodId}`]: { status: 200, body: { id: food.foodId, name: 'Arroz' } },
    });
    await client.getFood(food.foodId);
    api.state.online = false;
    expect(await client.putFoodLog('f1', food)).toBe('queued');
    expect(await client.putWaterLog('w1', { date: '2026-12-22', amountMl: 250 })).toBe('queued');
    expect(
      await client.putWorkout('t1', { date: '2026-12-22', durationMin: 45, exercises: [] }),
    ).toBe('queued');
    // Editar o mesmo registro offline substitui o pendente (mesmo ID).
    await client.putFoodLog('f1', { ...food, quantity: 150 });
    expect(client.outbox.items().map((item) => [item.label, item.status])).toEqual([
      ['Água · 250 ml', 'pending'],
      ['Treino · 45 min', 'pending'],
      ['Arroz', 'pending'],
    ]);

    api.state.online = true;
    connectivity.set(true);
    await client.syncOutbox();
    expect(client.outbox.items()).toEqual([]);
    expect(api.calls.filter((call) => call.key.startsWith('PUT')).map((call) => call.key)).toEqual([
      'PUT /water-logs/w1',
      'PUT /workouts/t1',
      'PUT /food-logs/f1',
    ]);
    expect(api.calls.at(-1)!.body).toMatchObject({ quantity: 150 });
  });

  it('recusa do servidor marca o item com erro; servidor fora mantém na fila', async () => {
    const { client, api } = setup({
      'PUT /food-logs/f1': {
        status: 422,
        body: { detail: 'Este alimento não está mais disponível.' },
      },
      'PUT /water-logs/w1': { status: 503, body: { detail: 'Fora do ar' } },
    });
    api.state.online = false;
    await client.putFoodLog('f1', food);
    await client.putWaterLog('w1', { date: '2026-12-22', amountMl: 250 });
    api.state.online = true;
    await client.syncOutbox();
    expect(client.outbox.items()).toMatchObject([
      {
        id: 'f1',
        status: 'error',
        error: 'Este alimento não está mais disponível.',
        label: 'Alimento',
      },
      { id: 'w1', status: 'pending' },
    ]);
  });

  it('refeição padrão vai na fila com o nome dela; outros erros sobem para a tela', async () => {
    const { client, api } = setup({
      'GET /meal-templates/m1': { status: 200, body: { id: 'm1', name: 'Café de sempre' } },
      'PUT /workouts/t2': { status: 422, body: { detail: 'Treino inválido' } },
    });
    await client.getMealTemplate('m1');
    await expect(
      client.putWorkout('t2', { date: '2026-12-22', durationMin: 45, exercises: [] }),
    ).rejects.toBeInstanceOf(ApiError);
    api.state.online = false;
    expect(
      await client.logMealTemplate('m1', { date: '2026-12-22', meal: 'breakfast', ids: ['i1'] }),
    ).toBe('queued');
    expect(client.outbox.items()[0]).toMatchObject({
      id: 'i1',
      method: 'POST',
      path: '/meal-templates/m1/log',
      label: 'Refeição padrão: Café de sempre',
    });
  });

  it('sair apaga o cache e a fila do aparelho', async () => {
    const { client, api, device } = setup({ 'GET /exercises': { status: 200, body: [] } });
    await client.listExercises();
    api.state.online = false;
    await client.putWaterLog('w1', { date: '2026-12-22', amountMl: 250 });
    await client.logout();
    expect(client.outbox.items()).toEqual([]);
    expect([...device.data.keys()]).toEqual([]);
  });

  it('cache guarda só as respostas mais recentes e ignora dado corrompido', async () => {
    const device = createMemoryStore({ 'olympia.cache': '{quebrado' });
    const cache = createResponseCache(device, { limit: 2 });
    await cache.hydrate();
    await cache.set('/a', 1);
    await cache.set('/b', 2);
    await cache.set('/a', 3);
    await cache.set('/c', 4);
    expect([cache.get('/a'), cache.get('/b'), cache.get('/c')]).toEqual([3, undefined, 4]);
  });
});
