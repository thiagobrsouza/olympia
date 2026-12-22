// Entrar com Google (H04) e aceites do primeiro acesso, com o Google e a API simulados.
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeMe } from '../fake-client';
import { appRoutes } from './app-routes';

const mockPrompt = jest.fn();
jest.mock('expo-auth-session/providers/google', () => ({
  useIdTokenAuthRequest: () => [{}, null, mockPrompt],
}));

const success = { type: 'success', params: { id_token: 'google-id-token' } };

beforeEach(() => {
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com';
  mockPrompt.mockReset().mockResolvedValue(success);
});
afterEach(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
});

async function openLogin(client = createFakeClient()) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session: { status: 'signedOut' }, client }), {
    initialUrl: '/login',
  });
  await screen.findByRole('header', { name: 'Entrar' });
  return { user, client };
}

describe('Entrar com Google (H04)', () => {
  it('primeiro acesso: aceites e depois o onboarding', async () => {
    const newcomer = fakeMe({ name: 'Bia', hasPassword: false, consents: [] });
    const client = createFakeClient({
      googleSignIn: jest.fn().mockResolvedValue({ needsConsent: true }),
      me: jest.fn().mockResolvedValue(newcomer),
    });
    const { user } = await openLogin(client);
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(client.googleSignIn).toHaveBeenCalledWith('google-id-token');
    expect(await screen.findByRole('header', { name: 'Antes de começar' })).toBeOnTheScreen();

    const proceed = screen.getByRole('button', { name: 'Continuar' });
    expect(proceed).toBeDisabled();
    await user.press(screen.getByRole('checkbox', { name: 'Tenho 18 anos ou mais' }));
    await user.press(screen.getByRole('checkbox', { name: 'Li e aceito os Termos de Uso' }));
    await user.press(screen.getByRole('checkbox', { name: /dados de saúde/ }));
    client.me.mockResolvedValue(fakeMe({ name: 'Bia', hasPassword: false }));
    await user.press(screen.getByRole('button', { name: 'Continuar' }));

    expect(client.acceptConsent).toHaveBeenCalledWith({
      kind: 'terms',
      version: expect.any(String),
    });
    expect(client.acceptConsent).toHaveBeenCalledWith({
      kind: 'health_data',
      version: expect.any(String),
    });
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });

  it('cancelar ou falhar no Google mostra o aviso e fica no Entrar', async () => {
    mockPrompt.mockResolvedValueOnce({ type: 'cancel' }).mockRejectedValueOnce(new Error('x'));
    const { user, client } = await openLogin();
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(await screen.findByText('Não deu para entrar com o Google.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(await screen.findByText('Não deu para entrar com o Google.')).toBeOnTheScreen();
    expect(client.googleSignIn).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('recusa da API aparece com a mensagem dela', async () => {
    const client = createFakeClient({
      googleSignIn: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError(409, 'Este e-mail já está ligado a outra conta Google.', 'google_conflict'),
        )
        .mockRejectedValueOnce(ApiError.network()),
    });
    const { user } = await openLogin(client);
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(
      await screen.findByText('Este e-mail já está ligado a outra conta Google.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();
  });

  it('sem Client ID, o botão avisa que não está disponível', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    const { user } = await openLogin();
    await user.press(screen.getByRole('button', { name: 'Entrar com Google' }));
    expect(
      await screen.findByText('Entrar com o Google ainda não está disponível. Use e-mail e senha.'),
    ).toBeOnTheScreen();
    expect(mockPrompt).not.toHaveBeenCalled();
  });
});

describe('Aceites do primeiro acesso', () => {
  const pending: Session = {
    status: 'signedIn',
    user: {
      name: 'Bia',
      email: 'bia@exemplo.com',
      emailVerified: true,
      onboardingStep: 'profile',
      needsConsent: true,
    },
  };

  it('não deixa ir para outras telas; erro aparece; dá para sair', async () => {
    const client = createFakeClient({
      acceptConsent: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const user = userEvent.setup();
    await renderRouter(appRoutes({ session: pending, client }), { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Antes de começar' })).toBeOnTheScreen();
    await user.press(screen.getByRole('checkbox', { name: 'Tenho 18 anos ou mais' }));
    await user.press(screen.getByRole('checkbox', { name: 'Li e aceito os Termos de Uso' }));
    await user.press(screen.getByRole('checkbox', { name: /dados de saúde/ }));
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Ler os Termos de Uso' }));
    expect(await screen.findByRole('header', { name: 'Termos de Uso' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    await user.press(await screen.findByRole('button', { name: 'Ler a Política de Privacidade' }));
    await user.press(await screen.findByRole('button', { name: 'Voltar' }));
    await user.press(await screen.findByRole('button', { name: 'Sair' }));
    expect(client.logout).toHaveBeenCalled();
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});

describe('Excluir conta só com Google (H17)', () => {
  it('confirma com um novo login no Google', async () => {
    const client = createFakeClient({
      me: jest.fn().mockResolvedValue(fakeMe({ onboardingStep: 'done', hasPassword: false })),
      deleteAccount: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError(403, 'Entre com a mesma conta Google desta conta.', 'google_mismatch'),
        )
        .mockResolvedValue(undefined),
    });
    const user = userEvent.setup();
    const session: Session = {
      status: 'signedIn',
      user: { name: 'Bia', email: 'b@b.co', emailVerified: true, onboardingStep: 'done' },
    };
    await renderRouter(appRoutes({ session, client }), { initialUrl: '/profile/privacy' });
    await screen.findByText('Seus aceites');
    await user.press(screen.getByRole('button', { name: 'Excluir minha conta' }));
    expect(screen.queryByLabelText('Sua senha, para confirmar')).toBeNull();
    expect(screen.getByText(/Sua conta entra com o Google/)).toBeOnTheScreen();

    mockPrompt.mockResolvedValueOnce({ type: 'dismiss' });
    await user.press(screen.getByRole('button', { name: 'Confirmar com Google' }));
    expect(await screen.findByText('Não deu para entrar com o Google.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Confirmar com Google' }));
    expect(
      await screen.findByText('Entre com a mesma conta Google desta conta.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Confirmar com Google' }));
    expect(client.deleteAccount).toHaveBeenLastCalledWith({ googleIdToken: 'google-id-token' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});
