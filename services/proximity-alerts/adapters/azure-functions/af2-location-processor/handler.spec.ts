import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock @azure/functions so the handler can import without the real package
vi.mock('@azure/functions', () => {
  return {
    app: { generic: vi.fn() },
    trigger: { generic: vi.fn(cfg => cfg) },
  };
});

describe('af2 processLocationEventsHandler', () => {
  beforeEach(() => vi.resetModules());

  it('returns early when events array is empty', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');
    await expect(processLocationEventsHandler([], /** @type any */ {})).resolves.toBeUndefined();
  });
});
