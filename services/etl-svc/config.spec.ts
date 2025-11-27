/* eslint-disable check-file/filename-naming-convention */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should return default configuration when no environment variables are set', () => {
    // Note: NODE_ENV is set to 'test' by vitest
    delete process.env.NODE_ENV;

    const config = loadConfig();

    expect(config.server.port).toBe(3000);
    expect(config.server.nodeEnv).toBe('development');
    expect(config.server.host).toBe('0.0.0.0');
    expect(config.temporal.address).toBe('localhost:7233');
    expect(config.temporal.namespace).toBe('default');
  });

  it('should use environment variables when provided', () => {
    process.env.PORT = '4000';
    process.env.NODE_ENV = 'production';
    process.env.TEMPORAL_ADDRESS = 'temporal.example.com:7233';
    process.env.TEMPORAL_NAMESPACE = 'production';
    process.env.AUTH_ENABLED = 'true';
    process.env.ENCRYPTION_KEY = 'test-encryption-key-32-characters!';

    const config = loadConfig();

    expect(config.server.port).toBe(4000);
    expect(config.server.nodeEnv).toBe('production');
    expect(config.temporal.address).toBe('temporal.example.com:7233');
    expect(config.temporal.namespace).toBe('production');
    expect(config.auth.enabled).toBe(true);
  });
});
