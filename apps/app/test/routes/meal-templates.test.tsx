// Alimentos > Minhas refeições (H10), com a API simulada.
import { todayInSaoPaulo } from '@olympia/shared';
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeFood, fakeMealTemplate, fakeMyFood, foodPage } from '../fake-client';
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

const removedTemplate = () =>
  fakeMealTemplate({
    items: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        foodId: null,
        foodName: 'Granola caseira',
        quantity: 40,
        unit: null,
        removed: true,
        nutrients: null,
      },
      ...fakeMealTemplate().items,
    ],
    needsReview: true,
  });

describe('Minhas refeições: lista', () => {
  it('vazia orienta a criar; com itens mostra total e "Revisar"', async () => {
    const { user, client } = await setup('/foods');
    await user.press(await screen.findByRole('tab', { name: 'Minhas refeições' }));
    expect(await screen.findByText('Nenhuma refeição salva')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Buscar alimento')).toBeNull();

    client.listMealTemplates.mockResolvedValue([fakeMealTemplate(), removedTemplate()]);
    await setup('/foods', client);
    await user.press(await screen.findByRole('tab', { name: 'Minhas refeições' }));
    expect(
      await screen.findByRole('button', { name: 'Café de sempre, 1 alimento · 128 kcal' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Café de sempre, 2 alimentos · 128 kcal, Revisar' }),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Nova refeição' }));
    expect(await screen.findByRole('header', { name: 'Nova refeição' })).toBeOnTheScreen();
  });

  it('erro ao carregar permite tentar de novo', async () => {
    const client = createFakeClient({
      listMealTemplates: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão'))
        .mockResolvedValue([fakeMealTemplate()]),
    });
    const { user } = await setup('/foods', client);
    await user.press(await screen.findByRole('tab', { name: 'Minhas refeições' }));
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Café de sempre')).toBeOnTheScreen();
  });
});

describe('Minha refeição (H10)', () => {
  it('cria com nome e alimentos, mostra o total e abre a refeição salva', async () => {
    const client = createFakeClient({
      searchFoods: jest.fn().mockResolvedValue(foodPage([fakeFood(), fakeMyFood()])),
    });
    const { user } = await setup('/foods/meals/new', client);
    await user.press(await screen.findByRole('button', { name: 'Salvar refeição' }));
    expect(await screen.findByText('Informe o nome.')).toBeOnTheScreen();
    expect(client.createMealTemplate).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Nome'), 'Almoço de sempre');
    await user.press(screen.getByRole('button', { name: 'Adicionar alimento' }));
    await user.type(screen.getByLabelText('Buscar alimento'), 'arroz');
    await user.press(
      await screen.findByRole('button', { name: 'Arroz, tipo 1, cozido, 128 kcal por 100 g' }),
    );
    const quantity = screen.getByLabelText('Quantidade de Arroz, tipo 1, cozido (g)');
    expect(quantity).toHaveDisplayValue('100');
    await user.clear(quantity);
    await user.type(quantity, '200');
    expect(screen.getByLabelText('Total: 257 kcal · P 5 g · C 56,1 g · G 0,5 g')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Adicionar alimento' }));
    await user.type(screen.getByLabelText('Buscar alimento'), 'iogurte');
    await user.press(
      await screen.findByRole('button', { name: 'Iogurte grego da Ana (Meu), 120 kcal por 100 g' }),
    );
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(client.createMealTemplate).toHaveBeenCalledWith({
      name: 'Almoço de sempre',
      items: [
        { foodId: fakeFood().id, quantity: 200 },
        { foodId: fakeMyFood().id, quantity: 170 },
      ],
    });
    expect(await screen.findByText('Refeição salva.')).toBeOnTheScreen();
    expect(await screen.findByRole('header', { name: 'Refeição' })).toBeOnTheScreen();
  });

  it('sem alimentos ou com quantidade inválida não salva', async () => {
    const { user, client } = await setup('/foods/meals/new');
    await user.type(await screen.findByLabelText('Nome'), 'Lanche');
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(client.createMealTemplate).not.toHaveBeenCalled();

    await setup(`/foods/meals/${fakeMealTemplate().id}`, client);
    const quantity = await screen.findByLabelText('Quantidade de Arroz, tipo 1, cozido (g)');
    await user.clear(quantity);
    await user.type(quantity, '0');
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(await screen.findByText('Use uma quantidade maior que zero.')).toBeOnTheScreen();
    expect(client.updateMealTemplate).not.toHaveBeenCalled();
  });

  it('registra todos os itens com refeição e data; mudança pendente pede salvar antes', async () => {
    const { user, client } = await setup(`/foods/meals/${fakeMealTemplate().id}`);
    await screen.findByRole('header', { name: 'Refeição' });
    await user.press(screen.getByRole('button', { name: 'Registrar refeição' }));
    expect(await screen.findByText('Escolha a refeição.')).toBeOnTheScreen();
    await choose(user, /Refeição/, 'Café da manhã');
    await user.press(screen.getByRole('button', { name: 'Dia anterior' }));
    await user.press(screen.getByRole('button', { name: 'Registrar refeição' }));
    expect(client.logMealTemplate).toHaveBeenCalledWith(fakeMealTemplate().id, {
      date: expect.not.stringMatching(today),
      meal: 'breakfast',
      ids: [expect.any(String)],
    });
    expect(await screen.findByText('Refeição registrada.')).toBeOnTheScreen();

    await user.clear(screen.getByLabelText('Nome'));
    await user.type(screen.getByLabelText('Nome'), 'Café novo');
    expect(screen.getByText('Salve as mudanças antes de registrar.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Registrar refeição' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(client.updateMealTemplate).toHaveBeenCalledWith(fakeMealTemplate().id, {
      name: 'Café novo',
      items: [{ foodId: fakeFood().id, quantity: 100 }],
    });
  });

  it('alimento removido: aparece para revisar e bloqueia registrar até tirar', async () => {
    const client = createFakeClient({
      getMealTemplate: jest.fn().mockResolvedValue(removedTemplate()),
    });
    const { user } = await setup(`/foods/meals/${fakeMealTemplate().id}`, client);
    expect(await screen.findByText('Granola caseira')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Registrar refeição' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(client.updateMealTemplate).not.toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Tirar Granola caseira' }));
    await user.press(screen.getByRole('button', { name: 'Salvar refeição' }));
    expect(client.updateMealTemplate).toHaveBeenCalledWith(fakeMealTemplate().id, {
      name: 'Café de sempre',
      items: [{ foodId: fakeFood().id, quantity: 100 }],
    });
  });

  it('erro ao registrar aparece; excluir pede confirmação', async () => {
    const client = createFakeClient({
      logMealTemplate: jest
        .fn()
        .mockRejectedValue(
          new ApiError(409, 'Esta refeição tem um alimento removido.', 'food_removed'),
        ),
    });
    const { user } = await setup(`/foods/meals/${fakeMealTemplate().id}`, client);
    await screen.findByRole('header', { name: 'Refeição' });
    await choose(user, /Refeição/, 'Lanche');
    await user.press(screen.getByRole('button', { name: 'Registrar refeição' }));
    expect(await screen.findByText('Esta refeição tem um alimento removido.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Excluir refeição' }));
    expect(await screen.findByText('Excluir refeição?')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Excluir refeição' });
    await user.press(buttons[buttons.length - 1]!);
    expect(client.deleteMealTemplate).toHaveBeenCalledWith(fakeMealTemplate().id);
    expect(await screen.findByText('Refeição excluída.')).toBeOnTheScreen();
  });

  it('refeição que não existe mostra "não achamos"', async () => {
    const client = createFakeClient({
      getMealTemplate: jest.fn().mockRejectedValue(new ApiError(404, 'Refeição não encontrada.')),
    });
    await setup(`/foods/meals/${fakeMealTemplate().id}`, client);
    expect(await screen.findByText('Não achamos esta refeição.')).toBeOnTheScreen();
  });
});
