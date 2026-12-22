// Exercícios (H13) e Registrar treino (H14), com a API simulada.
import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import {
  createFakeClient,
  fakeDashboard,
  fakeExercise,
  fakeProfile,
  fakeWorkout,
} from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};
const today = todayInSaoPaulo();
const yesterday = shiftDate(today, -1);
type User = ReturnType<typeof userEvent.setup>;

async function setup(initialUrl: string, client = createFakeClient()) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session, client }), { initialUrl });
  return { user, client };
}

async function choose(user: User, field: RegExp, option: string) {
  await user.press(screen.getByRole('button', { name: field }));
  await user.press(await screen.findByRole('radio', { name: option }));
}

const run = fakeExercise({
  id: '77777777-7777-4777-8777-777777777777',
  name: 'Corrida',
  type: 'cardio',
  met: 8.5,
});

describe('Exercícios: lista (H13)', () => {
  it('vazia orienta e adiciona as sugestões escolhidas', async () => {
    const { user, client } = await setup('/exercises');
    expect(await screen.findByText('Nenhum exercício ainda')).toBeOnTheScreen();
    const add = await screen.findByRole('button', { name: 'Adicionar 0 exercícios' });
    await user.press(add);
    expect(await screen.findByText('Escolha pelo menos uma sugestão.')).toBeOnTheScreen();

    await user.press(
      screen.getByRole('checkbox', { name: 'Corrida a cerca de 8 km/h, Cardio, MET 8,5' }),
    );
    await user.press(screen.getByRole('checkbox', { name: 'Pilates, Outro, MET 2,8' }));
    client.listExercises.mockResolvedValue([fakeExercise()]);
    await user.press(screen.getByRole('button', { name: 'Adicionar 2 exercícios' }));
    expect(client.createExercise).toHaveBeenCalledWith({
      name: 'Corrida a cerca de 8 km/h',
      type: 'cardio',
      met: 8.5,
    });
    expect(client.createExercise).toHaveBeenCalledWith({
      name: 'Pilates',
      type: 'other',
      met: 2.8,
    });
    expect(await screen.findByText('Exercícios adicionados.')).toBeOnTheScreen();
    expect(
      await screen.findByRole('button', { name: 'Supino reto, Musculação · MET 3,5' }),
    ).toBeOnTheScreen();
  });

  it('desmarcar volta a contagem e falha ao adicionar mostra o erro', async () => {
    const client = createFakeClient({
      createExercise: jest.fn().mockRejectedValue(new ApiError(0, 'Sem conexão com a internet.')),
    });
    const { user } = await setup('/exercises', client);
    const pilates = await screen.findByRole('checkbox', { name: 'Pilates, Outro, MET 2,8' });
    await user.press(pilates);
    await user.press(pilates);
    await user.press(pilates);
    await user.press(screen.getByRole('button', { name: 'Adicionar 1 exercício' }));
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();
  });

  it('lista exercícios e treinos recentes e abre cada um', async () => {
    const client = createFakeClient({
      listExercises: jest.fn().mockResolvedValue([fakeExercise(), run]),
      listWorkouts: jest.fn().mockResolvedValue([fakeWorkout({ date: yesterday })]),
    });
    const { user } = await setup('/exercises', client);
    expect(
      await screen.findByRole('button', { name: 'Corrida, Cardio · MET 8,5' }),
    ).toBeOnTheScreen();
    await user.press(
      screen.getByRole('button', { name: 'Supino reto, Ontem · 60 min · 280 kcal' }),
    );
    expect(await screen.findByRole('header', { name: 'Editar treino' })).toBeOnTheScreen();
    expect(client.getWorkout).toHaveBeenCalledWith(fakeWorkout().id);
  });

  it('abre Novo exercício e Registrar treino', async () => {
    const client = createFakeClient({ listExercises: jest.fn().mockResolvedValue([run]) });
    const { user } = await setup('/exercises', client);
    expect(await screen.findByText('Nenhum treino nos últimos 30 dias.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Novo exercício' }));
    expect(await screen.findByRole('header', { name: 'Novo exercício' })).toBeOnTheScreen();

    await setup('/exercises', client);
    await user.press(await screen.findByRole('button', { name: 'Registrar treino' }));
    expect(await screen.findByRole('header', { name: 'Registrar treino' })).toBeOnTheScreen();
  });

  it('erros ao carregar permitem tentar de novo', async () => {
    const client = createFakeClient({
      listExercises: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue([]),
      exerciseSuggestions: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue([]),
    });
    const { user } = await setup('/exercises', client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nenhum exercício ainda')).toBeOnTheScreen();
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'Adicionar 0 exercícios' })).toBeOnTheScreen();
  });
});

describe('Exercício (H13, H14)', () => {
  it('novo: MET vem do tipo até ser editado; valida nome e MET', async () => {
    const { user, client } = await setup('/exercises/new');
    await screen.findByRole('header', { name: 'Novo exercício' });
    await choose(user, /^Tipo/, 'Cardio');
    expect(screen.getByLabelText('MET').props.value).toBe('7,3');
    await choose(user, /^Tipo/, 'Musculação');
    expect(screen.getByLabelText('MET').props.value).toBe('3,5');

    await user.press(screen.getByRole('button', { name: 'Salvar exercício' }));
    expect(await screen.findByText('Informe o nome.')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Nome'), 'Agachamento');
    await user.clear(screen.getByLabelText('MET'));
    await user.type(screen.getByLabelText('MET'), '25');
    await choose(user, /^Tipo/, 'Outro');
    expect(screen.getByLabelText('MET').props.value).toBe('25');
    await user.press(screen.getByRole('button', { name: 'Salvar exercício' }));
    expect(await screen.findByText('Use um MET entre 1 e 20.')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('MET'));
    await user.type(screen.getByLabelText('MET'), '5,5');
    await user.press(screen.getByRole('button', { name: 'Salvar exercício' }));
    expect(client.createExercise).toHaveBeenCalledWith({
      name: 'Agachamento',
      type: 'other',
      met: 5.5,
    });
    expect(await screen.findByText('Exercício salvo.')).toBeOnTheScreen();
  });

  it('editar mostra o histórico de cargas, salva e exclui', async () => {
    const client = createFakeClient({
      exerciseHistory: jest.fn().mockResolvedValue([
        {
          workoutId: 'w2',
          date: today,
          sets: [
            { setNumber: 1, reps: 10, loadKg: 42.5, durationMin: null, distanceKm: null },
            { setNumber: 2, reps: 8, loadKg: null, durationMin: null, distanceKm: null },
          ],
        },
        {
          workoutId: 'w1',
          date: yesterday,
          sets: [{ setNumber: 1, reps: null, loadKg: null, durationMin: 30, distanceKm: 5 }],
        },
      ]),
      updateExercise: jest.fn().mockResolvedValue(fakeExercise({ met: 4 })),
    });
    const { user } = await setup(`/exercises/${fakeExercise().id}`, client);
    expect(await screen.findByLabelText('Hoje: 10 × 42,5 kg · 8 × – kg')).toBeOnTheScreen();
    expect(screen.getByLabelText('Ontem: 30 min · 5 km')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('MET'));
    await user.type(screen.getByLabelText('MET'), '4');
    await user.press(screen.getByRole('button', { name: 'Salvar exercício' }));
    expect(client.updateExercise).toHaveBeenCalledWith(fakeExercise().id, {
      name: 'Supino reto',
      type: 'strength',
      met: 4,
    });
    expect(await screen.findByText('Exercício salvo.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Excluir exercício' }));
    expect(await screen.findByText('Os treinos já registrados não mudam.')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Excluir exercício' });
    await user.press(buttons[buttons.length - 1]!);
    expect(client.deleteExercise).toHaveBeenCalledWith(fakeExercise().id);
    expect(await screen.findByText('Exercício excluído.')).toBeOnTheScreen();
  });

  it('sem histórico, com erro no histórico, falha ao salvar e exercício inexistente', async () => {
    const client = createFakeClient({
      exerciseHistory: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue([]),
      updateExercise: jest
        .fn()
        .mockRejectedValue(
          new ApiError(400, 'Confira os campos.', undefined, { name: 'Informe o nome.' }),
        ),
      deleteExercise: jest.fn().mockRejectedValue(new ApiError(0, 'Sem conexão com a internet.')),
    });
    const { user } = await setup(`/exercises/${fakeExercise().id}`, client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(
      await screen.findByText('Este exercício ainda não aparece em nenhum treino.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar exercício' }));
    expect(await screen.findByText('Confira os campos.')).toBeOnTheScreen();
    expect(screen.getByText('Informe o nome.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Excluir exercício' }));
    const buttons = await screen.findAllByRole('button', { name: 'Excluir exercício' });
    await user.press(buttons[buttons.length - 1]!);
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();

    client.getExercise.mockRejectedValue(new ApiError(404, 'Exercício não encontrado.'));
    await setup(`/exercises/${fakeExercise().id}`, client);
    expect(await screen.findByText('Não achamos este exercício.')).toBeOnTheScreen();

    client.getExercise
      .mockRejectedValueOnce(new ApiError(500, 'Erro'))
      .mockResolvedValue(fakeExercise());
    await setup(`/exercises/${fakeExercise().id}`, client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('header', { name: 'Exercício' })).toBeOnTheScreen();
  });
});

describe('Registrar treino (H14)', () => {
  const withExercises = () =>
    createFakeClient({
      listExercises: jest.fn().mockResolvedValue([fakeExercise(), run]),
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ weightKg: 80 })),
    });

  it('monta o treino com séries, mostra o gasto estimado e salva', async () => {
    const { user, client } = await setup(`/log/workout?date=${yesterday}`, withExercises());
    await screen.findByRole('header', { name: 'Registrar treino' });
    expect(screen.getByText('Adicione os exercícios que você fez.')).toBeOnTheScreen();

    await choose(user, /Adicionar exercício/, 'Supino reto');
    await user.type(screen.getByLabelText('Supino reto, Série 1: Repetições'), '10');
    await user.type(screen.getByLabelText('Supino reto, Série 1: Carga (kg)'), '40');
    await user.press(screen.getByRole('button', { name: 'Adicionar série' }));
    expect(screen.getByLabelText('Supino reto, Série 2: Carga (kg)').props.value).toBe('40');
    await user.clear(screen.getByLabelText('Supino reto, Série 2: Carga (kg)'));
    await user.type(screen.getByLabelText('Supino reto, Série 2: Carga (kg)'), '42,5');

    await choose(user, /Adicionar exercício/, 'Corrida');
    await user.type(screen.getByLabelText('Corrida, Série 1: Duração (min)'), '20');
    await user.type(screen.getByLabelText('Corrida, Série 1: Distância (km)'), '3,5');
    await user.press(screen.getAllByRole('button', { name: 'Adicionar série' })[1]!);
    await user.press(screen.getByRole('button', { name: 'Tirar a série 2 de Corrida' }));

    expect(
      screen.getByLabelText('Gasto estimado: Informe a duração e os exercícios.'),
    ).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Duração total (min)'), '45');
    // 80 kg × 0,75 h × (3,5 + 8,5) / 2 = 360
    expect(screen.getByLabelText('Gasto estimado: 360 kcal')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(client.putWorkout).toHaveBeenCalledWith(expect.any(String), {
      date: yesterday,
      durationMin: 45,
      exercises: [
        {
          exerciseId: fakeExercise().id,
          sets: [
            { reps: 10, loadKg: 40 },
            { reps: 10, loadKg: 42.5 },
          ],
        },
        { exerciseId: run.id, sets: [{ durationMin: 20, distanceKm: 3.5 }] },
      ],
    });
    expect(await screen.findByText('Treino registrado.')).toBeOnTheScreen();
  });

  it('valida duração, exercícios e valores negativos', async () => {
    const { user, client } = await setup('/log/workout', withExercises());
    await screen.findByRole('header', { name: 'Registrar treino' });
    await user.type(screen.getByLabelText('Duração total (min)'), '601');
    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(await screen.findByText('Use de 1 a 600 minutos.')).toBeOnTheScreen();
    expect(screen.getByText('Adicione pelo menos um exercício.')).toBeOnTheScreen();

    await choose(user, /Adicionar exercício/, 'Supino reto');
    await user.type(screen.getByLabelText('Supino reto, Série 1: Carga (kg)'), '-5');
    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(await screen.findByText('Use um valor que não seja negativo.')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('Supino reto, Série 1: Carga (kg)'));
    await user.type(screen.getByLabelText('Supino reto, Série 1: Carga (kg)'), '-');
    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(await screen.findByText('Informe um número.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Tirar Supino reto' }));
    expect(screen.getByText('Adicione os exercícios que você fez.')).toBeOnTheScreen();
    expect(client.putWorkout).not.toHaveBeenCalled();
  });

  it('sem peso, a API pede o peso; sem exercícios, orienta a cadastrar', async () => {
    const client = withExercises();
    client.putWorkout.mockRejectedValue(
      new ApiError(409, 'Registre seu peso no Perfil para calcular o gasto do treino.'),
    );
    client.getProfile.mockResolvedValue(null);
    const { user } = await setup('/log/workout', client);
    await screen.findByRole('header', { name: 'Registrar treino' });
    await choose(user, /Adicionar exercício/, 'Supino reto');
    await user.type(screen.getByLabelText('Duração total (min)'), '30');
    expect(
      screen.getByLabelText('Gasto estimado: Registre seu peso no Perfil para ver a estimativa.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(
      await screen.findByText('Registre seu peso no Perfil para calcular o gasto do treino.'),
    ).toBeOnTheScreen();

    client.listExercises.mockResolvedValue([]);
    await setup('/log/workout', client);
    expect(
      await screen.findByText('Cadastre um exercício em Exercícios antes de registrar um treino.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Novo exercício' }));
    expect(await screen.findByRole('header', { name: 'Novo exercício' })).toBeOnTheScreen();
  });

  it('editar: exercício excluído bloqueia salvar até sair; excluir o treino', async () => {
    const client = withExercises();
    client.getWorkout.mockResolvedValue(
      fakeWorkout({
        exercises: [
          ...fakeWorkout().exercises,
          {
            exerciseId: null,
            name: 'Remada antiga',
            type: 'cardio',
            met: 5,
            sets: [{ setNumber: 1, reps: null, loadKg: null, durationMin: 10, distanceKm: null }],
          },
        ],
      }),
    );
    const { user } = await setup(`/log/workout?id=${fakeWorkout().id}`, client);
    await screen.findByRole('header', { name: 'Editar treino' });
    expect(screen.getByLabelText('Duração total (min)').props.value).toBe('60');
    expect(screen.getByLabelText('Remada antiga, Série 1: Duração (min)').props.value).toBe('10');
    expect(screen.getByText('Exercício excluído')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(
      await screen.findByText(
        'Um exercício deste treino foi excluído. Tire-o ou troque por outro para salvar de novo.',
      ),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Tirar Remada antiga' }));
    await user.press(screen.getByRole('button', { name: 'Salvar treino' }));
    expect(client.putWorkout).toHaveBeenCalledWith(fakeWorkout().id, {
      date: today,
      durationMin: 60,
      exercises: [{ exerciseId: fakeExercise().id, sets: [{ reps: 10, loadKg: 40 }] }],
    });

    await setup(`/log/workout?id=${fakeWorkout().id}`, client);
    await user.press(await screen.findByRole('button', { name: 'Excluir treino' }));
    expect(await screen.findByText('O saldo do dia será recalculado.')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Excluir treino' });
    await user.press(buttons[buttons.length - 1]!);
    expect(client.deleteWorkout).toHaveBeenCalledWith(fakeWorkout().id);
    expect(await screen.findByText('Treino excluído.')).toBeOnTheScreen();
  });

  it('treino inexistente, erro ao carregar e falha ao excluir', async () => {
    const client = withExercises();
    client.getWorkout.mockRejectedValue(new ApiError(404, 'Treino não encontrado.'));
    const { user } = await setup(`/log/workout?id=${fakeWorkout().id}`, client);
    expect(await screen.findByText('Não achamos este treino.')).toBeOnTheScreen();

    client.getWorkout
      .mockRejectedValueOnce(new ApiError(500, 'Erro'))
      .mockResolvedValue(fakeWorkout());
    client.deleteWorkout.mockRejectedValue(new ApiError(0, 'Sem conexão com a internet.'));
    await setup(`/log/workout?id=${fakeWorkout().id}`, client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    await user.press(await screen.findByRole('button', { name: 'Excluir treino' }));
    const buttons = await screen.findAllByRole('button', { name: 'Excluir treino' });
    await user.press(buttons[buttons.length - 1]!);
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();
  });
});

describe('Início com treinos (H12, H14)', () => {
  it('lista os treinos do dia, abre para editar e o "+" registra treino', async () => {
    const client = withHome();
    const { user } = await setup('/', client);
    await user.press(await screen.findByRole('button', { name: 'Supino reto, 60 min, 280 kcal' }));
    expect(await screen.findByRole('header', { name: 'Editar treino' })).toBeOnTheScreen();

    await setup('/', client);
    await user.press(await screen.findByRole('button', { name: 'Registrar' }));
    await user.press(await screen.findByRole('button', { name: 'Treino' }));
    expect(await screen.findByRole('header', { name: 'Registrar treino' })).toBeOnTheScreen();
  });
});

function withHome() {
  return createFakeClient({
    getDashboard: jest
      .fn()
      .mockResolvedValue(fakeDashboard({ workouts: [fakeWorkout()], burnedKcal: 280 })),
    listExercises: jest.fn().mockResolvedValue([fakeExercise()]),
  });
}
