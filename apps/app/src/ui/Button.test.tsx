import { render, screen, userEvent } from '@testing-library/react-native';
import { Plus } from 'lucide-react-native';
import { colors } from '../theme';
import { Button, type ButtonVariant } from './Button';

describe('Button', () => {
  it('chama onPress quando tocado e expõe o papel de botão', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(<Button label="Salvar" onPress={onPress} icon={Plus} />);
    await user.press(screen.getByRole('button', { name: 'Salvar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each<[ButtonVariant, string]>([
    ['primary', colors.primary],
    ['secondary', colors.secondaryStrong],
    ['ghost', 'transparent'],
    ['danger', colors.danger],
  ])('variante %s usa o fundo certo', async (variant, background) => {
    await render(<Button label="Ok" onPress={jest.fn()} variant={variant} />);
    expect(screen.getByRole('button', { name: 'Ok' })).toHaveStyle({ backgroundColor: background });
  });

  it('não dispara quando desabilitado e informa o estado', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(<Button label="Enviar" onPress={onPress} disabled />);
    const button = screen.getByRole('button', { name: 'Enviar' });
    expect(button).toBeDisabled();
    await user.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('em carregamento fica ocupado e não dispara', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(<Button label="Enviar" onPress={onPress} loading fullWidth />);
    const button = screen.getByRole('button', { name: 'Enviar' });
    expect(button).toBeBusy();
    await user.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
