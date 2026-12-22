import { LegalScreen } from '../../src/features/legal/LegalScreen';
import { privacyPolicy } from '../../src/features/legal/texts';
import { messages } from '../../src/i18n/pt-BR';

export default function PrivacyRoute() {
  return <LegalScreen title={messages.legal.privacyTitle} sections={privacyPolicy} />;
}
