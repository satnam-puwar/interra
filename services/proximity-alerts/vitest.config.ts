import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    root: '.',
    include: ['**/*.spec.ts'],
    // Exclude heavy integration tests from default runs; they have a dedicated script
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      // Exclude any remaining legacy centralized tests
      '**/__tests__/**',
      // Ensure helper scripts are not picked up by test runner
      '**/scripts/**',
    ],
    environment: 'node',
    globals: true,
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['lcov', 'text', 'json', 'html'],
      reportsDirectory: 'coverage',
      cleanOnRerun: true,
      reportOnFailure: true,
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 85,
        branches: 85,
      },
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        '**/*.d.ts',
        '**/coverage/**',
        '**/vitest.config.ts',
        '**/*.spec.ts',
        '**/__tests__/**',
        '**/tests/**',
        '**/*.interface.ts',
        '**/domain/interfaces/**',
        '**/domain/types/**',
        '**/app/di.ts',
        '**/app/services/index.ts',
        '**/app/services/location-processor.deps.ts',
        '**/service-name.ts',
        '**/adapters/azure-functions/**',
        '**/adapters/**/scripts/**',
        '**/scripts/**',
        '**/adapters/azure-functions/af2-location-processor/dist/**',
        'main.ts',
        'di.ts',
        'domain/entities/index.ts',
        'infrastructure/database/**',
        'infrastructure/config/**',
        'infrastructure/utils/**',
        'infrastructure/redis/**',
        'infrastructure/services/**',
        'vitest.config.ts',
        'adapters/http/tests/server-factory.ts',
        'tests/fixtures.ts',
        // Exclude infra builders from coverage; exercised via integration
        'infrastructure/builders/**',
      ],
    },
  },
});
