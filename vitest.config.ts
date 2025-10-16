import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  test: {
  include: [
      'services/**/*.spec.ts',
      'lib/**/*.spec.ts',
      'services/**/__tests__/**/*.ts',
      'lib/**/__tests__/**/*.ts',
      'scripts/**/*.spec.ts',
      "services/proximity-alerts/adapters/azure-functions/af2-location-processor/scripts/**/*.ts"
    ],
    exclude: ['**/node_modules/**', '**/dist/**'],
    environment: 'node',
    globals: true,
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      thresholds: {
        statements: 85,
        branches: 85,
        functions: 85,
        lines: 85
      }
    },
  },
  plugins: [tsconfigPaths()],
})