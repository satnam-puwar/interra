import { describe, it, expect } from 'vitest';
import { CacheError } from './cache';

describe('CacheError', () => {
  it('should be instance of Error', () => {
    const err = new CacheError('Invalid cache');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('CacheError');
    expect(err.message).toBe('Invalid cache');
  });
});
