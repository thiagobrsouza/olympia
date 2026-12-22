import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { HOME_HREF } from '../shell/routes';
import { EmptyState, Loading } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { ExpiredLink } from './ResetPasswordScreen';
import { errorMessage } from './form';

const t = messages.auth;

type State = 'loading' | 'verified' | 'expired' | 'resent';

/** Confirma o e-mail pelo link (H01). Funciona logado ou não. */
export function VerifyEmailScreen() {
  const router = useRouter();
  const { client, session, reloadUser } = useSession();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<State>(token ? 'loading' : 'expired');
  const [alert, setAlert] = useState<string | null>(null);
  const signedIn = session.status === 'signedIn';

  useEffect(() => {
    if (!token) return;
    let active = true;
    void client.verifyEmail(token).then(
      () => active && setState('verified'),
      () => active && setState('expired'),
    );
    return () => {
      active = false;
    };
  }, [client, token]);

  async function resend() {
    if (session.status !== 'signedIn') return;
    try {
      await client.resendVerification(session.user.email);
      setState('resent');
    } catch (error) {
      setAlert(errorMessage(error));
    }
  }

  async function continueToApp() {
    if (signedIn) await reloadUser().catch(() => undefined);
    router.replace(signedIn ? HOME_HREF : '/login');
  }

  return (
    <AuthLayout title={t.verifyTitle}>
      {state === 'loading' && <Loading label={t.verifying} />}
      {state === 'verified' && (
        <EmptyState
          icon={CircleCheck}
          title={t.verified}
          action={{ label: t.continue, onPress: continueToApp }}
        />
      )}
      {state === 'expired' && (
        <ExpiredLink
          onRequestAnother={signedIn ? resend : () => router.replace('/login')}
          actionLabel={signedIn ? t.resend : t.backToLogin}
        />
      )}
      {state === 'resent' && <FormAlert tone="success" message={t.resent} />}
      {alert && <FormAlert tone="danger" message={alert} />}
    </AuthLayout>
  );
}
