import { TERMS_VERSION } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { Button, Checkbox, Text } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { errorMessage } from './form';

const t = messages.auth;
const c = messages.consent;

/**
 * Aceites de quem entrou pelo Google sem ter os termos vigentes aceitos (H04, H01, ADR-017).
 * Sem os aceites, nada de dados de saúde: a guarda de rota não deixa passar daqui.
 */
export function ConsentScreen() {
  const router = useRouter();
  const { client, reloadUser, signOut } = useSession();
  const [isAdult, setIsAdult] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptHealthData, setAcceptHealthData] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const ready = isAdult && acceptTerms && acceptHealthData;

  async function submit() {
    setAlert(null);
    setLoading(true);
    try {
      await client.acceptConsent({ kind: 'terms', version: TERMS_VERSION });
      await client.acceptConsent({ kind: 'health_data', version: TERMS_VERSION });
      await reloadUser();
    } catch (error) {
      setAlert(errorMessage(error));
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={c.title} subtitle={c.subtitle}>
      <Checkbox label={t.isAdult} checked={isAdult} onChange={setIsAdult} />
      <Checkbox label={t.acceptTerms} checked={acceptTerms} onChange={setAcceptTerms} />
      <Button label={t.readTerms} variant="ghost" onPress={() => router.push('/legal/terms')} />
      <Checkbox
        label={t.acceptHealthData}
        checked={acceptHealthData}
        onChange={setAcceptHealthData}
      />
      <Button label={t.readPrivacy} variant="ghost" onPress={() => router.push('/legal/privacy')} />
      {!ready && <Text variant="caption">{t.pendingConsents}</Text>}
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={c.submit} onPress={submit} disabled={!ready} loading={loading} fullWidth />
      <Button label={c.signOut} variant="ghost" onPress={() => void signOut()} fullWidth />
    </AuthLayout>
  );
}
