import { describe, it, expect } from 'vitest';
import { ConfigurationError } from './configuration';

describe('ConfigurationError', () => {
  it('should be instance of Error', () => {
    const err = new ConfigurationError('Invalid configuration');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('ConfigurationError');
    expect(err.message).toBe('Invalid configuration');
  });
});
