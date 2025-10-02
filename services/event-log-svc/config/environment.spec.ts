import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ConfigurationError } from '@intterra/errors';
import {
  getServiceBusConfig,
  getDatabaseConfig,
  getSystemUserConfig,
  type ServiceBusEnvironmentConfig,
  type DatabaseEnvironmentConfig,
  type SystemUserConfig,
} from './environment';

describe('environment configuration', () => {
  beforeEach(() => {
    // Clear all environment variables before each test
    delete process.env.AZURE_SERVICE_BUS_CONNECTION_STRING;
    delete process.env.AZURE_SERVICE_BUS_TOPIC_NAME;
    delete process.env.AZURE_SERVICE_BUS_SUBSCRIPTION_NAME;
    delete process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS;
    delete process.env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS;
    delete process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES;
    delete process.env.DB_HOST;
    delete process.env.DB_PORT;
    delete process.env.DB_NAME;
    delete process.env.DB_USER;
    delete process.env.DB_PASSWORD;
    delete process.env.DB_POOL_MAX;
    delete process.env.SYSTEM_USER_ID;
    delete process.env.SYSTEM_TENANT_ID;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getServiceBusConfig', () => {
    it('should return null when no connection string is provided', () => {
      const config = getServiceBusConfig();
      expect(config).toBeNull();
    });

    it('should return configuration when all environment variables are set', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING =
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';
      process.env.AZURE_SERVICE_BUS_TOPIC_NAME = 'test-topic';
      process.env.AZURE_SERVICE_BUS_SUBSCRIPTION_NAME = 'test-subscription';
      process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS = '10';
      process.env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS = '60000';
      process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES = 'true';

      const config = getServiceBusConfig();

      expect(config).toEqual({
        connectionString:
          'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
        topicName: 'test-topic',
        subscriptionName: 'test-subscription',
        maxConcurrentCalls: 10,
        maxAutoLockRenewalDurationMs: 60000,
        autoCreateEntities: true,
      });
    });

    it('should use default values when only connection string is provided', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING =
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';

      const config = getServiceBusConfig();

      expect(config).toEqual({
        connectionString:
          'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
        topicName: 'eventlog.createLogRequest',
        subscriptionName: 'event-log-svc',
        maxConcurrentCalls: 5,
        maxAutoLockRenewalDurationMs: 30000,
        autoCreateEntities: false,
      });
    });

    it('should handle empty string connection string as missing', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING = '';

      const config = getServiceBusConfig();

      expect(config).toBeNull();
    });

    it('should handle null connection string as missing', () => {
      const config = getServiceBusConfig();

      expect(config).toBeNull();
    });

    it('should parse integer values correctly', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING = 'test-connection';
      process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS = '15';
      process.env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS = '45000';

      const config = getServiceBusConfig();

      expect(config?.maxConcurrentCalls).toBe(15);
      expect(config?.maxAutoLockRenewalDurationMs).toBe(45000);
    });

    it('should handle boolean environment variables correctly', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING = 'test-connection';
      process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES = 'true';

      const config = getServiceBusConfig();

      expect(config?.autoCreateEntities).toBe(true);

      process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES = 'false';
      const config2 = getServiceBusConfig();
      expect(config2?.autoCreateEntities).toBe(false);

      delete process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES;
      const config3 = getServiceBusConfig();
      expect(config3?.autoCreateEntities).toBe(false);
    });
  });

  describe('getDatabaseConfig', () => {
    it('should return configuration with default values when no environment variables are set', () => {
      const config = getDatabaseConfig();

      expect(config).toEqual({
        host: 'localhost',
        port: 5432,
        user: 'postgres',
        password: 'password',
        database: 'event_log',
        maxConnections: 10,
      });
    });

    it('should use environment variables when provided', () => {
      process.env.DB_HOST = 'db.example.com';
      process.env.DB_PORT = '5433';
      process.env.DB_NAME = 'custom_db';
      process.env.DB_USER = 'custom_user';
      process.env.DB_PASSWORD = 'custom_password';
      process.env.DB_POOL_MAX = '20';

      const config = getDatabaseConfig();

      expect(config).toEqual({
        host: 'db.example.com',
        port: 5433,
        user: 'custom_user',
        password: 'custom_password',
        database: 'custom_db',
        maxConnections: 20,
      });
    });

    it('should parse port as integer', () => {
      process.env.DB_PORT = '3306';

      const config = getDatabaseConfig();

      expect(config.port).toBe(3306);
      expect(typeof config.port).toBe('number');
    });

    it('should handle invalid port as NaN', () => {
      process.env.DB_PORT = 'invalid';

      const config = getDatabaseConfig();

      expect(config.port).toBeNaN();
    });

    it('should handle empty port as NaN', () => {
      process.env.DB_PORT = '';

      const config = getDatabaseConfig();

      expect(config.port).toBeNaN();
    });

    it('should parse maxConnections as integer', () => {
      process.env.DB_POOL_MAX = '50';

      const config = getDatabaseConfig();

      expect(config.maxConnections).toBe(50);
      expect(typeof config.maxConnections).toBe('number');
    });

    it('should handle partial environment variable overrides', () => {
      process.env.DB_HOST = 'custom-host';
      process.env.DB_PORT = '1234';
      // Leave other variables unset to test defaults

      const config = getDatabaseConfig();

      expect(config).toEqual({
        host: 'custom-host',
        port: 1234,
        user: 'postgres',
        password: 'password',
        database: 'event_log',
        maxConnections: 10,
      });
    });
  });

  describe('getSystemUserConfig', () => {
    it('should return configuration when both environment variables are set', () => {
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      const config = getSystemUserConfig();

      expect(config).toEqual({
        userId: '550e8400-e29b-41d4-a716-446655440000',
        tenantId: '550e8400-e29b-41d4-a716-446655440001',
      });
    });

    it('should throw ConfigurationError when SYSTEM_USER_ID is missing', () => {
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_USER_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when SYSTEM_TENANT_ID is missing', () => {
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_TENANT_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when both environment variables are missing', () => {
      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_USER_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when SYSTEM_USER_ID is empty string', () => {
      process.env.SYSTEM_USER_ID = '';
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_USER_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when SYSTEM_TENANT_ID is empty string', () => {
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
      process.env.SYSTEM_TENANT_ID = '';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_TENANT_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when SYSTEM_USER_ID is whitespace only', () => {
      process.env.SYSTEM_USER_ID = '   ';
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_USER_ID environment variable is required',
      );
    });

    it('should throw ConfigurationError when SYSTEM_TENANT_ID is whitespace only', () => {
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
      process.env.SYSTEM_TENANT_ID = '   ';

      expect(() => getSystemUserConfig()).toThrow(ConfigurationError);
      expect(() => getSystemUserConfig()).toThrow(
        'SYSTEM_TENANT_ID environment variable is required',
      );
    });

    it('should trim whitespace from configuration values', () => {
      process.env.SYSTEM_USER_ID = '  550e8400-e29b-41d4-a716-446655440000  ';
      process.env.SYSTEM_TENANT_ID = '  550e8400-e29b-41d4-a716-446655440001  ';

      const config = getSystemUserConfig();

      expect(config).toEqual({
        userId: '550e8400-e29b-41d4-a716-446655440000',
        tenantId: '550e8400-e29b-41d4-a716-446655440001',
      });
    });

    it('should handle various UUID formats', () => {
      // Test lowercase UUID
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      let config = getSystemUserConfig();
      expect(config.userId).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(config.tenantId).toBe('550e8400-e29b-41d4-a716-446655440001');

      // Test uppercase UUID
      process.env.SYSTEM_USER_ID = '550E8400-E29B-41D4-A716-446655440000';
      process.env.SYSTEM_TENANT_ID = '550E8400-E29B-41D4-A716-446655440001';

      config = getSystemUserConfig();
      expect(config.userId).toBe('550E8400-E29B-41D4-A716-446655440000');
      expect(config.tenantId).toBe('550E8400-E29B-41D4-A716-446655440001');

      // Test mixed case UUID
      process.env.SYSTEM_USER_ID = '550e8400-E29B-41d4-A716-446655440000';
      process.env.SYSTEM_TENANT_ID = '550e8400-E29B-41d4-A716-446655440001';

      config = getSystemUserConfig();
      expect(config.userId).toBe('550e8400-E29B-41d4-A716-446655440000');
      expect(config.tenantId).toBe('550e8400-E29B-41d4-A716-446655440001');
    });
  });

  describe('type safety', () => {
    it('should return correct types for ServiceBusEnvironmentConfig', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING = 'test-connection';

      const config = getServiceBusConfig() as ServiceBusEnvironmentConfig;

      expect(typeof config.connectionString).toBe('string');
      expect(typeof config.topicName).toBe('string');
      expect(typeof config.subscriptionName).toBe('string');
      expect(typeof config.maxConcurrentCalls).toBe('number');
      expect(typeof config.maxAutoLockRenewalDurationMs).toBe('number');
      expect(typeof config.autoCreateEntities).toBe('boolean');
    });

    it('should return correct types for DatabaseEnvironmentConfig', () => {
      const config: DatabaseEnvironmentConfig = getDatabaseConfig();

      expect(typeof config.host).toBe('string');
      expect(typeof config.port).toBe('number');
      expect(typeof config.user).toBe('string');
      expect(typeof config.password).toBe('string');
      expect(typeof config.database).toBe('string');
      expect(typeof config.maxConnections).toBe('number');
    });

    it('should return correct types for SystemUserConfig', () => {
      process.env.SYSTEM_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
      process.env.SYSTEM_TENANT_ID = '550e8400-e29b-41d4-a716-446655440001';

      const config: SystemUserConfig = getSystemUserConfig();

      expect(typeof config.userId).toBe('string');
      expect(typeof config.tenantId).toBe('string');
    });
  });

  describe('integration scenarios', () => {
    it('should handle production-like environment variables', () => {
      // Set all environment variables as they might appear in production
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING =
        'Endpoint=sb://prod-horizon.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=ABC123';
      process.env.AZURE_SERVICE_BUS_TOPIC_NAME = 'horizon-events';
      process.env.AZURE_SERVICE_BUS_SUBSCRIPTION_NAME = 'event-log-processor';
      process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS = '20';
      process.env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS = '60000';
      process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES = 'false';
      process.env.DB_HOST = 'prod-postgres.example.com';
      process.env.DB_PORT = '5432';
      process.env.DB_NAME = 'horizon_production';
      process.env.DB_USER = 'horizon_app';
      process.env.DB_PASSWORD = 'secure_password_123';
      process.env.DB_POOL_MAX = '50';
      process.env.SYSTEM_USER_ID = '11111111-2222-3333-4444-555555555555';
      process.env.SYSTEM_TENANT_ID = '66666666-7777-8888-9999-aaaaaaaaaaaa';

      const serviceBusConfig = getServiceBusConfig();
      const databaseConfig = getDatabaseConfig();
      const systemUserConfig = getSystemUserConfig();

      expect(serviceBusConfig).toEqual({
        connectionString:
          'Endpoint=sb://prod-horizon.servicebus.windows.net/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=ABC123',
        topicName: 'horizon-events',
        subscriptionName: 'event-log-processor',
        maxConcurrentCalls: 20,
        maxAutoLockRenewalDurationMs: 60000,
        autoCreateEntities: false,
      });

      expect(databaseConfig).toEqual({
        host: 'prod-postgres.example.com',
        port: 5432,
        user: 'horizon_app',
        password: 'secure_password_123',
        database: 'horizon_production',
        maxConnections: 50,
      });

      expect(systemUserConfig).toEqual({
        userId: '11111111-2222-3333-4444-555555555555',
        tenantId: '66666666-7777-8888-9999-aaaaaaaaaaaa',
      });
    });

    it('should handle development environment with minimal configuration', () => {
      // Only set required system user config for development
      process.env.SYSTEM_USER_ID = 'dev-user-id';
      process.env.SYSTEM_TENANT_ID = 'dev-tenant-id';

      const serviceBusConfig = getServiceBusConfig();
      const databaseConfig = getDatabaseConfig();
      const systemUserConfig = getSystemUserConfig();

      expect(serviceBusConfig).toBeNull();
      expect(databaseConfig).toEqual({
        host: 'localhost',
        port: 5432,
        user: 'postgres',
        password: 'password',
        database: 'event_log',
        maxConnections: 10,
      });
      expect(systemUserConfig).toEqual({
        userId: 'dev-user-id',
        tenantId: 'dev-tenant-id',
      });
    });

    it('should handle edge cases for numeric parsing', () => {
      process.env.AZURE_SERVICE_BUS_CONNECTION_STRING = 'test';
      process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS = 'not-a-number';
      process.env.DB_PORT = 'also-not-a-number';

      const serviceBusConfig = getServiceBusConfig();
      const databaseConfig = getDatabaseConfig();

      expect(serviceBusConfig?.maxConcurrentCalls).toBeNaN();
      expect(databaseConfig.port).toBeNaN();
    });
  });
});
