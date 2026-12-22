import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { ToastProvider, useToast } from './Toast';

function Trigger() {
  const toast = useToast();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => toast.show('Salvo!')}>
        <Text>sucesso</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => toast.show('Falhou', { tone: 'danger', duration: 1000 })}
      >
        <Text>erro</Text>
      </Pressable>
    </>
  );
}

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('mostra o aviso e some sozinho depois do tempo', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await user.press(screen.getByRole('button', { name: 'erro' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('fecha ao tocar no aviso', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await user.press(screen.getByRole('button', { name: 'sucesso' }));
    await user.press(screen.getByRole('alert'));
    expect(screen.queryByText('Salvo!')).toBeNull();
  });

  it('exige o provedor', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Trigger />)).rejects.toThrow(
      'useToast precisa estar dentro de <ToastProvider>.',
    );
  });
});
