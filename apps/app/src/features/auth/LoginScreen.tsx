import { loginSchema } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { ApiError } from '../../lib/api';
import { Button, TextField } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { errorMessage, zodFieldErrors, type FieldErrors } from './form';

const t = messages.auth;

/** Entrar com e-mail e senha (H02). A guarda de rota leva ao onboarding ou ao Início. */
export function LoginScreen() {
  const router = useRouter();
  const { signIn, client } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<{ tone: 'danger' | 'success'; message: string } | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = loginSchema.safeParse({ email, password });
    setAlert(null);
    setUnverified(false);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (error) {
      setUnverified(error instanceof ApiError && error.code === 'email_not_verified');
      setAlert({ tone: 'danger', message: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await client.resendVerification(email.trim());
      setAlert({ tone: 'success', message: t.resent });
    } catch (error) {
      setAlert({ tone: 'danger', message: errorMessage(error) });
    }
  }

  return (
    <AuthLayout title={t.loginTitle} subtitle={t.loginSubtitle}>
      <TextField
        label={t.email}
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <TextField
        label={t.password}
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      {alert && <FormAlert tone={alert.tone} message={alert.message} />}
      {unverified && <Button label={t.resend} variant="secondary" onPress={resend} fullWidth />}
      <Button label={t.signIn} onPress={submit} loading={loading} fullWidth />
      <Button
        label={t.forgotLink}
        variant="ghost"
        onPress={() => router.push('/forgot')}
        fullWidth
      />
      <Button
        label={t.noAccount}
        variant="ghost"
        onPress={() => router.push('/register')}
        fullWidth
      />
    </AuthLayout>
  );
}
