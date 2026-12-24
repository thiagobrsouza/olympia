import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { EmptyState, Loading } from '../../ui';
import { AuthLayout } from '../auth/AuthLayout';
import { ExpiredLink } from '../auth/ResetPasswordScreen';
import { useSession } from '../session/session';
import { HOME_HREF } from '../shell/routes';

const t = messages.access;

/** Conclui a troca de e-mail pelo link enviado ao e-mail novo (H22). Funciona logado ou não. */
export function ConfirmEmailScreen() {
  const router = useRouter();
  const { client, session, reloadUser } = useSession();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<'loading' | 'done' | 'expired'>(token ? 'loading' : 'expired');
  const signedIn = session.status === 'signedIn';

  useEffect(() => {
    if (!token) return;
    let active = true;
    void client.confirmEmailChange(token).then(
      () => active && setState('done'),
      () => active && setState('expired'),
    );
    return () => {
      active = false;
    };
  }, [client, token]);

  async function continueToApp() {
    if (signedIn) await reloadUser().catch(() => undefined);
    router.replace(signedIn ? HOME_HREF : '/login');
  }

  return (
    <AuthLayout title={t.confirmTitle}>
      {state === 'loading' && <Loading label={t.confirming} />}
      {state === 'done' && (
        <EmptyState
          icon={CircleCheck}
          title={t.confirmed}
          action={{ label: messages.auth.continue, onPress: continueToApp }}
        />
      )}
      {state === 'expired' && (
        <ExpiredLink
          onRequestAnother={() => router.replace(signedIn ? '/profile/access' : '/login')}
          actionLabel={signedIn ? t.entry : messages.auth.backToLogin}
        />
      )}
    </AuthLayout>
  );
}
