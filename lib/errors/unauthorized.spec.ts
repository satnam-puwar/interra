import { describe, it, expect } from 'vitest';
import { UnauthorizedError } from './unauthorized';

describe('UnauthorizedError', () => {
  it('should be instance of Error', () => {
    const err = new UnauthorizedError('Unauthorized access');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('UnauthorizedError');
    expect(err.message).toBe('Unauthorized access');
  });
});
