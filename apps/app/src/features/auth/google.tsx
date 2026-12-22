import * as Google from 'expo-auth-session/providers/google';
import { useState } from 'react';
import { messages } from '../../i18n/pt-BR';
import { Button } from '../../ui';

/**
 * Client IDs OAuth do Google (H04), do .env (EXPO_PUBLIC_*, embutidos no build; não são
 * segredos). Lidos a cada chamada para os testes poderem trocar.
 */
export function googleClientIds() {
  return {
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined,
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
  };
}

/** Há pelo menos um Client ID? Sem nenhum, o botão avisa que não está disponível. */
export const isGoogleConfigured = () => Object.values(googleClientIds()).some(Boolean);

interface GoogleButtonProps {
  label: string;
  /** Recebe o ID token do Google; erros sobem para `onError`. */
  onIdToken: (idToken: string) => Promise<void>;
  /** Cancelou, falhou ou não está configurado: a tela mostra a mensagem. */
  onError: (message: string) => void;
  variant?: 'secondary' | 'danger';
}

/** Botão do Google (expo-auth-session). Sem Client ID, só avisa ao tocar. */
export function GoogleButton(props: GoogleButtonProps) {
  return isGoogleConfigured() ? (
    <ConfiguredGoogleButton {...props} />
  ) : (
    <Button
      label={props.label}
      variant={props.variant ?? 'secondary'}
      onPress={() => props.onError(messages.google.unavailable)}
      fullWidth
    />
  );
}

function ConfiguredGoogleButton({ label, onIdToken, onError, variant }: GoogleButtonProps) {
  const [request, , promptAsync] = Google.useIdTokenAuthRequest(googleClientIds());
  const [busy, setBusy] = useState(false);

  async function press() {
    setBusy(true);
    try {
      const result = await promptAsync();
      const idToken =
        result.type === 'success'
          ? (result.params.id_token ?? result.authentication?.idToken)
          : undefined;
      if (!idToken) {
        onError(messages.google.failed);
        return;
      }
      await onIdToken(idToken);
    } catch {
      onError(messages.google.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      label={label}
      variant={variant ?? 'secondary'}
      onPress={press}
      disabled={!request}
      loading={busy}
      fullWidth
    />
  );
}
