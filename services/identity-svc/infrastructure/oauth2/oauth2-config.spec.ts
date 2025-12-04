import { ConfigurationError } from '@intterra/errors';
import { describe, expect, it, vi } from 'vitest';
import { getExternalauthConfig } from './oauth2-config';

describe('getExternalauthConfig', () => {
  const baseEnv = {
    EXTERNALAUTH_BASE_URL: 'https://auth.example.com',
    EXTERNALAUTH_CLIENT_ID: 'test-client-id',
    EXTERNALAUTH_CLIENT_SECRET: 'test-client-secret',
    EXTERNALAUTH_REDIRECT_URI: 'https://app.example.com/callback',
    EXTERNALAUTH_API_KEY: 'test-api-key',
    EXTERNALAUTH_SUPER_KEY: 'test-super-key',
  };

  const stubEnv = (env: Record<string, string | undefined>): void => {
    // First, unset all baseEnv keys to ensure clean state
    for (const key of Object.keys(baseEnv)) {
      if (!(key in env)) {
        vi.stubEnv(key, undefined);
      }
    }
    // Also unset optional template ID keys if not provided
    const optionalTemplateKeys = [
      'MAGIC_LOGIN_TEMPLATE_ID',
      'LOGIN_NOTIFICATION_TEMPLATE_ID',
      'PASSWORD_RESET_TEMPLATE_ID',
      'PASSWORD_CHANGE_TEMPLATE_ID',
      'ACCOUNT_REENABLED_TEMPLATE_ID',
      'ACCOUNT_DISABLED_TEMPLATE_ID',
    ];
    for (const key of optionalTemplateKeys) {
      if (!(key in env)) {
        vi.stubEnv(key, undefined);
      }
    }
    // Then set the provided values
    for (const [key, value] of Object.entries(env)) {
      vi.stubEnv(key, value);
    }
  };

  const omitKeys = <T extends Record<string, unknown>>(
    obj: T,
    ...keys: (keyof T)[]
  ): Omit<T, (typeof keys)[number]> => {
    const result = { ...obj };
    for (const key of keys) {
      delete result[key];
    }
    return result;
  };

  describe('successful configuration', () => {
    it('should return config with all required fields', () => {
      stubEnv(baseEnv);
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('https://auth.example.com');
      expect(config.clientId).toBe('test-client-id');
      expect(config.clientSecret).toBe('test-client-secret');
      expect(config.redirectUri).toBe('https://app.example.com/callback');
      expect(config.apiKey).toBe('test-api-key');
      expect(config.superKey).toBe('test-super-key');
    });

    it('should set optional template IDs to null when not provided', () => {
      stubEnv(baseEnv);
      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBeNull();
      expect(config.loginNotificationTemplateId).toBeNull();
      expect(config.passwordResetTemplateId).toBeNull();
      expect(config.passwordChangeTemplateId).toBeNull();
      expect(config.accountReenabledTemplateId).toBeNull();
      expect(config.accountDisabledTemplateId).toBeNull();
    });

    it('should include optional template IDs when provided', () => {
      stubEnv({
        ...baseEnv,
        MAGIC_LOGIN_TEMPLATE_ID: 'magic-login-template',
        LOGIN_NOTIFICATION_TEMPLATE_ID: 'login-notification-template',
        PASSWORD_RESET_TEMPLATE_ID: 'password-reset-template',
        PASSWORD_CHANGE_TEMPLATE_ID: 'password-change-template',
        ACCOUNT_REENABLED_TEMPLATE_ID: 'account-reenabled-template',
        ACCOUNT_DISABLED_TEMPLATE_ID: 'account-disabled-template',
      });
      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('magic-login-template');
      expect(config.loginNotificationTemplateId).toBe('login-notification-template');
      expect(config.passwordResetTemplateId).toBe('password-reset-template');
      expect(config.passwordChangeTemplateId).toBe('password-change-template');
      expect(config.accountReenabledTemplateId).toBe('account-reenabled-template');
      expect(config.accountDisabledTemplateId).toBe('account-disabled-template');
    });

    it('should handle mixed optional and required fields', () => {
      stubEnv({
        ...baseEnv,
        MAGIC_LOGIN_TEMPLATE_ID: 'magic-template',
        PASSWORD_RESET_TEMPLATE_ID: 'reset-template',
      });
      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('magic-template');
      expect(config.passwordResetTemplateId).toBe('reset-template');
      expect(config.loginNotificationTemplateId).toBeNull();
      expect(config.passwordChangeTemplateId).toBeNull();
      expect(config.accountReenabledTemplateId).toBeNull();
      expect(config.accountDisabledTemplateId).toBeNull();
    });

    it('should preserve empty string values for optional fields', () => {
      stubEnv({
        ...baseEnv,
        MAGIC_LOGIN_TEMPLATE_ID: '',
        PASSWORD_RESET_TEMPLATE_ID: '',
      });
      const config = getExternalauthConfig();

      // The ?? operator only treats null and undefined as nullish, so empty strings remain unchanged
      expect(config.magicLoginTemplateId).toBe('');
      expect(config.passwordResetTemplateId).toBe('');
    });
  });

  describe('missing required fields', () => {
    it('should throw ConfigurationError when EXTERNALAUTH_BASE_URL is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_BASE_URL'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_CLIENT_ID is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_CLIENT_ID'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_ID is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_CLIENT_SECRET is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_CLIENT_SECRET'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_SECRET is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_REDIRECT_URI is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_REDIRECT_URI'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_REDIRECT_URI is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_API_KEY is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_API_KEY'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_API_KEY is required');
    });

    it('should throw ConfigurationError when EXTERNALAUTH_SUPER_KEY is missing', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_SUPER_KEY'));

      expect(() => getExternalauthConfig()).toThrow(ConfigurationError);
      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_SUPER_KEY is required');
    });

    it('should throw on first missing required field in validation order', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_BASE_URL', 'EXTERNALAUTH_CLIENT_ID', 'EXTERNALAUTH_CLIENT_SECRET'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });
  });

  describe('edge cases', () => {
    it('should handle whitespace in required fields', () => {
      stubEnv({
        ...baseEnv,
        EXTERNALAUTH_BASE_URL: '  https://auth.example.com  ',
        EXTERNALAUTH_CLIENT_ID: '  client-id  ',
      });
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('  https://auth.example.com  ');
      expect(config.clientId).toBe('  client-id  ');
    });

    it('should handle special characters in configuration values', () => {
      stubEnv({
        ...baseEnv,
        EXTERNALAUTH_CLIENT_SECRET: 'secret!@#$%^&*()_+-=[]{}|;:,.<>?',
        EXTERNALAUTH_API_KEY: 'key~`\\"\'/',
      });
      const config = getExternalauthConfig();

      expect(config.clientSecret).toBe('secret!@#$%^&*()_+-=[]{}|;:,.<>?');
      expect(config.apiKey).toBe('key~`\\"\'/');
    });

    it('should handle very long values', () => {
      const longValue = 'a'.repeat(1000);
      stubEnv({
        ...baseEnv,
        EXTERNALAUTH_CLIENT_SECRET: longValue,
      });
      const config = getExternalauthConfig();

      expect(config.clientSecret).toBe(longValue);
      expect(config.clientSecret.length).toBe(1000);
    });

    it('should handle URLs with various protocols and paths', () => {
      stubEnv({
        ...baseEnv,
        EXTERNALAUTH_BASE_URL: 'http://localhost:3000/auth/v1',
        EXTERNALAUTH_REDIRECT_URI: 'https://app.example.com:8080/callback?state=123',
      });
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('http://localhost:3000/auth/v1');
      expect(config.redirectUri).toBe('https://app.example.com:8080/callback?state=123');
    });

    it('should handle unicode characters in template IDs', () => {
      stubEnv({
        ...baseEnv,
        MAGIC_LOGIN_TEMPLATE_ID: 'template-魔法-登录-🔐',
      });
      const config = getExternalauthConfig();

      expect(config.magicLoginTemplateId).toBe('template-魔法-登录-🔐');
    });
  });

  describe('configuration object structure', () => {
    it('should return an object with all expected properties', () => {
      stubEnv(baseEnv);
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
      stubEnv(baseEnv);
      const config1 = getExternalauthConfig();
      const config2 = getExternalauthConfig();

      expect(config1).not.toBe(config2);
      expect(config1).toEqual(config2);
    });

    it('should not expose process.env object directly', () => {
      stubEnv(baseEnv);
      const config = getExternalauthConfig();

      expect(config).not.toBe(process.env);
      expect(config).not.toHaveProperty('PATH');
      expect(config).not.toHaveProperty('HOME');
    });
  });

  describe('multiple invocations', () => {
    it('should return consistent results on multiple calls', () => {
      stubEnv(baseEnv);
      const config1 = getExternalauthConfig();
      const config2 = getExternalauthConfig();
      const config3 = getExternalauthConfig();

      expect(config1).toEqual(config2);
      expect(config2).toEqual(config3);
    });

    it('should reflect environment changes between calls', () => {
      stubEnv(baseEnv);
      const config1 = getExternalauthConfig();
      expect(config1.baseUrl).toBe('https://auth.example.com');

      stubEnv({
        ...baseEnv,
        EXTERNALAUTH_BASE_URL: 'https://new-auth.example.com',
      });

      const config2 = getExternalauthConfig();
      expect(config2.baseUrl).toBe('https://new-auth.example.com');
    });
  });

  describe('type safety', () => {
    it('should return config with correct property types', () => {
      stubEnv(baseEnv);
      const config = getExternalauthConfig();

      expect(typeof config.baseUrl).toBe('string');
      expect(typeof config.clientId).toBe('string');
      expect(typeof config.clientSecret).toBe('string');
      expect(typeof config.redirectUri).toBe('string');
      expect(typeof config.apiKey).toBe('string');
      expect(typeof config.superKey).toBe('string');
    });

    it('should have null or string for optional template IDs', () => {
      stubEnv(baseEnv);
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
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_BASE_URL', 'EXTERNALAUTH_CLIENT_ID'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_BASE_URL is required');
    });

    it('should validate EXTERNALAUTH_CLIENT_ID second', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_CLIENT_ID', 'EXTERNALAUTH_CLIENT_SECRET'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_ID is required');
    });

    it('should validate EXTERNALAUTH_CLIENT_SECRET third', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_CLIENT_SECRET', 'EXTERNALAUTH_REDIRECT_URI'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_CLIENT_SECRET is required');
    });

    it('should validate EXTERNALAUTH_REDIRECT_URI fourth', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_REDIRECT_URI', 'EXTERNALAUTH_API_KEY'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_REDIRECT_URI is required');
    });

    it('should validate EXTERNALAUTH_API_KEY fifth', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_API_KEY', 'EXTERNALAUTH_SUPER_KEY'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_API_KEY is required');
    });

    it('should validate EXTERNALAUTH_SUPER_KEY last', () => {
      stubEnv(omitKeys(baseEnv, 'EXTERNALAUTH_SUPER_KEY'));

      expect(() => getExternalauthConfig()).toThrow('EXTERNALAUTH_SUPER_KEY is required');
    });
  });

  describe('real-world scenarios', () => {
    it('should handle production-like configuration', () => {
      stubEnv({
        EXTERNALAUTH_BASE_URL: 'https://auth.production.company.com',
        EXTERNALAUTH_CLIENT_ID: 'prod-client-a1b2c3d4',
        EXTERNALAUTH_CLIENT_SECRET: 'prod-secret-x9y8z7w6v5u4t3s2r1',
        EXTERNALAUTH_REDIRECT_URI: 'https://app.production.company.com/auth/callback',
        EXTERNALAUTH_API_KEY: 'prod-api-key-abcdef123456',
        EXTERNALAUTH_SUPER_KEY: 'prod-super-key-xyz789',
        MAGIC_LOGIN_TEMPLATE_ID: 'template_magic_login_v2',
        PASSWORD_RESET_TEMPLATE_ID: 'template_password_reset_v2',
      });
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('https://auth.production.company.com');
      expect(config.clientId).toBe('prod-client-a1b2c3d4');
      expect(config.magicLoginTemplateId).toBe('template_magic_login_v2');
      expect(config.passwordResetTemplateId).toBe('template_password_reset_v2');
    });

    it('should handle development-like configuration', () => {
      stubEnv({
        EXTERNALAUTH_BASE_URL: 'http://localhost:8080',
        EXTERNALAUTH_CLIENT_ID: 'dev-client',
        EXTERNALAUTH_CLIENT_SECRET: 'dev-secret',
        EXTERNALAUTH_REDIRECT_URI: 'http://localhost:3000/callback',
        EXTERNALAUTH_API_KEY: 'dev-api-key',
        EXTERNALAUTH_SUPER_KEY: 'dev-super-key',
      });
      const config = getExternalauthConfig();

      expect(config.baseUrl).toBe('http://localhost:8080');
      expect(config.clientId).toBe('dev-client');
      expect(config.redirectUri).toBe('http://localhost:3000/callback');
    });

    it('should handle staging environment configuration', () => {
      stubEnv({
        EXTERNALAUTH_BASE_URL: 'https://auth.staging.company.com',
        EXTERNALAUTH_CLIENT_ID: 'staging-client-id',
        EXTERNALAUTH_CLIENT_SECRET: 'staging-client-secret',
        EXTERNALAUTH_REDIRECT_URI: 'https://app.staging.company.com/callback',
        EXTERNALAUTH_API_KEY: 'staging-api-key',
        EXTERNALAUTH_SUPER_KEY: 'staging-super-key',
        MAGIC_LOGIN_TEMPLATE_ID: 'staging_magic_login',
        LOGIN_NOTIFICATION_TEMPLATE_ID: 'staging_login_notification',
        PASSWORD_RESET_TEMPLATE_ID: 'staging_password_reset',
        PASSWORD_CHANGE_TEMPLATE_ID: 'staging_password_change',
        ACCOUNT_REENABLED_TEMPLATE_ID: 'staging_account_reenabled',
        ACCOUNT_DISABLED_TEMPLATE_ID: 'staging_account_disabled',
      });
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
