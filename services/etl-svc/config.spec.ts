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
    // Explicitly clear all config-related environment variables to avoid flakiness
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.HOST;
    delete process.env.CORS_ORIGINS;
    delete process.env.DATABASE_URL;
    delete process.env.TEMPORAL_ADDRESS;
    delete process.env.TEMPORAL_NAMESPACE;
    delete process.env.AUTH_ENABLED;
    delete process.env.SKIP_CASBIN_FOR_PATHS;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.REDIS_DB;
    delete process.env.ENCRYPTION_KEY;
    // OpenAPI-related env vars
    delete process.env.OPEN_API_UI_SWAGGER_ENABLED;
    delete process.env.OPEN_API_UI_SWAGGER_ROUTE_PREFIX;
    delete process.env.OPEN_API_UI_SWAGGER_INDEX_PREFIX;
    delete process.env.OPEN_API_UI_SCALAR_ENABLED;
    delete process.env.OPEN_API_UI_SCALAR_ROUTE_PREFIX;
    delete process.env.OPEN_API_INFO_TITLE;
    delete process.env.OPEN_API_INFO_VERSION;
    delete process.env.OPEN_API_INFO_DESCRIPTION;
    delete process.env.OPEN_API_INFO_TERMS_OF_SERVICE;
    delete process.env.OPEN_API_INFO_CONTACT_NAME;
    delete process.env.OPEN_API_INFO_CONTACT_URL;
    delete process.env.OPEN_API_INFO_CONTACT_EMAIL;
    delete process.env.OPEN_API_INFO_LICENSE_NAME;
    delete process.env.OPEN_API_INFO_LICENSE_URL;
    delete process.env.OPEN_API_SERVER_URL;
    delete process.env.OPEN_API_SERVER_DESCRIPTION;

    const config = loadConfig();

    expect(config.server.port).toBe(3000);
    expect(config.server.nodeEnv).toBe('development');
    expect(config.server.host).toBe('0.0.0.0');
    expect(config.temporal.address).toBe('localhost:7233');
    expect(config.temporal.namespace).toBe('default');
  });

  it('should use environment variables when provided', () => {
    // Explicitly clear all config-related environment variables first
    delete process.env.NODE_ENV;
    delete process.env.PORT;
    delete process.env.HOST;
    delete process.env.CORS_ORIGINS;
    delete process.env.DATABASE_URL;
    delete process.env.TEMPORAL_ADDRESS;
    delete process.env.TEMPORAL_NAMESPACE;
    delete process.env.AUTH_ENABLED;
    delete process.env.SKIP_CASBIN_FOR_PATHS;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.REDIS_DB;
    delete process.env.ENCRYPTION_KEY;
    // OpenAPI-related env vars
    delete process.env.OPEN_API_UI_SWAGGER_ENABLED;
    delete process.env.OPEN_API_UI_SWAGGER_ROUTE_PREFIX;
    delete process.env.OPEN_API_UI_SWAGGER_INDEX_PREFIX;
    delete process.env.OPEN_API_UI_SCALAR_ENABLED;
    delete process.env.OPEN_API_UI_SCALAR_ROUTE_PREFIX;
    delete process.env.OPEN_API_INFO_TITLE;
    delete process.env.OPEN_API_INFO_VERSION;
    delete process.env.OPEN_API_INFO_DESCRIPTION;
    delete process.env.OPEN_API_INFO_TERMS_OF_SERVICE;
    delete process.env.OPEN_API_INFO_CONTACT_NAME;
    delete process.env.OPEN_API_INFO_CONTACT_URL;
    delete process.env.OPEN_API_INFO_CONTACT_EMAIL;
    delete process.env.OPEN_API_INFO_LICENSE_NAME;
    delete process.env.OPEN_API_INFO_LICENSE_URL;
    delete process.env.OPEN_API_SERVER_URL;
    delete process.env.OPEN_API_SERVER_DESCRIPTION;

    // Set only the variables we want to test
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
    expect(config.encryption.key).toBe('test-encryption-key-32-characters!');
  });

  it('should throw ConfigurationError when ENCRYPTION_KEY is missing in production', () => {
    // Clear all env vars
    delete process.env.NODE_ENV;
    delete process.env.ENCRYPTION_KEY;

    // Set production mode without encryption key
    process.env.NODE_ENV = 'production';

    expect(() => loadConfig()).toThrow('ENCRYPTION_KEY environment variable must be non-empty in production');
  });

  it('should throw ConfigurationError when ENCRYPTION_KEY is empty string in production', () => {
    // Clear all env vars
    delete process.env.NODE_ENV;
    delete process.env.ENCRYPTION_KEY;

    // Set production mode with empty encryption key
    process.env.NODE_ENV = 'production';
    process.env.ENCRYPTION_KEY = '';

    expect(() => loadConfig()).toThrow('ENCRYPTION_KEY environment variable must be non-empty in production');
  });

  it('should throw ConfigurationError when ENCRYPTION_KEY is shorter than 32 characters in production', () => {
    // Clear all env vars
    delete process.env.NODE_ENV;
    delete process.env.ENCRYPTION_KEY;

    // Set production mode with short encryption key
    process.env.NODE_ENV = 'production';
    process.env.ENCRYPTION_KEY = 'short-key';

    expect(() => loadConfig()).toThrow(
      'ENCRYPTION_KEY must be at least 32 characters long in production for adequate security',
    );
  });

  it('should accept valid ENCRYPTION_KEY with 32 or more characters in production', () => {
    // Clear all env vars
    delete process.env.NODE_ENV;
    delete process.env.ENCRYPTION_KEY;

    // Set production mode with valid encryption key (32+ characters)
    process.env.NODE_ENV = 'production';
    process.env.ENCRYPTION_KEY = 'test-encryption-key-32-characters!';

    const config = loadConfig();

    expect(config.encryption.key).toBe('test-encryption-key-32-characters!');
  });
});
