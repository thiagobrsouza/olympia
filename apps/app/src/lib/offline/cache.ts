import { readJson, type KeyValueStore } from './store';

const KEY = 'olympia.cache';

/**
 * Última resposta de cada leitura da API (H18, ADR-013), guardada no aparelho para
 * mostrar sem internet. Mantém as mais recentes até `limit`.
 */
export function createResponseCache(store: KeyValueStore, { limit = 200 } = {}) {
  let entries = new Map<string, unknown>();
  let writing = Promise.resolve();

  const persist = () => {
    const snapshot = JSON.stringify([...entries]);
    writing = writing.then(() => store.setItem(KEY, snapshot)).catch(() => undefined);
    return writing;
  };

  return {
    /** Carrega o que ficou guardado da última vez que o app abriu. */
    async hydrate() {
      const saved = await readJson<[string, unknown][]>(store, KEY);
      if (saved && entries.size === 0) entries = new Map(saved);
    },
    get: (path: string): unknown => entries.get(path),
    set(path: string, value: unknown) {
      entries.delete(path);
      entries.set(path, value);
      while (entries.size > limit) entries.delete(entries.keys().next().value!);
      return persist();
    },
    async clear() {
      entries = new Map();
      await writing;
      await store.removeItem(KEY);
    },
  };
}

export type ResponseCache = ReturnType<typeof createResponseCache>;
