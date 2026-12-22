import { render, screen, userEvent } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { resolveRedirect, SessionProvider, useSession, type Session } from './session';
import { createFakeClient } from '../../../test/fake-client';
import { usesSidebar } from '../shell/navigation';

const signedIn = (onboardingStep: 'profile' | 'goal' | 'targets' | 'done'): Session => ({
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep },
});

describe('resolveRedirect (guarda de rota)', () => {
  it('sem sessão: só a área de login é liberada', () => {
    const session: Session = { status: 'signedOut' };
    expect(resolveRedirect(session, 'auth')).toBeNull();
    expect(resolveRedirect(session, 'onboarding')).toBe('/login');
    expect(resolveRedirect(session, 'app')).toBe('/login');
  });

  it('com sessão e onboarding pendente: leva ao passo em que parou', () => {
    expect(resolveRedirect(signedIn('goal'), 'onboarding')).toBeNull();
    expect(resolveRedirect(signedIn('goal'), 'app')).toBe('/onboarding/goal');
    expect(resolveRedirect(signedIn('profile'), 'auth')).toBe('/onboarding/profile');
  });

  it('com onboarding feito: libera as abas e manda o resto para o Início', () => {
    expect(resolveRedirect(signedIn('done'), 'app')).toBeNull();
    expect(resolveRedirect(signedIn('done'), 'auth')).toBe('/');
    expect(resolveRedirect(signedIn('done'), 'onboarding')).toBe('/');
  });

  it('sem os aceites vigentes (Google): só a tela de aceites; com eles, ela some', () => {
    const pending: Session = {
      status: 'signedIn',
      user: { ...(signedIn('done') as { user: object }).user, needsConsent: true } as never,
    };
    expect(resolveRedirect(pending, 'consent')).toBeNull();
    expect(resolveRedirect(pending, 'app')).toBe('/consent');
    expect(resolveRedirect(pending, 'onboarding')).toBe('/consent');
    expect(resolveRedirect(signedIn('goal'), 'consent')).toBe('/onboarding/goal');
    expect(resolveRedirect(signedIn('done'), 'consent')).toBe('/');
  });

  it('enquanto carrega, não redireciona', () => {
    expect(resolveRedirect({ status: 'loading' }, 'app')).toBeNull();
  });
});

describe('SessionProvider', () => {
  function Probe() {
    const { session, setSession } = useSession();
    return (
      <Pressable accessibilityRole="button" onPress={() => setSession(signedIn('done'))}>
        <Text>{session.status}</Text>
      </Pressable>
    );
  }

  it('permite trocar a sessão', async () => {
    const user = userEvent.setup();
    await render(
      <SessionProvider initialSession={{ status: 'signedOut' }} client={createFakeClient()}>
        <Probe />
      </SessionProvider>,
    );
    expect(screen.getByText('signedOut')).toBeOnTheScreen();
    await user.press(screen.getByRole('button'));
    expect(screen.getByText('signedIn')).toBeOnTheScreen();
  });

  it('exige o provedor', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Probe />)).rejects.toThrow(
      'useSession precisa estar dentro de <SessionProvider>.',
    );
  });
});

describe('usesSidebar', () => {
  it('barra lateral só na web a partir de 1024 px', () => {
    expect(usesSidebar('web', 1024)).toBe(true);
    expect(usesSidebar('web', 1023)).toBe(false);
    expect(usesSidebar('android', 1280)).toBe(false);
  });
});
