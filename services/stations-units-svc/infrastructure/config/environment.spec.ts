import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnvironment, getEnvironment, resetEnvironment } from './environment';
import { ConfigurationError } from '@intterra/errors';

describe('environment config', () => {
  beforeEach(() => {
    // Ensure a clean environment for each test
    vi.unstubAllEnvs();
    resetEnvironment();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvironment();
  });

  it('throws when JWT_SECRET is missing', () => {
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://user:pass@localhost:5432/db');

    expect(() => loadEnvironment()).toThrow(ConfigurationError);
  });

  it('throws when PG_CONNECTION_STRING is missing', () => {
    vi.stubEnv('JWT_SECRET', 'test-secret');

    expect(() => loadEnvironment()).toThrow(ConfigurationError);
  });

  it('parses allowed origins and trims values', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');
    vi.stubEnv('ALLOWED_ORIGINS', ' https://a.example.com ,https://b.example.com');

    const cfg = loadEnvironment();
    expect(cfg.allowedOrigins).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('uses default port and accepts explicit port', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');

    // default
    let cfg = loadEnvironment();
    expect(cfg.port).toBe(3005);

    resetEnvironment();
    vi.stubEnv('PORT', '4000');
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');
    cfg = loadEnvironment();
    expect(cfg.port).toBe(4000);
  });

  it('throws on invalid port', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');
    vi.stubEnv('PORT', 'not-a-number');

    expect(() => loadEnvironment()).toThrow(ConfigurationError);
  });

  it('defaults nodeEnv to development when not set', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');

    // Ensure NODE_ENV is not set (Vitest sets NODE_ENV=test by default)
    vi.stubEnv('NODE_ENV', '');

    const cfg = loadEnvironment();
    expect(cfg.nodeEnv).toBe('development');
  });

  it('parses casbin settings and casbinRedis when provided', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');
    vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');
    vi.stubEnv('CASBIN_REDIS', ' redis://localhost:6379 ');

    const cfg = loadEnvironment();
    expect(cfg.casbinIgnoreAuthorization).toBe(false);
    expect(cfg.casbinRedis).toBe('redis://localhost:6379');
  });

  it('returns cached environment from getEnvironment and reset clears cache', () => {
    vi.stubEnv('JWT_SECRET', 's');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgres://x');
    vi.stubEnv('LOG_LEVEL', ' debug ');

    const first = getEnvironment();
    expect(first.logLevel).toBe('debug');

    // Change env and verify cache holds old value
    vi.stubEnv('LOG_LEVEL', 'warn');
    const second = getEnvironment();
    expect(second.logLevel).toBe('debug');

    // Reset and reload
    resetEnvironment();
    const third = getEnvironment();
    expect(third.logLevel).toBe('warn');
  });
});
