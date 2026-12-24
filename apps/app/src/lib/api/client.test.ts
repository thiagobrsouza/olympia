import { createApiClient } from './client';
import { ApiError } from './errors';
import { createMemoryTokenStore } from './token-store';

type Handler = (url: string, init: RequestInit) => { status: number; body?: unknown };

/** fetch falso: registra as chamadas e responde conforme o handler. */
function fakeFetch(handler: Handler) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const { status, body } = handler(url, init);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => {
        if (body === undefined) throw new Error('sem corpo');
        return body;
      },
    } as Response;
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

const bodyOf = (init: RequestInit) => (init.body ? JSON.parse(init.body as string) : undefined);
const headersOf = (init: RequestInit) => init.headers as Record<string, string>;
const me = {
  id: '1',
  name: 'Ana',
  email: 'a@b.co',
  emailVerified: true,
  onboardingStep: 'profile',
  consents: [],
};

describe('cliente da API (nativo)', () => {
  it('login guarda o refresh no SecureStore e usa o token de acesso nas próximas chamadas', async () => {
    const store = createMemoryTokenStore();
    const { impl, calls } = fakeFetch((url) =>
      url.endsWith('/auth/login')
        ? { status: 200, body: { accessToken: 'A1', expiresIn: 900, refreshToken: 'R1' } }
        : { status: 200, body: me },
    );
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'android',
      store,
      fetchImpl: impl,
    });

    await client.login('a@b.co', 'senha-forte');
    expect(store.value).toBe('R1');
    expect(calls[0]!.url).toBe('http://api.test/api/v1/auth/login');
    expect(headersOf(calls[0]!.init)['x-client']).toBe('native');
    expect(calls[0]!.init.credentials).toBe('omit');

    expect(await client.me()).toEqual(me);
    expect(headersOf(calls[1]!.init).authorization).toBe('Bearer A1');
  });

  it('com 401, renova a sessão uma vez e repete a chamada', async () => {
    const store = createMemoryTokenStore('R1');
    let meCalls = 0;
    const { impl, calls } = fakeFetch((url) => {
      if (url.endsWith('/auth/refresh'))
        return { status: 200, body: { accessToken: 'A2', refreshToken: 'R2' } };
      meCalls += 1;
      return meCalls === 1
        ? { status: 401, body: { detail: 'expirou' } }
        : { status: 200, body: me };
    });
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store,
      fetchImpl: impl,
    });

    expect(await client.me()).toEqual(me);
    expect(bodyOf(calls[1]!.init)).toEqual({ refreshToken: 'R1' });
    expect(headersOf(calls[2]!.init).authorization).toBe('Bearer A2');
    expect(store.value).toBe('R2');
  });

  it('várias chamadas com 401 ao mesmo tempo fazem uma única renovação', async () => {
    const store = createMemoryTokenStore('R1');
    const { impl, calls } = fakeFetch((url, init) => {
      if (url.endsWith('/auth/refresh'))
        return { status: 200, body: { accessToken: 'A2', refreshToken: 'R2' } };
      return headersOf(init).authorization === 'Bearer A2'
        ? { status: 200, body: me }
        : { status: 401, body: {} };
    });
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store,
      fetchImpl: impl,
    });
    await Promise.all([client.me(), client.me(), client.me()]);
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('se a renovação falha, apaga os tokens e avisa que a sessão acabou', async () => {
    const store = createMemoryTokenStore('R1');
    const { impl } = fakeFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 401, body: {} }
        : { status: 401, body: { detail: 'Sua sessão expirou.' } },
    );
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store,
      fetchImpl: impl,
    });
    const onUnauthorized = jest.fn();
    client.setUnauthorizedHandler(onUnauthorized);

    await expect(client.me()).rejects.toMatchObject({ status: 401, detail: 'Sua sessão expirou.' });
    expect(onUnauthorized).toHaveBeenCalled();
    expect(store.value).toBeNull();
  });

  it('restore sem token guardado não chama a API', async () => {
    const { impl, calls } = fakeFetch(() => ({ status: 200, body: {} }));
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store: createMemoryTokenStore(),
      fetchImpl: impl,
    });
    expect(await client.restore()).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('sair revoga no servidor e apaga o token mesmo sem conexão', async () => {
    const store = createMemoryTokenStore('R1');
    const { impl, calls } = fakeFetch(() => ({ status: 204 }));
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store,
      fetchImpl: impl,
    });
    await client.logout();
    expect(calls[0]!.url).toMatch(/\/auth\/logout$/);
    expect(bodyOf(calls[0]!.init)).toEqual({ refreshToken: 'R1' });
    expect(store.value).toBeNull();

    const offlineStore = createMemoryTokenStore('R9');
    const offline = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store: offlineStore,
      fetchImpl: jest
        .fn()
        .mockRejectedValue(new TypeError('falha de rede')) as unknown as typeof fetch,
    });
    await offline.logout();
    expect(offlineStore.value).toBeNull();
  });
});

describe('dados de acesso (H22)', () => {
  it('trocar a senha manda a sessão deste aparelho para ela continuar aberta', async () => {
    const store = createMemoryTokenStore();
    await store.set('R9');
    const { impl, calls } = fakeFetch(() => ({ status: 204 }));
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'android',
      store,
      fetchImpl: impl,
    });
    await client.changePassword({ currentPassword: 'velha-123', newPassword: 'nova-senha-1' });
    expect(calls[0]!.url).toBe('http://api.test/api/v1/auth/change-password');
    expect(bodyOf(calls[0]!.init)).toEqual({
      currentPassword: 'velha-123',
      newPassword: 'nova-senha-1',
      refreshToken: 'R9',
    });
  });

  it('nome por PATCH /me e troca de e-mail por POST /me/email', async () => {
    const responses = [
      { status: 200, body: { ...me, name: 'Bia' } },
      { status: 202, body: { message: 'Enviamos um link.' } },
    ];
    const { impl, calls } = fakeFetch(() => responses.shift()!);
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'web',
      store: createMemoryTokenStore(),
      fetchImpl: impl,
    });
    expect((await client.updateName('Bia')).name).toBe('Bia');
    expect(calls[0]!.init.method).toBe('PATCH');
    expect(await client.requestEmailChange({ newEmail: 'b@c.co', password: 'x' })).toEqual({
      message: 'Enviamos um link.',
    });
    expect(calls[1]!.url).toBe('http://api.test/api/v1/me/email');
  });
});

describe('cliente da API (web)', () => {
  it('usa cookie (credentials include) e não guarda refresh token no JS', async () => {
    const store = createMemoryTokenStore();
    const { impl, calls } = fakeFetch((url) =>
      url.endsWith('/auth/refresh')
        ? { status: 200, body: { accessToken: 'A3' } }
        : { status: 200, body: me },
    );
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'web',
      store,
      fetchImpl: impl,
    });
    expect(await client.restore()).toBe(true);
    expect(calls[0]!.init.credentials).toBe('include');
    expect(headersOf(calls[0]!.init)['x-client']).toBe('web');
    expect(calls[0]!.init.body).toBeUndefined();
    expect(store.value).toBeNull();
    await client.me();
    expect(headersOf(calls[1]!.init).authorization).toBe('Bearer A3');
  });
});

describe('erros', () => {
  it('servidor que não responde vira erro de conexão depois do tempo limite', async () => {
    const hanging = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('abortado')));
        }),
    );
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'android',
      store: createMemoryTokenStore(),
      fetchImpl: hanging as unknown as typeof fetch,
      timeoutMs: 20,
    });
    const error = await client.login('a@b.co', 'senha-forte').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).isNetwork).toBe(true);
  });

  it('traduz problem+json com erros por campo', async () => {
    const { impl } = fakeFetch(() => ({
      status: 400,
      body: {
        detail: 'Confira os campos.',
        code: 'x',
        errors: [{ field: 'email', message: 'Inválido' }],
      },
    }));
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store: createMemoryTokenStore(),
      fetchImpl: impl,
    });
    const error = await client.forgotPassword('a@b.co').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      detail: 'Confira os campos.',
      code: 'x',
      fieldErrors: { email: 'Inválido' },
    });
  });

  it('respostas 202 devolvem a mensagem; 204 não tem corpo; erro sem corpo vira mensagem genérica', async () => {
    const responses = [
      { status: 202, body: { message: 'Se existir...' } },
      { status: 204 },
      { status: 500 },
    ];
    const { impl } = fakeFetch(() => responses.shift()!);
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store: createMemoryTokenStore(),
      fetchImpl: impl,
    });
    expect(await client.resendVerification('a@b.co')).toEqual({ message: 'Se existir...' });
    expect(await client.verifyEmail('t'.repeat(43))).toBeUndefined();
    await expect(client.resetPassword('t'.repeat(43), 'x')).rejects.toMatchObject({
      status: 500,
      detail: 'Não deu para carregar agora. Confere sua conexão e tenta de novo.',
    });
  });

  it('sem conexão: erro de rede com mensagem amigável', async () => {
    const client = createApiClient({
      baseUrl: 'http://api.test',
      platform: 'ios',
      store: createMemoryTokenStore(),
      fetchImpl: jest.fn().mockRejectedValue(new TypeError('falhou')) as unknown as typeof fetch,
    });
    const error = (await client.register({} as never).catch((e: unknown) => e)) as ApiError;
    expect(error.isNetwork).toBe(true);
    expect(error.detail).toMatch(/Precisa de internet/);
  });
});
