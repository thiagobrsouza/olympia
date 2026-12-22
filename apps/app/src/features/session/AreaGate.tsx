import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';
import { Loading } from '../../ui';
import { resolveRedirect, useSession, type Area } from './session';

/** Usado no _layout de cada grupo de rotas: aplica a guarda antes de mostrar a área. */
export function AreaGate({ area, children }: { area: Area; children: ReactNode }) {
  const { session } = useSession();
  if (session.status === 'loading') return <Loading />;
  const target = resolveRedirect(session, area);
  if (target) return <Redirect href={target} />;
  return children;
}
