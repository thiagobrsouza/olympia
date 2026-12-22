// O jest-expo simula o expo-crypto sem implementação; nos testes, o UUID vem do Web Crypto.
jest.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));

// Armazenamento e rede do aparelho: simulações oficiais das bibliotecas.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
