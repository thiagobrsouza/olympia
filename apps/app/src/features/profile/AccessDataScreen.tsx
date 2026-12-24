import { changeEmailSchema, changePasswordSchema, updateNameSchema } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { messages } from '../../i18n/pt-BR';
import { ApiError, type Me } from '../../lib/api';
import { colors, space } from '../../theme';
import { Button, Card, ErrorState, Loading, PageHeader, Text, TextField, useToast } from '../../ui';
import { FormAlert } from '../auth/AuthLayout';
import { errorMessage, zodFieldErrors, type FieldErrors } from '../auth/form';
import { useSession } from '../session/session';

const t = messages.access;

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; me: Me };

/** Erros por campo vindos da API (senha atual errada, e-mail igual) ou a mensagem geral. */
function apiErrors(error: unknown): { fields: FieldErrors; alert: string | null } {
  if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
    return { fields: error.fieldErrors, alert: null };
  }
  return { fields: {}, alert: errorMessage(error) };
}

/** Perfil > Dados de acesso (H22, ADR-037): nome, e-mail (com confirmação) e senha. */
export function AccessDataScreen() {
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
        {state.status === 'ready' && (
          <>
            <NameForm me={state.me} onSaved={(me) => setState({ status: 'ready', me })} />
            <EmailForm me={state.me} />
            <PasswordForm
              me={state.me}
              onSaved={() => setState({ status: 'ready', me: { ...state.me, hasPassword: true } })}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function NameForm({ me, onSaved }: { me: Me; onSaved: (me: Me) => void }) {
  const { client, reloadUser } = useSession();
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [error, setError] = useState<string | undefined>();
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setAlert(null);
    const parsed = updateNameSchema.safeParse({ name });
    if (!parsed.success) {
      setError(zodFieldErrors(parsed.error).name);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      const updated = await client.updateName(parsed.data.name);
      onSaved(updated);
      await reloadUser().catch(() => undefined);
      toast.show(t.nameSaved);
    } catch (failure) {
      setAlert(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t.nameTitle}>
      <TextField
        label={t.name}
        value={name}
        onChangeText={setName}
        error={error}
        autoComplete="name"
        maxLength={80}
      />
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button label={t.saveName} onPress={save} loading={busy} fullWidth />
    </Card>
  );
}

function EmailForm({ me }: { me: Me }) {
  const { client } = useSession();
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setAlert(null);
    const parsed = changeEmailSchema.safeParse({ newEmail, password });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const { message } = await client.requestEmailChange(parsed.data);
      setAlert({ tone: 'success', text: message });
      setNewEmail('');
      setPassword('');
    } catch (failure) {
      const { fields, alert: text } = apiErrors(failure);
      setErrors(fields);
      if (text) setAlert({ tone: 'danger', text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t.emailTitle}>
      <Text>{t.currentEmail(me.email)}</Text>
      {!me.hasPassword ? (
        <Text tone="muted">{t.googleEmail}</Text>
      ) : (
        <>
          <Text variant="caption">{t.emailHint}</Text>
          <TextField
            label={t.newEmail}
            value={newEmail}
            onChangeText={setNewEmail}
            error={errors.newEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
          />
          <TextField
            label={t.currentPassword}
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry
            autoComplete="current-password"
          />
          {alert && <FormAlert tone={alert.tone} message={alert.text} />}
          <Button label={t.sendLink} variant="secondary" onPress={send} loading={busy} fullWidth />
        </>
      )}
    </Card>
  );
}

function PasswordForm({ me, onSaved }: { me: Me; onSaved: () => void }) {
  const { client } = useSession();
  const toast = useToast();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const creating = !me.hasPassword;

  async function save() {
    setAlert(null);
    const input = creating ? { newPassword } : { currentPassword, newPassword };
    const parsed = changePasswordSchema.safeParse(input);
    const found = parsed.success ? {} : zodFieldErrors(parsed.error);
    // Com senha, a atual é obrigatória (no esquema ela é opcional por causa da conta Google).
    if (!creating && !currentPassword) found.currentPassword = t.currentRequired;
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await client.changePassword(input);
      setCurrentPassword('');
      setNewPassword('');
      toast.show(creating ? t.passwordCreated : t.passwordSaved);
      onSaved();
    } catch (failure) {
      const { fields, alert: text } = apiErrors(failure);
      setErrors(fields);
      setAlert(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={creating ? t.createPasswordTitle : t.passwordTitle}>
      {creating && <Text variant="caption">{t.createPasswordHint}</Text>}
      {!creating && (
        <TextField
          label={t.currentPassword}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          error={errors.currentPassword}
          secureTextEntry
          autoComplete="current-password"
        />
      )}
      <TextField
        label={t.newPassword}
        value={newPassword}
        onChangeText={setNewPassword}
        error={errors.newPassword}
        helper={t.passwordHelper}
        secureTextEntry
        autoComplete="new-password"
      />
      {alert && <FormAlert tone="danger" message={alert} />}
      <Button
        label={creating ? t.createPassword : t.savePassword}
        variant="secondary"
        onPress={save}
        loading={busy}
        fullWidth
      />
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
});
