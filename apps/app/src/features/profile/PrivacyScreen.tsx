import { deleteAccountSchema } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { FileText, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type Me } from '../../lib/api';
import { colors, space } from '../../theme';
import { Button, Card, ErrorState, Loading, PageHeader, Text, TextField, useToast } from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage } from '../auth/form';
import { GoogleButton } from '../auth/google';
import { useSession } from '../session/session';
import { formatBrDate } from './format';

const t = messages.privacy;

/** Data do aceite no fuso de São Paulo (DD/MM/AAAA). */
const acceptedOn = (iso: string) =>
  formatBrDate(new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }));

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; me: Me };

/** Privacidade (H17, ADR-017): aceites com versão e data, documentos e excluir a conta. */
export function PrivacyScreen() {
  const router = useRouter();
  const { client } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  useEffect(() => {
    let active = true;
    client.me().then(
      (me) => active && setState({ status: 'ready', me }),
      () => active && setState({ status: 'error' }),
    );
    return () => {
      active = false;
    };
  }, [client, attempt]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <PageHeader title={t.title} onBack={back} />
        <Card title={t.consents}>
          {state.status === 'loading' && <Loading />}
          {state.status === 'error' && (
            <ErrorState
              message={t.loadError}
              onRetry={() => {
                setState({ status: 'loading' });
                setAttempt((value) => value + 1);
              }}
            />
          )}
          {state.status === 'ready' &&
            state.me.consents.map((consent) => (
              <View key={`${consent.kind}-${consent.acceptedAt}`} style={styles.consent}>
                <Text variant="bodyStrong">{t.consentKinds[consent.kind]}</Text>
                <Text variant="caption">
                  {t.consentLine(consent.version, acceptedOn(consent.acceptedAt))}
                </Text>
              </View>
            ))}
        </Card>
        <Card title={t.documents}>
          <Button
            label={messages.legal.termsTitle}
            icon={FileText}
            variant="secondary"
            onPress={() => router.push('/legal/terms')}
            fullWidth
          />
          <Button
            label={messages.legal.privacyTitle}
            icon={ShieldCheck}
            variant="secondary"
            onPress={() => router.push('/legal/privacy')}
            fullWidth
          />
        </Card>
        <DeleteAccount withPassword={state.status !== 'ready' || state.me.hasPassword} />
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * Excluir a conta (H17): mostra o que será apagado e confirma com a senha, ou com um novo
 * login no Google quando a conta não tem senha.
 */
function DeleteAccount({ withPassword }: { withPassword: boolean }) {
  const { client, setSession } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setAlert(null);
    const parsed = deleteAccountSchema.safeParse({ password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    await remove({ password: parsed.data.password });
  }

  async function remove(confirmation: { password: string } | { googleIdToken: string }) {
    setBusy(true);
    try {
      await client.deleteAccount(confirmation);
      toast.show(t.deleted);
      setSession({ status: 'signedOut' });
    } catch (failure) {
      // Senha errada fica no campo; o resto, num aviso geral.
      if (failure instanceof ApiError && failure.code === 'wrong_password' && withPassword) {
        setError(failure.detail);
      } else {
        setAlert(errorMessage(failure));
      }
      setBusy(false);
    }
  }

  return (
    <Card title={t.deleteTitle}>
      <Text tone="muted">{t.deleteIntro}</Text>
      {!open ? (
        <Button
          label={t.deleteStart}
          icon={Trash2}
          variant="danger"
          onPress={() => setOpen(true)}
        />
      ) : (
        <>
          <Text variant="bodyStrong">{t.whatGoes}</Text>
          {t.whatGoesItems.map((item) => (
            <Text key={item}>{`• ${item}`}</Text>
          ))}
          <Text variant="caption">{t.backups}</Text>
          {withPassword ? (
            <TextField
              label={t.password}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              error={error}
              required
            />
          ) : (
            <Text>{messages.google.deleteHint}</Text>
          )}
          {alert && <FormAlert tone="danger" message={alert} />}
          {withPassword ? (
            <Button label={t.confirm} variant="danger" onPress={confirm} loading={busy} fullWidth />
          ) : (
            <GoogleButton
              label={messages.google.confirmDelete}
              variant="danger"
              onIdToken={(googleIdToken) => remove({ googleIdToken })}
              onError={setAlert}
            />
          )}
          <Button
            label={t.cancel}
            variant="ghost"
            onPress={() => {
              setOpen(false);
              setPassword('');
              setError(undefined);
              setAlert(null);
            }}
            fullWidth
          />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: {
    padding: space.md,
    gap: space.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  consent: { gap: space.xs / 2 },
});
