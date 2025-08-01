import { describe, it, expect } from 'vitest';
import { ForbiddenError } from './forbidden';

describe('ForbiddenError', () => {
  it('should be instance of Error', () => {
    const err = new ForbiddenError('Forbidden access');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ForbiddenError');
    expect(err.message).toBe('Forbidden access');
  });
});
