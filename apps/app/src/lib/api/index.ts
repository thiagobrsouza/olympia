import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { apiUrl } from '../config';
import { createConnectivity, createOutbox, createResponseCache } from '../offline';
import { createApiClient } from './client';
import { secureTokenStore } from './token-store';

export { ApiError } from './errors';
export {
  createApiClient,
  type ApiClient,
  type Me,
  type OnboardingStep,
  type Profile,
  type Food,
  type FoodPage,
  type FoodSearch,
  type Dashboard,
  type FoodLog,
  type WaterLog,
  type MealTemplate,
  type MealTemplateItem,
  type CheckIn,
  type Exercise,
  type ExerciseSuggestion,
  type ExerciseHistoryEntry,
  type Workout,
  type WorkoutSet,
  type RecordResult,
} from './client';
export { createMemoryTokenStore, type TokenStore } from './token-store';

/** Cliente único do app. */
export const apiClient = createApiClient({
  baseUrl: apiUrl,
  platform: Platform.OS,
  store: secureTokenStore,
  cache: createResponseCache(AsyncStorage),
  outbox: createOutbox(AsyncStorage),
  connectivity: createConnectivity(),
});
