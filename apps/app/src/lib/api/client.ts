// Cliente HTTP fino da API (ADR-006). Token de acesso só em memória; refresh token no
// SecureStore (nativo) ou em cookie HttpOnly (web). Renova sozinho quando recebe 401.
import type {
  ConsentInput,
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
import { messages } from '../../i18n/pt-BR';
import {
  createConnectivity,
  createMemoryStore,
  createOutbox,
  createResponseCache,
  type Connectivity,
  type Outbox,
  type OutboxItem,
  type ResponseCache,
} from '../offline';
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
  /** false: conta só com Google (confirma a exclusão com o Google). */
  hasPassword: boolean;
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

/** "queued": sem internet, ficou na fila e vai sozinho ao reconectar (H18). */
export type RecordResult = 'sent' | 'queued';

interface Options {
  baseUrl: string;
  /** "web" usa cookie para o refresh token; qualquer outro valor usa o TokenStore. */
  platform: string;
  store: TokenStore;
  fetchImpl?: typeof fetch;
  /**
   * Tempo máximo de cada chamada. Sem ele, um endereço que não responde (servidor fora, IP
   * errado) deixa a tela carregando por minutos; com ele, vira erro de conexão (e o offline).
   */
  timeoutMs?: number;
  /** Offline (H18): sem estes, tudo fica só na memória. */
  cache?: ResponseCache;
  outbox?: Outbox;
  connectivity?: Connectivity;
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

export function createApiClient({
  baseUrl,
  platform,
  store,
  fetchImpl = fetch,
  timeoutMs = 15_000,
  cache = createResponseCache(createMemoryStore()),
  outbox = createOutbox(createMemoryStore()),
  connectivity = createConnectivity(),
}: Options) {
  const web = platform === 'web';
  let accessToken: string | null = null;
  let refreshing: Promise<boolean> | null = null;
  let onUnauthorized: (() => void) | null = null;

  async function send(path: string, { method = 'GET', body, auth = true }: RequestOptions) {
    const headers: Record<string, string> = { 'x-client': web ? 'web' : 'native' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (auth && accessToken) headers.authorization = `Bearer ${accessToken}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchImpl(`${baseUrl}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: web ? 'include' : 'omit',
        signal: controller.signal,
      });
    } catch {
      throw ApiError.network();
    } finally {
      clearTimeout(timer);
    }
  }

  async function keep(tokens: SessionTokens) {
    accessToken = tokens.accessToken;
    if (!web && tokens.refreshToken) await store.set(tokens.refreshToken);
  }

  /** Apaga a sessão e tudo o que ficou da conta no aparelho (cache e fila). */
  async function forget() {
    accessToken = null;
    await Promise.all([web ? undefined : store.clear(), cache.clear(), outbox.clear()]);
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

  /** Leituras guardam a resposta; sem internet, devolvem a última guardada (H18). */
  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const cacheable = (options.method ?? 'GET') === 'GET' && options.auth !== false;
    try {
      const data = await fetchJson<T>(path, options);
      connectivity.set(true);
      if (cacheable) void cache.set(path, data);
      return data;
    } catch (error) {
      const offline = error instanceof ApiError && error.isNetwork;
      connectivity.set(!offline);
      const saved = offline && cacheable ? cache.get(path) : undefined;
      if (saved !== undefined) return saved as T;
      throw error;
    }
  }

  async function fetchJson<T>(path: string, options: RequestOptions): Promise<T> {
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

  /** Envia um registro do diário; sem internet, guarda na fila (H18). */
  async function record(
    item: Omit<OutboxItem, 'status' | 'method'> & { method?: OutboxItem['method'] },
  ): Promise<RecordResult> {
    const queued = { ...item, method: item.method ?? 'PUT' };
    try {
      await request<unknown>(queued.path, { method: queued.method, body: queued.body });
      return 'sent';
    } catch (error) {
      if (!(error instanceof ApiError && error.isNetwork)) throw error;
      await outbox.add(queued);
      return 'queued';
    }
  }

  let syncing: Promise<void> | null = null;

  /**
   * Envia a fila na ordem. Recusa do servidor marca o item com erro (a pessoa corrige ou
   * descarta); sem internet ou com o servidor fora, para e tenta na próxima conexão.
   */
  function syncOutbox(): Promise<void> {
    syncing ??= (async () => {
      for (const item of outbox.items()) {
        if (item.status !== 'pending') continue;
        try {
          await request<unknown>(item.path, { method: item.method, body: item.body });
          await outbox.remove(item.id);
        } catch (error) {
          const retryLater =
            !(error instanceof ApiError) ||
            error.isNetwork ||
            error.status === 401 ||
            error.status >= 500;
          if (retryLater) break;
          await outbox.fail(item.id, error.detail);
        }
      }
    })().finally(() => {
      syncing = null;
    });
    return syncing;
  }

  connectivity.subscribe((online) => {
    if (online) void syncOutbox();
  });

  const foodName = (foodId: string | null) =>
    (foodId && (cache.get(`/foods/${foodId}`) as Food | undefined)?.name) || messages.offline.food;

  return {
    request,
    outbox,
    connectivity,
    syncOutbox,

    /** Chamado quando a sessão expira de vez (o app volta para a tela de entrar). */
    setUnauthorizedHandler(handler: (() => void) | null) {
      onUnauthorized = handler;
    },

    /** Recupera a sessão guardada ao abrir o app (H02: continua logado por até 30 dias). */
    async restore(): Promise<boolean> {
      await Promise.all([cache.hydrate(), outbox.hydrate()]);
      const ok = await refreshSession();
      if (ok) void syncOutbox();
      return ok;
    },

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

    /** Dados de acesso (H22): nome. */
    updateName: (name: string) => request<Me>('/me', { method: 'PATCH', body: { name } }),

    /** Troca a senha; a sessão deste aparelho continua e as outras são encerradas. */
    async changePassword(input: { currentPassword?: string; newPassword: string }) {
      const refreshToken = web ? undefined : ((await store.get()) ?? undefined);
      await request<void>('/auth/change-password', {
        method: 'POST',
        body: { ...input, ...(refreshToken ? { refreshToken } : {}) },
      });
    },

    /** Pede a troca de e-mail: só muda depois do link enviado ao e-mail novo. */
    requestEmailChange: (input: { newEmail: string; password: string }) =>
      request<{ message: string }>('/me/email', { method: 'POST', body: input }),

    confirmEmailChange: (token: string) =>
      request<void>('/auth/confirm-email-change', {
        method: 'POST',
        body: { token },
        auth: false,
      }),

    /** Entra com o ID token do Google (H04). `needsConsent`: falta aceitar os termos. */
    async googleSignIn(idToken: string): Promise<{ needsConsent: boolean }> {
      const result = await request<SessionTokens & { needsConsent: boolean }>('/auth/google', {
        method: 'POST',
        body: { idToken },
        auth: false,
      });
      await keep(result);
      return { needsConsent: result.needsConsent };
    },

    /** Aceite versionado dos termos (ADR-017). */
    acceptConsent: (input: ConsentInput) =>
      request<void>('/me/consents', { method: 'POST', body: input }),

    /** Exclui a conta de vez (H17) e apaga a sessão local. Sem senha: novo login no Google. */
    async deleteAccount(
      confirmation: { password: string } | { googleIdToken: string },
    ): Promise<void> {
      await request<void>('/me', { method: 'DELETE', body: confirmation });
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
      record({
        id,
        kind: 'food',
        path: `/food-logs/${encodeURIComponent(id)}`,
        body: input,
        date: input.date,
        label: foodName(input.foodId),
      }),

    deleteFoodLog: (id: string) =>
      request<void>(`/food-logs/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    putWaterLog: (id: string, input: WaterLogInput) =>
      record({
        id,
        kind: 'water',
        path: `/water-logs/${encodeURIComponent(id)}`,
        body: input,
        date: input.date,
        label: messages.offline.water(input.amountMl),
      }),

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

    /** Repetir não duplica: os IDs dos registros vêm do app. */
    logMealTemplate: (id: string, input: LogMealTemplateInput) =>
      record({
        id: input.ids[0] ?? id,
        kind: 'meal',
        method: 'POST',
        path: `/meal-templates/${encodeURIComponent(id)}/log`,
        body: input,
        date: input.date,
        label: messages.offline.meal(
          (cache.get(`/meal-templates/${id}`) as MealTemplate | undefined)?.name,
        ),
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
      record({
        id,
        kind: 'workout',
        path: `/workouts/${encodeURIComponent(id)}`,
        body: input,
        date: input.date,
        label: messages.offline.workout(input.durationMin),
      }),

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
