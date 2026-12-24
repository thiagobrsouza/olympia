// Perfil > Dados de acesso (H22, ADR-037) e a confirmação do e-mail novo, com a API simulada.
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

async function setup(client = createFakeClient()) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session, client }), { initialUrl: '/profile' });
  await user.press(await screen.findByRole('button', { name: 'Dados de acesso' }));
  await screen.findByRole('header', { name: 'Dados de acesso' });
  await screen.findByLabelText('Como quer ser chamado');
  return { user, client };
}

describe('Dados de acesso (H22)', () => {
  it('altera o nome', async () => {
    const { user, client } = await setup();
    await user.clear(screen.getByLabelText('Como quer ser chamado'));
    await user.type(screen.getByLabelText('Como quer ser chamado'), 'Ana Clara');
    await user.press(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(client.updateName).toHaveBeenCalledWith('Ana Clara');
    expect(await screen.findByText('Nome alterado.')).toBeOnTheScreen();
  });

  it('troca a senha pedindo a atual; senha atual errada aparece no campo', async () => {
    const client = createFakeClient({
      changePassword: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError(403, 'Senha atual incorreta.', 'wrong_password', {
            currentPassword: 'Senha atual incorreta.',
          }),
        )
        .mockResolvedValueOnce(undefined),
    });
    const { user } = await setup(client);
    await user.press(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Informe sua senha atual.')).toBeOnTheScreen();
    expect(client.changePassword).not.toHaveBeenCalled();

    await user.type(screen.getAllByLabelText('Senha atual')[1]!, 'errada-1');
    await user.type(screen.getByLabelText('Nova senha'), 'nova-senha-123');
    await user.press(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(await screen.findByText('Senha atual incorreta.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Trocar senha' }));
    expect(client.changePassword).toHaveBeenLastCalledWith({
      currentPassword: 'errada-1',
      newPassword: 'nova-senha-123',
    });
    expect(
      await screen.findByText('Senha alterada. As outras sessões foram encerradas.'),
    ).toBeOnTheScreen();
  });

  it('pede a troca de e-mail e explica que só muda depois do link', async () => {
    const { user, client } = await setup();
    expect(screen.getByText('E-mail atual: ana@exemplo.com')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Novo e-mail'), 'Nova@Exemplo.com');
    await user.type(screen.getAllByLabelText('Senha atual')[0]!, 'senha-forte-1');
    await user.press(screen.getByRole('button', { name: 'Enviar link de confirmação' }));
    expect(client.requestEmailChange).toHaveBeenCalledWith({
      newEmail: 'nova@exemplo.com',
      password: 'senha-forte-1',
    });
    expect(
      await screen.findByText(
        'Enviamos um link para o e-mail novo. O e-mail da conta só muda depois de você confirmar.',
      ),
    ).toBeOnTheScreen();
  });

  it('conta só com Google: não troca o e-mail e cria a primeira senha', async () => {
    const client = createFakeClient({
      me: jest.fn().mockResolvedValue(fakeMe({ hasPassword: false, email: 'bia@gmail.com' })),
    });
    const { user } = await setup(client);
    expect(
      screen.getByText('Sua conta entra com o Google, então o e-mail é o da sua conta Google.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Novo e-mail')).toBeNull();
    expect(screen.queryByLabelText('Senha atual')).toBeNull();
    await user.type(screen.getByLabelText('Nova senha'), 'minha-senha-1');
    await user.press(screen.getByRole('button', { name: 'Criar senha' }));
    expect(client.changePassword).toHaveBeenCalledWith({ newPassword: 'minha-senha-1' });
    expect(await screen.findByText('Senha criada.')).toBeOnTheScreen();
  });
});

describe('Confirmar o e-mail novo (H22)', () => {
  it('link válido confirma; link vencido explica', async () => {
    const client = createFakeClient();
    await renderRouter(appRoutes({ session, client }), {
      initialUrl: `/confirm-email?token=${'t'.repeat(43)}`,
    });
    expect(await screen.findByText('Pronto! Seu e-mail foi alterado.')).toBeOnTheScreen();
    expect(client.confirmEmailChange).toHaveBeenCalledWith('t'.repeat(43));
  });

  it('link vencido mostra o aviso', async () => {
    const client = createFakeClient({
      confirmEmailChange: jest.fn().mockRejectedValue(new ApiError(400, 'Esse link expirou.')),
    });
    await renderRouter(appRoutes({ session, client }), {
      initialUrl: `/confirm-email?token=${'t'.repeat(43)}`,
    });
    expect(await screen.findByRole('button', { name: 'Dados de acesso' })).toBeOnTheScreen();
  });
});
