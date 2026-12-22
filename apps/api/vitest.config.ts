import { defineConfig } from 'vitest/config';
import { TEST_WORKERS } from './test/database.ts';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    pool: 'forks',
    maxWorkers: TEST_WORKERS,
    testTimeout: 15_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // Entradas de linha de comando (servidor e scripts) não têm lógica testável isolada.
      exclude: ['src/**/*.test.ts', 'src/server.ts', 'src/db/migrate.ts', 'src/db/seed.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
