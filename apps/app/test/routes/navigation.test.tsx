import { screen } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import AuthLayout from '../../app/(auth)/_layout';
import LoginScreen from '../../app/(auth)/login';
import TabsLayout from '../../app/(tabs)/_layout';
import ExercisesScreen from '../../app/(tabs)/exercises';
import FoodsScreen from '../../app/(tabs)/foods';
import HomeScreen from '../../app/(tabs)/index';
import ProfileScreen from '../../app/(tabs)/profile';
import OnboardingLayout from '../../app/onboarding/_layout';
import OnboardingGoalScreen from '../../app/onboarding/goal';
import OnboardingProfileScreen from '../../app/onboarding/profile';
import OnboardingTargetsScreen from '../../app/onboarding/targets';
import { SessionProvider, type Session } from '../../src/features/session/session';
import { ToastProvider } from '../../src/ui';

function routesFor(session: Session) {
  return {
    _layout: () => (
      <SessionProvider initialSession={session}>
        <ToastProvider>
          <Slot />
        </ToastProvider>
      </SessionProvider>
    ),
    '(auth)/_layout': AuthLayout,
    '(auth)/login': LoginScreen,
    'onboarding/_layout': OnboardingLayout,
    'onboarding/profile': OnboardingProfileScreen,
    'onboarding/goal': OnboardingGoalScreen,
    'onboarding/targets': OnboardingTargetsScreen,
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': HomeScreen,
    '(tabs)/foods': FoodsScreen,
    '(tabs)/exercises': ExercisesScreen,
    '(tabs)/profile': ProfileScreen,
  };
}

const signedIn = (onboardingStep: 'profile' | 'goal' | 'targets' | 'done'): Session => ({
  status: 'signedIn',
  user: { name: 'Ana', onboardingStep },
});

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', db: 'ok' }) }),
  ) as unknown as typeof fetch;
});

describe('navegação e guarda de rota', () => {
  it('sem sessão: qualquer área leva para Entrar', async () => {
    await renderRouter(routesFor({ status: 'signedOut' }), { initialUrl: '/foods' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it('sem sessão: o onboarding também leva para Entrar', async () => {
    await renderRouter(routesFor({ status: 'signedOut' }), { initialUrl: '/onboarding/profile' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('com sessão sem onboarding: as abas levam ao passo pendente', async () => {
    await renderRouter(routesFor(signedIn('goal')), { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Seu objetivo' })).toBeOnTheScreen();
    expect(screen.getByText('Passo 2 de 3')).toBeOnTheScreen();
    expect(screen).toHavePathname('/onboarding/goal');
  });

  it('com sessão sem onboarding: Entrar também leva ao passo pendente', async () => {
    await renderRouter(routesFor(signedIn('profile')), { initialUrl: '/login' });
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });

  it('com onboarding feito: Entrar e onboarding levam ao Início, com as 4 abas', async () => {
    await renderRouter(routesFor(signedIn('done')), { initialUrl: '/login' });
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();
    expect(screen).toHavePathname('/');
    for (const tab of ['Início', 'Alimentos', 'Exercícios', 'Perfil']) {
      expect(screen.getAllByText(tab).length).toBeGreaterThan(0);
    }
  });

  it('com onboarding feito: abre as abas e o onboarding não volta', async () => {
    await renderRouter(routesFor(signedIn('done')), { initialUrl: '/onboarding/targets' });
    expect(await screen.findByText('API ok · banco ok')).toBeOnTheScreen();

    await renderRouter(routesFor(signedIn('done')), { initialUrl: '/exercises' });
    expect(await screen.findByRole('header', { name: 'Exercícios' })).toBeOnTheScreen();
  });

  it('enquanto a sessão carrega, mostra o carregamento', async () => {
    await renderRouter(routesFor({ status: 'loading' }), { initialUrl: '/profile' });
    expect(await screen.findByLabelText('Carregando…')).toBeOnTheScreen();
  });
});
