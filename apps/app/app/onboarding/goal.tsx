import { ComingSoon } from '../../src/features/shell/ComingSoon';
import { messages } from '../../src/i18n/pt-BR';

// Provisória: o onboarding chega na T024.
export default function OnboardingGoalScreen() {
  return (
    <ComingSoon title={messages.onboarding.goalTitle} subtitle={messages.onboarding.step(2, 3)} />
  );
}
