import { EXERCISE_SUGGESTIONS, shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestApp, createUser, type TestContext } from '../../../test/helpers.ts';
import { bornYearsAgo } from '../../../test/dates.ts';

let ctx: TestContext;
type User = Awaited<ReturnType<typeof createUser>>;
const today = todayInSaoPaulo();
const yesterday = shiftDate(today, -1);

beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());

const call = (
  user: User,
  method: 'GET' | 'PUT' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
) =>
  ctx.app.inject({
    method,
    url: `/api/v1${url}`,
    headers: bearer(user.accessToken),
    ...(payload ? { payload } : {}),
  });

/** Pessoa de 80 kg com metas (exemplo da H06: 2.759 kcal). */
async function person() {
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

async function exercise(user: User, body: object = {}) {
  const response = await call(user, 'POST', '/exercises', {
    name: 'Supino reto',
    type: 'strength',
    met: 3.5,
    ...body,
  });
  return response.json<{ id: string; name: string; met: number }>();
}

const workoutBody = (exerciseIds: string[], body: object = {}) => ({
  date: today,
  durationMin: 60,
  exercises: exerciseIds.map((exerciseId) => ({
    exerciseId,
    sets: [
      { reps: 10, loadKg: 40 },
      { reps: 8, loadKg: 42.5 },
    ],
  })),
  ...body,
});

describe('H13: meus exercícios', () => {
  it('cadastra, lista em ordem de nome, altera e exclui', async () => {
    const user = await person();
    const created = await call(user, 'POST', '/exercises', {
      name: '  Supino reto ',
      type: 'strength',
      met: 3.5,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ name: 'Supino reto', type: 'strength', met: 3.5 });
    await exercise(user, { name: 'Agachamento', met: 5 });

    const list = await call(user, 'GET', '/exercises');
    expect(list.json().map((item: { name: string }) => item.name)).toEqual([
      'Agachamento',
      'Supino reto',
    ]);

    const id = created.json().id;
    const patched = await call(user, 'PATCH', `/exercises/${id}`, { met: 6 });
    expect(patched.json()).toMatchObject({ name: 'Supino reto', met: 6 });
    expect((await call(user, 'GET', `/exercises/${id}`)).json().met).toBe(6);

    expect((await call(user, 'DELETE', `/exercises/${id}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', `/exercises/${id}`)).statusCode).toBe(404);
    expect((await call(user, 'PATCH', `/exercises/${id}`, { met: 4 })).statusCode).toBe(404);
    expect((await call(user, 'DELETE', `/exercises/${id}`)).statusCode).toBe(404);
  });

  it('sugere a lista fixa do Compendium', async () => {
    const user = await person();
    const response = await call(user, 'GET', '/exercises/suggestions');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(EXERCISE_SUGGESTIONS);
  });

  it('recusa nome vazio e MET fora de 1–20', async () => {
    const user = await person();
    const empty = await call(user, 'POST', '/exercises', { name: ' ', type: 'other', met: 3 });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().errors[0]).toMatchObject({ field: 'name', message: 'Informe o nome.' });
    const high = await call(user, 'POST', '/exercises', { name: 'X', type: 'other', met: 25 });
    expect(high.json().errors[0]).toMatchObject({
      field: 'met',
      message: 'Use um MET entre 1 e 20.',
    });
  });
});

describe('H14: registrar meu treino', () => {
  it('salva com gasto MET médio × peso × horas e repetir o envio não duplica', async () => {
    const user = await person();
    const bench = await exercise(user);
    const run = await exercise(user, { name: 'Corrida', type: 'cardio', met: 8.5 });
    const id = randomUUID();
    const body = workoutBody([bench.id, run.id], { durationMin: 45 });

    const created = await call(user, 'PUT', `/workouts/${id}`, body);
    expect(created.statusCode).toBe(201);
    // 80 kg × 0,75 h × (3,5 + 8,5) / 2 = 360
    expect(created.json()).toMatchObject({
      id,
      date: today,
      durationMin: 45,
      kcalBurned: 360,
      exercises: [
        { exerciseId: bench.id, name: 'Supino reto', type: 'strength', met: 3.5 },
        { exerciseId: run.id, name: 'Corrida', type: 'cardio', met: 8.5 },
      ],
    });
    expect(created.json().exercises[0].sets).toEqual([
      { setNumber: 1, reps: 10, loadKg: 40, durationMin: null, distanceKm: null },
      { setNumber: 2, reps: 8, loadKg: 42.5, durationMin: null, distanceKm: null },
    ]);

    const again = await call(user, 'PUT', `/workouts/${id}`, body);
    expect(again.statusCode).toBe(200);
    const list = await call(user, 'GET', '/workouts');
    expect(list.json()).toHaveLength(1);
  });

  it('entra no saldo do dia; editar e excluir recalculam', async () => {
    const user = await person();
    const bench = await exercise(user);
    const id = randomUUID();
    await call(user, 'PUT', `/workouts/${id}`, workoutBody([bench.id]));

    const dashboard = async () => (await call(user, 'GET', `/dashboard?date=${today}`)).json();
    let day = await dashboard();
    // 80 × 1 h × 3,5 = 280
    expect(day.burnedKcal).toBe(280);
    expect(day.balanceKcal).toBe(day.targets.kcal + 280);
    expect(day.workouts).toHaveLength(1);
    expect(day.workouts[0].id).toBe(id);

    await call(user, 'PUT', `/workouts/${id}`, workoutBody([bench.id], { durationMin: 30 }));
    day = await dashboard();
    expect(day.burnedKcal).toBe(140);

    await call(user, 'PUT', `/workouts/${id}`, workoutBody([bench.id], { date: yesterday }));
    expect((await dashboard()).burnedKcal).toBe(0);

    expect((await call(user, 'DELETE', `/workouts/${id}`)).statusCode).toBe(204);
    expect((await call(user, 'GET', `/workouts/${id}`)).statusCode).toBe(404);
    expect((await call(user, 'DELETE', `/workouts/${id}`)).statusCode).toBe(404);
  });

  it('editar ou excluir o exercício não muda treinos registrados', async () => {
    const user = await person();
    const bench = await exercise(user);
    const id = randomUUID();
    await call(user, 'PUT', `/workouts/${id}`, workoutBody([bench.id]));

    await call(user, 'PATCH', `/exercises/${bench.id}`, { name: 'Supino inclinado', met: 6 });
    let workout = (await call(user, 'GET', `/workouts/${id}`)).json();
    expect(workout).toMatchObject({ kcalBurned: 280 });
    expect(workout.exercises[0]).toMatchObject({ name: 'Supino reto', met: 3.5 });

    await call(user, 'DELETE', `/exercises/${bench.id}`);
    workout = (await call(user, 'GET', `/workouts/${id}`)).json();
    expect(workout.kcalBurned).toBe(280);
    expect(workout.exercises[0]).toMatchObject({ exerciseId: null, name: 'Supino reto' });
  });

  it('mostra o histórico de cargas por data, do mais recente', async () => {
    const user = await person();
    const bench = await exercise(user);
    const other = await exercise(user, { name: 'Remada' });
    await call(
      user,
      'PUT',
      `/workouts/${randomUUID()}`,
      workoutBody([bench.id], { date: yesterday }),
    );
    await call(user, 'PUT', `/workouts/${randomUUID()}`, {
      date: today,
      durationMin: 50,
      exercises: [
        { exerciseId: other.id, sets: [{ reps: 12, loadKg: 30 }] },
        { exerciseId: bench.id, sets: [{ reps: 6, loadKg: 50 }] },
      ],
    });

    const history = (await call(user, 'GET', `/exercises/${bench.id}/history`)).json();
    expect(history.map((entry: { date: string }) => entry.date)).toEqual([today, yesterday]);
    expect(history[0].sets).toEqual([
      { setNumber: 1, reps: 6, loadKg: 50, durationMin: null, distanceKm: null },
    ]);
    expect((await call(user, 'GET', `/exercises/${randomUUID()}/history`)).statusCode).toBe(404);

    const fresh = await exercise(user, { name: 'Leg press' });
    expect((await call(user, 'GET', `/exercises/${fresh.id}/history`)).json()).toEqual([]);
  });

  it('lista por período e recusa período invertido', async () => {
    const user = await person();
    const bench = await exercise(user);
    const old = shiftDate(today, -40);
    await call(user, 'PUT', `/workouts/${randomUUID()}`, workoutBody([bench.id], { date: old }));
    await call(user, 'PUT', `/workouts/${randomUUID()}`, workoutBody([bench.id]));

    expect((await call(user, 'GET', '/workouts')).json()).toHaveLength(1);
    const all = await call(user, 'GET', `/workouts?from=${old}&to=${today}`);
    expect(all.json().map((w: { date: string }) => w.date)).toEqual([today, old]);
    const inverted = await call(user, 'GET', `/workouts?from=${today}&to=${old}`);
    expect(inverted.statusCode).toBe(400);
    expect(inverted.json().errors[0]).toMatchObject({
      field: 'from',
      message: 'A data inicial vem antes da final.',
    });
  });

  it('recusa duração fora de 1–600, carga negativa e exercício de outra pessoa', async () => {
    const user = await person();
    const bench = await exercise(user);
    const long = await call(
      user,
      'PUT',
      `/workouts/${randomUUID()}`,
      workoutBody([bench.id], { durationMin: 601 }),
    );
    expect(long.statusCode).toBe(400);
    expect(long.json().errors[0].message).toBe('Use de 1 a 600 minutos.');

    const negative = await call(user, 'PUT', `/workouts/${randomUUID()}`, {
      ...workoutBody([bench.id]),
      exercises: [{ exerciseId: bench.id, sets: [{ reps: 10, loadKg: -1 }] }],
    });
    expect(negative.statusCode).toBe(400);
    expect(negative.json().errors[0].message).toBe('Use um valor que não seja negativo.');

    const intruder = await person();
    const foreign = await call(
      intruder,
      'PUT',
      `/workouts/${randomUUID()}`,
      workoutBody([bench.id]),
    );
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().code).toBe('exercise_not_found');
  });

  it('sem peso registrado, pede o peso (409)', async () => {
    const user = await createUser(ctx);
    const bench = await exercise(user);
    const response = await call(user, 'PUT', `/workouts/${randomUUID()}`, workoutBody([bench.id]));
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('weight_required');
  });
});
