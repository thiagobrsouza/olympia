import { LegalScreen } from '../../src/features/legal/LegalScreen';
import { termsOfUse } from '../../src/features/legal/texts';
import { messages } from '../../src/i18n/pt-BR';

export default function TermsRoute() {
  return <LegalScreen title={messages.legal.termsTitle} sections={termsOfUse} />;
}
