import { describe, it, expect } from 'vitest';
import { NotFoundError } from './not-found';

describe('NotFoundError', () => {
  it('should be instance of Error', () => {
    const err = new NotFoundError('Resource not found');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('NotFoundError');
    expect(err.message).toBe('Resource not found');
  });
});
