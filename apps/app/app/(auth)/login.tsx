import { ComingSoon } from '../../src/features/shell/ComingSoon';
import { messages } from '../../src/i18n/pt-BR';

// Provisória: o formulário de login chega na T021.
export default function LoginScreen() {
  return <ComingSoon title={messages.auth.loginTitle} subtitle={messages.tagline} />;
}
