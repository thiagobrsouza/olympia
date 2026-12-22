import { ComingSoon } from '../../src/features/shell/ComingSoon';
import { messages } from '../../src/i18n/pt-BR';

// Provisória: o onboarding chega na T024.
export default function OnboardingTargetsScreen() {
  return (
    <ComingSoon
      title={messages.onboarding.targetsTitle}
      subtitle={messages.onboarding.step(3, 3)}
    />
  );
}
