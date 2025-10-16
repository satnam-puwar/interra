import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'module';

describe('af2 processLocationEventsHandler', () => {
  beforeEach(() => vi.resetModules());

  it('returns early when events array is empty', async () => {
    const require = createRequire(import.meta.url);
    const { processLocationEventsHandler } = require('./handler.js');
    await expect(processLocationEventsHandler([], /** @type any */ ({}))).resolves.toBeUndefined();
  });
});
