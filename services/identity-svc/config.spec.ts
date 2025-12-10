import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ConfigurationError } from '@intterra/errors';
import { getConfigFromEnvironment, loadEnvironment, resetEnvironment } from './config';

describe('Configuration', () => {
  beforeEach(() => {
    resetEnvironment();
    vi.unstubAllEnvs();
  });

  describe('loadEnvironment', () => {
    describe('Required Variables', () => {
      it('should throw ConfigurationError when JWT_SECRET is missing', () => {
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('JWT_SECRET must be set');
      });

      it('should throw ConfigurationError when JWT_SECRET is empty', () => {
        vi.stubEnv('JWT_SECRET', '   ');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('JWT_SECRET must be set');
      });

      it('should throw ConfigurationError when PG_CONNECTION_STRING is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('PG_CONNECTION_STRING must be set');
      });

      it('should throw Error when NODEMAILER_SERVICE is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw Error when NODEMAILER_EMAIL is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw Error when NODEMAILER_PASSWORD is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw Error when NODEMAILER_SERVICE is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', '');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw Error when NODEMAILER_EMAIL is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', '');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw Error when NODEMAILER_PASSWORD is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', '');

        expect(() => loadEnvironment()).toThrow(Error);
        expect(() => loadEnvironment()).toThrow('Nodemailer environment variables');
      });

      it('should throw ConfigurationError when USER_ACTION_ID is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('USER_ACTION_ID must be set');
      });

      it('should throw ConfigurationError when USER_ACTION_ID is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', '   ');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('USER_ACTION_ID must be set');
      });
    });

    describe('Server Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should use default port 3000 when PORT is not set', () => {
        const config = loadEnvironment();
        expect(config.server.port).toBe(3000);
      });

      it('should parse PORT correctly when provided', () => {
        vi.stubEnv('PORT', '8080');
        const config = loadEnvironment();
        expect(config.server.port).toBe(8080);
      });

      it('should throw ConfigurationError for invalid PORT (non-numeric)', () => {
        vi.stubEnv('PORT', 'invalid');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid PORT');
      });

      it('should throw ConfigurationError for invalid PORT (out of range - too low)', () => {
        vi.stubEnv('PORT', '0');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid PORT');
      });

      it('should throw ConfigurationError for invalid PORT (out of range - too high)', () => {
        vi.stubEnv('PORT', '65536');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid PORT');
      });

      it('should use default NODE_ENV as development when not set', () => {
        vi.stubEnv('NODE_ENV', '');
        const config = loadEnvironment();
        expect(config.server.nodeEnv).toBe('development');
      });

      it('should use default NODE_ENV as development when undefined', () => {
        // Explicitly delete NODE_ENV to test undefined case
        delete process.env.NODE_ENV;
        const config = loadEnvironment();
        expect(config.server.nodeEnv).toBe('development');
      });

      it('should parse NODE_ENV correctly when provided', () => {
        vi.stubEnv('NODE_ENV', 'production');
        const config = loadEnvironment();
        expect(config.server.nodeEnv).toBe('production');
      });

      it('should trim whitespace from NODE_ENV', () => {
        vi.stubEnv('NODE_ENV', '  staging  ');
        const config = loadEnvironment();
        expect(config.server.nodeEnv).toBe('staging');
      });
    });

    describe('Database Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should parse PG_CONNECTION_STRING correctly', () => {
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@host:5432/dbname');
        const config = loadEnvironment();
        expect(config.db.pgConnectionString).toBe('postgresql://user:pass@host:5432/dbname');
      });

      it('should trim whitespace from PG_CONNECTION_STRING', () => {
        vi.stubEnv('PG_CONNECTION_STRING', '  postgresql://localhost:5432/test  ');
        const config = loadEnvironment();
        expect(config.db.pgConnectionString).toBe('postgresql://localhost:5432/test');
      });
    });

    describe('Authorization Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should default casbinIgnoreAuthorization to true when not set', () => {
        const config = loadEnvironment();
        expect(config.auth.casbinIgnoreAuthorization).toBe(true);
      });

      it('should set casbinIgnoreAuthorization to true when explicitly set', () => {
        vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'true');
        const config = loadEnvironment();
        expect(config.auth.casbinIgnoreAuthorization).toBe(true);
      });

      it('should set casbinIgnoreAuthorization to false when set to false', () => {
        vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');
        const config = loadEnvironment();
        expect(config.auth.casbinIgnoreAuthorization).toBe(false);
      });

      it('should parse casbinRedis when provided', () => {
        vi.stubEnv('CASBIN_REDIS', 'redis://localhost:6379');
        const config = loadEnvironment();
        expect(config.auth.casbinRedis).toBe('redis://localhost:6379');
      });

      it('should leave casbinRedis undefined when not set', () => {
        const config = loadEnvironment();
        expect(config.auth.casbinRedis).toBeUndefined();
      });
    });

    describe('CORS Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should return empty array when ALLOWED_ORIGINS is not set', () => {
        const config = loadEnvironment();
        expect(config.cors.allowedOrigins).toEqual([]);
      });

      it('should parse ALLOWED_ORIGINS from comma-separated list', () => {
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,https://example.com');
        const config = loadEnvironment();
        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });

      it('should trim whitespace from ALLOWED_ORIGINS items', () => {
        vi.stubEnv('ALLOWED_ORIGINS', ' http://localhost:3000 , https://example.com ');
        const config = loadEnvironment();
        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });

      it('should filter out empty strings from ALLOWED_ORIGINS', () => {
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,,https://example.com');
        const config = loadEnvironment();
        expect(config.cors.allowedOrigins).toEqual(['http://localhost:3000', 'https://example.com']);
      });
    });

    describe('Logging Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should use default logLevel of "info" when not set', () => {
        const config = loadEnvironment();
        expect(config.logging.logLevel).toBe('info');
      });

      it('should parse LOG_LEVEL correctly when provided', () => {
        vi.stubEnv('LOG_LEVEL', 'debug');
        const config = loadEnvironment();
        expect(config.logging.logLevel).toBe('debug');
      });

      it('should trim whitespace from LOG_LEVEL', () => {
        vi.stubEnv('LOG_LEVEL', '  warn  ');
        const config = loadEnvironment();
        expect(config.logging.logLevel).toBe('warn');
      });
    });

    describe('NodeMailer Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should parse NodeMailer configuration correctly', () => {
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');

        const config = loadEnvironment();
        expect(config.nodeMailer.service).toBe('gmail');
        expect(config.nodeMailer.email).toBe('test@example.com');
        expect(config.nodeMailer.password).toBe('password123');
      });
    });

    describe('OpenAPI Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
      });

      it('should include OpenAPI configuration with overridden title and description', () => {
        const config = loadEnvironment();
        expect(config.openApi.info.title).toBe('Identity Service API');
        expect(config.openApi.info.description).toBe(
          'Manages user identities and authentication for the Horizon Platform',
        );
      });

      it('should preserve version from environment or use default', () => {
        vi.stubEnv('OPEN_API_INFO_VERSION', '2.0.0');
        const config = loadEnvironment();
        expect(config.openApi.info.version).toBe('2.0.0');
      });

      it('should use default version when not set in environment', () => {
        const config = loadEnvironment();
        expect(config.openApi.info.version).toBe('1.0.0');
      });

      it('should include UI configuration from environment', () => {
        vi.stubEnv('OPEN_API_UI_SWAGGER_ENABLED', 'false');
        vi.stubEnv('OPEN_API_UI_SCALAR_ROUTE_PREFIX', '/scalar-docs');
        const config = loadEnvironment();
        expect(config.openApi.ui?.swaggerUI?.enabled).toBe(false);
        expect(config.openApi.ui?.scalar?.routePrefix).toBe('/scalar-docs');
      });
    });

    describe('Complete Valid Configuration', () => {
      it('should load a complete valid configuration', () => {
        vi.stubEnv('PORT', '8080');
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@host:5432/dbname');
        vi.stubEnv('JWT_SECRET', 'super-secret-key');
        vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');
        vi.stubEnv('CASBIN_REDIS', 'redis://localhost:6379');
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,https://example.com');
        vi.stubEnv('LOG_LEVEL', 'debug');
        vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
        vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
        vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
        vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
        vi.stubEnv('OPEN_API_INFO_VERSION', '2.5.0');

        const config = loadEnvironment();

        expect(config.server).toEqual({
          port: 8080,
          nodeEnv: 'production',
        });
        expect(config.db).toEqual({
          pgConnectionString: 'postgresql://user:pass@host:5432/dbname',
        });
        expect(config.jwt).toEqual({
          jwtSecret: 'super-secret-key',
        });
        expect(config.auth).toEqual({
          casbinIgnoreAuthorization: false,
          casbinRedis: 'redis://localhost:6379',
        });
        expect(config.cors).toEqual({
          allowedOrigins: ['http://localhost:3000', 'https://example.com'],
        });
        expect(config.logging).toEqual({
          logLevel: 'debug',
        });
        expect(config.nodeMailer).toEqual({
          service: 'gmail',
          email: 'test@example.com',
          password: 'password123',
        });
        expect(config.userActionId).toBe('test-user-action-id');
        expect(config.openApi.info.title).toBe('Identity Service API');
        expect(config.openApi.info.version).toBe('2.5.0');
      });
    });
  });

  describe('getConfigFromEnvironment', () => {
    beforeEach(() => {
      vi.stubEnv('JWT_SECRET', 'test-secret');
      vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
      vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
      vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
      vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
      vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
    });

    it('should return the same instance on multiple calls (singleton)', () => {
      const config1 = getConfigFromEnvironment();
      const config2 = getConfigFromEnvironment();
      expect(config1).toBe(config2);
    });

    it('should load environment on first call', () => {
      vi.stubEnv('PORT', '9000');
      const config = getConfigFromEnvironment();
      expect(config.server.port).toBe(9000);
    });

    it('should cache configuration between calls', () => {
      vi.stubEnv('PORT', '9000');
      const config1 = getConfigFromEnvironment();
      expect(config1.server.port).toBe(9000);

      // Change environment variable
      vi.stubEnv('PORT', '8000');

      // Should still return cached value
      const config2 = getConfigFromEnvironment();
      expect(config2.server.port).toBe(9000);
    });
  });

  describe('resetEnvironment', () => {
    beforeEach(() => {
      vi.stubEnv('JWT_SECRET', 'test-secret');
      vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
      vi.stubEnv('NODEMAILER_SERVICE', 'gmail');
      vi.stubEnv('NODEMAILER_EMAIL', 'test@example.com');
      vi.stubEnv('NODEMAILER_PASSWORD', 'password123');
      vi.stubEnv('USER_ACTION_ID', 'test-user-action-id');
    });

    it('should clear the cached configuration', () => {
      vi.stubEnv('PORT', '9000');
      const config1 = getConfigFromEnvironment();
      expect(config1.server.port).toBe(9000);

      resetEnvironment();

      // Change environment variable
      vi.stubEnv('PORT', '8000');

      // Should load new value after reset
      const config2 = getConfigFromEnvironment();
      expect(config2.server.port).toBe(8000);
    });

    it('should allow reconfiguration after reset', () => {
      const config1 = getConfigFromEnvironment();
      const originalPort = config1.server.port;

      resetEnvironment();
      vi.stubEnv('PORT', '7000');

      const config2 = getConfigFromEnvironment();
      expect(config2.server.port).toBe(7000);
      expect(config2.server.port).not.toBe(originalPort);
    });
  });
});
