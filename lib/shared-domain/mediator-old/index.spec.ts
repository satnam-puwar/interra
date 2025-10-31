import { describe, it, expect } from 'vitest';
import { createMediator, executeTestCreateThing } from './index';

describe('mediator', () => {
  it('creates a mediator and registers the example use case', async () => {
    const mediator = createMediator();
    expect(mediator).toBeDefined();
    // Execute through the test helper to ensure registered use case runs
    const result = await executeTestCreateThing();
    expect(result).toHaveProperty('id');
    expect(typeof result.id).toBe('string');
  });

  it('executeTestCreateThing returns a valid response shape', async () => {
    const res = await executeTestCreateThing();
    expect(res).toHaveProperty('id');
    expect(res.id).toMatch(/^thing-/);
  });
});
