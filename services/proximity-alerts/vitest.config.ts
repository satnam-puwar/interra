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
      provider: 'v8',
      reporter: ['lcov', 'text', 'json', 'html'],
      thresholds: {
        lines: 85,
        statements: 85,
        functions: 85,
        branches: 85,
      },
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        '**/coverage/**',
        '**/vitest.config.ts',
        '**/*.spec.ts',
        '**/__tests__/**',
        // Exclude Type-only interface definitions from coverage
        '**/*.interface.ts',
        '**/domain/interfaces/**',
        '**/domain/types/**',
        // Exclude DI wiring and barrel files from coverage
        '**/app/di.ts',
        '**/app/services/index.ts',
        // DI-only dependency wiring file (no runtime logic executed in tests)
        '**/app/services/location-processor.deps.ts',
        '**/service-name.ts',
        // Exclude adapter entrypoint which is covered by integration and not unit-friendly
        '**/adapters/azure-functions/**',
        // Exclude helper scripts used for local testing
        '**/adapters/**/scripts/**',
        '**/scripts/**',
        // Exclude bundled AF2 outputs from coverage to avoid skewed totals
        '**/adapters/azure-functions/af2-location-processor/dist/**',
        // Keep infra glue files excluded (covered above by infra glob)
        // Additional excludes aligned with attachment-svc
        'main.ts',
        'di.ts',
        'domain/entities/index.ts',
        'infrastructure/database/migrations/**',
        'infrastructure/storage/index.ts',
        'vitest.config.ts',
        'adapters/http/tests/server-factory.ts',
        'tests/fixtures.ts',
      ],
    },
  },
});
