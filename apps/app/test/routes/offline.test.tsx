// Usar sem internet (H18), com a API simulada.
import { todayInSaoPaulo } from '@olympia/shared';
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeMe } from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};
const today = todayInSaoPaulo();

async function setup(client = createFakeClient(), initialUrl = '/') {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session, client }), { initialUrl });
  return { user, client };
}

describe('offline (H18)', () => {
  it('mostra "Você está offline" com o número de registros aguardando envio', async () => {
    const { client } = await setup();
    await screen.findByText('Que tal registrar seu café da manhã?');
    expect(screen.queryByText(/Você está offline/)).toBeNull();

    await act(() => client.connectivity.set(false));
    expect(screen.getByText('Você está offline')).toBeOnTheScreen();
    await act(() =>
      client.outbox.add({
        id: 'w1',
        kind: 'water',
        method: 'PUT',
        path: '/water-logs/w1',
        body: {},
        date: today,
        label: 'Água · 250 ml',
      }),
    );
    expect(screen.getByText('Você está offline · 1 registro aguardando envio')).toBeOnTheScreen();

    await act(() => client.connectivity.set(true));
    expect(screen.queryByText(/Você está offline/)).toBeNull();
  });

  it('registro na fila aparece no Início como "aguardando envio" e some ao ser enviado', async () => {
    const client = createFakeClient({ putWaterLog: jest.fn().mockResolvedValue('queued') });
    const { user } = await setup(client);
    await user.press(await screen.findByRole('button', { name: /300 ml/ }));
    expect(
      await screen.findByText('Sem internet: salvo no aparelho e enviado quando a conexão voltar.'),
    ).toBeOnTheScreen();

    await act(() =>
      client.outbox.add({
        id: 'w1',
        kind: 'water',
        method: 'PUT',
        path: '/water-logs/w1',
        body: {},
        date: today,
        label: 'Água · 250 ml',
      }),
    );
    expect(screen.getByText('Água · 250 ml')).toBeOnTheScreen();
    // Título do cartão e situação do item.
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2);
    const before = client.getDashboard.mock.calls.length;

    await act(() => client.outbox.remove('w1'));
    expect(screen.queryByText('Água · 250 ml')).toBeNull();
    // Enviou: o painel busca os totais de novo.
    expect(client.getDashboard.mock.calls.length).toBeGreaterThan(before);
  });

  it('recusado pelo servidor: mostra o motivo e deixa descartar ou corrigir', async () => {
    const client = createFakeClient();
    const { user } = await setup(client);
    await screen.findByText('Que tal registrar seu café da manhã?');
    await act(async () => {
      await client.outbox.add({
        id: 'f1',
        kind: 'food',
        method: 'PUT',
        path: '/food-logs/f1',
        body: { meal: 'lunch' },
        date: today,
        label: 'Arroz',
      });
      await client.outbox.add({
        id: 't1',
        kind: 'workout',
        method: 'PUT',
        path: '/workouts/t1',
        body: {},
        date: today,
        label: 'Treino · 45 min',
      });
      await client.outbox.fail('f1', 'Este alimento não está mais disponível.');
      await client.outbox.fail('t1', 'Exercício excluído.');
    });
    expect(
      screen.getByText('Não foi aceito pelo servidor: Este alimento não está mais disponível.'),
    ).toBeOnTheScreen();

    await user.press(screen.getAllByRole('button', { name: 'Descartar' })[1]!);
    expect(await screen.findByText('Registro descartado.')).toBeOnTheScreen();
    expect(screen.queryByText('Treino · 45 min')).toBeNull();

    await user.press(screen.getByRole('button', { name: 'Corrigir' }));
    expect(client.outbox.items()).toEqual([]);
    expect(await screen.findByRole('header', { name: 'Registrar alimento' })).toBeOnTheScreen();
  });

  it('corrigir água, treino e refeição padrão abre a tela de registrar de cada um', async () => {
    const client = createFakeClient();
    const { user } = await setup(client);
    await screen.findByText('Que tal registrar seu café da manhã?');
    const failed = async (kind: 'water' | 'workout' | 'meal', path: string) => {
      await act(async () => {
        await client.outbox.add({
          id: kind,
          kind,
          method: 'PUT',
          path,
          body: {},
          date: today,
          label: kind,
        });
        await client.outbox.fail(kind, 'Recusado.');
      });
      await user.press(await screen.findByRole('button', { name: 'Corrigir' }));
    };

    await failed('water', '/water-logs/water');
    expect(await screen.findByRole('header', { name: 'Registrar água' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    await failed('workout', '/workouts/workout');
    expect(await screen.findByRole('header', { name: 'Registrar treino' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    await failed('meal', '/meal-templates/44444444-4444-4444-8444-444444444444/log');
    expect(client.getMealTemplate).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444');
  });

  it('refeição padrão registrada sem internet avisa que ficou no aparelho', async () => {
    const client = createFakeClient({
      logMealTemplate: jest.fn().mockResolvedValue('queued'),
    });
    const { user } = await setup(client, '/foods/meals/44444444-4444-4444-8444-444444444444');
    await screen.findByRole('header', { name: 'Refeição' });
    await user.press(screen.getByRole('button', { name: /Refeição/ }));
    await user.press(await screen.findByRole('radio', { name: 'Almoço' }));
    await user.press(screen.getByRole('button', { name: 'Registrar refeição' }));
    expect(
      await screen.findByText('Sem internet: salvo no aparelho e enviado quando a conexão voltar.'),
    ).toBeOnTheScreen();
  });
});

describe('abrir o app sem internet (H18)', () => {
  it('entra com a conta guardada no aparelho', async () => {
    const client = createFakeClient({
      restore: jest.fn().mockRejectedValue(new ApiError(0, 'Precisa de internet para isso.')),
      me: jest.fn().mockResolvedValue(fakeMe({ onboardingStep: 'done' })),
    });
    await renderRouter(appRoutes({ client }), { initialUrl: '/' });
    expect(await screen.findByText('Que tal registrar seu café da manhã?')).toBeOnTheScreen();
  });

  it('outro erro ao abrir volta para Entrar', async () => {
    const client = createFakeClient({
      restore: jest.fn().mockRejectedValue(new ApiError(500, 'Erro')),
    });
    await renderRouter(appRoutes({ client }), { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});
