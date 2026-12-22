import type { ApiClient, Food, FoodPage, Me, Profile } from '../src/lib/api';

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

/** Arroz tipo 1 cozido da TACO (item 3). */
export const fakeFood = (overrides: Partial<Food> = {}): Food => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Arroz, tipo 1, cozido',
  category: 'prepared_carbs',
  source: 'taco',
  sourceCode: '3',
  mine: false,
  unit: 'g',
  servingSize: 100,
  kcal100: 128.26,
  protein100: 2.52,
  carbs100: 28.06,
  fat100: 0.23,
  fiber100: 1.56,
  ...overrides,
});

/** Alimento próprio de exemplo. */
export const fakeMyFood = (overrides: Partial<Food> = {}): Food =>
  fakeFood({
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Iogurte grego da Ana',
    category: null,
    source: 'user',
    sourceCode: null,
    mine: true,
    servingSize: 170,
    kcal100: 120,
    protein100: 8,
    carbs100: 5,
    fat100: 7,
    fiber100: null,
    ...overrides,
  });

export const foodPage = (items: Food[], overrides: Partial<FoodPage> = {}): FoodPage => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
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
    searchFoods: jest.fn().mockResolvedValue(foodPage([fakeFood()])),
    getFood: jest.fn().mockResolvedValue(fakeFood()),
    createFood: jest.fn().mockResolvedValue(fakeMyFood()),
    updateFood: jest.fn().mockResolvedValue(fakeMyFood()),
    deleteFood: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return client as typeof client & ApiClient;
}
