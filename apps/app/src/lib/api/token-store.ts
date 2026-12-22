import * as SecureStore from 'expo-secure-store';

/** Onde o app nativo guarda o refresh token. Na web ele fica em cookie HttpOnly (fora do JS). */
export interface TokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = 'olympia.refresh-token';

export const secureTokenStore: TokenStore = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (token) => SecureStore.setItemAsync(KEY, token),
  clear: () => SecureStore.deleteItemAsync(KEY),
};

export function createMemoryTokenStore(initial: string | null = null): TokenStore & {
  value: string | null;
} {
  const store = {
    value: initial,
    get: async () => store.value,
    set: async (token: string) => {
      store.value = token;
    },
    clear: async () => {
      store.value = null;
    },
  };
  return store;
}
