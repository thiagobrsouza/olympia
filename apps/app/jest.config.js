/** Testes do app (ADR-019): jest-expo + React Native Testing Library, cobertura mínima de 80%. */
module.exports = {
  preset: 'jest-expo',
  // O Lucide aponta o Jest para a build .mjs (não transformada); usamos a build CommonJS publicada.
  moduleNameMapper: {
    '^lucide-react-native$': require.resolve('lucide-react-native'),
  },
  setupFiles: ['<rootDir>/test/setup.ts'],
  testMatch: ['**/*.test.ts?(x)'],
  testTimeout: 15000,
  collectCoverageFrom: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', '!**/*.test.{ts,tsx}'],
  coverageThreshold: {
    global: { lines: 80, functions: 80, branches: 80, statements: 80 },
  },
};
