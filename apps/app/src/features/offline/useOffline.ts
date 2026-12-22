import { useSyncExternalStore } from 'react';
import { useSession } from '../session/session';

/** Registros feitos sem internet que ainda não chegaram ao servidor (H18). */
export function useOutbox() {
  const { client } = useSession();
  return useSyncExternalStore(client.outbox.subscribe, client.outbox.items);
}

/** Se o app está com internet agora. */
export function useOnline() {
  const { client } = useSession();
  return useSyncExternalStore(client.connectivity.subscribe, client.connectivity.isOnline);
}
