import { registerSchema, TERMS_VERSION } from '@olympia/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { ApiError } from '../../lib/api';
import { Button, Checkbox, Text, TextField } from '../../ui';
import { useSession } from '../session/session';
import { AuthLayout, FormAlert } from './AuthLayout';
import { errorMessage, zodFieldErrors, type FieldErrors } from './form';

const t = messages.auth;

/**
 * Criar conta (H01). A API responde igual se o e-mail já existir; por isso, depois do
 * cadastro o app tenta entrar com os mesmos dados: deu certo → onboarding; não deu →
 * mensagem genérica, sem revelar se a conta existe.
 */
export function RegisterScreen() {
  const router = useRouter();
  const { client, signIn } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAdult, setIsAdult] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptHealthData, setAcceptHealthData] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [alert, setAlert] = useState<{ tone: 'danger' | 'info'; message: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const consentsOk = isAdult && acceptTerms && acceptHealthData;

  async function submit() {
    setAlert(null);
    const parsed = registerSchema.safeParse({
      name,
      email,
      password,
      isAdult,
      acceptTerms,
      acceptHealthData,
      termsVersion: TERMS_VERSION,
    });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await client.register(parsed.data);
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fieldErrors);
      setAlert({ tone: 'danger', message: errorMessage(error) });
      setLoading(false);
      return;
    }
    try {
      await signIn(parsed.data.email, parsed.data.password);
    } catch (error) {
      const exists = error instanceof ApiError && error.status === 401;
      setAlert(
        exists
          ? { tone: 'info', message: t.accountMaybeExists }
          : { tone: 'danger', message: errorMessage(error) },
      );
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={t.registerTitle} subtitle={t.registerSubtitle}>
      <TextField
        label={t.name}
        value={name}
        onChangeText={setName}
        error={errors.name}
        autoComplete="name"
      />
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
        helper={t.passwordHelper}
        secureTextEntry
        autoComplete="new-password"
      />
      <Checkbox label={t.isAdult} checked={isAdult} onChange={setIsAdult} error={errors.isAdult} />
      <Checkbox
        label={t.acceptTerms}
        checked={acceptTerms}
        onChange={setAcceptTerms}
        error={errors.acceptTerms}
      />
      <Button label={t.readTerms} variant="ghost" onPress={() => router.push('/legal/terms')} />
      <Checkbox
        label={t.acceptHealthData}
        checked={acceptHealthData}
        onChange={setAcceptHealthData}
        error={errors.acceptHealthData}
      />
      <Button label={t.readPrivacy} variant="ghost" onPress={() => router.push('/legal/privacy')} />
      {!consentsOk && <Text variant="caption">{t.pendingConsents}</Text>}
      {alert && <FormAlert tone={alert.tone} message={alert.message} />}
      <Button
        label={t.createAccount}
        onPress={submit}
        disabled={!consentsOk}
        loading={loading}
        fullWidth
      />
      <Button
        label={t.hasAccount}
        variant="ghost"
        onPress={() => router.replace('/login')}
        fullWidth
      />
    </AuthLayout>
  );
}
