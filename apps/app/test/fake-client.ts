import type { ApiClient, Me } from '../src/lib/api';

export const fakeMe = (overrides: Partial<Me> = {}): Me => ({
  id: 'u1',
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  emailVerified: true,
  onboardingStep: 'profile',
  consents: [],
  ...overrides,
});

/** Cliente da API falso para testes de tela: cada método é um jest.fn configurável. */
export function createFakeClient(overrides: Partial<Record<keyof ApiClient, jest.Mock>> = {}) {
  const client = {
    request: jest.fn(),
    setUnauthorizedHandler: jest.fn(),
    restore: jest.fn().mockResolvedValue(false),
    register: jest.fn().mockResolvedValue({ message: 'ok' }),
    login: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn().mockResolvedValue(undefined),
    me: jest.fn().mockResolvedValue(fakeMe()),
    verifyEmail: jest.fn().mockResolvedValue(undefined),
    resendVerification: jest.fn().mockResolvedValue({ message: 'ok' }),
    forgotPassword: jest.fn().mockResolvedValue({
      message: 'Se existir uma conta com este e-mail, você vai receber um link.',
    }),
    resetPassword: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return client as typeof client & ApiClient;
}
