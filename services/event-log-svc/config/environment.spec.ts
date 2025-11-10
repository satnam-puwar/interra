import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ConfigurationError } from '@intterra/errors';
import { loadEnvironment, getConfigFromEnvironment, resetEnvironment } from './environment';

describe('environment configuration', () => {
  const setRequiredEnvVars = (): void => {
    vi.stubEnv('JWT_SECRET', 'test-jwt-secret');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@localhost:5432/testdb');
    vi.stubEnv('SYSTEM_USER_ID', '550e8400-e29b-41d4-a716-446655440000');
    vi.stubEnv('SYSTEM_TENANT_ID', '550e8400-e29b-41d4-a716-446655440001');
  };

  beforeEach(() => {
    vi.unstubAllEnvs();
    resetEnvironment();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvironment();
  });

  describe('loadEnvironment', () => {
    describe('required variables', () => {
      it('should throw ConfigurationError when JWT_SECRET is missing', () => {
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@localhost:5432/testdb');
        vi.stubEnv('SYSTEM_USER_ID', '550e8400-e29b-41d4-a716-446655440000');
        vi.stubEnv('SYSTEM_TENANT_ID', '550e8400-e29b-41d4-a716-446655440001');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('JWT_SECRET must be set');
      });

      it('should throw ConfigurationError when PG_CONNECTION_STRING is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('SYSTEM_USER_ID', '550e8400-e29b-41d4-a716-446655440000');
        vi.stubEnv('SYSTEM_TENANT_ID', '550e8400-e29b-41d4-a716-446655440001');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('PG_CONNECTION_STRING must be set');
      });

      it('should throw ConfigurationError when SYSTEM_USER_ID is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@localhost:5432/testdb');
        vi.stubEnv('SYSTEM_TENANT_ID', '550e8400-e29b-41d4-a716-446655440001');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_USER_ID environment variable is required');
      });

      it('should throw ConfigurationError when SYSTEM_TENANT_ID is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@localhost:5432/testdb');
        vi.stubEnv('SYSTEM_USER_ID', '550e8400-e29b-41d4-a716-446655440000');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_TENANT_ID environment variable is required');
      });
    });

    describe('server configuration', () => {
      it('should use default port 3004 when PORT is not set', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.server.port).toBe(3004);
      });

      it('should use PORT environment variable when provided', () => {
        setRequiredEnvVars();
        vi.stubEnv('PORT', '8080');

        const config = loadEnvironment();

        expect(config.server.port).toBe(8080);
      });

      it('should throw ConfigurationError for invalid PORT', () => {
        setRequiredEnvVars();
        vi.stubEnv('PORT', 'invalid');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid PORT');
      });

      it('should throw ConfigurationError for PORT out of range', () => {
        setRequiredEnvVars();
        vi.stubEnv('PORT', '70000');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid PORT');
      });

      it('should use default NODE_ENV as development', () => {
        setRequiredEnvVars();
        vi.stubEnv('NODE_ENV', ''); // Clear NODE_ENV to test default

        const config = loadEnvironment();

        expect(config.server.nodeEnv).toBe('development');
      });

      it('should use NODE_ENV when provided', () => {
        setRequiredEnvVars();
        vi.stubEnv('NODE_ENV', 'production');

        const config = loadEnvironment();

        expect(config.server.nodeEnv).toBe('production');
      });
    });

    describe('database configuration', () => {
      it('should set pgConnectionString from environment', () => {
        setRequiredEnvVars();
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://custom:pass@dbhost:5433/customdb');

        const config = loadEnvironment();

        expect(config.db.pgConnectionString).toBe('postgresql://custom:pass@dbhost:5433/customdb');
      });
    });

    describe('JWT configuration', () => {
      it('should set jwtSecret from environment', () => {
        setRequiredEnvVars();
        vi.stubEnv('JWT_SECRET', 'my-super-secret-key');

        const config = loadEnvironment();

        expect(config.jwt.jwtSecret).toBe('my-super-secret-key');
      });
    });

    describe('authorization configuration', () => {
      it('should default casbinIgnoreAuthorization to true', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.auth.casbinIgnoreAuthorization).toBe(true);
      });

      it('should set casbinIgnoreAuthorization to false when explicitly set', () => {
        setRequiredEnvVars();
        vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');

        const config = loadEnvironment();

        expect(config.auth.casbinIgnoreAuthorization).toBe(false);
      });

      it('should set casbinRedis when provided', () => {
        setRequiredEnvVars();
        vi.stubEnv('CASBIN_REDIS', 'redis://localhost:6379');

        const config = loadEnvironment();

        expect(config.auth.casbinRedis).toBe('redis://localhost:6379');
      });

      it('should have undefined casbinRedis when not provided', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.auth.casbinRedis).toBeUndefined();
      });
    });

    describe('CORS configuration', () => {
      it('should have empty allowedOrigins array when not set', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.cors.allowedOrigins).toEqual([]);
      });

      it('should parse comma-separated origins', () => {
        setRequiredEnvVars();
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,https://example.com');

        const config = loadEnvironment();

        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });

      it('should trim whitespace from origins', () => {
        setRequiredEnvVars();
        vi.stubEnv('ALLOWED_ORIGINS', ' http://localhost:3000 , https://example.com ');

        const config = loadEnvironment();

        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });

      it('should filter empty origins', () => {
        setRequiredEnvVars();
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,,https://example.com');

        const config = loadEnvironment();

        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });
    });

    describe('logging configuration', () => {
      it('should default to info log level', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.logging.logLevel).toBe('info');
      });

      it('should use LOG_LEVEL when provided', () => {
        setRequiredEnvVars();
        vi.stubEnv('LOG_LEVEL', 'debug');

        const config = loadEnvironment();

        expect(config.logging.logLevel).toBe('debug');
      });
    });

    describe('system user configuration', () => {
      it('should set systemUser from environment', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.systemUser.userId).toBe('550e8400-e29b-41d4-a716-446655440000');
        expect(config.systemUser.tenantId).toBe('550e8400-e29b-41d4-a716-446655440001');
      });

      it('should trim whitespace from system user values', () => {
        setRequiredEnvVars();
        vi.stubEnv('SYSTEM_USER_ID', '  550e8400-e29b-41d4-a716-446655440000  ');
        vi.stubEnv('SYSTEM_TENANT_ID', '  550e8400-e29b-41d4-a716-446655440001  ');

        const config = loadEnvironment();

        expect(config.systemUser.userId).toBe('550e8400-e29b-41d4-a716-446655440000');
        expect(config.systemUser.tenantId).toBe('550e8400-e29b-41d4-a716-446655440001');
      });

      it('should throw ConfigurationError for empty SYSTEM_USER_ID', () => {
        setRequiredEnvVars();
        vi.stubEnv('SYSTEM_USER_ID', '');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_USER_ID environment variable is required');
      });

      it('should throw ConfigurationError for whitespace-only SYSTEM_USER_ID', () => {
        setRequiredEnvVars();
        vi.stubEnv('SYSTEM_USER_ID', '   ');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_USER_ID environment variable is required');
      });

      it('should throw ConfigurationError for empty SYSTEM_TENANT_ID', () => {
        setRequiredEnvVars();
        vi.stubEnv('SYSTEM_TENANT_ID', '');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_TENANT_ID environment variable is required');
      });

      it('should throw ConfigurationError for whitespace-only SYSTEM_TENANT_ID', () => {
        setRequiredEnvVars();
        vi.stubEnv('SYSTEM_TENANT_ID', '   ');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('SYSTEM_TENANT_ID environment variable is required');
      });
    });

    describe('service bus configuration', () => {
      it('should return null when no connection string is provided', () => {
        setRequiredEnvVars();

        const config = loadEnvironment();

        expect(config.serviceBus).toBeNull();
      });

      it('should return configuration when connection string is set', () => {
        setRequiredEnvVars();
        vi.stubEnv(
          'AZURE_SERVICE_BUS_CONNECTION_STRING',
          'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
        );

        const config = loadEnvironment();

        expect(config.serviceBus).toEqual({
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'eventlog.createLogRequest',
          subscriptionName: 'event-log-svc',
          maxConcurrentCalls: 5,
          maxAutoLockRenewalDurationMs: 30000,
          autoCreateEntities: false,
        });
      });

      it('should use custom service bus values when provided', () => {
        setRequiredEnvVars();
        vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'test-connection');
        vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'custom-topic');
        vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'custom-subscription');
        vi.stubEnv('AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS', '10');
        vi.stubEnv('AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS', '60000');
        vi.stubEnv('AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES', 'true');

        const config = loadEnvironment();

        expect(config.serviceBus).toEqual({
          connectionString: 'test-connection',
          topicName: 'custom-topic',
          subscriptionName: 'custom-subscription',
          maxConcurrentCalls: 10,
          maxAutoLockRenewalDurationMs: 60000,
          autoCreateEntities: true,
        });
      });

      it('should return null for empty connection string', () => {
        setRequiredEnvVars();
        vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', '');

        const config = loadEnvironment();

        expect(config.serviceBus).toBeNull();
      });

      it('should parse autoCreateEntities as false for non-true values', () => {
        setRequiredEnvVars();
        vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'test-connection');
        vi.stubEnv('AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES', 'false');

        const config = loadEnvironment();

        expect(config.serviceBus?.autoCreateEntities).toBe(false);
      });
    });
  });

  describe('getConfigFromEnvironment', () => {
    it('should cache configuration on first call', () => {
      setRequiredEnvVars();

      const config1 = getConfigFromEnvironment();
      const config2 = getConfigFromEnvironment();

      expect(config1).toBe(config2); // Same reference
    });

    it('should return fresh configuration after reset', () => {
      setRequiredEnvVars();

      const config1 = getConfigFromEnvironment();

      resetEnvironment();
      vi.stubEnv('PORT', '9000');
      setRequiredEnvVars();

      const config2 = getConfigFromEnvironment();

      expect(config1).not.toBe(config2); // Different reference
      expect(config2.server.port).toBe(9000);
    });
  });

  describe('integration scenarios', () => {
    it('should handle production-like environment configuration', () => {
      vi.stubEnv('PORT', '3004');
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('LOG_LEVEL', 'warn');
      vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://prod_user:secure_pass@prod-db.example.com:5432/horizon_prod');
      vi.stubEnv('JWT_SECRET', 'super-secret-production-key');
      vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');
      vi.stubEnv('CASBIN_REDIS', 'redis://prod-redis:6379');
      vi.stubEnv('ALLOWED_ORIGINS', 'https://app.example.com,https://admin.example.com');
      vi.stubEnv('SYSTEM_USER_ID', '11111111-2222-3333-4444-555555555555');
      vi.stubEnv('SYSTEM_TENANT_ID', '66666666-7777-8888-9999-aaaaaaaaaaaa');
      vi.stubEnv(
        'AZURE_SERVICE_BUS_CONNECTION_STRING',
        'Endpoint=sb://prod-horizon.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=ABC123',
      );
      vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'horizon-events');
      vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'event-log-processor');
      vi.stubEnv('AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS', '20');
      vi.stubEnv('AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS', '60000');
      vi.stubEnv('AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES', 'false');

      const config = loadEnvironment();

      expect(config.server).toEqual({
        port: 3004,
        nodeEnv: 'production',
      });
      expect(config.db.pgConnectionString).toBe(
        'postgresql://prod_user:secure_pass@prod-db.example.com:5432/horizon_prod',
      );
      expect(config.jwt.jwtSecret).toBe('super-secret-production-key');
      expect(config.auth).toEqual({
        casbinIgnoreAuthorization: false,
        casbinRedis: 'redis://prod-redis:6379',
      });
      expect(config.cors.allowedOrigins).toEqual(['https://app.example.com', 'https://admin.example.com']);
      expect(config.logging.logLevel).toBe('warn');
      expect(config.systemUser).toEqual({
        userId: '11111111-2222-3333-4444-555555555555',
        tenantId: '66666666-7777-8888-9999-aaaaaaaaaaaa',
      });
      expect(config.serviceBus).toEqual({
        connectionString:
          'Endpoint=sb://prod-horizon.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=ABC123',
        topicName: 'horizon-events',
        subscriptionName: 'event-log-processor',
        maxConcurrentCalls: 20,
        maxAutoLockRenewalDurationMs: 60000,
        autoCreateEntities: false,
      });
    });

    it('should handle minimal development configuration', () => {
      vi.stubEnv('JWT_SECRET', 'dev-secret');
      vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://postgres:password@localhost:5432/event_log_dev');
      vi.stubEnv('SYSTEM_USER_ID', 'dev-user-id');
      vi.stubEnv('SYSTEM_TENANT_ID', 'dev-tenant-id');
      vi.stubEnv('NODE_ENV', ''); // Clear NODE_ENV to test default

      const config = loadEnvironment();

      expect(config.server.port).toBe(3004);
      expect(config.server.nodeEnv).toBe('development');
      expect(config.logging.logLevel).toBe('info');
      expect(config.auth.casbinIgnoreAuthorization).toBe(true);
      expect(config.cors.allowedOrigins).toEqual([]);
      expect(config.serviceBus).toBeNull();
    });
  });
});
