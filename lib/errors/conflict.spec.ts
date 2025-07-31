import { describe, it, expect } from 'vitest';
import { ConflictError } from './conflict';

describe('ConflictError', () => {
  it('should be instance of Error', () => {
    const err = new ConflictError('Unique field already exists');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ConflictError');
    expect(err.message).toBe('Unique field already exists');
  });
});
