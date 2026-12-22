import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ApiClient, Profile } from '../../lib/api';
import { useSession } from '../session/session';

export type ProfileState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; profile: Profile | null };

/** Busca GET /profile e traduz a resposta num estado da tela (null = ainda não preenchido). */
export async function fetchProfile(client: ApiClient): Promise<ProfileState> {
  try {
    return { status: 'ready', profile: await client.getProfile() };
  } catch {
    return { status: 'error' };
  }
}

/** Busca o perfil e aplica o resultado só se a tela ainda quiser (evita corrida). */
function subscribe(client: ApiClient, apply: (state: ProfileState) => void) {
  let active = true;
  void fetchProfile(client).then((next) => {
    if (active) apply(next);
  });
  return () => {
    active = false;
  };
}

/**
 * Carrega o perfil. Com `reloadOnFocus`, recarrega sempre que a tela volta a ficar
 * visível (ex.: o Perfil depois de editar as metas).
 */
export function useProfile({ reloadOnFocus = false }: { reloadOnFocus?: boolean } = {}) {
  const { client } = useSession();
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Carga inicial (sem reloadOnFocus) e toda nova tentativa.
  useEffect(() => {
    if (reloadOnFocus && attempt === 0) return undefined;
    return subscribe(client, setState);
  }, [client, attempt, reloadOnFocus]);

  useFocusEffect(
    useCallback(() => {
      if (!reloadOnFocus) return undefined;
      return subscribe(client, setState);
    }, [client, reloadOnFocus]),
  );

  /** "Tentar de novo": mostra o carregamento e busca outra vez. */
  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);

  const replace = useCallback((profile: Profile) => setState({ status: 'ready', profile }), []);
  return { state, reload, replace };
}
