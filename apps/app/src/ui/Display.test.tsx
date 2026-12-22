import { render, screen, userEvent } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';
import { colors } from '../theme';
import { Badge, type BadgeTone } from './Badge';
import { Card } from './Card';
import { PageHeader } from './PageHeader';
import { Pagination } from './Pagination';
import { Text } from './Text';

describe('Text', () => {
  it('títulos são anunciados como cabeçalho e legendas usam o tom suave', async () => {
    await render(
      <>
        <Text variant="title">Meu dia</Text>
        <Text variant="caption">detalhe</Text>
        <Text tone="danger">erro</Text>
      </>,
    );
    expect(screen.getByRole('header', { name: 'Meu dia' })).toBeOnTheScreen();
    expect(screen.getByText('detalhe')).toHaveStyle({ color: colors.textMuted });
    expect(screen.getByText('erro')).toHaveStyle({ color: colors.danger });
  });
});

describe('Card e Badge', () => {
  it('card mostra título e conteúdo', async () => {
    await render(
      <Card title="Água">
        <RNText>1.200 ml</RNText>
      </Card>,
    );
    expect(screen.getByRole('header', { name: 'Água' })).toBeOnTheScreen();
    expect(screen.getByText('1.200 ml')).toBeOnTheScreen();
  });

  it.each<BadgeTone>(['neutral', 'success', 'warning', 'danger', 'info', 'primary'])(
    'selo no tom %s',
    async (tone) => {
      await render(<Badge label="Status" tone={tone} />);
      expect(screen.getByText('Status')).toBeOnTheScreen();
    },
  );
});

describe('PageHeader', () => {
  it('mostra título, subtítulo e botão de voltar', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    await render(
      <PageHeader
        title="Alimentos"
        subtitle="Base TACO"
        onBack={onBack}
        actions={<RNText>+</RNText>}
      />,
    );
    expect(screen.getByRole('header', { name: 'Alimentos' })).toBeOnTheScreen();
    expect(screen.getByText('Base TACO')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('Pagination', () => {
  it('navega entre páginas e desabilita nas pontas', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = await render(<Pagination page={1} totalPages={3} onChange={onChange} />);
    expect(screen.getByText('Página 1 de 3')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'Próxima página' }));
    expect(onChange).toHaveBeenCalledWith(2);

    await rerender(<Pagination page={3} totalPages={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
    await user.press(screen.getByRole('button', { name: 'Página anterior' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('não aparece com uma página só', async () => {
    await render(<Pagination page={1} totalPages={1} onChange={jest.fn()} />);
    expect(screen.queryByText(/Página/)).toBeNull();
  });
});
