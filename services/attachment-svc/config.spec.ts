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
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('JWT_SECRET must be set');
      });

      it('should throw ConfigurationError when JWT_SECRET is empty', () => {
        vi.stubEnv('JWT_SECRET', '   ');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('JWT_SECRET must be set');
      });

      it('should throw ConfigurationError when PG_CONNECTION_STRING is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('PG_CONNECTION_STRING must be set');
      });

      it('should throw ConfigurationError when AZURE_STORAGE_ACCOUNT_NAME is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('AZURE_STORAGE_ACCOUNT_NAME must be set');
      });

      it('should throw ConfigurationError when AZURE_STORAGE_ACCOUNT_NAME is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', '   ');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('AZURE_STORAGE_ACCOUNT_NAME must be set');
      });

      it('should throw ConfigurationError when AZURE_STORAGE_CONTAINER_NAME is empty', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONTAINER_NAME', '   ');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('AZURE_STORAGE_CONTAINER_NAME must be set');
      });

      it('should not throw ConfigurationError when AZURE_STORAGE_CONNECTION_STRING is missing', () => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');

        expect(() => loadEnvironment()).not.toThrow(ConfigurationError);
      });
    });

    describe('Server Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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

    describe('Azure Blob Storage Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
      });

      it('should parse Azure storage configuration correctly', () => {
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'myaccount');
        vi.stubEnv('AZURE_STORAGE_CONTAINER_NAME', 'mycontainer');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        const config = loadEnvironment();
        expect(config.storage.azure?.azureStorageAccountName).toBe('myaccount');
        expect(config.storage.azure?.azureStorageContainerName).toBe('mycontainer');
        expect(config.storage.azure?.azureStorageConnectionString).toBe('DefaultEndpointsProtocol=https;...');
      });

      it('should use default container name "attachments" when not set', () => {
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        const config = loadEnvironment();
        expect(config.storage.azure?.azureStorageContainerName).toBe('attachments');
      });

      it('should set mock storage when AZURE_STORAGE_USE_MOCK is enabled', () => {
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
        vi.stubEnv('AZURE_STORAGE_USE_MOCK', 'true');

        const config = loadEnvironment();
        expect(config.storage.mock?.isMock).toBe(true);
        expect(config.storage.azure).toBeUndefined();
      });

      it('should use azure storage when AZURE_STORAGE_USE_MOCK is not set', () => {
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');

        const config = loadEnvironment();
        expect(config.storage.azure).toBeDefined();
        expect(config.storage.mock).toBeUndefined();
      });

      it('should use azure storage when AZURE_STORAGE_USE_MOCK is not "true"', () => {
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
        vi.stubEnv('AZURE_STORAGE_USE_MOCK', 'false');

        const config = loadEnvironment();
        expect(config.storage.azure).toBeDefined();
        expect(config.storage.mock).toBeUndefined();
      });
    });

    describe('Authorization Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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

    describe('File Upload Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
      });

      it('should use default maxFileSize of 104857600 (100MB) when not set', () => {
        const config = loadEnvironment();
        expect(config.fileUploads.maxFileSize).toBe(104857600);
      });

      it('should parse MAX_FILE_SIZE correctly when provided', () => {
        vi.stubEnv('MAX_FILE_SIZE', '52428800'); // 50MB
        const config = loadEnvironment();
        expect(config.fileUploads.maxFileSize).toBe(52428800);
      });

      it('should throw ConfigurationError for invalid MAX_FILE_SIZE (non-numeric)', () => {
        vi.stubEnv('MAX_FILE_SIZE', 'invalid');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid MAX_FILE_SIZE');
      });

      it('should throw ConfigurationError for invalid MAX_FILE_SIZE (zero)', () => {
        vi.stubEnv('MAX_FILE_SIZE', '0');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid MAX_FILE_SIZE');
      });

      it('should throw ConfigurationError for invalid MAX_FILE_SIZE (negative)', () => {
        vi.stubEnv('MAX_FILE_SIZE', '-1');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid MAX_FILE_SIZE');
      });

      it('should use default allowed file types when not set', () => {
        const config = loadEnvironment();
        expect(config.fileUploads.allowedFileTypes).toEqual([
          'application/pdf',
          'image/jpeg',
          'image/png',
          'image/gif',
          'text/plain',
          'application/json',
        ]);
      });

      it('should parse ALLOWED_FILE_TYPES from comma-separated list', () => {
        vi.stubEnv('ALLOWED_FILE_TYPES', 'application/pdf,image/jpeg,image/png');
        const config = loadEnvironment();
        expect(config.fileUploads.allowedFileTypes).toEqual(['application/pdf', 'image/jpeg', 'image/png']);
      });

      it('should trim whitespace from ALLOWED_FILE_TYPES items', () => {
        vi.stubEnv('ALLOWED_FILE_TYPES', ' application/pdf , image/jpeg , image/png ');
        const config = loadEnvironment();
        expect(config.fileUploads.allowedFileTypes).toEqual(['application/pdf', 'image/jpeg', 'image/png']);
      });

      it('should filter out empty strings from ALLOWED_FILE_TYPES', () => {
        vi.stubEnv('ALLOWED_FILE_TYPES', 'application/pdf,,image/jpeg,,image/png');
        const config = loadEnvironment();
        expect(config.fileUploads.allowedFileTypes).toEqual(['application/pdf', 'image/jpeg', 'image/png']);
      });

      it('should use default allowed file extensions when not set', () => {
        const config = getConfigFromEnvironment();
        expect(config.fileUploads.allowedFileExtensions).toEqual([
          'pdf',
          'jpeg',
          'jpg',
          'png',
          'gif',
          'webp',
          'txt',
          'csv',
          'json',
          'xml',
          'doc',
          'docx',
          'xls',
          'xlsx',
          'zip',
        ]);
      });

      it('should parse ALLOWED_FILE_EXTENSIONS from comma-separated list', () => {
        vi.stubEnv('ALLOWED_FILE_EXTENSIONS', 'pdf,jpg,docx');
        const config = getConfigFromEnvironment();
        expect(config.fileUploads.allowedFileExtensions).toEqual(['pdf', 'jpg', 'docx']);
      });

      it('should trim whitespace from ALLOWED_FILE_EXTENSIONS items', () => {
        vi.stubEnv('ALLOWED_FILE_EXTENSIONS', ' pdf , jpg , docx ');
        const config = getConfigFromEnvironment();
        expect(config.fileUploads.allowedFileExtensions).toEqual(['pdf', 'jpg', 'docx']);
      });

      it('should filter out empty strings from ALLOWED_FILE_EXTENSIONS', () => {
        vi.stubEnv('ALLOWED_FILE_EXTENSIONS', 'pdf,,jpg,,');
        const config = getConfigFromEnvironment();
        expect(config.fileUploads.allowedFileExtensions).toEqual(['pdf', 'jpg']);
      });
    });

    describe('Download URL Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
      });

      it('should use default defaultDownloadUrlExpiry of 3600 when not set', () => {
        const config = loadEnvironment();
        expect(config.downloadUrls.defaultDownloadUrlExpiry).toBe(3600);
      });

      it('should parse DEFAULT_DOWNLOAD_URL_EXPIRY correctly when provided', () => {
        vi.stubEnv('DEFAULT_DOWNLOAD_URL_EXPIRY', '7200');
        const config = loadEnvironment();
        expect(config.downloadUrls.defaultDownloadUrlExpiry).toBe(7200);
      });

      it('should throw ConfigurationError for invalid DEFAULT_DOWNLOAD_URL_EXPIRY (non-numeric)', () => {
        vi.stubEnv('DEFAULT_DOWNLOAD_URL_EXPIRY', 'invalid');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid DEFAULT_DOWNLOAD_URL_EXPIRY');
      });

      it('should throw ConfigurationError for invalid DEFAULT_DOWNLOAD_URL_EXPIRY (too low)', () => {
        vi.stubEnv('DEFAULT_DOWNLOAD_URL_EXPIRY', '59');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid DEFAULT_DOWNLOAD_URL_EXPIRY');
      });

      it('should use default maxDownloadUrlExpiry of 86400 when not set', () => {
        const config = loadEnvironment();
        expect(config.downloadUrls.maxDownloadUrlExpiry).toBe(86400);
      });

      it('should parse MAX_DOWNLOAD_URL_EXPIRY correctly when provided', () => {
        vi.stubEnv('MAX_DOWNLOAD_URL_EXPIRY', '172800'); // 48 hours
        const config = loadEnvironment();
        expect(config.downloadUrls.maxDownloadUrlExpiry).toBe(172800);
      });

      it('should throw ConfigurationError for invalid MAX_DOWNLOAD_URL_EXPIRY (non-numeric)', () => {
        vi.stubEnv('MAX_DOWNLOAD_URL_EXPIRY', 'invalid');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid MAX_DOWNLOAD_URL_EXPIRY');
      });

      it('should throw ConfigurationError when MAX_DOWNLOAD_URL_EXPIRY is less than DEFAULT', () => {
        vi.stubEnv('DEFAULT_DOWNLOAD_URL_EXPIRY', '7200');
        vi.stubEnv('MAX_DOWNLOAD_URL_EXPIRY', '3600');
        expect(() => loadEnvironment()).toThrow(ConfigurationError);
        expect(() => loadEnvironment()).toThrow('Invalid MAX_DOWNLOAD_URL_EXPIRY');
      });
    });

    describe('CORS Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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

    describe('OpenAPI Configuration', () => {
      beforeEach(() => {
        vi.stubEnv('JWT_SECRET', 'test-secret');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
      });

      it('should include OpenAPI configuration with overridden title and description', () => {
        const config = loadEnvironment();
        expect(config.openApi.info.title).toBe('Attachment Service API');
        expect(config.openApi.info.description).toBe('Manages file attachments and metadata for the Horizon Platform');
      });

      it('should preserve version from environment or use default', () => {
        vi.stubEnv('OPEN_API_INFO_VERSION', '3.0.0');
        const config = loadEnvironment();
        expect(config.openApi.info.version).toBe('3.0.0');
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

      it('should include security configuration', () => {
        const config = loadEnvironment();
        expect(config.openApi.security).toEqual([{ bearerAuth: [] }]);
      });
    });

    describe('Complete Valid Configuration', () => {
      it('should load a complete valid configuration', () => {
        vi.stubEnv('PORT', '8080');
        vi.stubEnv('NODE_ENV', 'production');
        vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://user:pass@host:5432/dbname');
        vi.stubEnv('JWT_SECRET', 'super-secret-key');
        vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'mystorageaccount');
        vi.stubEnv('AZURE_STORAGE_CONTAINER_NAME', 'mycontainer');
        vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
        vi.stubEnv('AZURE_STORAGE_USE_MOCK', 'false');
        vi.stubEnv('CASBIN_IGNORE_AUTHORIZATION', 'false');
        vi.stubEnv('CASBIN_REDIS', 'redis://localhost:6379');
        vi.stubEnv('MAX_FILE_SIZE', '52428800');
        vi.stubEnv('ALLOWED_FILE_TYPES', 'application/pdf,image/jpeg');
        vi.stubEnv('DEFAULT_DOWNLOAD_URL_EXPIRY', '7200');
        vi.stubEnv('MAX_DOWNLOAD_URL_EXPIRY', '172800');
        vi.stubEnv('ALLOWED_ORIGINS', 'http://localhost:3000,https://example.com');
        vi.stubEnv('LOG_LEVEL', 'debug');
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
        expect(config.storage).toEqual({
          azure: {
            azureStorageAccountName: 'mystorageaccount',
            azureStorageContainerName: 'mycontainer',
            azureStorageConnectionString: 'DefaultEndpointsProtocol=https;...',
          },
        });
        expect(config.auth).toEqual({
          casbinIgnoreAuthorization: false,
          casbinRedis: 'redis://localhost:6379',
        });
        expect(config.fileUploads).toEqual({
          maxFileSize: 52428800,
          allowedFileTypes: ['application/pdf', 'image/jpeg'],
          allowedFileExtensions: [
            'pdf',
            'jpeg',
            'jpg',
            'png',
            'gif',
            'webp',
            'txt',
            'csv',
            'json',
            'xml',
            'doc',
            'docx',
            'xls',
            'xlsx',
            'zip',
          ],
        });
        expect(config.downloadUrls).toEqual({
          defaultDownloadUrlExpiry: 7200,
          maxDownloadUrlExpiry: 172800,
        });
        expect(config.cors).toEqual({
          allowedOrigins: ['http://localhost:3000', 'https://example.com'],
        });
        expect(config.logging).toEqual({
          logLevel: 'debug',
        });
        expect(config.openApi.info.title).toBe('Attachment Service API');
        expect(config.openApi.info.version).toBe('2.5.0');
      });
    });
  });

  describe('getEnvironment', () => {
    beforeEach(() => {
      vi.stubEnv('JWT_SECRET', 'test-secret');
      vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://localhost:5432/test');
      vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
      vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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
      vi.stubEnv('AZURE_STORAGE_ACCOUNT_NAME', 'testaccount');
      vi.stubEnv('AZURE_STORAGE_CONNECTION_STRING', 'DefaultEndpointsProtocol=https;...');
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
