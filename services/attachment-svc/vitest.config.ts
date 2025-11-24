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
        'infrastructure/database/migrations/**',
        'infrastructure/database/db-testcontainer.ts',
        'infrastructure/storage/index.ts',
        'bootstrap.ts',
        'vitest.config.ts',
        'tests/fixtures.ts',
        'tests/server-factory.ts',
        'features/routes.ts',
        'features/use-cases.ts',
        'features/attachment-links/index.ts',
        'features/attachment-links/routes.ts',
        'features/attachment-links/use-cases.ts',
        'features/attachments/index.ts',
        'features/attachments/routes.ts',
        'features/attachments/use-cases.ts',
        'features/entities/index.ts',
        'features/entities/routes.ts',
        'features/entities/use-cases.ts',
        'features/health/index.ts',
        'features/health/routes.ts',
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
