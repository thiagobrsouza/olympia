// Check-in (H15, H16), Histórico e evolução e o aviso de 30 dias, com a API simulada.
import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeCheckIn, fakeDashboard, fakeProfile } from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};
const today = todayInSaoPaulo();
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

const history = [
  fakeCheckIn({
    id: '88888888-8888-4888-8888-888888888883',
    weightKg: 77.6,
    isFirst: false,
    measurements: { waistCm: 87.5 },
    sincePrevious: { weightKg: -0.9, waistCm: -0.5 },
    sinceFirst: { weightKg: -2.4, waistCm: -2.5 },
  }),
  fakeCheckIn({
    id: '88888888-8888-4888-8888-888888888882',
    date: shiftDate(today, -30),
    weightKg: 78.5,
    isFirst: false,
    sincePrevious: { weightKg: -1.5 },
    sinceFirst: { weightKg: -1.5 },
  }),
  fakeCheckIn({ date: '2026-10-01', weightKg: 80 }),
];

describe('Aviso de 30 dias (H16)', () => {
  it('aparece no Início e no Perfil e leva ao check-in', async () => {
    const client = createFakeClient({
      getDashboard: jest.fn().mockResolvedValue(fakeDashboard({ checkInDue: true })),
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ checkInDue: true })),
    });
    const { user } = await setup('/', client);
    expect(await screen.findByText('Hora de atualizar suas medidas')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Fazer check-in' }));
    expect(await screen.findByRole('header', { name: 'Check-in' })).toBeOnTheScreen();

    await setup('/profile', client);
    expect(await screen.findByText('Hora de atualizar suas medidas')).toBeOnTheScreen();
  });

  it('não aparece com check-in em dia', async () => {
    await setup(
      '/profile',
      createFakeClient({ getProfile: jest.fn().mockResolvedValue(fakeProfile()) }),
    );
    expect(await screen.findByRole('button', { name: 'Histórico e evolução' })).toBeOnTheScreen();
    expect(screen.queryByText('Hora de atualizar suas medidas')).toBeNull();
  });
});

describe('Check-in (H15, H16)', () => {
  it('só com o peso, com a atividade do perfil já escolhida', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ activityLevel: 'light' })),
    });
    const { user } = await setup('/profile/check-in', client);
    await screen.findByRole('header', { name: 'Check-in' });
    expect(
      screen.getByRole('button', { name: 'Nível de atividade: Levemente ativo' }),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(await screen.findByText('Informe um número.')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Peso (kg)'), '78,4');
    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(client.createCheckIn).toHaveBeenCalledWith({
      date: today,
      weightKg: 78.4,
      activityLevel: 'light',
      measurements: {},
    });
    expect(await screen.findByText('Check-in salvo. Metas atualizadas.')).toBeOnTheScreen();
  });

  it('medidas opcionais, atividade revisada e erros de faixa', async () => {
    const { user, client } = await setup('/profile/check-in');
    await screen.findByRole('header', { name: 'Check-in' });
    await user.type(screen.getByLabelText('Peso (kg)'), '80');
    await choose(user, /Nível de atividade/, 'Muito ativo');
    await user.type(screen.getByLabelText('Cintura (cm)'), '5');
    await user.type(screen.getByLabelText('Gordura corporal (%)'), '71');
    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(await screen.findByText('Use um valor entre 10 e 300 cm.')).toBeOnTheScreen();
    expect(screen.getByText('Use um valor entre 2 e 70 %.')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('Cintura (cm)'));
    await user.type(screen.getByLabelText('Cintura (cm)'), '88,5');
    await user.clear(screen.getByLabelText('Gordura corporal (%)'));
    await user.press(screen.getByRole('button', { name: 'Dia anterior' }));
    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(client.createCheckIn).toHaveBeenCalledWith({
      date: shiftDate(today, -1),
      weightKg: 80,
      activityLevel: 'intense',
      measurements: { waistCm: 88.5 },
    });
  });

  it('falha ao salvar mostra o erro da API', async () => {
    const client = createFakeClient({
      createCheckIn: jest.fn().mockRejectedValue(new ApiError(0, 'Sem conexão com a internet.')),
    });
    const { user } = await setup('/profile/check-in', client);
    await user.type(await screen.findByLabelText('Peso (kg)'), '80');
    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();
  });

  it('editar o primeiro: só corrige, sem excluir', async () => {
    const client = createFakeClient({
      getCheckIn: jest
        .fn()
        .mockResolvedValue(fakeCheckIn({ measurements: { hipCm: 100 }, activityLevel: 'light' })),
    });
    const { user } = await setup(`/profile/check-in?id=${fakeCheckIn().id}`, client);
    await screen.findByRole('header', { name: 'Editar check-in' });
    expect(screen.getByLabelText('Quadril (cm)').props.value).toBe('100');
    expect(
      screen.getByText('O primeiro check-in não pode ser excluído; você pode corrigi-lo.'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Excluir check-in' })).toBeNull();

    await user.clear(screen.getByLabelText('Peso (kg)'));
    await user.type(screen.getByLabelText('Peso (kg)'), '81');
    await user.press(screen.getByRole('button', { name: 'Salvar check-in' }));
    expect(client.updateCheckIn).toHaveBeenCalledWith(fakeCheckIn().id, {
      date: today,
      weightKg: 81,
      activityLevel: 'light',
      measurements: { hipCm: 100 },
    });
  });

  it('excluir um check-in que não é o primeiro', async () => {
    const other = fakeCheckIn({ id: history[0]!.id, isFirst: false });
    const client = createFakeClient({
      getCheckIn: jest.fn().mockResolvedValue(other),
      deleteCheckIn: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão com a internet.'))
        .mockResolvedValue(undefined),
    });
    const { user } = await setup(`/profile/check-in?id=${other.id}`, client);
    const remove = async () => {
      await user.press(await screen.findByRole('button', { name: 'Excluir check-in' }));
      expect(
        await screen.findByText('O histórico e as metas serão recalculados.'),
      ).toBeOnTheScreen();
      const buttons = screen.getAllByRole('button', { name: 'Excluir check-in' });
      await user.press(buttons[buttons.length - 1]!);
    };
    await remove();
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();
    await remove();
    expect(client.deleteCheckIn).toHaveBeenLastCalledWith(other.id);
    expect(await screen.findByText('Check-in excluído.')).toBeOnTheScreen();
  });

  it('check-in inexistente e erro ao carregar', async () => {
    const client = createFakeClient({
      getCheckIn: jest.fn().mockRejectedValue(new ApiError(404, 'Check-in não encontrado.')),
    });
    await setup(`/profile/check-in?id=${fakeCheckIn().id}`, client);
    expect(await screen.findByText('Não achamos este check-in.')).toBeOnTheScreen();

    client.getProfile
      .mockRejectedValueOnce(new ApiError(500, 'Erro'))
      .mockResolvedValue(fakeProfile());
    const { user } = await setup('/profile/check-in', client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByLabelText('Peso (kg)')).toBeOnTheScreen();
  });
});

describe('Histórico e evolução (H16)', () => {
  it('um único check-in mostra o estado vazio', async () => {
    const { user } = await setup('/profile');
    await user.press(await screen.findByRole('button', { name: 'Histórico e evolução' }));
    expect(await screen.findByText('Sua evolução aparece no próximo check-in')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/Gráfico de peso/)).toBeNull();
    expect(screen.getByText('Primeiro')).toBeOnTheScreen();
  });

  it('gráfico de peso e variações ao anterior e ao primeiro; abre para editar', async () => {
    const client = createFakeClient({ listCheckIns: jest.fn().mockResolvedValue(history) });
    const { user } = await setup('/profile/history', client);
    expect(
      await screen.findByLabelText(
        `Gráfico de peso: de 80 kg em 01/10/2026 a 77,6 kg em ${today.split('-').reverse().join('/')}`,
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Peso: −2,4 kg desde o início · −0,9 kg desde o anterior'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Cintura: −2,5 cm desde o início · −0,5 cm desde o anterior'),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: /^Check-in de Hoje, 77,6 kg/ }));
    expect(await screen.findByRole('header', { name: 'Editar check-in' })).toBeOnTheScreen();
    expect(client.getCheckIn).toHaveBeenCalledWith(history[0]!.id);
  });

  it('erro ao carregar permite tentar de novo; "Fazer check-in" abre o formulário', async () => {
    const client = createFakeClient({
      listCheckIns: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue(history),
    });
    const { user } = await setup('/profile/history', client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    await user.press(await screen.findByRole('button', { name: 'Fazer check-in' }));
    expect(await screen.findByRole('header', { name: 'Check-in' })).toBeOnTheScreen();
  });
});

describe('check-in sem internet (H18)', () => {
  it('avisa que precisa de internet', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockRejectedValue(ApiError.network()),
    });
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/profile/check-in' });
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();
  });
});
