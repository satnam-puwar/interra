import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts', 'lib/**/*.spec.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      thresholds: {
        statements: 80,
        branches: 85,
        functions: 85,
        lines: 40
      }
    },
  },
  plugins: [tsconfigPaths()],
})