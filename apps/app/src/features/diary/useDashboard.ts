import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import type { ApiClient, Dashboard } from '../../lib/api';
import { useSession } from '../session/session';

export type DashboardState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; dashboard: Dashboard };

function subscribe(client: ApiClient, date: string, apply: (state: DashboardState) => void) {
  let active = true;
  client.getDashboard(date).then(
    (dashboard) => active && apply({ status: 'ready', dashboard }),
    () => active && apply({ status: 'error' }),
  );
  return () => {
    active = false;
  };
}

/**
 * Painel do dia. Recarrega quando a tela volta a ficar visível (ex.: depois de registrar
 * um alimento) e quando a data ou a tentativa mudam.
 */
export function useDashboard(date: string) {
  const { client } = useSession();
  const [state, setState] = useState<DashboardState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Cada nova tentativa gera um pedido novo, mesmo para a mesma data.
  const request = useMemo(() => ({ date, attempt }), [date, attempt]);
  useFocusEffect(useCallback(() => subscribe(client, request.date, setState), [client, request]));

  /** Mostra o carregamento e busca de novo (troca de dia, "tentar de novo"). */
  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);

  /** Busca de novo sem piscar a tela (depois de registrar água, desfazer...). */
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);

  return { state, reload, refresh };
}
