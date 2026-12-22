import { Stack } from 'expo-router';
import { AreaGate } from '../../src/features/session/AreaGate';

/** Onboarding em 3 passos. Exige sessão; quem já terminou vai para o Início. */
export default function OnboardingLayout() {
  return (
    <AreaGate area="onboarding">
      <Stack screenOptions={{ headerShown: false }} />
    </AreaGate>
  );
}
