import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  test: {
    include: ['**/*.spec.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      include: ['authz/src/**', 'errors/**', 'http/**', 'shared-domain/**'],
      exclude: ['**/node_modules/**', '**/dist/**', '**/*.spec.ts', '**/*.d.ts', '**/index.ts'],
      thresholds: {
        statements: 75,
        branches: 85,
        functions: 85,
        lines: 75,
      },
    },
  },
  plugins: [tsconfigPaths()],
});
