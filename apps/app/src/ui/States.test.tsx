import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ConfirmModal } from './ConfirmModal';
import { DataList } from './DataList';
import { EmptyState, ErrorState, Loading } from './Feedback';

describe('estados de tela', () => {
  it('Loading anuncia o carregamento', async () => {
    await render(<Loading />);
    expect(screen.getByLabelText('Carregando…')).toBeOnTheScreen();
  });

  it('EmptyState orienta e oferece ação', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(
      <EmptyState
        title="Sem refeições hoje"
        description="Que tal registrar seu café da manhã?"
        action={{ label: 'Registrar', onPress }}
      />,
    );
    expect(screen.getByText('Que tal registrar seu café da manhã?')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Registrar' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('ErrorState permite tentar de novo', async () => {
    const user = userEvent.setup();
    const onRetry = jest.fn();
    await render(<ErrorState onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Não deu para carregar/);
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('DataList', () => {
  const renderItem = (item: string) => <Text>{item}</Text>;
  const keyExtractor = (item: string) => item;

  it('mostra carregando, erro, vazio e conteúdo', async () => {
    const { rerender } = await render(
      <DataList data={undefined} loading renderItem={renderItem} keyExtractor={keyExtractor} />,
    );
    expect(screen.getByLabelText('Carregando…')).toBeOnTheScreen();

    await rerender(
      <DataList
        data={undefined}
        error="Falhou"
        renderItem={renderItem}
        keyExtractor={keyExtractor}
      />,
    );
    expect(screen.getByText('Falhou')).toBeOnTheScreen();

    await rerender(
      <DataList
        data={[]}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        empty={{ title: 'Nenhum alimento seu' }}
      />,
    );
    expect(screen.getByText('Nenhum alimento seu')).toBeOnTheScreen();

    await rerender(
      <DataList data={['Arroz', 'Feijão']} renderItem={renderItem} keyExtractor={keyExtractor} />,
    );
    expect(screen.getByText('Arroz')).toBeOnTheScreen();
    expect(screen.getByText('Feijão')).toBeOnTheScreen();
  });
});

describe('ConfirmModal', () => {
  it('confirma ou cancela', async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await render(
      <ConfirmModal
        visible
        title="Excluir alimento?"
        message="Isso não pode ser desfeito."
        confirmLabel="Excluir"
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalled();
    await user.press(screen.getByRole('button', { name: 'Excluir' }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it('não aparece quando fechado', async () => {
    await render(
      <ConfirmModal
        visible={false}
        title="X"
        message="Y"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(screen.queryByText('X')).toBeNull();
  });
});
