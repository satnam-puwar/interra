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
      include: ['adapters/**', 'app/**', 'domain/**', 'infrastructure/**'],
      exclude: ['**/node_modules/**', '**/dist/**', '**/*.spec.ts', '**/*.d.ts', '**/tests/**'],
      thresholds: {
        statements: 85,
        branches: 81,
        functions: 85,
        lines: 85,
      },
    },
  },
  plugins: [tsconfigPaths()],
});
