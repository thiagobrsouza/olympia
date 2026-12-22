import { useEffect, useState } from 'react';
import { apiUrl } from '../../lib/config';

export type HealthState =
  { status: 'loading' } | { status: 'ok' } | { status: 'db-down' } | { status: 'unreachable' };

/** Consulta GET /health e traduz a resposta em um estado da tela. */
export async function fetchHealth(baseUrl: string): Promise<HealthState> {
  try {
    const response = await fetch(`${baseUrl}/health`);
    const body = (await response.json()) as { db?: string };
    return { status: response.ok && body.db === 'ok' ? 'ok' : 'db-down' };
  } catch {
    return { status: 'unreachable' };
  }
}

/** Estado da conexão com a API (o "olá mundo" ponta a ponta: tela → API → banco). */
export function useApiHealth(baseUrl: string = apiUrl) {
  const [state, setState] = useState<HealthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void fetchHealth(baseUrl).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [baseUrl, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  };

  return { state, retry };
}
