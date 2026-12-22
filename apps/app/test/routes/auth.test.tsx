// Telas de conta (H01–H03) com a API simulada: fluxos felizes e de erro.
import { TERMS_VERSION } from '@olympia/shared';
import { act, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { Session } from '../../src/features/session/session';
import { ApiError } from '../../src/lib/api';
import { createFakeClient, fakeMe } from '../fake-client';
import { appRoutes } from './app-routes';

const signedOut: Session = { status: 'signedOut' };
const signedIn = (emailVerified = true): Session => ({
  status: 'signedIn',
  user: { name: 'Ana', email: 'ana@exemplo.com', emailVerified, onboardingStep: 'done' },
});

beforeEach(() => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok', db: 'ok' }) }),
  ) as unknown as typeof fetch;
});

async function setup(
  initialUrl: string,
  client = createFakeClient(),
  session: Session = signedOut,
) {
  const user = userEvent.setup();
  await renderRouter(appRoutes({ session, client }), { initialUrl });
  return { user, client };
}

describe('Entrar (H02)', () => {
  it('entra e segue para o onboarding pendente', async () => {
    const { user, client } = await setup('/login');
    await user.type(screen.getByLabelText('E-mail'), ' Ana@Exemplo.com ');
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-1');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(client.login).toHaveBeenCalledWith('ana@exemplo.com', 'senha-forte-1');
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });

  it('valida no aparelho antes de chamar a API', async () => {
    const { user, client } = await setup('/login');
    await user.type(screen.getByLabelText('E-mail'), 'ana@');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByText('Esse e-mail não parece válido.')).toBeOnTheScreen();
    expect(screen.getByText('Informe sua senha.')).toBeOnTheScreen();
    expect(client.login).not.toHaveBeenCalled();
  });

  it('e-mail ou senha incorretos: mostra a mensagem única da API', async () => {
    const client = createFakeClient({
      login: jest
        .fn()
        .mockRejectedValue(new ApiError(401, 'E-mail ou senha incorretos.', 'invalid_credentials')),
    });
    const { user } = await setup('/login', client);
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'errada');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reenviar e-mail de confirmação' })).toBeNull();
  });

  it('e-mail não confirmado depois de 7 dias: oferece reenviar o link', async () => {
    const client = createFakeClient({
      login: jest
        .fn()
        .mockRejectedValue(
          new ApiError(403, 'Confirma seu e-mail para continuar.', 'email_not_verified'),
        ),
    });
    const { user } = await setup('/login', client);
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-1');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    await user.press(await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(client.resendVerification).toHaveBeenCalledWith('ana@exemplo.com');
    expect(await screen.findByText(/Pronto! Se a conta precisar/)).toBeOnTheScreen();
  });

  it('muitas tentativas ou sem conexão: mostra o motivo; reenvio com falha também avisa', async () => {
    const client = createFakeClient({
      login: jest
        .fn()
        .mockRejectedValueOnce(new ApiError(403, 'Confirma seu e-mail.', 'email_not_verified'))
        .mockRejectedValueOnce(ApiError.network()),
      resendVerification: jest
        .fn()
        .mockRejectedValue(new ApiError(429, 'Muitas tentativas, tenta de novo em 15 minutos.')),
    });
    const { user } = await setup('/login', client);
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'x');
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    await user.press(await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(
      await screen.findByText('Muitas tentativas, tenta de novo em 15 minutos.'),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();
  });

  it('leva para criar conta e para recuperar a senha', async () => {
    const { user } = await setup('/login');
    await user.press(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(await screen.findByRole('header', { name: 'Recuperar senha' })).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar para entrar' }));
    await user.press(
      await screen.findByRole('button', { name: 'Ainda não tem conta? Criar conta' }),
    );
    expect(await screen.findByRole('header', { name: 'Criar conta' })).toBeOnTheScreen();
  });
});

describe('Criar conta (H01)', () => {
  async function fillForm(user: ReturnType<typeof userEvent.setup>, { consents = true } = {}) {
    await user.type(screen.getByLabelText('Como quer ser chamado?'), 'Ana');
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.type(screen.getByLabelText('Senha'), 'senha-forte-1');
    if (consents) {
      await user.press(screen.getByRole('checkbox', { name: 'Tenho 18 anos ou mais' }));
      await user.press(screen.getByRole('checkbox', { name: 'Li e aceito os Termos de Uso' }));
      await user.press(
        screen.getByRole('checkbox', { name: /Autorizo o tratamento dos meus dados de saúde/ }),
      );
    }
  }

  it('o botão fica desabilitado até marcar as três confirmações', async () => {
    const { user } = await setup('/register');
    await fillForm(user, { consents: false });
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeDisabled();
    expect(screen.getByText('Marque as três confirmações acima para continuar.')).toBeOnTheScreen();
    await user.press(screen.getByRole('checkbox', { name: 'Tenho 18 anos ou mais' }));
    await user.press(screen.getByRole('checkbox', { name: 'Li e aceito os Termos de Uso' }));
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeDisabled();
    await user.press(screen.getByRole('checkbox', { name: /dados de saúde/ }));
    expect(screen.getByRole('button', { name: 'Criar conta' })).toBeEnabled();
  });

  it('cria a conta com a versão dos termos, entra e segue para o onboarding', async () => {
    const { user, client } = await setup('/register');
    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(client.register).toHaveBeenCalledWith({
      name: 'Ana',
      email: 'ana@exemplo.com',
      password: 'senha-forte-1',
      isAdult: true,
      acceptTerms: true,
      acceptHealthData: true,
      termsVersion: TERMS_VERSION,
    });
    expect(client.login).toHaveBeenCalledWith('ana@exemplo.com', 'senha-forte-1');
    expect(await screen.findByRole('header', { name: 'Meus dados' })).toBeOnTheScreen();
  });

  it('e-mail que já tem conta: mensagem genérica, sem revelar a conta', async () => {
    const client = createFakeClient({
      login: jest.fn().mockRejectedValue(new ApiError(401, 'E-mail ou senha incorretos.')),
    });
    const { user } = await setup('/register', client);
    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText(/Se este e-mail puder ser usado/)).toBeOnTheScreen();
  });

  it('senha fraca: erro ao lado do campo e nada é enviado', async () => {
    const { user, client } = await setup('/register');
    await fillForm(user);
    await user.clear(screen.getByLabelText('Senha'));
    await user.type(screen.getByLabelText('Senha'), '123');
    await user.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeOnTheScreen();
    expect(client.register).not.toHaveBeenCalled();
  });

  it('erros da API aparecem no campo e no aviso; falha ao entrar depois também avisa', async () => {
    const client = createFakeClient({
      register: jest
        .fn()
        .mockRejectedValueOnce(
          new ApiError(400, 'Confira os campos destacados.', undefined, {
            email: 'E-mail recusado.',
          }),
        )
        .mockResolvedValueOnce({ message: 'ok' }),
      login: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const { user } = await setup('/register', client);
    await fillForm(user);
    await user.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText('E-mail recusado.')).toBeOnTheScreen();
    expect(screen.getByText('Confira os campos destacados.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();
  });

  it('abre os Termos e a Política de Privacidade e volta', async () => {
    const { user } = await setup('/register');
    await user.press(screen.getByRole('button', { name: 'Ler os Termos de Uso' }));
    expect(await screen.findByRole('header', { name: 'Termos de Uso' })).toBeOnTheScreen();
    expect(screen.getByText(`Versão ${TERMS_VERSION}`)).toBeOnTheScreen();
    expect(screen.getByText(/Rascunho em revisão jurídica/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen).toHavePathname('/register');
    await user.press(await screen.findByRole('button', { name: 'Ler a Política de Privacidade' }));
    expect(
      await screen.findByRole('header', { name: 'Política de Privacidade' }),
    ).toBeOnTheScreen();
    expect(screen.getByText(/Não coletamos localização nem telefone/)).toBeOnTheScreen();
  });

  it('textos legais abertos direto pelo link voltam para Entrar', async () => {
    const { user } = await setup('/legal/terms');
    await user.press(await screen.findByRole('button', { name: 'Voltar' }));
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});

describe('Recuperar a senha (H03)', () => {
  it('pede o link e mostra sempre a mesma mensagem', async () => {
    const { user, client } = await setup('/forgot');
    await user.press(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByText('Informe seu e-mail.')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.press(screen.getByRole('button', { name: 'Enviar link' }));
    expect(client.forgotPassword).toHaveBeenCalledWith('ana@exemplo.com');
    expect(await screen.findByText(/Se existir uma conta com este e-mail/)).toBeOnTheScreen();
  });

  it('falha ao pedir o link mostra o motivo', async () => {
    const client = createFakeClient({
      forgotPassword: jest.fn().mockRejectedValue(new Error('x')),
    });
    const { user } = await setup('/forgot', client);
    await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
    await user.press(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByText(/Não deu para carregar agora/)).toBeOnTheScreen();
  });

  it('link válido: define a nova senha e volta para Entrar com aviso', async () => {
    const token = 't'.repeat(43);
    const { user, client } = await setup(`/reset?token=${token}`);
    await user.type(screen.getByLabelText('Nova senha'), 'curta');
    await user.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(screen.getByText('A senha precisa ter pelo menos 8 caracteres.')).toBeOnTheScreen();
    await user.clear(screen.getByLabelText('Nova senha'));
    await user.type(screen.getByLabelText('Nova senha'), 'nova-senha-123');
    await user.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(client.resetPassword).toHaveBeenCalledWith(token, 'nova-senha-123');
    expect(
      await screen.findByText('Senha trocada! Agora é só entrar com a nova senha.'),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname('/login');
  });

  it('link expirado ou usado: "Esse link expirou" com botão para pedir outro', async () => {
    const client = createFakeClient({
      resetPassword: jest
        .fn()
        .mockRejectedValue(new ApiError(400, 'Esse link expirou.', 'link_expired')),
    });
    const { user } = await setup(`/reset?token=${'t'.repeat(43)}`, client);
    await user.type(screen.getByLabelText('Nova senha'), 'nova-senha-123');
    await user.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText('Esse link expirou')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Pedir outro link' }));
    expect(await screen.findByRole('header', { name: 'Recuperar senha' })).toBeOnTheScreen();
  });

  it('logado no aparelho: o link funciona e a sessão local é encerrada', async () => {
    const { user, client } = await setup(
      `/reset?token=${'t'.repeat(43)}`,
      createFakeClient(),
      signedIn(),
    );
    await user.type(await screen.findByLabelText('Nova senha'), 'nova-senha-123');
    await user.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(client.logout).toHaveBeenCalled();
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('sem token ou com outro erro', async () => {
    await setup('/reset');
    expect(await screen.findByText('Esse link expirou')).toBeOnTheScreen();

    const client = createFakeClient({
      resetPassword: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const { user } = await setup(`/reset?token=${'t'.repeat(43)}`, client);
    await user.type(screen.getByLabelText('Nova senha'), 'nova-senha-123');
    await user.press(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();
  });
});

describe('Confirmar e-mail (H01)', () => {
  it('logado: confirma, atualiza a conta e continua para o Início', async () => {
    const client = createFakeClient({
      me: jest.fn().mockResolvedValue(fakeMe({ onboardingStep: 'done' })),
    });
    const { user } = await setup(`/verify-email?token=${'t'.repeat(43)}`, client, signedIn(false));
    expect(await screen.findByText('E-mail confirmado! Obrigado.')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    expect(client.me).toHaveBeenCalled();
    expect(await screen.findByText('Refeições do dia')).toBeOnTheScreen();
  });

  it('sem login: confirma e leva para Entrar', async () => {
    const { user } = await setup(`/verify-email?token=${'t'.repeat(43)}`);
    await user.press(await screen.findByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('link vencido logado: reenvia; sem login: volta para Entrar', async () => {
    const expired = () => jest.fn().mockRejectedValue(new ApiError(400, 'expirou', 'link_expired'));
    const client = createFakeClient({ verifyEmail: expired() });
    const { user } = await setup(`/verify-email?token=${'t'.repeat(43)}`, client, signedIn(false));
    await user.press(await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(client.resendVerification).toHaveBeenCalledWith('ana@exemplo.com');
    expect(await screen.findByText(/Pronto! Se a conta precisar/)).toBeOnTheScreen();

    const failing = createFakeClient({
      verifyEmail: expired(),
      resendVerification: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const second = await setup(`/verify-email?token=${'t'.repeat(43)}`, failing, signedIn(false));
    await second.user.press(
      await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }),
    );
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();

    const third = await setup('/verify-email');
    await third.user.press(await screen.findByRole('button', { name: 'Voltar para entrar' }));
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});

describe('Início e Perfil logados', () => {
  it('aviso de e-mail não confirmado com reenvio', async () => {
    const client = createFakeClient({
      resendVerification: jest.fn().mockResolvedValueOnce({ message: 'ok' }),
    });
    const { user } = await setup('/', client, signedIn(false));
    expect(await screen.findByText('ana@exemplo.com')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(await screen.findByText(/Pronto! Se a conta precisar/)).toBeOnTheScreen();
  });

  it('reenvio com falha no aviso mostra o motivo; e-mail confirmado não mostra aviso', async () => {
    const client = createFakeClient({
      resendVerification: jest.fn().mockRejectedValue(ApiError.network()),
    });
    const { user } = await setup('/', client, signedIn(false));
    await user.press(await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }));
    expect(await screen.findByText(/Precisa de internet para isso/)).toBeOnTheScreen();

    await setup('/', createFakeClient(), signedIn(true));
    expect(await screen.findByText('Refeições do dia')).toBeOnTheScreen();
    expect(screen.queryByText(/Confirma seu e-mail/)).toBeNull();
  });

  it('Sair revoga a sessão e volta para Entrar', async () => {
    const { user, client } = await setup('/profile', createFakeClient(), signedIn());
    expect(await screen.findByText('ana@exemplo.com')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Sair' }));
    expect(client.logout).toHaveBeenCalled();
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});

describe('sessão guardada (H02: continua logado)', () => {
  it('ao abrir o app, recupera a sessão e vai direto para o Início', async () => {
    const client = createFakeClient({
      restore: jest.fn().mockResolvedValue(true),
      me: jest.fn().mockResolvedValue(fakeMe({ onboardingStep: 'done' })),
    });
    await renderRouter(appRoutes({ client }), { initialUrl: '/' });
    expect(await screen.findByText('Refeições do dia')).toBeOnTheScreen();
  });

  it('sem sessão guardada ou com erro, vai para Entrar', async () => {
    await renderRouter(appRoutes({ client: createFakeClient() }), { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();

    const failing = createFakeClient({ restore: jest.fn().mockRejectedValue(new Error('x')) });
    await renderRouter(appRoutes({ client: failing }), { initialUrl: '/' });
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });

  it('se a sessão expira durante o uso, volta para Entrar', async () => {
    const client = createFakeClient();
    await renderRouter(appRoutes({ client, session: signedIn() }), { initialUrl: '/' });
    expect(await screen.findByText('Refeições do dia')).toBeOnTheScreen();
    const handler = client.setUnauthorizedHandler.mock.calls[0]![0] as () => void;
    await act(async () => handler());
    expect(await screen.findByRole('header', { name: 'Entrar' })).toBeOnTheScreen();
  });
});
