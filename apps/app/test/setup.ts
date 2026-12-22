// O jest-expo simula o expo-crypto sem implementação; nos testes, o UUID vem do Web Crypto.
jest.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
