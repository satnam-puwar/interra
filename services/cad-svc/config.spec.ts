import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadEnvironment, getConfigFromEnvironment, resetEnvironment } from './config';

describe('Cad Service environment config', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // snapshot and isolate environment between tests
    originalEnv = { ...process.env };
    resetEnvironment();
  });

  afterEach(() => {
    // restore process.env and reset cached config
    process.env = { ...originalEnv };
    resetEnvironment();
  });

  it('loads configuration when required env vars are present and trims values', () => {
    process.env.JWT_SECRET = ' my-secret ';
    process.env.PG_CONNECTION_STRING = 'postgres://user:pass@localhost:5432/db';
    process.env.PORT = '4005';
    process.env.NODE_ENV = ' production ';
    process.env.ALLOWED_ORIGINS = 'https://a.example.com, https://b.example.com, , ';
    process.env.CASBIN_IGNORE_AUTHORIZATION = 'false';
    process.env.CASBIN_REDIS = 'redis://localhost:6379';
    process.env.LOG_LEVEL = ' debug ';

    const cfg = loadEnvironment();

    expect(cfg.server.port).toBe(4005);
    expect(cfg.server.nodeEnv).toBe('production');
    expect(cfg.db.pgConnectionString).toBe(process.env.PG_CONNECTION_STRING);
    expect(cfg.jwt.jwtSecret).toBe('my-secret');
    expect(cfg.cors.allowedOrigins).toEqual(['https://a.example.com', 'https://b.example.com']);
    expect(cfg.auth.casbinIgnoreAuthorization).toBe(false);
    expect(cfg.auth.casbinRedis).toBe('redis://localhost:6379');
    expect(cfg.logging.logLevel).toBe('debug');
  });

  it('uses default port 3000 when PORT is not provided', () => {
    process.env.JWT_SECRET = 's';
    process.env.PG_CONNECTION_STRING = 'postgres://x';
    delete process.env.PORT;

    const cfg = loadEnvironment();
    expect(cfg.server.port).toBe(3000);
  });

  it('parses empty ALLOWED_ORIGINS into an empty array', () => {
    process.env.JWT_SECRET = 's';
    process.env.PG_CONNECTION_STRING = 'postgres://x';
    process.env.ALLOWED_ORIGINS = '';

    const cfg = loadEnvironment();
    expect(cfg.cors.allowedOrigins).toEqual([]);
  });

  it('throws ConfigurationError when JWT_SECRET is missing', () => {
    delete process.env.JWT_SECRET;
    process.env.PG_CONNECTION_STRING = 'postgres://x';

    expect(() => loadEnvironment()).toThrowError(/JWT_SECRET must be set/);
  });

  it('throws ConfigurationError when PG_CONNECTION_STRING is missing', () => {
    process.env.JWT_SECRET = 's';
    delete process.env.PG_CONNECTION_STRING;

    expect(() => loadEnvironment()).toThrowError(/PG_CONNECTION_STRING must be set/);
  });

  it('throws ConfigurationError for invalid PORT values', () => {
    process.env.JWT_SECRET = 's';
    process.env.PG_CONNECTION_STRING = 'postgres://x';

    process.env.PORT = 'not-a-number';
    expect(() => loadEnvironment()).toThrowError(/Invalid PORT/);

    process.env.PORT = '70000';
    expect(() => loadEnvironment()).toThrowError(/Invalid PORT/);
  });

  it('caches config via getConfigFromEnvironment and resetEnvironment clears the cache', () => {
    process.env.JWT_SECRET = 's';
    process.env.PG_CONNECTION_STRING = 'postgres://x';
    delete process.env.PORT;

    const first = getConfigFromEnvironment();
    expect(first.server.port).toBe(3000);

    // change env and verify cached value remains the same
    process.env.PORT = '1234';
    const second = getConfigFromEnvironment();
    expect(second.server.port).toBe(3000);

    // reset and reload should pick up the new value
    resetEnvironment();
    const third = getConfigFromEnvironment();
    expect(third.server.port).toBe(1234);
  });
});
