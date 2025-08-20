import { describe, it, expect } from 'vitest';
import { AlreadyExistsError } from './alreadyExist';

describe('AlreadyExistsError', () => {
  it('should be instance of Error and AlreadyExistsError', () => {
    const err = new AlreadyExistsError('Resource already exists');

    expect(err).toBeInstanceOf(AlreadyExistsError);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('AlreadyExistsError');
    expect(err.message).toBe('Resource already exists');
    expect(err.statusCode).toBe(400); // or 409 depending on your design
  });

  it('should default message to undefined if not provided', () => {
    const err = new AlreadyExistsError();

    expect(err.message).toBe('');
    expect(err.statusCode).toBe(400);
  });
});
