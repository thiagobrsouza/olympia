import type { ApiClient, Me, Profile } from '../src/lib/api';

export const fakeMe = (overrides: Partial<Me> = {}): Me => ({
  id: 'u1',
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  emailVerified: true,
  onboardingStep: 'profile',
  consents: [],
  ...overrides,
});

/** Perfil do exemplo da H06 (homem, 30 anos, 180 cm, 80 kg, moderado, manter). */
export const fakeProfile = (overrides: Partial<Profile> = {}): Profile => ({
  sex: 'male',
  birthDate: '1996-01-01',
  heightCm: 180,
  activityLevel: 'moderate',
  goal: 'maintain',
  weightKg: 80,
  onboardingStep: 'targets',
  targetsMode: 'auto',
  targets: { kcal: 2759, proteinG: 128, carbsG: 389, fatG: 77, waterMl: 2800 },
  bmr: 1780,
  lastCheckInDate: '2026-12-22',
  checkInDue: false,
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
    getProfile: jest.fn().mockResolvedValue(null),
    saveProfile: jest
      .fn()
      .mockResolvedValue(fakeProfile({ goal: null, targets: null, onboardingStep: 'goal' })),
    setTargets: jest
      .fn()
      .mockResolvedValue(fakeProfile({ onboardingStep: 'done', targetsMode: 'manual' })),
    useAutoTargets: jest.fn().mockResolvedValue(fakeProfile({ onboardingStep: 'done' })),
    ...overrides,
  };
  return client as typeof client & ApiClient;
}
