import { ComingSoon } from '../../src/features/shell/ComingSoon';
import { messages } from '../../src/i18n/pt-BR';

// Provisória: o onboarding chega na T024.
export default function OnboardingProfileScreen() {
  return (
    <ComingSoon
      title={messages.onboarding.profileTitle}
      subtitle={messages.onboarding.step(1, 3)}
    />
  );
}
