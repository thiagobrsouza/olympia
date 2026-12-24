// Árvore de rotas real do app para testes com renderRouter (mesmos arquivos de app/).
import { Stack } from 'expo-router';
import AuthLayout from '../../app/(auth)/_layout';
import ForgotRoute from '../../app/(auth)/forgot';
import FoodDetailRoute from '../../app/foods/[id]';
import FoodFormRoute from '../../app/foods/custom/[id]';
import FoodsStackLayout from '../../app/foods/_layout';
import MealTemplateRoute from '../../app/foods/meals/[id]';
import LogLayout from '../../app/log/_layout';
import FoodLogRoute from '../../app/log/food';
import ConfirmEmailRoute from '../../app/confirm-email';
import AccessRoute from '../../app/profile/access';
import MealLogRoute from '../../app/log/meal';
import WaterLogRoute from '../../app/log/water';
import WorkoutLogRoute from '../../app/log/workout';
import ExerciseRoute from '../../app/exercises/[id]';
import ExercisesStackLayout from '../../app/exercises/_layout';
import LoginRoute from '../../app/(auth)/login';
import RegisterRoute from '../../app/(auth)/register';
import ResetRoute from '../../app/reset';
import TabsLayout from '../../app/(tabs)/_layout';
import ExercisesScreen from '../../app/(tabs)/exercises';
import FoodsScreen from '../../app/(tabs)/foods';
import HomeScreen from '../../app/(tabs)/index';
import ProfileRoute from '../../app/(tabs)/profile';
import PrivacyRoute from '../../app/legal/privacy';
import TermsRoute from '../../app/legal/terms';
import OnboardingLayout from '../../app/onboarding/_layout';
import OnboardingGoalScreen from '../../app/onboarding/goal';
import OnboardingProfileScreen from '../../app/onboarding/profile';
import OnboardingTargetsScreen from '../../app/onboarding/targets';
import ProfileStackLayout from '../../app/profile/_layout';
import MyDataRoute from '../../app/profile/data';
import CheckInRoute from '../../app/profile/check-in';
import HistoryRoute from '../../app/profile/history';
import ProfilePrivacyRoute from '../../app/profile/privacy';
import VerifyEmailRoute from '../../app/verify-email';
import ConsentRoute from '../../app/consent';
import { OfflineBanner } from '../../src/features/offline/OfflineBanner';
import { SessionProvider, type Session } from '../../src/features/session/session';
import type { ApiClient } from '../../src/lib/api';
import { ToastProvider } from '../../src/ui';

export function appRoutes(options: { session?: Session; client?: ApiClient } = {}) {
  return {
    _layout: () => (
      <SessionProvider initialSession={options.session} client={options.client}>
        <ToastProvider>
          <OfflineBanner />
          <Stack screenOptions={{ headerShown: false }} />
        </ToastProvider>
      </SessionProvider>
    ),
    '(auth)/_layout': AuthLayout,
    '(auth)/login': LoginRoute,
    '(auth)/register': RegisterRoute,
    '(auth)/forgot': ForgotRoute,
    reset: ResetRoute,
    consent: ConsentRoute,
    'onboarding/_layout': OnboardingLayout,
    'onboarding/profile': OnboardingProfileScreen,
    'onboarding/goal': OnboardingGoalScreen,
    'onboarding/targets': OnboardingTargetsScreen,
    '(tabs)/_layout': TabsLayout,
    '(tabs)/index': HomeScreen,
    '(tabs)/foods': FoodsScreen,
    '(tabs)/exercises': ExercisesScreen,
    '(tabs)/profile': ProfileRoute,
    'profile/_layout': ProfileStackLayout,
    'profile/data': MyDataRoute,
    'profile/check-in': CheckInRoute,
    'profile/history': HistoryRoute,
    'profile/privacy': ProfilePrivacyRoute,
    'profile/access': AccessRoute,
    'exercises/_layout': ExercisesStackLayout,
    'exercises/[id]': ExerciseRoute,
    'foods/_layout': FoodsStackLayout,
    'foods/[id]': FoodDetailRoute,
    'foods/custom/[id]': FoodFormRoute,
    'foods/meals/[id]': MealTemplateRoute,
    'log/_layout': LogLayout,
    'log/food': FoodLogRoute,
    'log/meal': MealLogRoute,
    'log/water': WaterLogRoute,
    'log/workout': WorkoutLogRoute,
    'verify-email': VerifyEmailRoute,
    'confirm-email': ConfirmEmailRoute,
    'legal/terms': TermsRoute,
    'legal/privacy': PrivacyRoute,
  };
}
