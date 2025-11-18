import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getConfigFromEnvironment } from './config';

describe('getConfigFromEnvironment', () => {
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
    
    const config = getConfigFromEnvironment();

    expect(config.server.port).toBe(3000);
    expect(config.server.nodeEnv).toBe('development');
    expect(config.server.host).toBe('0.0.0.0');
    expect(config.temporal.address).toBe('localhost:7233');
    expect(config.temporal.namespace).toBe('default');
    expect(config.temporal.taskQueue).toBe('etl-task-queue');
  });

  it('should use environment variables when provided', () => {
    process.env.PORT = '4000';
    process.env.NODE_ENV = 'production';
    process.env.TEMPORAL_ADDRESS = 'temporal.example.com:7233';
    process.env.TEMPORAL_NAMESPACE = 'production';
    process.env.AUTH_ENABLED = 'true';

    const config = getConfigFromEnvironment();

    expect(config.server.port).toBe(4000);
    expect(config.server.nodeEnv).toBe('production');
    expect(config.temporal.address).toBe('temporal.example.com:7233');
    expect(config.temporal.namespace).toBe('production');
    expect(config.auth.enabled).toBe(true);
  });
});
