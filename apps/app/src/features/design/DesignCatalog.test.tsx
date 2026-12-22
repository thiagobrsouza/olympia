import { screen, userEvent } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { ToastProvider } from '../../ui';
import { SessionProvider, useSession } from '../session/session';
import { DesignCatalog } from './DesignCatalog';

function SessionLabel() {
  const { session } = useSession();
  return (
    <Text>
      {session.status === 'signedIn' ? `passo ${session.user.onboardingStep}` : session.status}
    </Text>
  );
}

const renderCatalog = () =>
  renderRouter(
    {
      _layout: () => (
        <SessionProvider>
          <ToastProvider>
            <Slot />
          </ToastProvider>
        </SessionProvider>
      ),
      index: SessionLabel,
      catalog: DesignCatalog,
    },
    { initialUrl: '/catalog' },
  );

describe('DesignCatalog', () => {
  it('mostra tokens e componentes base, e as interações funcionam', async () => {
    const user = userEvent.setup();
    await renderCatalog();
    for (const section of ['Cores', 'Tipografia', 'Espaçamento e cantos', 'Botões', 'Campos']) {
      expect(screen.getByRole('header', { name: section })).toBeOnTheScreen();
    }
    expect(screen.getByText('#B8500C')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Nome'), 'Ana');
    await user.press(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' }));
    expect(screen.getByRole('checkbox', { name: 'Aceito os Termos de Uso' })).toBeChecked();

    await user.press(screen.getByRole('button', { name: /Objetivo/ }));
    await user.press(screen.getByRole('radio', { name: 'Manter' }));
    expect(screen.getByRole('button', { name: 'Objetivo: Manter' })).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Próxima página' }));
    expect(screen.getByText('Página 2 de 4')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Primário' }));
    await user.press(screen.getByRole('button', { name: 'Mostrar erro' }));
    expect(screen.getByText('Não deu para salvar.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Registrar' }));
    await user.press(screen.getByRole('button', { name: 'Tentar de novo' }));

    await user.press(screen.getByRole('button', { name: 'Abrir confirmação' }));
    await user.press(screen.getByRole('button', { name: 'Cancelar' }));
    await user.press(screen.getByRole('button', { name: 'Abrir confirmação' }));
    await user.press(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.getByText('Alimento excluído.')).toBeOnTheScreen();
  });

  it.each([
    ['Sem login', 'signedOut'],
    ['Logado, sem onboarding', 'passo goal'],
    ['Logado, onboarding feito', 'passo done'],
  ])('simula a sessão "%s" e volta para o início', async (button, expected) => {
    const user = userEvent.setup();
    await renderCatalog();
    await user.press(screen.getByRole('button', { name: button }));
    expect(await screen.findByText(expected)).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
  });
});
