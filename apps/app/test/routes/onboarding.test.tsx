// Onboarding (H05, H06) e Perfil > Meus dados e metas, com a API simulada.
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { OnboardingStep, Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeMe, fakeProfile } from '../fake-client';
import { appRoutes } from './app-routes';

const signedIn = (onboardingStep: OnboardingStep): Session => ({
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep },
});

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', db: 'ok' }) }),
  ) as unknown as typeof fetch;
});

async function setup(
  initialUrl: string,
  client = createFakeClient(),
  step: OnboardingStep = 'profile',
) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session: signedIn(step), client }), { initialUrl });
  return { user, client };
}

type User = ReturnType<typeof userEvent.setup>;
async function choose(user: User, field: RegExp, option: string) {
  await user.press(screen.getByRole('button', { name: field }));
  await user.press(await screen.findByRole('radio', { name: option }));
}

async function fillProfile(user: User, overrides: { height?: string } = {}) {
  await choose(user, /Sexo biológico/, 'Masculino');
  await user.type(screen.getByLabelText('Data de nascimento'), '01011996');
  await user.type(screen.getByLabelText('Altura (cm)'), overrides.height ?? '180');
  await user.type(screen.getByLabelText('Peso (kg)'), '80,5');
  await choose(user, /Nível de atividade/, 'Moderadamente ativo');
}

describe('Onboarding, passo 1: meus dados (H05)', () => {
  it('salva os dados e segue para o objetivo', async () => {
    const client = createFakeClient({
      getProfile: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValue(fakeProfile({ goal: null, targets: null, onboardingStep: 'goal' })),
    });
    const { user } = await setup('/onboarding/profile', client);
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
    expect(screen.getByText(/Passo 1 de 3/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Data de nascimento')).toHaveDisplayValue('');

    await fillProfile(user);
    expect(screen.getByLabelText('Data de nascimento')).toHaveDisplayValue('01/01/1996');
    await user.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(client.saveProfile).toHaveBeenCalledWith({
      sex: 'male',
      birthDate: '1996-01-01',
      heightCm: 180,
      weightKg: 80.5,
      activityLevel: 'moderate',
    });
    expect(await screen.findByRole('header', { name: 'Seu objetivo' })).toBeOnTheScreen();
  });

  it('valores fora de faixa: erro no campo e não avança', async () => {
    const { user, client } = await setup('/onboarding/profile');
    await screen.findByRole('header', { name: 'Meus dados' });
    await fillProfile(user, { height: '99' });
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Use um valor entre 100 e 250 cm.')).toBeOnTheScreen();
    expect(client.saveProfile).not.toHaveBeenCalled();
  });

  it('campos vazios e data inválida mostram o erro de cada campo', async () => {
    const { user, client } = await setup('/onboarding/profile');
    await screen.findByRole('header', { name: 'Meus dados' });
    await user.type(screen.getByLabelText('Data de nascimento'), '3102');
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Use o formato DD/MM/AAAA.')).toBeOnTheScreen();
    expect(screen.getAllByText('Escolha uma opção.').length).toBeGreaterThan(0);
    expect(screen.getByText('Escolha um nível de atividade.')).toBeOnTheScreen();
    expect(screen.getAllByText('Informe um número.')).toHaveLength(2);
    expect(client.saveProfile).not.toHaveBeenCalled();
  });

  it('menor de 18 anos: a API recusa e o erro aparece no campo', async () => {
    const client = createFakeClient({
      saveProfile: jest.fn().mockRejectedValue(
        new ApiError(400, 'Confira os campos destacados.', undefined, {
          birthDate: 'O Olympia é para quem tem de 18 a 120 anos.',
        }),
      ),
    });
    const { user } = await setup('/onboarding/profile', client);
    await screen.findByRole('header', { name: 'Meus dados' });
    await fillProfile(user);
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(
      await screen.findByText('O Olympia é para quem tem de 18 a 120 anos.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Confira os campos destacados.')).toBeOnTheScreen();
  });

  it('volta ao passo 1 com os dados já preenchidos', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ goal: null, onboardingStep: 'goal' })),
    });
    await setup('/onboarding/profile', client, 'goal');
    expect(await screen.findByLabelText('Data de nascimento')).toHaveDisplayValue('01/01/1996');
    expect(screen.getByLabelText('Peso (kg)')).toHaveDisplayValue('80');
  });

  it('falha ao carregar: mostra o erro e tenta de novo', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockRejectedValueOnce(ApiError.network()).mockResolvedValue(null),
    });
    const { user } = await setup('/onboarding/profile', client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });
});

describe('Onboarding, passo 2: objetivo (H06)', () => {
  it('retoma de onde parou: a sessão no passo "goal" abre o objetivo', async () => {
    const client = createFakeClient({
      getProfile: jest
        .fn()
        .mockResolvedValueOnce(fakeProfile({ goal: null, onboardingStep: 'goal' }))
        .mockResolvedValue(fakeProfile({ goal: 'gain' })),
    });
    const { user } = await setup('/', client, 'goal');
    expect(await screen.findByRole('header', { name: 'Seu objetivo' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('Escolha um objetivo.')).toBeOnTheScreen();
    expect(client.saveProfile).not.toHaveBeenCalled();

    await user.press(screen.getByRole('radio', { name: 'Ganhar massa' }));
    expect(screen.getByRole('radio', { name: 'Ganhar massa' })).toBeChecked();
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(client.saveProfile).toHaveBeenCalledWith({
      sex: 'male',
      birthDate: '1996-01-01',
      heightCm: 180,
      activityLevel: 'moderate',
      goal: 'gain',
    });
    expect(await screen.findByRole('header', { name: 'Minhas metas' })).toBeOnTheScreen();
  });

  it('sem dados preenchidos, volta para o passo 1', async () => {
    await setup('/onboarding/goal');
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });

  it('erro ao salvar o objetivo aparece na tela', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ onboardingStep: 'targets' })),
      saveProfile: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const { user } = await setup('/onboarding/goal', client, 'targets');
    await user.press(await screen.findByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/Confere sua internet/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });
});

describe('Onboarding, passo 3: minhas metas (H06)', () => {
  const targetsClient = (overrides = {}) =>
    createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile()),
      me: jest.fn().mockResolvedValue(fakeMe({ onboardingStep: 'done' })),
      ...overrides,
    });

  it('mostra as metas do exemplo da H06 com o aviso e conclui', async () => {
    const { user, client } = await setup('/onboarding/targets', targetsClient(), 'targets');
    expect(await screen.findByLabelText('Calorias: 2.759 kcal por dia')).toBeOnTheScreen();
    expect(screen.getByLabelText('Proteína: 128 g por dia')).toBeOnTheScreen();
    expect(screen.getByLabelText('Carboidrato: 389 g por dia')).toBeOnTheScreen();
    expect(screen.getByLabelText('Gordura: 77 g por dia')).toBeOnTheScreen();
    expect(screen.getByLabelText('Água: 2.800 ml por dia')).toBeOnTheScreen();
    expect(
      screen.getByText('Estimativa, não substitui orientação profissional.'),
    ).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Usar essas metas' }));
    expect(client.useAutoTargets).toHaveBeenCalled();
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('meta manual abaixo da TMB pede confirmação antes de gravar', async () => {
    const setTargets = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(422, 'Abaixo da TMB.', 'below_bmr'))
      .mockResolvedValue(fakeProfile({ targetsMode: 'manual', onboardingStep: 'done' }));
    const { user } = await setup('/onboarding/targets', targetsClient({ setTargets }), 'targets');
    await user.press(await screen.findByRole('button', { name: 'Editar metas' }));
    const kcal = screen.getByLabelText('Calorias (kcal)');
    await user.clear(kcal);
    await user.type(kcal, '1500');
    await user.press(screen.getByRole('button', { name: 'Salvar metas' }));

    expect(setTargets).toHaveBeenLastCalledWith({
      kcal: 1500,
      proteinG: 128,
      carbsG: 389,
      fatG: 77,
      waterMl: 2800,
      confirmBelowBmr: false,
    });
    expect(await screen.findByText(/cerca de 1.780 kcal/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar mesmo assim' }));
    expect(setTargets).toHaveBeenLastCalledWith(expect.objectContaining({ confirmBelowBmr: true }));
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
  });

  it('valida as metas no aparelho e permite cancelar a edição', async () => {
    const { user, client } = await setup('/onboarding/targets', targetsClient(), 'targets');
    await user.press(await screen.findByRole('button', { name: 'Editar metas' }));
    const protein = screen.getByLabelText('Proteína (g)');
    await user.clear(protein);
    await user.type(protein, '12,5');
    await user.press(screen.getByRole('button', { name: 'Salvar metas' }));
    expect(screen.getByText('Use um número inteiro.')).toBeOnTheScreen();
    expect(client.setTargets).not.toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByLabelText('Proteína: 128 g por dia')).toBeOnTheScreen();
  });

  it('cancelar a confirmação mantém a edição aberta', async () => {
    const setTargets = jest.fn().mockRejectedValue(new ApiError(422, 'Abaixo.', 'below_bmr'));
    const { user } = await setup('/onboarding/targets', targetsClient({ setTargets }), 'targets');
    await user.press(await screen.findByRole('button', { name: 'Editar metas' }));
    await user.press(screen.getByRole('button', { name: 'Salvar metas' }));
    expect(await screen.findByText('Meta abaixo do gasto em repouso')).toBeOnTheScreen();
    const cancel = screen.getAllByRole('button', { name: 'Cancelar' });
    await user.press(cancel[cancel.length - 1]!);
    expect(screen.queryByText('Meta abaixo do gasto em repouso')).toBeNull();
    expect(screen.getByLabelText('Calorias (kcal)')).toBeOnTheScreen();
  });

  it('erros da API ao concluir ou salvar aparecem na tela', async () => {
    const client = targetsClient({
      useAutoTargets: jest.fn().mockRejectedValue(ApiError.network()),
      setTargets: jest.fn().mockRejectedValue(
        new ApiError(400, 'Confira os campos destacados.', undefined, {
          kcal: 'Use no máximo 10.000.',
        }),
      ),
    });
    const { user } = await setup('/onboarding/targets', client, 'targets');
    await user.press(await screen.findByRole('button', { name: 'Usar essas metas' }));
    expect(await screen.findByText(/Confere sua internet/)).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Editar metas' }));
    await user.press(screen.getByRole('button', { name: 'Salvar metas' }));
    expect(await screen.findByText('Use no máximo 10.000.')).toBeOnTheScreen();
  });

  it('sem objetivo, volta para o passo 2', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ goal: null, targets: null })),
    });
    await setup('/onboarding/targets', client, 'goal');
    expect(await screen.findByRole('header', { name: 'Seu objetivo' })).toBeOnTheScreen();
  });

  it('sem dados, volta para o passo 1; o botão Voltar leva ao objetivo', async () => {
    await setup('/onboarding/targets');
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();

    const { user } = await setup('/onboarding/targets', targetsClient(), 'targets');
    await user.press(await screen.findByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('header', { name: 'Seu objetivo' })).toBeOnTheScreen();
  });
});

describe('Perfil > Meus dados e metas (H05, H06)', () => {
  const doneProfile = (overrides = {}) => fakeProfile({ onboardingStep: 'done', ...overrides });

  it('o Perfil mostra o resumo e abre Meus dados e metas', async () => {
    const client = createFakeClient({ getProfile: jest.fn().mockResolvedValue(doneProfile()) });
    const { user } = await setup('/profile', client, 'done');
    expect(await screen.findByText('Objetivo: Manter o peso')).toBeOnTheScreen();
    expect(screen.getByText('2.759 kcal')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Meus dados e metas' }));
    expect(await screen.findByRole('header', { name: 'Meus dados e metas' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/profile/data');
  });

  it('edita dados e objetivo; o peso fica só para o check-in', async () => {
    const saved = doneProfile({
      goal: 'lose',
      targets: { kcal: 2207, proteinG: 160, carbsG: 0, fatG: 0, waterMl: 2800 },
    });
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(doneProfile()),
      saveProfile: jest.fn().mockResolvedValue(saved),
    });
    const { user } = await setup('/profile/data', client, 'done');
    expect(await screen.findByText('O peso muda pelo check-in.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Peso (kg)')).toBeNull();

    await user.press(screen.getByRole('radio', { name: 'Perder peso' }));
    await user.press(screen.getByRole('button', { name: 'Salvar dados' }));
    expect(client.saveProfile).toHaveBeenCalledWith({
      sex: 'male',
      birthDate: '1996-01-01',
      heightCm: 180,
      activityLevel: 'moderate',
      goal: 'lose',
    });
    expect(await screen.findByText('Dados salvos.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias: 2.207 kcal por dia')).toBeOnTheScreen();
  });

  it('erro ao salvar os dados aparece no campo', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(doneProfile()),
      saveProfile: jest.fn().mockRejectedValue(
        new ApiError(400, 'Confira os campos destacados.', undefined, {
          heightCm: 'Fora da faixa.',
        }),
      ),
    });
    const { user } = await setup('/profile/data', client, 'done');
    await user.press(await screen.findByRole('button', { name: 'Salvar dados' }));
    expect(await screen.findByText('Fora da faixa.')).toBeOnTheScreen();

    const altura = screen.getByLabelText('Altura (cm)');
    await user.clear(altura);
    await user.press(screen.getByRole('button', { name: 'Salvar dados' }));
    expect(screen.getByText('Informe um número.')).toBeOnTheScreen();
  });

  it('metas fixadas mostram o aviso e voltam ao automático com um toque', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(doneProfile({ targetsMode: 'manual' })),
      useAutoTargets: jest.fn().mockResolvedValue(doneProfile()),
    });
    const { user } = await setup('/profile/data', client, 'done');
    expect(await screen.findByText('Fixadas por você: não mudam sozinhas')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar ao cálculo automático' }));
    expect(client.useAutoTargets).toHaveBeenCalled();
    expect(await screen.findByText('Metas salvas.')).toBeOnTheScreen();
    expect(screen.getByText('Calculadas automaticamente')).toBeOnTheScreen();
  });

  it('falha ao carregar mostra o erro; voltar leva ao Perfil', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const { user } = await setup('/profile/data', client, 'done');
    expect(await screen.findByText('Não deu para carregar seus dados.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('header', { name: 'Perfil' })).toBeOnTheScreen();
  });

  it('sem dados ainda, volta ao Início', async () => {
    await setup('/profile/data', createFakeClient(), 'done');
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });

  it('sem objetivo, o painel pede para escolher um', async () => {
    const client = createFakeClient({
      getProfile: jest.fn().mockResolvedValue(doneProfile({ goal: null, targets: null })),
    });
    await setup('/profile/data', client, 'done');
    expect(await screen.findByText('Escolha um objetivo para ver suas metas.')).toBeOnTheScreen();
  });
});
