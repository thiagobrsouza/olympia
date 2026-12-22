import { newPasswordSchema } from '@olympia/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Clock } from 'lucide-react-native';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { ApiError } from '../../lib/api';
import { Button, EmptyState, TextField, useToast } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { errorMessage } from './form';

const t = messages.auth;

/** Link expirado ou já usado (H03): explica e oferece pedir outro. */
export function ExpiredLink({
  onRequestAnother,
  actionLabel = t.requestAnother,
}: {
  onRequestAnother: () => void;
  actionLabel?: string;
}) {
  return (
    <EmptyState
      icon={Clock}
      title={t.linkExpiredTitle}
      description={t.linkExpired}
      action={{ label: actionLabel, onPress: onRequestAnother }}
    />
  );
}

/** Definir a nova senha pelo link do e-mail (H03). */
export function ResetPasswordScreen() {
  const router = useRouter();
  const toast = useToast();
  const { client, session, signOut } = useSession();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [expired, setExpired] = useState(!token);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = newPasswordSchema.safeParse(password);
    setAlert(null);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      await client.resetPassword(token!, parsed.data);
      // A troca encerra todas as sessões no servidor; limpa também a deste aparelho.
      if (session.status === 'signedIn') await signOut();
      toast.show(t.passwordChanged);
      router.replace('/login');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'link_expired') setExpired(true);
      else setAlert(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={t.resetTitle} subtitle={expired ? undefined : t.resetSubtitle}>
      {expired ? (
        <ExpiredLink onRequestAnother={() => router.replace('/forgot')} />
      ) : (
        <>
          <TextField
            label={t.newPassword}
            value={password}
            onChangeText={setPassword}
            error={error}
            helper={t.passwordHelper}
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={submit}
          />
          {alert && <FormAlert tone="danger" message={alert} />}
          <Button label={t.savePassword} onPress={submit} loading={loading} fullWidth />
        </>
      )}
    </AuthLayout>
  );
}
