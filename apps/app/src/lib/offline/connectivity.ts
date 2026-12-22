/** Se o app está com internet: vem do NetInfo e das próprias requisições. */
export function createConnectivity(initial = true) {
  let online = initial;
  const listeners = new Set<(online: boolean) => void>();
  return {
    isOnline: () => online,
    set(next: boolean) {
      if (next === online) return;
      online = next;
      for (const listener of listeners) listener(online);
    },
    subscribe(listener: (online: boolean) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Connectivity = ReturnType<typeof createConnectivity>;
