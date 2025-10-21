import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getEnvironment, resetEnvironment } from './environment';
import { BadValueError } from '@intterra/errors';

describe('Environment Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment before each test
    process.env = { ...originalEnv };
    resetEnvironment();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
    resetEnvironment();
  });

  describe('getEnvironment', () => {
    it('should load all required environment variables', () => {
      process.env = {
        ...process.env,
        JWT_SECRET: 'test-secret-key',
        PG_CONNECTION_STRING: 'postgresql://localhost:5432/attachment',
        AZURE_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=test',
        AZURE_STORAGE_CONTAINER: 'attachments',
        PORT: '3000',
        LOG_LEVEL: 'info',
        MAX_FILE_SIZE: '104857600',
        ALLOWED_FILE_TYPES: 'image/jpeg,image/png,application/pdf',
        DOWNLOAD_URL_EXPIRY: '3600',
        SAS_URL_EXPIRY: '86400',
        ALLOWED_ORIGINS: 'http://localhost:3000,http://localhost:3001',
        AUTHZ_BASE_URL: 'http://localhost:8080',
      };

      const env = getEnvironment();

      expect(env.JWT_SECRET).toBe('test-secret-key');
      expect(env.PG_CONNECTION_STRING).toBe('postgresql://localhost:5432/attachment');
      expect(env.AZURE_STORAGE_CONNECTION_STRING).toBe(
        'DefaultEndpointsProtocol=https;AccountName=test',
      );
      expect(env.AZURE_STORAGE_CONTAINER).toBe('attachments');
      expect(env.PORT).toBe(3000);
      expect(env.LOG_LEVEL).toBe('info');
      expect(env.MAX_FILE_SIZE).toBe(104857600);
      expect(env.ALLOWED_FILE_TYPES).toEqual(['image/jpeg', 'image/png', 'application/pdf']);
      expect(env.DOWNLOAD_URL_EXPIRY).toBe(3600);
      expect(env.SAS_URL_EXPIRY).toBe(86400);
      expect(env.ALLOWED_ORIGINS).toEqual(['http://localhost:3000', 'http://localhost:3001']);
      expect(env.AUTHZ_BASE_URL).toBe('http://localhost:8080');
    });

    it('should cache environment configuration (singleton pattern)', () => {
      process.env.JWT_SECRET = 'initial-secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';

      const env1 = getEnvironment();
      const env2 = getEnvironment();

      expect(env1).toBe(env2); // Same reference
    });

    it('should throw error if JWT_SECRET is missing', () => {
      delete process.env.JWT_SECRET;

      expect(() => getEnvironment()).toThrow(BadValueError);
      expect(() => getEnvironment()).toThrow('JWT_SECRET environment variable is required');
    });

    it('should throw error if PG_CONNECTION_STRING is missing', () => {
      process.env.JWT_SECRET = 'secret';
      delete process.env.PG_CONNECTION_STRING;

      expect(() => getEnvironment()).toThrow(BadValueError);
      expect(() => getEnvironment()).toThrow(
        'PG_CONNECTION_STRING environment variable is required',
      );
    });

    it('should use default PORT if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.PORT;

      const env = getEnvironment();

      expect(env.PORT).toBe(3000);
    });

    it('should use default LOG_LEVEL if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.LOG_LEVEL;

      const env = getEnvironment();

      expect(env.LOG_LEVEL).toBe('info');
    });

    it('should use default MAX_FILE_SIZE if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.MAX_FILE_SIZE;

      const env = getEnvironment();

      expect(env.MAX_FILE_SIZE).toBe(100 * 1024 * 1024); // 100MB default
    });

    it('should parse MAX_FILE_SIZE as number', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.MAX_FILE_SIZE = '52428800'; // 50MB

      const env = getEnvironment();

      expect(env.MAX_FILE_SIZE).toBe(52428800);
      expect(typeof env.MAX_FILE_SIZE).toBe('number');
    });

    it('should throw error for invalid MAX_FILE_SIZE', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.MAX_FILE_SIZE = 'not-a-number';

      expect(() => getEnvironment()).toThrow(BadValueError);
      expect(() => getEnvironment()).toThrow('MAX_FILE_SIZE must be a valid number');
    });

    it('should throw error for negative MAX_FILE_SIZE', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.MAX_FILE_SIZE = '-1000';

      expect(() => getEnvironment()).toThrow(BadValueError);
      expect(() => getEnvironment()).toThrow('MAX_FILE_SIZE must be positive');
    });

    it('should parse ALLOWED_FILE_TYPES as array', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.ALLOWED_FILE_TYPES = 'image/jpeg,image/png,application/pdf,text/plain';

      const env = getEnvironment();

      expect(env.ALLOWED_FILE_TYPES).toEqual([
        'image/jpeg',
        'image/png',
        'application/pdf',
        'text/plain',
      ]);
      expect(Array.isArray(env.ALLOWED_FILE_TYPES)).toBe(true);
    });

    it('should trim whitespace from ALLOWED_FILE_TYPES', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.ALLOWED_FILE_TYPES = ' image/jpeg , image/png , application/pdf ';

      const env = getEnvironment();

      expect(env.ALLOWED_FILE_TYPES).toEqual(['image/jpeg', 'image/png', 'application/pdf']);
    });

    it('should use default ALLOWED_FILE_TYPES if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.ALLOWED_FILE_TYPES;

      const env = getEnvironment();

      expect(env.ALLOWED_FILE_TYPES).toContain('image/jpeg');
      expect(env.ALLOWED_FILE_TYPES).toContain('application/pdf');
      expect(Array.isArray(env.ALLOWED_FILE_TYPES)).toBe(true);
    });

    it('should parse DOWNLOAD_URL_EXPIRY as number', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.DOWNLOAD_URL_EXPIRY = '7200';

      const env = getEnvironment();

      expect(env.DOWNLOAD_URL_EXPIRY).toBe(7200);
      expect(typeof env.DOWNLOAD_URL_EXPIRY).toBe('number');
    });

    it('should use default DOWNLOAD_URL_EXPIRY if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.DOWNLOAD_URL_EXPIRY;

      const env = getEnvironment();

      expect(env.DOWNLOAD_URL_EXPIRY).toBe(3600); // 1 hour default
    });

    it('should parse SAS_URL_EXPIRY as number', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.SAS_URL_EXPIRY = '172800';

      const env = getEnvironment();

      expect(env.SAS_URL_EXPIRY).toBe(172800);
      expect(typeof env.SAS_URL_EXPIRY).toBe('number');
    });

    it('should use default SAS_URL_EXPIRY if not provided', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.SAS_URL_EXPIRY;

      const env = getEnvironment();

      expect(env.SAS_URL_EXPIRY).toBe(86400); // 24 hours default
    });

    it('should parse ALLOWED_ORIGINS as array', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.ALLOWED_ORIGINS = 'http://localhost:3000,https://app.example.com';

      const env = getEnvironment();

      expect(env.ALLOWED_ORIGINS).toEqual(['http://localhost:3000', 'https://app.example.com']);
      expect(Array.isArray(env.ALLOWED_ORIGINS)).toBe(true);
    });

    it('should trim whitespace from ALLOWED_ORIGINS', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.ALLOWED_ORIGINS = ' http://localhost:3000 , https://app.example.com ';

      const env = getEnvironment();

      expect(env.ALLOWED_ORIGINS).toEqual(['http://localhost:3000', 'https://app.example.com']);
    });

    it('should handle missing optional AZURE_STORAGE_CONNECTION_STRING', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.AZURE_STORAGE_CONNECTION_STRING;

      const env = getEnvironment();

      expect(env.AZURE_STORAGE_CONNECTION_STRING).toBeUndefined();
    });

    it('should handle missing optional AZURE_STORAGE_CONTAINER', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.AZURE_STORAGE_CONTAINER;

      const env = getEnvironment();

      expect(env.AZURE_STORAGE_CONTAINER).toBe('attachments'); // Default value
    });

    it('should handle missing optional AUTHZ_BASE_URL', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      delete process.env.AUTHZ_BASE_URL;

      const env = getEnvironment();

      expect(env.AUTHZ_BASE_URL).toBeUndefined();
    });

    it('should parse PORT as number', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.PORT = '4000';

      const env = getEnvironment();

      expect(env.PORT).toBe(4000);
      expect(typeof env.PORT).toBe('number');
    });

    it('should throw error for invalid PORT', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.PORT = 'not-a-port';

      expect(() => getEnvironment()).toThrow(BadValueError);
    });

    it('should throw error for PORT out of range', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.PORT = '99999';

      expect(() => getEnvironment()).toThrow(BadValueError);
      expect(() => getEnvironment()).toThrow('PORT must be between 1 and 65535');
    });
  });

  describe('resetEnvironment', () => {
    it('should clear cached configuration', () => {
      process.env.JWT_SECRET = 'initial-secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';

      const env1 = getEnvironment();
      expect(env1.JWT_SECRET).toBe('initial-secret');

      resetEnvironment();

      process.env.JWT_SECRET = 'new-secret';

      const env2 = getEnvironment();
      expect(env2.JWT_SECRET).toBe('new-secret');
      expect(env2).not.toBe(env1);
    });

    it('should allow multiple resets', () => {
      process.env.JWT_SECRET = 'secret1';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';

      getEnvironment();
      resetEnvironment();
      getEnvironment();
      resetEnvironment();
      getEnvironment();

      expect(() => getEnvironment()).not.toThrow();
    });
  });

  describe('Edge cases', () => {
    it('should handle empty string for required variables', () => {
      process.env.JWT_SECRET = '';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';

      expect(() => getEnvironment()).toThrow(BadValueError);
    });

    it('should handle whitespace-only for required variables', () => {
      process.env.JWT_SECRET = '   ';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';

      expect(() => getEnvironment()).toThrow(BadValueError);
    });

    it('should handle single allowed file type', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.ALLOWED_FILE_TYPES = 'application/pdf';

      const env = getEnvironment();

      expect(env.ALLOWED_FILE_TYPES).toEqual(['application/pdf']);
    });

    it('should handle zero for numeric values that allow it', () => {
      process.env.JWT_SECRET = 'secret';
      process.env.PG_CONNECTION_STRING = 'postgresql://localhost:5432/db';
      process.env.DOWNLOAD_URL_EXPIRY = '0';

      const env = getEnvironment();

      expect(env.DOWNLOAD_URL_EXPIRY).toBe(0);
    });
  });
});
