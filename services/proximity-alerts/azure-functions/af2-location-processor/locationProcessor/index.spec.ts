import { describe, it, expect, vi } from 'vitest';

// Mock pino to avoid requiring the actual dependency during tests
vi.mock('pino', () => {
  return {
    default: (): { info: () => void; debug: () => void; error: () => void } => ({
      info: vi.fn(),
      debug: vi.fn(),
      error: vi.fn(),
    }),
    // CommonJS require compatibility
    __esModule: true,
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const handler = require('./index.js');

describe('AF2 locationProcessor handler', () => {
  it('logs and returns when no events provided', async (): Promise<void> => {
    const context = { bindingData: { partitionContext: { partitionId: '0' } } } as any;
    await expect(handler(context, [])).resolves.toBeUndefined();
  });

  it('processes events array without throwing', async (): Promise<void> => {
    const context = { bindingData: { partitionContext: { partitionId: '1' } } } as any;
    const events = [{ properties: { a: 1 }, systemProperties: { b: 2 } }];
    await expect(handler(context, events)).resolves.toBeUndefined();
  });
});
