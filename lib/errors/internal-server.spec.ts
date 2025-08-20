import { describe, it, expect } from 'vitest';
import { InternalServerError } from './internal-server';

describe('InternalServerError', () => {
  it('should be instance of Error and InternalServerError', () => {
    const err = new InternalServerError('Something went wrong');

    expect(err).toBeInstanceOf(InternalServerError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('InternalServerError');
    expect(err.message).toBe('Something went wrong');
  });

  it('should default to "Internal Server Error" message if not provided', () => {
    const err = new InternalServerError();

    expect(err.message).toBe('Internal Server Error');
    expect(err.name).toBe('InternalServerError');
  });
});
