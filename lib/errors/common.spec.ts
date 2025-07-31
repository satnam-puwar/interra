import { describe, it, expect } from 'vitest';
import { CommonError } from './common';

describe('CommonError', () => {
  it('should be instance of Error', () => {
    const err = new CommonError('Invalid configuration', 400);
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('CommonError');
    expect(err.message).toBe('Invalid configuration');
    expect(err.statusCode).toBe(400);
  });
});
