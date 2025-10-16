import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'module';

// Co-located test for the AF2 handler. We avoid DI by testing the empty input early return.
describe('af2 locationProcessor handler', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('returns early when events array is empty', async () => {
    const require = createRequire(import.meta.url);
    const handler = require('./index.js');
    await expect(handler({}, [])).resolves.toBeUndefined();
  });
});


