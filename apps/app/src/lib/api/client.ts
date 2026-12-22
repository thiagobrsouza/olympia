// Cliente HTTP fino da API (ADR-006). Token de acesso só em memória; refresh token no
// SecureStore (nativo) ou em cookie HttpOnly (web). Renova sozinho quando recebe 401.
import type {
  ActivityLevel,
  FoodCategory,
  FoodInput,
  FoodPatch,
  FoodScope,
  FoodUnit,
  FoodLogInput,
  LogMealTemplateInput,
  Meal,
  MealTemplateInput,
  Nutrients,
  WaterLogInput,
  ExerciseInput,
  ExercisePatch,
  ExerciseType,
  WorkoutInput,
  BiologicalSex,
  DailyTargets,
  Goal,
  OnboardingStep,
  ProfileInput,
  CheckInInput,
  CheckInMetric,
  CheckInPatch,
  Measurements,
  RegisterInput,
  TargetsInput,
} from '@olympia/shared';
import { ApiError } from './errors';
import type { TokenStore } from './token-store';

export type { OnboardingStep };

/** Meus dados, objetivo e metas (GET /profile). */
export interface Profile {
  sex: BiologicalSex;
  birthDate: string;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: Goal | null;
  weightKg: number;
  onboardingStep: OnboardingStep;
  targetsMode: 'auto' | 'manual';
  targets: DailyTargets | null;
  bmr: number;
  lastCheckInDate: string;
  checkInDue: boolean;
}

export interface Me {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  onboardingStep: OnboardingStep;
  consents: { kind: 'terms' | 'health_data'; version: string; acceptedAt: string }[];
}

/** Alimento oficial (TACO) ou próprio; valores por 100 g ou 100 ml. */
export interface Food {
  id: string;
  name: string;
  category: FoodCategory | null;
  source: 'taco' | 'user';
  sourceCode: string | null;
  mine: boolean;
  unit: FoodUnit;
  servingSize: number;
  kcal100: number;
  protein100: number;
  carbs100: number;
  fat100: number;
  fiber100: number | null;
}

export interface FoodPage {
  items: Food[];
  page: number;
  pageSize: number;
  total: number;
}

export interface FoodSearch {
  q?: string;
  category?: FoodCategory;
  scope?: FoodScope;
  page?: number;
  pageSize?: number;
}

/** Consumo registrado (H09): nutrientes copiados no momento do registro. */
export interface FoodLog {
  id: string;
  date: string;
  meal: Meal;
  foodId: string | null;
  foodName: string;
  unit: FoodUnit;
  quantity: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
}

export interface WaterLog {
  id: string;
  date: string;
  amountMl: number;
  createdAt: string;
}

/** Painel do dia (H12). */
export interface Dashboard {
  date: string;
  targets: { kcal: number; proteinG: number; carbsG: number; fatG: number; waterMl: number } | null;
  consumed: { kcal: number; proteinG: number; carbsG: number; fatG: number };
  burnedKcal: number;
  balanceKcal: number | null;
  water: { totalMl: number; targetMl: number | null; items: WaterLog[] };
  meals: Record<Meal, FoodLog[]>;
  workouts: Workout[];
  checkInDue: boolean;
}

export interface MealTemplateItem {
  id: string;
  foodId: string | null;
  foodName: string;
  quantity: number;
  unit: FoodUnit | null;
  removed: boolean;
  nutrients: Nutrients | null;
}

/** Check-in (H15, H16) com variação ao anterior e ao primeiro. */
export interface CheckIn {
  id: string;
  date: string;
  weightKg: number;
  activityLevel: ActivityLevel;
  measurements: Measurements | null;
  isFirst: boolean;
  sincePrevious: Partial<Record<CheckInMetric, number>>;
  sinceFirst: Partial<Record<CheckInMetric, number>>;
}

/** Exercício (H13). */
export interface Exercise {
  id: string;
  name: string;
  type: ExerciseType;
  met: number;
}

export interface ExerciseSuggestion {
  name: string;
  type: ExerciseType;
  met: number;
  compendiumCode: string;
}

export interface WorkoutSet {
  setNumber: number;
  reps: number | null;
  loadKg: number | null;
  durationMin: number | null;
  distanceKm: number | null;
}

/** Treino (H14): nome, tipo e MET copiados de cada exercício; gasto estimado. */
export interface Workout {
  id: string;
  date: string;
  durationMin: number;
  kcalBurned: number;
  exercises: {
    exerciseId: string | null;
    name: string;
    type: ExerciseType;
    met: number;
    sets: WorkoutSet[];
  }[];
}

/** Cargas de um exercício por treino (H14). */
export interface ExerciseHistoryEntry {
  workoutId: string;
  date: string;
  sets: WorkoutSet[];
}

/** Refeição padrão (H10) com totais pelos valores atuais dos alimentos. */
export interface MealTemplate {
  id: string;
  name: string;
  items: MealTemplateItem[];
  totals: Nutrients;
  needsReview: boolean;
}

interface Options {
  baseUrl: string;
  /** "web" usa cookie para o refresh token; qualquer outro valor usa o TokenStore. */
  platform: string;
  store: TokenStore;
  fetchImpl?: typeof fetch;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Envia o token de acesso e tenta renovar a sessão uma vez em caso de 401. */
  auth?: boolean;
}

interface SessionTokens {
  accessToken: string;
  refreshToken?: string;
}

export function createApiClient({ baseUrl, platform, store, fetchImpl = fetch }: Options) {
  const web = platform === 'web';
  let accessToken: string | null = null;
  let refreshing: Promise<boolean> | null = null;
  let onUnauthorized: (() => void) | null = null;

  async function send(path: string, { method = 'GET', body, auth = true }: RequestOptions) {
    const headers: Record<string, string> = { 'x-client': web ? 'web' : 'native' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (auth && accessToken) headers.authorization = `Bearer ${accessToken}`;
    try {
      return await fetchImpl(`${baseUrl}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: web ? 'include' : 'omit',
      });
    } catch {
      throw ApiError.network();
    }
  }

  async function keep(tokens: SessionTokens) {
    accessToken = tokens.accessToken;
    if (!web && tokens.refreshToken) await store.set(tokens.refreshToken);
  }

  async function forget() {
    accessToken = null;
    if (!web) await store.clear();
  }

  /** Troca o refresh token por um novo par. Uma renovação por vez (a API detecta reuso). */
  function refreshSession(): Promise<boolean> {
    refreshing ??= (async () => {
      const refreshToken = web ? undefined : await store.get();
      if (!web && !refreshToken) return false;
      const response = await send('/auth/refresh', {
        method: 'POST',
        body: web ? undefined : { refreshToken },
        auth: false,
      });
      if (!response.ok) {
        await forget();
        return false;
      }
      await keep((await response.json()) as SessionTokens);
      return true;
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    let response = await send(path, options);
    if (response.status === 401 && options.auth !== false) {
      if (await refreshSession()) {
        response = await send(path, options);
      } else {
        onUnauthorized?.();
      }
    }
    if (!response.ok) throw await ApiError.fromResponse(response);
    if (response.status === 204 || response.status === 202) {
      return (response.status === 202 ? await response.json() : undefined) as T;
    }
    return (await response.json()) as T;
  }

  return {
    request,

    /** Chamado quando a sessão expira de vez (o app volta para a tela de entrar). */
    setUnauthorizedHandler(handler: (() => void) | null) {
      onUnauthorized = handler;
    },

    /** Recupera a sessão guardada ao abrir o app (H02: continua logado por até 30 dias). */
    restore: () => refreshSession(),

    register: (input: RegisterInput) =>
      request<{ message: string }>('/auth/register', { method: 'POST', body: input, auth: false }),

    async login(email: string, password: string): Promise<void> {
      const tokens = await request<SessionTokens>('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      await keep(tokens);
    },

    /** Sai: revoga a sessão no servidor (se der) e apaga os tokens do aparelho. */
    async logout(): Promise<void> {
      try {
        const refreshToken = web ? undefined : await store.get();
        await request<void>('/auth/logout', {
          method: 'POST',
          body: web ? undefined : { refreshToken },
        });
      } catch {
        // Sem conexão: a sessão local é apagada mesmo assim e expira sozinha no servidor.
      } finally {
        await forget();
      }
    },

    me: () => request<Me>('/me'),

    /** Exclui a conta de vez (H17) e apaga a sessão local. */
    async deleteAccount(password: string): Promise<void> {
      await request<void>('/me', { method: 'DELETE', body: { password } });
      await forget();
    },

    verifyEmail: (token: string) =>
      request<void>('/auth/verify-email', { method: 'POST', body: { token }, auth: false }),

    resendVerification: (email: string) =>
      request<{ message: string }>('/auth/resend-verification', {
        method: 'POST',
        body: { email },
        auth: false,
      }),

    forgotPassword: (email: string) =>
      request<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email },
        auth: false,
      }),

    /** null se a pessoa ainda não preencheu os dados (404). */
    async getProfile(): Promise<Profile | null> {
      try {
        return await request<Profile>('/profile');
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },

    saveProfile: (input: ProfileInput) =>
      request<Profile>('/profile', { method: 'PUT', body: input }),

    setTargets: (input: TargetsInput) =>
      request<Profile>('/profile/targets', { method: 'PUT', body: input }),

    useAutoTargets: () => request<Profile>('/profile/targets/auto', { method: 'POST' }),

    searchFoods(search: FoodSearch = {}) {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      const query = params.toString();
      return request<FoodPage>(`/foods${query ? `?${query}` : ''}`);
    },

    getFood: (id: string) => request<Food>(`/foods/${encodeURIComponent(id)}`),

    createFood: (input: FoodInput) => request<Food>('/foods', { method: 'POST', body: input }),

    updateFood: (id: string, patch: FoodPatch) =>
      request<Food>(`/foods/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch }),

    deleteFood: (id: string) =>
      request<void>(`/foods/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    getFoodLogs: (date: string) =>
      request<FoodLog[]>(`/food-logs?date=${encodeURIComponent(date)}`),

    getWaterLogs: (date: string) =>
      request<{ items: WaterLog[]; totalMl: number }>(
        `/water-logs?date=${encodeURIComponent(date)}`,
      ),

    getDashboard: (date: string) =>
      request<Dashboard>(`/dashboard?date=${encodeURIComponent(date)}`),

    /** PUT idempotente: o ID vem do app (repetir não duplica). */
    putFoodLog: (id: string, input: FoodLogInput) =>
      request<FoodLog>(`/food-logs/${encodeURIComponent(id)}`, { method: 'PUT', body: input }),

    deleteFoodLog: (id: string) =>
      request<void>(`/food-logs/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    putWaterLog: (id: string, input: WaterLogInput) =>
      request<WaterLog>(`/water-logs/${encodeURIComponent(id)}`, { method: 'PUT', body: input }),

    deleteWaterLog: (id: string) =>
      request<void>(`/water-logs/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listMealTemplates: () => request<MealTemplate[]>('/meal-templates'),

    getMealTemplate: (id: string) =>
      request<MealTemplate>(`/meal-templates/${encodeURIComponent(id)}`),

    createMealTemplate: (input: MealTemplateInput) =>
      request<MealTemplate>('/meal-templates', { method: 'POST', body: input }),

    updateMealTemplate: (id: string, input: MealTemplateInput) =>
      request<MealTemplate>(`/meal-templates/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: input,
      }),

    deleteMealTemplate: (id: string) =>
      request<void>(`/meal-templates/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    logMealTemplate: (id: string, input: LogMealTemplateInput) =>
      request<{ foodLogs: FoodLog[] }>(`/meal-templates/${encodeURIComponent(id)}/log`, {
        method: 'POST',
        body: input,
      }),

    listCheckIns: () => request<CheckIn[]>('/check-ins'),

    getCheckIn: (id: string) => request<CheckIn>(`/check-ins/${encodeURIComponent(id)}`),

    createCheckIn: (input: CheckInInput) =>
      request<{ checkIn: CheckIn; profile: Profile }>('/check-ins', {
        method: 'POST',
        body: input,
      }),

    updateCheckIn: (id: string, input: CheckInPatch) =>
      request<{ checkIn: CheckIn; profile: Profile }>(`/check-ins/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: input,
      }),

    deleteCheckIn: (id: string) =>
      request<void>(`/check-ins/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    listExercises: () => request<Exercise[]>('/exercises'),

    exerciseSuggestions: () => request<ExerciseSuggestion[]>('/exercises/suggestions'),

    getExercise: (id: string) => request<Exercise>(`/exercises/${encodeURIComponent(id)}`),

    createExercise: (input: ExerciseInput) =>
      request<Exercise>('/exercises', { method: 'POST', body: input }),

    updateExercise: (id: string, input: ExercisePatch) =>
      request<Exercise>(`/exercises/${encodeURIComponent(id)}`, { method: 'PATCH', body: input }),

    deleteExercise: (id: string) =>
      request<void>(`/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    exerciseHistory: (id: string) =>
      request<ExerciseHistoryEntry[]>(`/exercises/${encodeURIComponent(id)}/history`),

    listWorkouts: (range: { from?: string; to?: string } = {}) => {
      const query = new URLSearchParams(
        Object.entries(range).filter((entry): entry is [string, string] => Boolean(entry[1])),
      ).toString();
      return request<Workout[]>(`/workouts${query ? `?${query}` : ''}`);
    },

    getWorkout: (id: string) => request<Workout>(`/workouts/${encodeURIComponent(id)}`),

    putWorkout: (id: string, input: WorkoutInput) =>
      request<Workout>(`/workouts/${encodeURIComponent(id)}`, { method: 'PUT', body: input }),

    deleteWorkout: (id: string) =>
      request<void>(`/workouts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    resetPassword: (token: string, password: string) =>
      request<void>('/auth/reset-password', {
        method: 'POST',
        body: { token, password },
        auth: false,
      }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
