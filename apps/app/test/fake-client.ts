import { TERMS_VERSION, todayInSaoPaulo } from '@olympia/shared';
import type {
  ApiClient,
  CheckIn,
  Dashboard,
  Exercise,
  Workout,
  Food,
  FoodLog,
  FoodPage,
  Me,
  MealTemplate,
  Profile,
} from '../src/lib/api';
import { createConnectivity, createMemoryStore, createOutbox } from '../src/lib/offline';

export const fakeMe = (overrides: Partial<Me> = {}): Me => ({
  id: 'u1',
  name: 'Ana Souza',
  email: 'ana@exemplo.com',
  emailVerified: true,
  hasPassword: true,
  onboardingStep: 'profile',
  // Termos vigentes aceitos no cadastro.
  consents: [
    { kind: 'terms', version: TERMS_VERSION, acceptedAt: '2026-12-22T15:00:00.000Z' },
    { kind: 'health_data', version: TERMS_VERSION, acceptedAt: '2026-12-22T15:00:00.000Z' },
  ],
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

/** Arroz registrado no almoço de hoje (150 g). */
export const fakeFoodLog = (overrides: Partial<FoodLog> = {}): FoodLog => ({
  id: '33333333-3333-4333-8333-333333333333',
  date: todayInSaoPaulo(),
  meal: 'lunch',
  foodId: fakeFood().id,
  foodName: 'Arroz, tipo 1, cozido',
  unit: 'g',
  quantity: 150,
  kcal: 192.39,
  proteinG: 3.78,
  carbsG: 42.09,
  fatG: 0.35,
  fiberG: 2.34,
  ...overrides,
});

/** Painel de um dia sem registros, com as metas do exemplo da H06. */
export const fakeDashboard = (overrides: Partial<Dashboard> = {}): Dashboard => ({
  date: todayInSaoPaulo(),
  targets: { kcal: 2759, proteinG: 128, carbsG: 389, fatG: 77, waterMl: 2800 },
  consumed: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  burnedKcal: 0,
  balanceKcal: 2759,
  water: { totalMl: 0, targetMl: 2800, items: [] },
  meals: { breakfast: [], lunch: [], snack: [], dinner: [], supper: [] },
  workouts: [],
  checkInDue: false,
  ...overrides,
});

/** Refeição padrão: ovo + arroz. */
export const fakeCheckIn = (overrides: Partial<CheckIn> = {}): CheckIn => ({
  id: '88888888-8888-4888-8888-888888888888',
  date: todayInSaoPaulo(),
  weightKg: 80,
  activityLevel: 'moderate',
  measurements: null,
  isFirst: true,
  sincePrevious: {},
  sinceFirst: {},
  ...overrides,
});

export const fakeExercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: '55555555-5555-4555-8555-555555555555',
  name: 'Supino reto',
  type: 'strength',
  met: 3.5,
  ...overrides,
});

export const fakeWorkout = (overrides: Partial<Workout> = {}): Workout => ({
  id: '66666666-6666-4666-8666-666666666666',
  date: todayInSaoPaulo(),
  durationMin: 60,
  kcalBurned: 280,
  exercises: [
    {
      exerciseId: fakeExercise().id,
      name: 'Supino reto',
      type: 'strength',
      met: 3.5,
      sets: [{ setNumber: 1, reps: 10, loadKg: 40, durationMin: null, distanceKm: null }],
    },
  ],
  ...overrides,
});

export const fakeMealTemplate = (overrides: Partial<MealTemplate> = {}): MealTemplate => ({
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Café de sempre',
  items: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      foodId: fakeFood().id,
      foodName: 'Arroz, tipo 1, cozido',
      quantity: 100,
      unit: 'g',
      removed: false,
      nutrients: { kcal: 128.26, proteinG: 2.52, carbsG: 28.06, fatG: 0.23, fiberG: 1.56 },
    },
  ],
  totals: { kcal: 128.26, proteinG: 2.52, carbsG: 28.06, fatG: 0.23, fiberG: 1.56 },
  needsReview: false,
  ...overrides,
});

/** Cliente da API falso para testes de tela: cada método é um jest.fn configurável. */
export function createFakeClient(overrides: Partial<Record<keyof ApiClient, jest.Mock>> = {}) {
  const client = {
    request: jest.fn(),
    // Fila e conectividade de verdade (em memória): os testes mexem nelas direto.
    outbox: createOutbox(createMemoryStore()),
    connectivity: createConnectivity(),
    syncOutbox: jest.fn().mockResolvedValue(undefined),
    setUnauthorizedHandler: jest.fn(),
    restore: jest.fn().mockResolvedValue(false),
    register: jest.fn().mockResolvedValue({ message: 'ok' }),
    login: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn().mockResolvedValue(undefined),
    me: jest.fn().mockResolvedValue(fakeMe()),
    verifyEmail: jest.fn().mockResolvedValue(undefined),
    updateName: jest.fn().mockImplementation(async (name: string) => fakeMe({ name })),
    changePassword: jest.fn().mockResolvedValue(undefined),
    requestEmailChange: jest.fn().mockResolvedValue({
      message:
        'Enviamos um link para o e-mail novo. O e-mail da conta só muda depois de você confirmar.',
    }),
    confirmEmailChange: jest.fn().mockResolvedValue(undefined),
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
    getDashboard: jest.fn().mockResolvedValue(fakeDashboard()),
    getFoodLogs: jest.fn().mockResolvedValue([fakeFoodLog()]),
    putFoodLog: jest.fn().mockResolvedValue('sent'),
    deleteFoodLog: jest.fn().mockResolvedValue(undefined),
    getWaterLogs: jest.fn().mockResolvedValue({ items: [], totalMl: 0 }),
    putWaterLog: jest.fn().mockResolvedValue('sent'),
    deleteWaterLog: jest.fn().mockResolvedValue(undefined),
    listMealTemplates: jest.fn().mockResolvedValue([]),
    getMealTemplate: jest.fn().mockResolvedValue(fakeMealTemplate()),
    createMealTemplate: jest.fn().mockResolvedValue(fakeMealTemplate()),
    updateMealTemplate: jest.fn().mockResolvedValue(fakeMealTemplate()),
    deleteMealTemplate: jest.fn().mockResolvedValue(undefined),
    logMealTemplate: jest.fn().mockResolvedValue('sent'),
    deleteAccount: jest.fn().mockResolvedValue(undefined),
    googleSignIn: jest.fn().mockResolvedValue({ needsConsent: false }),
    acceptConsent: jest.fn().mockResolvedValue(undefined),
    listCheckIns: jest.fn().mockResolvedValue([fakeCheckIn()]),
    getCheckIn: jest.fn().mockResolvedValue(fakeCheckIn()),
    createCheckIn: jest
      .fn()
      .mockResolvedValue({ checkIn: fakeCheckIn({ isFirst: false }), profile: fakeProfile() }),
    updateCheckIn: jest.fn().mockResolvedValue({ checkIn: fakeCheckIn(), profile: fakeProfile() }),
    deleteCheckIn: jest.fn().mockResolvedValue(undefined),
    listExercises: jest.fn().mockResolvedValue([]),
    exerciseSuggestions: jest.fn().mockResolvedValue([
      { name: 'Corrida a cerca de 8 km/h', type: 'cardio', met: 8.5, compendiumCode: '12030' },
      { name: 'Pilates', type: 'other', met: 2.8, compendiumCode: '02105' },
    ]),
    getExercise: jest.fn().mockResolvedValue(fakeExercise()),
    createExercise: jest.fn().mockResolvedValue(fakeExercise()),
    updateExercise: jest.fn().mockResolvedValue(fakeExercise()),
    deleteExercise: jest.fn().mockResolvedValue(undefined),
    exerciseHistory: jest.fn().mockResolvedValue([]),
    listWorkouts: jest.fn().mockResolvedValue([]),
    getWorkout: jest.fn().mockResolvedValue(fakeWorkout()),
    putWorkout: jest.fn().mockResolvedValue('sent'),
    deleteWorkout: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return client as typeof client & ApiClient;
}
