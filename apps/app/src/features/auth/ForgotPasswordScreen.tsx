import { emailOnlySchema } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { Button, TextField } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { errorMessage, zodFieldErrors, type FieldErrors } from './form';

const t = messages.auth;

/** Pedir o link de nova senha (H03). A resposta é sempre a mesma. */
export function ForgotPasswordScreen() {
  const router = useRouter();
  const { client } = useSession();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<{ tone: 'danger' | 'success'; message: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = emailOnlySchema.safeParse({ email });
    setAlert(null);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const { message } = await client.forgotPassword(parsed.data.email);
      setAlert({ tone: 'success', message });
    } catch (error) {
      setAlert({ tone: 'danger', message: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={t.forgotTitle} subtitle={t.forgotSubtitle}>
      <TextField
        label={t.email}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
        onSubmitEditing={submit}
      />
      {alert && <FormAlert tone={alert.tone} message={alert.message} />}
      <Button label={t.sendLink} onPress={submit} loading={loading} fullWidth />
      <Button
        label={t.backToLogin}
        variant="ghost"
        onPress={() => router.replace('/login')}
        fullWidth
      />
    </AuthLayout>
  );
}
