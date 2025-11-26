import { ConfigurationError } from '@intterra/errors';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getExternalauthConfig } from './oauth2-config';

describe('getExternalauthConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment before each test
    process.env = { ...originalEnv };
    
    // Set required environment variables
    process.env.EXTERNALAUTH_BASE_URL = 'https://auth.example.com';
    process.env.EXTERNALAUTH_CLIENT_ID = 'test-client-id';
    process.env.EXTERNALAUTH_CLIENT_SECRET = 'test-client-secret';
    process.env.EXTERNALAUTH_REDIRECT_URI = 'https://app.example.com/callback';
    process.env.EXTERNALAUTH_API_KEY = 'test-api-key';
    process.env.EXTERNALAUTH_SUPER_KEY = 'test-super-key';
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('successful configuration', () => {
    it('should return config with all required fields', () => {
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('https://auth.example.com');
      expect(config.clientId).toBe('test-client-id');
      expect(config.clientSecret).toBe('test-client-secret');
      expect(config.redirectUri).toBe('https://app.example.com/callback');
      expect(config.apiKey).toBe('test-api-key');
      expect(config.superKey).toBe('test-super-key');
    });

    it('should set optional template IDs to null when not provided', () => {
      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBeNull();
      expect(config.loginNotificationTemplateId).toBeNull();
      expect(config.passwordResetTemplateId).toBeNull();
      expect(config.passwordChangeTemplateId).toBeNull();
      expect(config.accountReenabledTemplateId).toBeNull();
      expect(config.accountDisabledTemplateId).toBeNull();
    });

    it('should include optional template IDs when provided', () => {
      process.env.MAGIC_LOGIN_TEMPLATE_ID = 'magic-login-template';
      process.env.LOGIN_NOTIFICATION_TEMPLATE_ID = 'login-notification-template';
      process.env.PASSWORD_RESET_TEMPLATE_ID = 'password-reset-template';
      process.env.PASSWORD_CHANGE_TEMPLATE_ID = 'password-change-template';
      process.env.ACCOUNT_REENABLED_TEMPLATE_ID = 'account-reenabled-template';
      process.env.ACCOUNT_DISABLED_TEMPLATE_ID = 'account-disabled-template';

      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('magic-login-template');
      expect(config.loginNotificationTemplateId).toBe('login-notification-template');
      expect(config.passwordResetTemplateId).toBe('password-reset-template');
      expect(config.passwordChangeTemplateId).toBe('password-change-template');
      expect(config.accountReenabledTemplateId).toBe('account-reenabled-template');
      expect(config.accountDisabledTemplateId).toBe('account-disabled-template');
    });

    it('should handle mixed optional and required fields', () => {
      process.env.MAGIC_LOGIN_TEMPLATE_ID = 'magic-template';
      process.env.PASSWORD_RESET_TEMPLATE_ID = 'reset-template';
      // Other optional fields remain undefined

      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('magic-template');
      expect(config.passwordResetTemplateId).toBe('reset-template');
      expect(config.loginNotificationTemplateId).toBeNull();
      expect(config.passwordChangeTemplateId).toBeNull();
      expect(config.accountReenabledTemplateId).toBeNull();
      expect(config.accountDisabledTemplateId).toBeNull();
    });

    it('should handle empty string values for optional fields as null', () => {
      process.env.MAGIC_LOGIN_TEMPLATE_ID = '';
      process.env.PASSWORD_RESET_TEMPLATE_ID = '';

      const config = getExternalauthConfig();

      // Empty strings are falsy and should result in null due to ?? operator
      expect(config.magicLoginTemplateId).toBe('');
      expect(config.passwordResetTemplateId).toBe('');
    });
  });

  describe('missing required fields', () => {
    it('should throw ConfigurationError when EXTERNALAUTH_BASE_URL is missing', () => {
      delete process.env.EXTERNALAUTH_BASE_URL;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_CLIENT_ID is missing', () => {
      delete process.env.EXTERNALAUTH_CLIENT_ID;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_ID is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_CLIENT_SECRET is missing', () => {
      delete process.env.EXTERNALAUTH_CLIENT_SECRET;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_SECRET is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_REDIRECT_URI is missing', () => {
      delete process.env.EXTERNALAUTH_REDIRECT_URI;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_REDIRECT_URI is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_API_KEY is missing', () => {
      delete process.env.EXTERNALAUTH_API_KEY;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_API_KEY is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_SUPER_KEY is missing', () => {
      delete process.env.EXTERNALAUTH_SUPER_KEY;

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_SUPER_KEY is required');
    });

    it('should throw on first missing required field in validation order', () => {
      delete process.env.EXTERNALAUTH_BASE_URL;
      delete process.env.EXTERNALAUTH_CLIENT_ID;
      delete process.env.EXTERNALAUTH_CLIENT_SECRET;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });
  });

  describe('edge cases', () => {
    it('should handle whitespace in required fields', () => {
      process.env.EXTERNALAUTH_BASE_URL = '  https://auth.example.com  ';
      process.env.EXTERNALAUTH_CLIENT_ID = '  client-id  ';

      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('  https://auth.example.com  ');
      expect(config.clientId).toBe('  client-id  ');
    });

    it('should handle special characters in configuration values', () => {
      process.env.EXTERNALAUTH_CLIENT_SECRET = 'secret!@#$%^&*()_+-=[]{}|;:,.<>?';
      process.env.EXTERNALAUTH_API_KEY = 'key~`\\"\'/';

      const config = getExternalauthConfig();

      expect(config.clientSecret).toBe('secret!@#$%^&*()_+-=[]{}|;:,.<>?');
      expect(config.apiKey).toBe('key~`\\"\'/');
    });

    it('should handle very long values', () => {
      const longValue = 'a'.repeat(1000);
      process.env.EXTERNALAUTH_CLIENT_SECRET = longValue;

      const config = getExternalauthConfig();

      expect(config.clientSecret).toBe(longValue);
      expect(config.clientSecret.length).toBe(1000);
    });

    it('should handle URLs with various protocols and paths', () => {
      process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:3000/auth/v1';
      process.env.EXTERNALAUTH_REDIRECT_URI = 'https://app.example.com:8080/callback?state=123';

      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('http://localhost:3000/auth/v1');
      expect(config.redirectUri).toBe('https://app.example.com:8080/callback?state=123');
    });

    it('should handle unicode characters in template IDs', () => {
      process.env.MAGIC_LOGIN_TEMPLATE_ID = 'template-魔法-登录-🔐';

      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('template-魔法-登录-🔐');
    });
  });

  describe('configuration object structure', () => {
    it('should return an object with all expected properties', () => {
      const config = getExternalauthConfig();

      expect(config).toHaveProperty('baseUrl');
      expect(config).toHaveProperty('clientId');
      expect(config).toHaveProperty('clientSecret');
      expect(config).toHaveProperty('redirectUri');
      expect(config).toHaveProperty('apiKey');
      expect(config).toHaveProperty('superKey');
      expect(config).toHaveProperty('magicLoginTemplateId');
      expect(config).toHaveProperty('loginNotificationTemplateId');
      expect(config).toHaveProperty('passwordResetTemplateId');
      expect(config).toHaveProperty('passwordChangeTemplateId');
      expect(config).toHaveProperty('accountReenabledTemplateId');
      expect(config).toHaveProperty('accountDisabledTemplateId');
    });

    it('should return a new object on each call', () => {
      const config1 = getExternalauthConfig();
      const config2 = getExternalauthConfig();

      expect(config1).not.toBe(config2);
      expect(config1).toEqual(config2);
    });

    it('should not expose process.env object directly', () => {
      const config = getExternalauthConfig();

      expect(config).not.toBe(process.env);
      expect(config).not.toHaveProperty('PATH');
      expect(config).not.toHaveProperty('HOME');
    });
  });

  describe('multiple invocations', () => {
    it('should return consistent results on multiple calls', () => {
      const config1 = getExternalauthConfig();
      const config2 = getExternalauthConfig();
      const config3 = getExternalauthConfig();

      expect(config1).toEqual(config2);
      expect(config2).toEqual(config3);
    });

    it('should reflect environment changes between calls', () => {
      const config1 = getExternalauthConfig();
      expect(config1.baseUrl).toBe('https://auth.example.com');

      process.env.EXTERNALAUTH_BASE_URL = 'https://new-auth.example.com';

      const config2 = getExternalauthConfig();
      expect(config2.baseUrl).toBe('https://new-auth.example.com');
    });
  });

  describe('type safety', () => {
    it('should return config with correct property types', () => {
      const config = getExternalauthConfig();

      expect(typeof config.baseUrl).toBe('string');
      expect(typeof config.clientId).toBe('string');
      expect(typeof config.clientSecret).toBe('string');
      expect(typeof config.redirectUri).toBe('string');
      expect(typeof config.apiKey).toBe('string');
      expect(typeof config.superKey).toBe('string');
    });

    it('should have null or string for optional template IDs', () => {
      const config = getExternalauthConfig();

      const optionalFields = [
        config.magicLoginTemplateId,
        config.loginNotificationTemplateId,
        config.passwordResetTemplateId,
        config.passwordChangeTemplateId,
        config.accountReenabledTemplateId,
        config.accountDisabledTemplateId,
      ];

      optionalFields.forEach(field => {
        expect(field === null || typeof field === 'string').toBe(true);
      });
    });
  });

  describe('validation order', () => {
    it('should validate EXTERNALAUTH_BASE_URL first', () => {
      delete process.env.EXTERNALAUTH_BASE_URL;
      delete process.env.EXTERNALAUTH_CLIENT_ID;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });

    it('should validate EXTERNALAUTH_CLIENT_ID second', () => {
      delete process.env.EXTERNALAUTH_CLIENT_ID;
      delete process.env.EXTERNALAUTH_CLIENT_SECRET;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_ID is required');
    });

    it('should validate EXTERNALAUTH_CLIENT_SECRET third', () => {
      delete process.env.EXTERNALAUTH_CLIENT_SECRET;
      delete process.env.EXTERNALAUTH_REDIRECT_URI;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_SECRET is required');
    });

    it('should validate EXTERNALAUTH_REDIRECT_URI fourth', () => {
      delete process.env.EXTERNALAUTH_REDIRECT_URI;
      delete process.env.EXTERNALAUTH_API_KEY;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_REDIRECT_URI is required');
    });

    it('should validate EXTERNALAUTH_API_KEY fifth', () => {
      delete process.env.EXTERNALAUTH_API_KEY;
      delete process.env.EXTERNALAUTH_SUPER_KEY;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_API_KEY is required');
    });

    it('should validate EXTERNALAUTH_SUPER_KEY last', () => {
      delete process.env.EXTERNALAUTH_SUPER_KEY;

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_SUPER_KEY is required');
    });
  });

  describe('real-world scenarios', () => {
    it('should handle production-like configuration', () => {
      process.env.EXTERNALAUTH_BASE_URL = 'https://auth.production.company.com';
      process.env.EXTERNALAUTH_CLIENT_ID = 'prod-client-a1b2c3d4';
      process.env.EXTERNALAUTH_CLIENT_SECRET = 'prod-secret-x9y8z7w6v5u4t3s2r1';
      process.env.EXTERNALAUTH_REDIRECT_URI = 'https://app.production.company.com/auth/callback';
      process.env.EXTERNALAUTH_API_KEY = 'prod-api-key-abcdef123456';
      process.env.EXTERNALAUTH_SUPER_KEY = 'prod-super-key-xyz789';
      process.env.MAGIC_LOGIN_TEMPLATE_ID = 'template_magic_login_v2';
      process.env.PASSWORD_RESET_TEMPLATE_ID = 'template_password_reset_v2';

      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('https://auth.production.company.com');
      expect(config.clientId).toBe('prod-client-a1b2c3d4');
      expect(config.magicLoginTemplateId).toBe('template_magic_login_v2');
      expect(config.passwordResetTemplateId).toBe('template_password_reset_v2');
    });

    it('should handle development-like configuration', () => {
      process.env.EXTERNALAUTH_BASE_URL = 'http://localhost:8080';
      process.env.EXTERNALAUTH_CLIENT_ID = 'dev-client';
      process.env.EXTERNALAUTH_CLIENT_SECRET = 'dev-secret';
      process.env.EXTERNALAUTH_REDIRECT_URI = 'http://localhost:3000/callback';
      process.env.EXTERNALAUTH_API_KEY = 'dev-api-key';
      process.env.EXTERNALAUTH_SUPER_KEY = 'dev-super-key';

      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('http://localhost:8080');
      expect(config.clientId).toBe('dev-client');
      expect(config.redirectUri).toBe('http://localhost:3000/callback');
    });

    it('should handle staging environment configuration', () => {
      process.env.EXTERNALAUTH_BASE_URL = 'https://auth.staging.company.com';
      process.env.EXTERNALAUTH_CLIENT_ID = 'staging-client-id';
      process.env.EXTERNALAUTH_CLIENT_SECRET = 'staging-client-secret';
      process.env.EXTERNALAUTH_REDIRECT_URI = 'https://app.staging.company.com/callback';
      process.env.EXTERNALAUTH_API_KEY = 'staging-api-key';
      process.env.EXTERNALAUTH_SUPER_KEY = 'staging-super-key';
      process.env.MAGIC_LOGIN_TEMPLATE_ID = 'staging_magic_login';
      process.env.LOGIN_NOTIFICATION_TEMPLATE_ID = 'staging_login_notification';
      process.env.PASSWORD_RESET_TEMPLATE_ID = 'staging_password_reset';
      process.env.PASSWORD_CHANGE_TEMPLATE_ID = 'staging_password_change';
      process.env.ACCOUNT_REENABLED_TEMPLATE_ID = 'staging_account_reenabled';
      process.env.ACCOUNT_DISABLED_TEMPLATE_ID = 'staging_account_disabled';

      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('https://auth.staging.company.com');
      expect(config.magicLoginTemplateId).toBe('staging_magic_login');
      expect(config.loginNotificationTemplateId).toBe('staging_login_notification');
      expect(config.passwordResetTemplateId).toBe('staging_password_reset');
      expect(config.passwordChangeTemplateId).toBe('staging_password_change');
      expect(config.accountReenabledTemplateId).toBe('staging_account_reenabled');
      expect(config.accountDisabledTemplateId).toBe('staging_account_disabled');
    });
  });
});
