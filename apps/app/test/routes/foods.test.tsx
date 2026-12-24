// Alimentos (H07, H08): lista, busca, detalhe e meu alimento, com a API simulada.
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { Platform } from 'react-native';
import { scanNutritionLabel } from '../../src/features/foods/scanLabel';
import { createFakeClient, fakeFood, fakeMyFood, foodPage } from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', db: 'ok' }) }),
  ) as unknown as typeof fetch;
});

async function setup(initialUrl: string, client = createFakeClient()) {
  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await renderRouter(appRoutes({ session, client }), { initialUrl });
  return { user, client };
}

/** Espera o tempo da busca enquanto a pessoa digita. */
const afterTyping = () => act(() => jest.advanceTimersByTimeAsync(400));

describe('Aba Alimentos (H07)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('lista os oficiais com kcal por 100 g e filtra por categoria', async () => {
    const { user, client } = await setup('/foods');
    expect(
      await screen.findByRole('button', { name: 'Arroz, tipo 1, cozido, 128 kcal por 100 g' }),
    ).toBeOnTheScreen();
    expect(client.searchFoods).toHaveBeenLastCalledWith({
      scope: 'official',
      q: '',
      category: undefined,
      page: 1,
      pageSize: 20,
    });

    await user.press(screen.getByRole('radio', { name: 'Frutas' }));
    await waitFor(() =>
      expect(client.searchFoods).toHaveBeenLastCalledWith(
        expect.objectContaining({ scope: 'official', category: 'fruits' }),
      ),
    );
    expect(screen.getByRole('radio', { name: 'Frutas' })).toBeChecked();
  });

  it('busca em oficiais e meus juntos, com o meu marcado', async () => {
    const client = createFakeClient();
    client.searchFoods
      .mockResolvedValueOnce(foodPage([fakeFood()]))
      .mockResolvedValue(foodPage([fakeMyFood({ name: 'Arroz da vó' }), fakeFood()]));
    const { user } = await setup('/foods', client);
    await screen.findByText('Arroz, tipo 1, cozido');

    await user.type(screen.getByLabelText('Buscar alimento'), 'arroz');
    await afterTyping();
    await waitFor(() =>
      expect(client.searchFoods).toHaveBeenLastCalledWith(
        expect.objectContaining({ scope: 'all', q: 'arroz', page: 1 }),
      ),
    );
    expect(
      await screen.findByRole('button', { name: 'Arroz da vó (Meu), 120 kcal por 100 g' }),
    ).toBeOnTheScreen();
  });

  it('busca sem resultado oferece cadastrar um alimento personalizado', async () => {
    const client = createFakeClient();
    client.searchFoods
      .mockResolvedValueOnce(foodPage([fakeFood()]))
      .mockResolvedValue(foodPage([]));
    const { user } = await setup('/foods', client);
    await screen.findByText('Arroz, tipo 1, cozido');

    await user.type(screen.getByLabelText('Buscar alimento'), 'tapioca recheada');
    await afterTyping();
    expect(await screen.findByText('Não achamos esse alimento')).toBeOnTheScreen();
    const create = screen.getAllByRole('button', { name: 'Cadastrar personalizado' });
    await user.press(create[create.length - 1]!);
    expect(await screen.findByRole('header', { name: 'Novo alimento' })).toBeOnTheScreen();
  });

  it('aba "Meus alimentos" vazia orienta a cadastrar', async () => {
    const client = createFakeClient();
    client.searchFoods
      .mockResolvedValueOnce(foodPage([fakeFood()]))
      .mockResolvedValue(foodPage([]));
    const { user } = await setup('/foods', client);
    await screen.findByText('Arroz, tipo 1, cozido');
    await user.press(screen.getByRole('tab', { name: 'Meus alimentos' }));
    expect(await screen.findByText('Você ainda não cadastrou alimentos')).toBeOnTheScreen();
    expect(client.searchFoods).toHaveBeenLastCalledWith({
      scope: 'mine',
      q: '',
      page: 1,
      pageSize: 20,
    });
    expect(screen.queryByRole('radio', { name: 'Frutas' })).toBeNull();
  });

  it('pagina quando há mais de 20', async () => {
    const client = createFakeClient();
    client.searchFoods.mockResolvedValue(foodPage([fakeFood()], { total: 45 }));
    const { user } = await setup('/foods', client);
    expect(await screen.findByText('Página 1 de 3')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Próxima página' }));
    await waitFor(() =>
      expect(client.searchFoods).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    );
  });

  it('erro de rede mostra "tentar de novo"', async () => {
    const client = createFakeClient();
    client.searchFoods
      .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
      .mockResolvedValue(foodPage([fakeFood()]));
    const { user } = await setup('/foods', client);
    expect(await screen.findByText('Não deu para carregar os alimentos.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Arroz, tipo 1, cozido')).toBeOnTheScreen();
  });

  it('abre o detalhe ao tocar no alimento', async () => {
    const { user, client } = await setup('/foods');
    await user.press(
      await screen.findByRole('button', { name: 'Arroz, tipo 1, cozido, 128 kcal por 100 g' }),
    );
    expect(await screen.findByRole('header', { name: 'Arroz, tipo 1, cozido' })).toBeOnTheScreen();
    expect(client.getFood).toHaveBeenCalledWith(fakeFood().id);
  });
});

describe('Detalhe do alimento (H07)', () => {
  it('mostra nutrientes por 100 g e a fonte TACO com o código, sem editar', async () => {
    await setup(`/foods/${fakeFood().id}`);
    expect(await screen.findByRole('header', { name: 'Arroz, tipo 1, cozido' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias: 128,3 kcal por 100 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Proteína: 2,5 g por 100 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fibra: 1,6 g por 100 g')).toBeOnTheScreen();
    expect(screen.getByText('TACO 4ª ed., NEPA/UNICAMP · item 3')).toBeOnTheScreen();
    expect(screen.getByText('Carboidratos preparados')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
  });

  it('meu alimento mostra a porção, fibra não informada e permite editar', async () => {
    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    const { user } = await setup(`/foods/${fakeMyFood().id}`, client);
    expect(await screen.findByText('Cadastrado por você')).toBeOnTheScreen();
    expect(screen.getByText('170 g')).toBeOnTheScreen();
    expect(screen.getByText('204 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fibra: não informado por 100 g')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Editar' }));
    expect(await screen.findByRole('header', { name: 'Editar alimento' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Nome')).toHaveDisplayValue('Iogurte grego da Ana');
  });

  it('alimento que não existe (ou de outra pessoa) mostra "não achamos"', async () => {
    const client = createFakeClient({
      getFood: jest.fn().mockRejectedValue(new ApiError(404, 'Alimento não encontrado.')),
    });
    await setup('/foods/33333333-3333-4333-8333-333333333333', client);
    expect(await screen.findByText('Não achamos esse alimento')).toBeOnTheScreen();
  });

  it('erro de rede no detalhe permite tentar de novo', async () => {
    const client = createFakeClient({
      getFood: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue(fakeFood()),
    });
    const user = userEvent.setup();
    await renderRouter(appRoutes({ session, client }), { initialUrl: `/foods/${fakeFood().id}` });
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('TACO 4ª ed., NEPA/UNICAMP · item 3')).toBeOnTheScreen();
  });
});

describe('Meu alimento (H08)', () => {
  async function fill(user: ReturnType<typeof userEvent.setup>, kcal = '120') {
    await user.type(screen.getByLabelText('Nome'), 'Iogurte grego da Ana');
    await user.type(screen.getByLabelText('Calorias (kcal por 100)'), kcal);
    await user.type(screen.getByLabelText('Proteína (g por 100)'), '8');
    await user.type(screen.getByLabelText('Carboidrato (g por 100)'), '5,5');
    await user.type(screen.getByLabelText('Gordura (g por 100)'), '7');
  }

  it('cadastra e abre o detalhe', async () => {
    const user = userEvent.setup();
    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    expect(await screen.findByRole('header', { name: 'Novo alimento' })).toBeOnTheScreen();
    await fill(user);
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(client.createFood).toHaveBeenCalledWith({
      name: 'Iogurte grego da Ana',
      unit: 'g',
      servingSize: 100,
      kcal100: 120,
      protein100: 8,
      carbs100: 5.5,
      fat100: 7,
      fiber100: null,
    });
    expect(await screen.findByText('Alimento salvo.')).toBeOnTheScreen();
    expect(await screen.findByText('Cadastrado por você')).toBeOnTheScreen();
  });

  it('mostra erro no campo e não envia com valores inválidos', async () => {
    const user = userEvent.setup();
    const client = createFakeClient();
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    await screen.findByRole('header', { name: 'Novo alimento' });
    await user.type(screen.getByLabelText('Calorias (kcal por 100)'), 'abc');
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(await screen.findByText('Informe o nome.')).toBeOnTheScreen();
    expect(screen.getAllByText('Informe um número.').length).toBeGreaterThanOrEqual(1);
    expect(client.createFood).not.toHaveBeenCalled();
  });

  it('macros incoerentes pedem confirmação antes de salvar', async () => {
    const user = userEvent.setup();
    const client = createFakeClient();
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    await screen.findByRole('header', { name: 'Novo alimento' });
    await fill(user, '50');
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(await screen.findByText('Confira os valores')).toBeOnTheScreen();
    expect(screen.getByText(/somam cerca de 117 kcal, bem mais que as 50 kcal/)).toBeOnTheScreen();
    expect(client.createFood).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Salvar assim mesmo' }));
    expect(client.createFood).toHaveBeenCalledWith(
      expect.objectContaining({ kcal100: 50, confirmMacroMismatch: true }),
    );
  });

  it('se a API acusar macros incoerentes, também pergunta', async () => {
    const user = userEvent.setup();
    const client = createFakeClient({
      createFood: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(422, 'Confira.', 'macro_mismatch'))
        .mockResolvedValue(fakeMyFood()),
    });
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    await screen.findByRole('header', { name: 'Novo alimento' });
    await fill(user);
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    await user.press(await screen.findByRole('button', { name: 'Salvar assim mesmo' }));
    expect(client.createFood).toHaveBeenLastCalledWith(
      expect.objectContaining({ confirmMacroMismatch: true }),
    );
  });

  it('erro da API aparece no formulário', async () => {
    const user = userEvent.setup();
    const client = createFakeClient({
      createFood: jest
        .fn()
        .mockRejectedValue(
          new ApiError(400, 'Confira os campos.', undefined, { name: 'Nome ruim.' }),
        ),
    });
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    await screen.findByRole('header', { name: 'Novo alimento' });
    await fill(user);
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(await screen.findByText('Nome ruim.')).toBeOnTheScreen();
    expect(screen.getByText('Confira os campos.')).toBeOnTheScreen();
  });

  it('edita (unidade ml) e exclui o próprio', async () => {
    const user = userEvent.setup();
    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    await renderRouter(appRoutes({ session, client }), {
      initialUrl: `/foods/custom/${fakeMyFood().id}`,
    });
    expect(await screen.findByLabelText('Porção de referência (g)')).toHaveDisplayValue('170');
    await user.press(screen.getByRole('button', { name: /Unidade/ }));
    await user.press(await screen.findByRole('radio', { name: 'Mililitros (ml)' }));
    expect(await screen.findByLabelText('Porção de referência (ml)')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(client.updateFood).toHaveBeenCalledWith(
      fakeMyFood().id,
      expect.objectContaining({ unit: 'ml', servingSize: 170 }),
    );

    await renderRouter(appRoutes({ session, client }), {
      initialUrl: `/foods/custom/${fakeMyFood().id}`,
    });
    await user.press(await screen.findByRole('button', { name: 'Excluir alimento' }));
    // O ConfirmModal é achado pelo título (o Modal não expõe o papel no ambiente de teste).
    expect(await screen.findByText('Excluir alimento?')).toBeOnTheScreen();
    expect(screen.getByText(/continua igual/)).toBeOnTheScreen();
    const confirm = screen.getAllByRole('button', { name: 'Excluir alimento' });
    await user.press(confirm[confirm.length - 1]!);
    expect(client.deleteFood).toHaveBeenCalledWith(fakeMyFood().id);
    expect(await screen.findByText('Alimento excluído.')).toBeOnTheScreen();
  });

  it('alimento oficial não abre no formulário', async () => {
    await setup(`/foods/custom/${fakeFood().id}`);
    expect(await screen.findByText('Não achamos esse alimento')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Salvar alimento' })).toBeNull();
  });
});

// A câmera e o leitor de texto são do aparelho: aqui a leitura é simulada.
// SCAN_READY por getter: cada teste escolhe se a função está pronta ou em beta.
let mockScanReady = true;
jest.mock('../../src/features/foods/scanLabel', () => ({
  scanNutritionLabel: jest.fn(),
  get SCAN_READY() {
    return mockScanReady;
  },
}));

describe('Foto da tabela nutricional (H21)', () => {
  const scan = jest.mocked(scanNutritionLabel);

  async function openNew(client = createFakeClient()) {
    const user = userEvent.setup();
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/new' });
    await screen.findByRole('header', { name: 'Novo alimento' });
    return { user, client };
  }

  it('pré-preenche os campos para revisar e salva o que a pessoa conferiu', async () => {
    scan.mockResolvedValue({
      status: 'read',
      reading: {
        unit: 'ml',
        servingSize: 200,
        kcal100: 60,
        protein100: 3.2,
        carbs100: 4.8,
        fat100: 3,
      },
    });
    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    const { user } = await openNew(client);

    await user.press(screen.getByRole('button', { name: 'Ler tabela nutricional' }));
    expect(
      await screen.findByText('Tabela lida. Confira os valores antes de salvar.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias (kcal por 100)')).toHaveDisplayValue('60');
    expect(screen.getByLabelText('Proteína (g por 100)')).toHaveDisplayValue('3,2');
    expect(screen.getByLabelText('Porção de referência (ml)')).toHaveDisplayValue('200');

    await user.type(screen.getByLabelText('Nome'), 'Leite da fazenda');
    await user.press(screen.getByRole('button', { name: 'Salvar alimento' }));
    expect(client.createFood).toHaveBeenCalledWith({
      name: 'Leite da fazenda',
      unit: 'ml',
      servingSize: 200,
      kcal100: 60,
      protein100: 3.2,
      carbs100: 4.8,
      fat100: 3,
      fiber100: null,
    });
  });

  it('se a leitura falha, oferece preencher à mão', async () => {
    scan.mockResolvedValue({ status: 'failed' });
    const { user } = await openNew();
    await user.press(screen.getByRole('button', { name: 'Ler tabela nutricional' }));
    expect(await screen.findByText('Não consegui ler a tabela, preenche à mão?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias (kcal por 100)')).toHaveDisplayValue('');
  });

  it('sem permissão da câmera, explica e segue com o formulário', async () => {
    scan.mockResolvedValue({ status: 'denied' });
    const { user } = await openNew();
    await user.press(screen.getByRole('button', { name: 'Ler tabela nutricional' }));
    expect(
      await screen.findByText(
        'Sem acesso à câmera. Libere nas configurações do celular ou preencha à mão.',
      ),
    ).toBeOnTheScreen();
  });

  it('desistir da foto não mostra aviso', async () => {
    scan.mockResolvedValue({ status: 'cancelled' });
    const { user } = await openNew();
    await user.press(screen.getByRole('button', { name: 'Ler tabela nutricional' }));
    await waitFor(() => expect(scan).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('em beta, o botão aparece desativado com o aviso', async () => {
    mockScanReady = false;
    try {
      await openNew();
      expect(screen.getByRole('button', { name: 'Ler tabela nutricional' })).toBeDisabled();
      expect(
        screen.getByText('Beta: a leitura da tabela pela foto ainda está em desenvolvimento.'),
      ).toBeOnTheScreen();
    } finally {
      mockScanReady = true;
    }
  });

  it('não aparece na web nem ao editar um alimento', async () => {
    const original = Platform.OS;
    Platform.OS = 'web';
    try {
      await openNew();
      expect(screen.queryByRole('button', { name: 'Ler tabela nutricional' })).toBeNull();
    } finally {
      Platform.OS = original;
    }

    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/foods/custom/f-mine' });
    await screen.findByRole('header', { name: 'Editar alimento' });
    expect(screen.queryByRole('button', { name: 'Ler tabela nutricional' })).toBeNull();
  });
});
