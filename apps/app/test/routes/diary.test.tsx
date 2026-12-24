// Início (H12), Registrar alimento (H09) e Registrar água (H11), com a API simulada.
import { shiftDate, todayInSaoPaulo } from '@olympia/shared';
import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { messages } from '../../src/i18n/pt-BR';
import { ApiError } from '../../src/lib/api';
import {
  createFakeClient,
  fakeDashboard,
  fakeFood,
  fakeFoodLog,
  fakeMealTemplate,
  fakeMyFood,
  foodPage,
} from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};
const today = todayInSaoPaulo();
/** Nome falado de um dia no calendário: "15 de novembro de 2026". */
const spokenDay = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return messages.diary.dayLabel(day!, messages.diary.months[month! - 1]!, year!);
};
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

describe('Início (H12)', () => {
  it('dia vazio: anel, saldo igual à meta e orientação para registrar', async () => {
    const { client } = await setup('/');
    expect(await screen.findByText('Que tal registrar seu café da manhã?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias do dia: 0 de 2.759 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Saldo do dia: Faltam 2.759 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Proteína: 0 de 128 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Água: 0 de 2.800 ml')).toBeOnTheScreen();
    expect(screen.getByText('Nenhum treino registrado neste dia.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeOnTheScreen();
    expect(client.getDashboard).toHaveBeenCalledWith(today);
  });

  it('dia com registros: refeições, macros e saldo acima da meta', async () => {
    const client = createFakeClient({
      getDashboard: jest.fn().mockResolvedValue(
        fakeDashboard({
          consumed: { kcal: 3000.4, proteinG: 140, carbsG: 300, fatG: 90 },
          balanceKcal: -241,
          water: { totalMl: 1300, targetMl: 2800, items: [] },
          meals: {
            breakfast: [],
            lunch: [fakeFoodLog()],
            snack: [],
            dinner: [],
            supper: [],
          },
        }),
      ),
    });
    await setup('/', client);
    expect(await screen.findByLabelText('Saldo do dia: 241 kcal acima da meta')).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias do dia: 3.000 de 2.759 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Gordura: 90 de 77 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Água: 1.300 de 2.800 ml')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Arroz, tipo 1, cozido, 150 g, 192 kcal' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Que tal registrar seu café da manhã?')).toBeNull();
  });

  it('sem metas, pede para defini-las no Perfil', async () => {
    const client = createFakeClient({
      getDashboard: jest.fn().mockResolvedValue(
        fakeDashboard({
          targets: null,
          balanceKcal: null,
          water: { totalMl: 0, targetMl: null, items: [] },
        }),
      ),
    });
    await setup('/', client);
    expect(
      await screen.findByText('Defina suas metas no Perfil para ver o saldo.'),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Calorias do dia: 0 kcal')).toBeOnTheScreen();
  });

  it('navega pelos dias sem passar de hoje', async () => {
    const { user, client } = await setup('/');
    await screen.findByText('Refeições do dia');
    expect(screen.getByRole('button', { name: 'Próximo dia' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'Dia anterior' }));
    expect(await screen.findByRole('button', { name: 'Ontem' })).toBeOnTheScreen();
    await waitFor(() => expect(client.getDashboard).toHaveBeenLastCalledWith(yesterday));
    await user.press(screen.getByRole('button', { name: 'Próximo dia' }));
    expect(await screen.findByRole('button', { name: 'Hoje' })).toBeOnTheScreen();
  });

  it('tocar na data abre o calendário: escolhe um dia do mês anterior e bloqueia o futuro', async () => {
    const { user, client } = await setup('/');
    await screen.findByText('Refeições do dia');
    await user.press(screen.getByRole('button', { name: 'Hoje' }));
    expect(await screen.findByRole('header', { name: 'Escolha o dia' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();

    const tomorrow = shiftDate(today, 1);
    if (tomorrow.slice(0, 7) === today.slice(0, 7)) {
      expect(screen.getByRole('button', { name: spokenDay(tomorrow) })).toBeDisabled();
    }

    await user.press(screen.getByRole('button', { name: 'Mês anterior' }));
    const [year, month] = today.split('-').map(Number);
    const previous =
      month === 1 ? `${year! - 1}-12-15` : `${year}-${String(month! - 1).padStart(2, '0')}-15`;
    await user.press(screen.getByRole('button', { name: spokenDay(previous) }));
    await waitFor(() => expect(client.getDashboard).toHaveBeenLastCalledWith(previous));
    expect(screen.queryByRole('header', { name: 'Escolha o dia' })).toBeNull();
  });

  it('erro mostra "tentar de novo"', async () => {
    const client = createFakeClient({
      getDashboard: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue(fakeDashboard()),
    });
    const { user } = await setup('/', client);
    expect(await screen.findByText('Não deu para carregar o seu dia.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Refeições do dia')).toBeOnTheScreen();
  });

  it('atalho de água soma na hora e "Desfazer" apaga o mesmo registro', async () => {
    const { user, client } = await setup('/');
    await user.press(await screen.findByRole('button', { name: 'Adicionar 300 ml de água' }));
    expect(client.putWaterLog).toHaveBeenCalledWith(expect.any(String), {
      date: today,
      amountMl: 300,
    });
    const id = client.putWaterLog.mock.calls[0]![0];
    expect(await screen.findByText('300 ml adicionados.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Desfazer' }));
    expect(client.deleteWaterLog).toHaveBeenCalledWith(id);
    expect(await screen.findByText('Registro desfeito.')).toBeOnTheScreen();
  });

  it('falha ao salvar água avisa', async () => {
    const client = createFakeClient({
      putWaterLog: jest.fn().mockRejectedValue(new ApiError(0, 'Sem conexão')),
    });
    const { user } = await setup('/', client);
    await user.press(await screen.findByRole('button', { name: 'Adicionar 500 ml de água' }));
    expect(await screen.findByText('Não deu para salvar. Tenta de novo?')).toBeOnTheScreen();
  });

  it('o "+" abre Registrar alimento e "Outro valor" abre Registrar água', async () => {
    const { user } = await setup('/');
    await user.press(await screen.findByRole('button', { name: 'Registrar' }));
    await user.press(await screen.findByRole('button', { name: 'Alimento ou refeição salva' }));
    expect(await screen.findByRole('header', { name: 'Registrar alimento' })).toBeOnTheScreen();

    await setup('/');
    await user.press(await screen.findByRole('button', { name: 'Registrar' }));
    await user.press(await screen.findByRole('button', { name: 'Água' }));
    expect(await screen.findByRole('header', { name: 'Registrar água' })).toBeOnTheScreen();

    await setup('/');
    await user.press(await screen.findByRole('button', { name: 'Outro valor' }));
    expect(await screen.findByRole('header', { name: 'Registrar água' })).toBeOnTheScreen();
  });

  it('adicionar numa refeição já escolhe a refeição; tocar no item abre a edição', async () => {
    const client = createFakeClient({
      getDashboard: jest.fn().mockResolvedValue(
        fakeDashboard({
          meals: { breakfast: [], lunch: [fakeFoodLog()], snack: [], dinner: [], supper: [] },
        }),
      ),
    });
    const { user } = await setup('/', client);
    await user.press(
      await screen.findByRole('button', { name: 'Arroz, tipo 1, cozido, 150 g, 192 kcal' }),
    );
    expect(await screen.findByRole('header', { name: 'Editar registro' })).toBeOnTheScreen();
    expect(await screen.findByLabelText('Quantidade (g)')).toHaveDisplayValue('150');

    await setup('/', client);
    await user.press(await screen.findByRole('button', { name: 'Adicionar em Jantar' }));
    expect(await screen.findByRole('header', { name: 'Registrar alimento' })).toBeOnTheScreen();
    expect(screen).toHaveSearchParams({ date: today, meal: 'dinner' });
  });
});

describe('Refeição salva a partir do Início (H10)', () => {
  it('"Adicionar em Lanche" mostra as refeições salvas e registra tudo naquela refeição e data', async () => {
    const template = fakeMealTemplate({ name: 'Lanche pão, queijo e ovo' });
    const client = createFakeClient({
      listMealTemplates: jest.fn().mockResolvedValue([template]),
      getMealTemplate: jest.fn().mockResolvedValue(template),
    });
    const { user } = await setup(`/log/food?date=${yesterday}&meal=snack`, client);
    await user.press(
      await screen.findByRole('button', {
        name: 'Lanche pão, queijo e ovo, 1 alimento · 128 kcal',
      }),
    );
    expect(await screen.findByRole('header', { name: 'Registrar refeição' })).toBeOnTheScreen();
    expect(screen.getByText('Arroz, tipo 1, cozido: 100 g')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Registrar refeição' }));
    expect(client.logMealTemplate).toHaveBeenCalledWith(template.id, {
      date: yesterday,
      meal: 'snack',
      ids: [expect.any(String)],
    });
  });

  it('sem refeições salvas, o registro mostra só a busca', async () => {
    await setup('/log/food');
    expect(await screen.findByText(/Digite o nome para buscar/)).toBeOnTheScreen();
    expect(screen.queryByText('Minhas refeições')).toBeNull();
  });
});

describe('Registrar alimento (H09)', () => {
  it('busca, escolhe, informa quantidade e refeição e salva', async () => {
    const { user, client } = await setup(`/log/food?date=${yesterday}`);
    expect(await screen.findByText(/Digite o nome para buscar/)).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Buscar alimento'), 'arroz');
    await user.press(
      await screen.findByRole('button', { name: 'Arroz, tipo 1, cozido, 128 kcal por 100 g' }),
    );
    expect(screen.getByLabelText('Quantidade (g)')).toHaveDisplayValue('100');
    await user.clear(screen.getByLabelText('Quantidade (g)'));
    await user.type(screen.getByLabelText('Quantidade (g)'), '150');
    expect(
      screen.getByLabelText('Este registro: 192 kcal · P 3,8 g · C 42,1 g · G 0,4 g'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(await screen.findByText('Escolha a refeição.')).toBeOnTheScreen();
    expect(client.putFoodLog).not.toHaveBeenCalled();

    await choose(user, /Refeição/, 'Almoço');
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(client.putFoodLog).toHaveBeenCalledWith(expect.any(String), {
      date: yesterday,
      meal: 'lunch',
      foodId: fakeFood().id,
      quantity: 150,
    });
    expect(await screen.findByText('Registrado.')).toBeOnTheScreen();
  });

  it('em porções, converte para gramas (porção do alimento)', async () => {
    const client = createFakeClient({ getFood: jest.fn().mockResolvedValue(fakeMyFood()) });
    const { user } = await setup(`/log/food?foodId=${fakeMyFood().id}&meal=snack`, client);
    expect(await screen.findByLabelText('Quantidade (g)')).toHaveDisplayValue('170');
    await user.press(screen.getByRole('radio', { name: 'Porções' }));
    const field = screen.getByLabelText('Quantidade (Porções)');
    expect(field).toHaveDisplayValue('1');
    expect(screen.getByText('1 porção = 170 g')).toBeOnTheScreen();
    await user.clear(field);
    await user.type(field, '1,5');
    // Trocar a unidade converte o que foi digitado.
    await user.press(screen.getByRole('radio', { name: 'g' }));
    expect(screen.getByLabelText('Quantidade (g)')).toHaveDisplayValue('255');
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(client.putFoodLog).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ meal: 'snack', quantity: 255 }),
    );
  });

  it('quantidade acima de 5.000 é recusada', async () => {
    const { user, client } = await setup(`/log/food?foodId=${fakeFood().id}&meal=lunch`);
    const field = await screen.findByLabelText('Quantidade (g)');
    await user.clear(field);
    await user.type(field, '6000');
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(await screen.findByText('Use no máximo 5.000.')).toBeOnTheScreen();
    expect(client.putFoodLog).not.toHaveBeenCalled();
  });

  it('edita a quantidade com o mesmo ID e exclui o registro', async () => {
    const { user, client } = await setup(`/log/food?id=${fakeFoodLog().id}&date=${today}`);
    const field = await screen.findByLabelText('Quantidade (g)');
    await user.clear(field);
    await user.type(field, '200');
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(client.putFoodLog).toHaveBeenCalledWith(fakeFoodLog().id, {
      date: today,
      meal: 'lunch',
      foodId: fakeFood().id,
      quantity: 200,
    });

    await setup(`/log/food?id=${fakeFoodLog().id}&date=${today}`, client);
    await user.press(await screen.findByRole('button', { name: 'Excluir registro' }));
    expect(await screen.findByText('Excluir este registro?')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Excluir registro' });
    await user.press(buttons[buttons.length - 1]!);
    expect(client.deleteFoodLog).toHaveBeenCalledWith(fakeFoodLog().id);
    expect(await screen.findByText('Registro excluído.')).toBeOnTheScreen();
  });

  it('registro de alimento excluído usa os valores copiados', async () => {
    const client = createFakeClient({
      getFoodLogs: jest
        .fn()
        .mockResolvedValue([fakeFoodLog({ foodId: null, foodName: 'Pão da padaria' })]),
    });
    const { user } = await setup(`/log/food?id=${fakeFoodLog().id}&date=${today}`, client);
    expect(await screen.findByText(/alimento original foi excluído/)).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: 'Porções' })).toBeNull();
    const field = screen.getByLabelText('Quantidade (g)');
    await user.clear(field);
    await user.type(field, '300');
    expect(screen.getByLabelText(/Este registro: 385 kcal/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Salvar registro' }));
    expect(client.putFoodLog).toHaveBeenCalledWith(
      fakeFoodLog().id,
      expect.objectContaining({ foodId: null, quantity: 300 }),
    );
    expect(client.getFood).not.toHaveBeenCalled();
  });

  it('registro que não existe mostra "não achamos"', async () => {
    const client = createFakeClient({ getFoodLogs: jest.fn().mockResolvedValue([]) });
    await setup(`/log/food?id=${fakeFoodLog().id}&date=${today}`, client);
    expect(await screen.findByText('Não achamos este registro.')).toBeOnTheScreen();
  });

  it('busca sem resultado oferece cadastrar; erro da API aparece', async () => {
    const client = createFakeClient({
      searchFoods: jest.fn().mockResolvedValue(foodPage([])),
      putFoodLog: jest.fn().mockRejectedValue(new ApiError(404, 'Alimento não encontrado.')),
    });
    const { user } = await setup('/log/food', client);
    await user.type(await screen.findByLabelText('Buscar alimento'), 'tapioca');
    expect(await screen.findByText('Não achamos esse alimento')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cadastrar personalizado' })).toBeOnTheScreen();

    await setup(`/log/food?foodId=${fakeFood().id}&meal=lunch`, client);
    await user.press(await screen.findByRole('button', { name: 'Salvar registro' }));
    expect(await screen.findByText('Alimento não encontrado.')).toBeOnTheScreen();
  });

  it('"Trocar" volta para a busca', async () => {
    const { user } = await setup(`/log/food?foodId=${fakeFood().id}`);
    await user.press(await screen.findByRole('button', { name: 'Trocar' }));
    expect(await screen.findByLabelText('Buscar alimento')).toBeOnTheScreen();
  });
});

describe('Registrar água (H11)', () => {
  it('atalho, valor livre, validação e exclusão pela lista do dia', async () => {
    const client = createFakeClient({
      getWaterLogs: jest.fn().mockResolvedValue({
        items: [{ id: 'w9', date: yesterday, amountMl: 250, createdAt: '' }],
        totalMl: 250,
      }),
    });
    const { user } = await setup(`/log/water?date=${yesterday}`, client);
    expect(await screen.findByText('Ontem')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Excluir 250 ml' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: '+500 ml' }));
    expect(client.putWaterLog).toHaveBeenCalledWith(expect.any(String), {
      date: yesterday,
      amountMl: 500,
    });

    await user.type(screen.getByLabelText('Quantidade (ml)'), '0');
    await user.press(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('Use uma quantidade maior que zero.')).toBeOnTheScreen();
    await user.clear(screen.getByLabelText('Quantidade (ml)'));
    await user.type(screen.getByLabelText('Quantidade (ml)'), '350');
    await user.press(screen.getByRole('button', { name: 'Adicionar' }));
    expect(client.putWaterLog).toHaveBeenLastCalledWith(expect.any(String), {
      date: yesterday,
      amountMl: 350,
    });

    await user.press(screen.getByRole('button', { name: 'Excluir 250 ml' }));
    expect(client.deleteWaterLog).toHaveBeenCalledWith('w9');
  });

  it('dia sem água e erro ao carregar', async () => {
    const client = createFakeClient({
      getWaterLogs: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue({ items: [], totalMl: 0 }),
    });
    const { user } = await setup('/log/water', client);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nenhum registro de água neste dia.')).toBeOnTheScreen();
  });
});
