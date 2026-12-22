import { Platform } from 'react-native';
import { apiUrl } from '../config';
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
} from './client';
export { createMemoryTokenStore, type TokenStore } from './token-store';

/** Cliente único do app. */
export const apiClient = createApiClient({
  baseUrl: apiUrl,
  platform: Platform.OS,
  store: secureTokenStore,
});
