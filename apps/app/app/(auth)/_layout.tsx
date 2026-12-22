import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Telas sem login. Quem já tem sessão é levado ao onboarding ou ao Início. */
export default function AuthLayout() {
  return (
    <AreaGate area="auth">
      <Stack screenOptions={{ headerShown: false }} />
    </AreaGate>
  );
}
