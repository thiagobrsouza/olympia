import { readJson, type KeyValueStore } from './store';

const KEY = 'olympia.outbox';

export type OutboxKind = 'food' | 'water' | 'workout' | 'meal';

/** Registro feito sem internet, esperando para ser enviado (H18). */
export interface OutboxItem {
  /** ID gerado no app: reenviar não duplica. */
  id: string;
  kind: OutboxKind;
  method: 'PUT' | 'POST';
  path: string;
  body: unknown;
  /** Dia do diário a que o registro pertence. */
  date: string;
  /** Texto para a pessoa reconhecer o registro. */
  label: string;
  status: 'pending' | 'error';
  /** Motivo da recusa do servidor, quando `status` é "error". */
  error?: string;
}

/** Fila de registros feitos sem internet, guardada no aparelho. */
export function createOutbox(store: KeyValueStore) {
  let items: readonly OutboxItem[] = [];
  const listeners = new Set<() => void>();

  async function replace(next: OutboxItem[]) {
    items = next;
    for (const listener of listeners) listener();
    await store.setItem(KEY, JSON.stringify(items)).catch(() => undefined);
  }

  return {
    async hydrate() {
      const saved = await readJson<OutboxItem[]>(store, KEY);
      if (saved && items.length === 0) items = saved;
    },
    /** Lista atual (mesma referência até mudar, para o useSyncExternalStore). */
    items: () => items,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Entra no fim da fila; o mesmo ID substitui o anterior (edição offline). */
    add: (item: Omit<OutboxItem, 'status'>) =>
      replace([...items.filter((other) => other.id !== item.id), { ...item, status: 'pending' }]),
    remove: (id: string) => replace(items.filter((item) => item.id !== id)),
    fail: (id: string, error: string) =>
      replace(items.map((item) => (item.id === id ? { ...item, status: 'error', error } : item))),
    async clear() {
      items = [];
      for (const listener of listeners) listener();
      await store.removeItem(KEY).catch(() => undefined);
    },
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
