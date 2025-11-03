import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  test: {
    include: [
      'services/**/*.spec.ts',
      'lib/**/*.spec.ts',
      'scripts/**/*.spec.ts'
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'services/**/adapters/**/scripts/**',
      '**/__tests__/**'
    ],
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        'services/**/adapters/**/scripts/**',
        '**/__tests__/**'
      ],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85,
      },
    },
    // Define projects using glob patterns to match service and lib configs
    projects: ['services/*/vitest.config.ts', 'lib/*/vitest.config.ts'],
  },
  plugins: [tsconfigPaths()],
});
