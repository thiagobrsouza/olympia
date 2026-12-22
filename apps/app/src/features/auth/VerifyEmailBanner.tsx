import { MailWarning } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { messages } from '../../i18n/pt-BR';
import { colors, radius, space } from '../../theme';
import { Button, Text } from '../../ui';
import { useSession } from '../session/session';
import { errorMessage } from './form';

const t = messages.auth;

/** Aviso para confirmar o e-mail durante os 7 dias de carência (H01). */
export function VerifyEmailBanner() {
  const { session, client } = useSession();
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; message: string } | null>(
    null,
  );
  if (session.status !== 'signedIn' || session.user.emailVerified) return null;
  const { email } = session.user;

  async function resend() {
    try {
      await client.resendVerification(email);
      setResult({ tone: 'success', message: t.resent });
    } catch (error) {
      setResult({ tone: 'danger', message: errorMessage(error) });
    }
  }

  return (
    <View style={styles.banner} accessibilityRole="summary">
      <MailWarning size={24} color={colors.warning} />
      <View style={styles.body}>
        <Text>
          {t.verifyBanner}
          <Text variant="bodyStrong">{email}</Text>
          {t.verifyBannerAfter}
        </Text>
        {result ? (
          <Text tone={result.tone} accessibilityRole="alert">
            {result.message}
          </Text>
        ) : (
          <Button label={t.resend} variant="secondary" onPress={resend} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: space.sm,
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    padding: space.sm,
  },
  body: { flex: 1, gap: space.xs },
});
