import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { createFakeClient, fakeProfile } from '../fake-client';
import { appRoutes } from './app-routes';

const routesFor = (session: Session) =>
  appRoutes({
    session,
    client: createFakeClient({
      getProfile: jest.fn().mockResolvedValue(fakeProfile({ goal: null, onboardingStep: 'goal' })),
    }),
  });

const signedIn = (onboardingStep: 'profile' | 'goal' | 'targets' | 'done'): Session => ({
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep },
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
    expect(screen.getByText(/Passo 2 de 3/)).toBeOnTheScreen();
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
