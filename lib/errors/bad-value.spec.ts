import { describe, it, expect } from 'vitest';
import { BadValueError } from './bad-value';

describe('BadValueError', () => {
  it('should be instance of Error', () => {
    const err = new BadValueError('Bad value');
    expect(err).toBeInstanceOf(BadValueError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('BadValueError');
    expect(err.message).toBe('Bad value');
  });

  it('should default to a generic message if none is provided', () => {
    const err = new BadValueError();
    expect(err.message).toBe('Invalid value provided');
  });
});
