import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', '**/*.spec.ts', '**/*.test.ts', '**/types.ts', '**/index.ts'],
    },
  },
  resolve: {
    alias: {
      '@domain': path.resolve(__dirname, './domain'),
      '@infrastructure': path.resolve(__dirname, './infrastructure'),
      '@adapters': path.resolve(__dirname, './adapters'),
      '@features': path.resolve(__dirname, './features'),
      '@src': path.resolve(__dirname, '.'),
    },
  },
});
