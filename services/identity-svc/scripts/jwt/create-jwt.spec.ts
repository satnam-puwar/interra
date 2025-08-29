import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildJwt } from './create-jwt';

describe('create-jwt script', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...OLD_ENV };
  });

  it('should log error if JWT-SECRET is not set', () => {
    process.env['JWT-SECRET'] = '';
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(_ => {
      /* mock */
    });
    const result = buildJwt();
    expect(errorSpy).toHaveBeenCalledWith('JWT-SECRET environment variable is not set.');
    expect(result).toBeNull();
    errorSpy.mockRestore();
  });

  it('should generate a JWT if JWT-SECRET is set', () => {
    process.env['JWT-SECRET'] = 'test-secret';
    const logSpy = vi.spyOn(console, 'log').mockImplementation(_ => {
      /* mock */
    });
    const token = buildJwt();
    expect(typeof token).toBe('string');
    expect(token?.split('.').length).toBe(3); // JWT format
    logSpy.mockRestore();
  });
});
