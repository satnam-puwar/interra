import { describe, it, expect } from 'vitest';
import { ValidationError } from './validation-error';

describe('ValidationError', () => {
  it('should be instance of Error and ValidationError', () => {
    const err = new ValidationError('Invalid input');

    expect(err).toBeInstanceOf(ValidationError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ValidationError');
    expect(err.message).toBe('Invalid input');
  });

  it('should have empty message if not provided', () => {
    const err = new ValidationError();

    expect(err.message).toBe('');
    expect(err.name).toBe('ValidationError');
  });
});
