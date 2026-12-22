/** Testes do app (ADR-019): jest-expo + React Native Testing Library, cobertura mínima de 80%. */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/*.test.ts?(x)'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', 'app/**/*.{ts,tsx}', '!**/*.test.{ts,tsx}'],
  coverageThreshold: {
    global: { lines: 80, functions: 80, branches: 80, statements: 80 },
  },
};
