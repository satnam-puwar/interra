import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text', 'json', 'html'],
      exclude: [
        'node_modules/**',
        'dist/**',
        '**/*.spec.ts',
        '**/*.d.ts',
        'main.ts',
        'adapters/http/server.ts',
        'domain/entities/index.ts',
        'domain/repositories/**',
        'domain/interfaces/**',
        'infrastructure/database/migrations/**',
        'infrastructure/database/schemas/**',
        'infrastructure/database/database.ts',
        'infrastructure/database/db-testcontainer.ts',
        'infrastructure/storage/index.ts',
        'bootstrap.ts',
        'vitest.config.ts',
        'tests/fixtures.ts',
        'tests/server-factory.ts',
        'features/**/index.ts',
        'features/**/routes.ts',
        'features/**/use-cases.ts',
      ],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85,
      },
    },
  },
});
