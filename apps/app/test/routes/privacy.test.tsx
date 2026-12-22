// Perfil > Privacidade (H17, ADR-017), com a API simulada.
import { TERMS_VERSION } from '@olympia/shared';
import { screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeMe } from '../fake-client';
import { appRoutes } from './app-routes';

const session: Session = {
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified: true, onboardingStep: 'done' },
};

const me = fakeMe({
  onboardingStep: 'done',
  consents: [
    { kind: 'terms', version: TERMS_VERSION, acceptedAt: '2026-12-22T15:00:00.000Z' },
    { kind: 'health_data', version: TERMS_VERSION, acceptedAt: '2026-12-22T15:00:00.000Z' },
  ],
});

async function setup(client = createFakeClient({ me: jest.fn().mockResolvedValue(me) })) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session, client }), { initialUrl: '/profile' });
  await user.press(await screen.findByRole('button', { name: 'Privacidade e excluir conta' }));
  await screen.findByRole('header', { name: 'Privacidade' });
  return { user, client };
}

describe('Privacidade (H17)', () => {
  it('mostra os aceites com versão e data e abre os documentos', async () => {
    const { user } = await setup();
    expect(await screen.findByText('Tratamento dos dados de saúde')).toBeOnTheScreen();
    expect(screen.getAllByText(`Versão ${TERMS_VERSION}, aceita em 22/12/2026`)).toHaveLength(2);
    await user.press(screen.getByRole('button', { name: 'Termos de Uso' }));
    expect(await screen.findByRole('header', { name: 'Termos de Uso' })).toBeOnTheScreen();
  });

  it('mostra o que será apagado, exige a senha e sai do app ao excluir', async () => {
    const { user, client } = await setup();
    await user.press(screen.getByRole('button', { name: 'Excluir minha conta' }));
    expect(screen.getByText('• seus exercícios e treinos')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Excluir definitivamente' }));
    expect(await screen.findByText('Informe sua senha.')).toBeOnTheScreen();
    expect(client.deleteAccount).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Sua senha, para confirmar'), 'senha-forte-1');
    await user.press(screen.getByRole('button', { name: 'Excluir definitivamente' }));
    expect(client.deleteAccount).toHaveBeenCalledWith({ password: 'senha-forte-1' });
    expect(await screen.findByText('Sua conta foi excluída.')).toBeOnTheScreen();
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('senha errada não apaga nada e mostra o erro no campo; cancelar fecha', async () => {
    const client = createFakeClient({
      me: jest.fn().mockResolvedValue(me),
      deleteAccount: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError(403, 'Senha incorreta. Nada foi apagado.', 'wrong_password'),
        )
        .mockRejectedValueOnce(new ApiError(0, 'Sem conexão com a internet.')),
    });
    const { user } = await setup(client);
    await user.press(screen.getByRole('button', { name: 'Excluir minha conta' }));
    await user.type(screen.getByLabelText('Sua senha, para confirmar'), 'errada');
    await user.press(screen.getByRole('button', { name: 'Excluir definitivamente' }));
    expect(await screen.findByText('Senha incorreta. Nada foi apagado.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Excluir definitivamente' }));
    expect(await screen.findByText('Sem conexão com a internet.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Sua senha, para confirmar')).toBeNull();
    expect(screen.getByRole('header', { name: 'Privacidade' })).toBeOnTheScreen();
  });

  it('erro ao carregar os aceites permite tentar de novo', async () => {
    const client = createFakeClient({
      me: jest.fn().mockRejectedValue(new ApiError(0, 'Sem conexão')),
    });
    const { user } = await setup(client);
    client.me.mockResolvedValue(me);
    await user.press(await screen.findByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Tratamento dos dados de saúde')).toBeOnTheScreen();
  });
});
