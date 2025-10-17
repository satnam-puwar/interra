import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('af2 processLocationEventsHandler', () => {
  beforeEach(() => vi.resetModules());

  it('returns early when events array is empty', async () => {
    const { processLocationEventsHandler } = await import('./index.ts');
    await expect(processLocationEventsHandler([], /** @type any */ ({}))).resolves.toBeUndefined();
  });
});
