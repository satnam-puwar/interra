import { describe, it, expect } from 'vitest';
import { UniqueConstraintViolationError } from './unique-constraint-violation';

describe('UniqueConstraintViolationError', () => {
  it('should be instance of Error', () => {
    const err = new UniqueConstraintViolationError('Unique field already exists');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('UniqueConstraintViolationError');
    expect(err.message).toBe('Unique field already exists');
  });
});
