import { describe, it, expect, beforeEach } from 'vitest';
import {
  encrypt,
  decrypt,
  encryptCredentials,
  decryptCredentials,
  encryptConfigCredentials,
  decryptConfigCredentials,
  encryptDatabaseConfig,
  decryptDatabaseConfig,
} from './encryption';

describe('Encryption Utils', () => {
  const TEST_ENCRYPTION_KEY = 'test-encryption-key-32-characters-long';
  const TEST_TEXT = 'sensitive-password-123';
  const TEST_LONG_TEXT = 'very-long-sensitive-text-with-special-characters-!@#$%^&*()_+-=[]{}|;:,.<>?';

  describe('encrypt', () => {
    it('should encrypt a string successfully', () => {
      const encrypted = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      
      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe('string');
      expect(encrypted).not.toBe(TEST_TEXT);
      expect(encrypted.split(':')).toHaveLength(3); // Format: iv:authTag:encrypted
    });

    it('should produce different encrypted values for the same input (due to random IV)', () => {
      const encrypted1 = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      const encrypted2 = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      
      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should encrypt long text successfully', () => {
      const encrypted = encrypt(TEST_LONG_TEXT, TEST_ENCRYPTION_KEY);
      
      expect(encrypted).toBeDefined();
      expect(encrypted).not.toBe(TEST_LONG_TEXT);
    });

    it('should encrypt with any valid encryption key', () => {
      // Empty string is a valid key (will be hashed), so this test just verifies it works
      const encrypted = encrypt(TEST_TEXT, '');
      
      expect(encrypted).toBeDefined();
      expect(encrypted.split(':')).toHaveLength(3);
    });
  });

  describe('decrypt', () => {
    it('should decrypt an encrypted string successfully', () => {
      const encrypted = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      const decrypted = decrypt(encrypted, TEST_ENCRYPTION_KEY);
      
      expect(decrypted).toBe(TEST_TEXT);
    });

    it('should decrypt long text successfully', () => {
      const encrypted = encrypt(TEST_LONG_TEXT, TEST_ENCRYPTION_KEY);
      const decrypted = decrypt(encrypted, TEST_ENCRYPTION_KEY);
      
      expect(decrypted).toBe(TEST_LONG_TEXT);
    });

    it('should throw error for invalid encrypted data format', () => {
      expect(() => decrypt('invalid-format', TEST_ENCRYPTION_KEY)).toThrow('Invalid encrypted data format');
    });

    it('should throw error for malformed encrypted data (not enough parts)', () => {
      expect(() => decrypt('part1:part2', TEST_ENCRYPTION_KEY)).toThrow('Invalid encrypted data format');
    });

    it('should throw error for malformed encrypted data (too many parts)', () => {
      expect(() => decrypt('part1:part2:part3:part4', TEST_ENCRYPTION_KEY)).toThrow('Decryption failed');
    });

    it('should throw error if decrypting with wrong key', () => {
      const encrypted = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      
      expect(() => decrypt(encrypted, 'wrong-key')).toThrow('Decryption failed');
    });

    it('should throw error if auth tag verification fails', () => {
      const encrypted = encrypt(TEST_TEXT, TEST_ENCRYPTION_KEY);
      const parts = encrypted.split(':');
      const tamperedEncrypted = `${parts[0]}:${parts[1]}:tampered${parts[2]}`;
      
      expect(() => decrypt(tamperedEncrypted, TEST_ENCRYPTION_KEY)).toThrow('Decryption failed');
    });
  });

  describe('encryptCredentials', () => {
    it('should encrypt password field in credentials object', async () => {
      const credentials = {
        username: 'testuser',
        password: 'secret123',
        other: 'data',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted.username).toBe('testuser');
      expect(encrypted.other).toBe('data');
      expect(encrypted.password).not.toBe('secret123');
      expect(typeof encrypted.password).toBe('string');
      expect((encrypted.password as string).split(':')).toHaveLength(3);
    });

    it('should encrypt multiple sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        password: 'secret123',
        token: 'bearer-token-xyz',
        apiKey: 'api-key-abc',
        other: 'data',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted.username).toBe('testuser');
      expect(encrypted.other).toBe('data');
      expect(encrypted.password).not.toBe('secret123');
      expect(encrypted.token).not.toBe('bearer-token-xyz');
      expect(encrypted.apiKey).not.toBe('api-key-abc');
    });

    it('should not encrypt non-sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        email: 'test@example.com',
        role: 'admin',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted).toEqual(credentials);
    });

    it('should handle credentials without sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        other: 'data',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted).toEqual(credentials);
    });

    it('should not encrypt non-string sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        password: 12345 as unknown as string, // Testing runtime behavior
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted.password).toBe(12345);
    });

    it('should encrypt all predefined sensitive fields', async () => {
      const credentials = {
        password: 'pass',
        token: 'tok',
        apiKey: 'key',
        clientSecret: 'secret',
        secretAccessKey: 'access',
        accountKey: 'account',
        sasToken: 'sas',
        connectionString: 'conn',
        privateKey: 'priv',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(encrypted.password).not.toBe('pass');
      expect(encrypted.token).not.toBe('tok');
      expect(encrypted.apiKey).not.toBe('key');
      expect(encrypted.clientSecret).not.toBe('secret');
      expect(encrypted.secretAccessKey).not.toBe('access');
      expect(encrypted.accountKey).not.toBe('account');
      expect(encrypted.sasToken).not.toBe('sas');
      expect(encrypted.connectionString).not.toBe('conn');
      expect(encrypted.privateKey).not.toBe('priv');
    });
  });

  describe('decryptCredentials', () => {
    it('should decrypt encrypted credentials', async () => {
      const credentials = {
        username: 'testuser',
        password: 'secret123',
        other: 'data',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptCredentials(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(credentials);
    });

    it('should decrypt multiple sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        password: 'secret123',
        token: 'bearer-token-xyz',
        apiKey: 'api-key-abc',
        other: 'data',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptCredentials(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(credentials);
    });

    it('should not attempt to decrypt non-encrypted string values', async () => {
      const credentials = {
        username: 'testuser',
        password: 'plaintext-password-without-colons',
      };

      const decrypted = await decryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(decrypted.password).toBe('plaintext-password-without-colons');
    });

    it('should handle credentials without sensitive fields', async () => {
      const credentials = {
        username: 'testuser',
        other: 'data',
      };

      const decrypted = await decryptCredentials(credentials, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(credentials);
    });
  });

  describe('encryptConfigCredentials', () => {
    it('should encrypt credentials in config object', async () => {
      const config = {
        host: 'example.com',
        port: 443,
        credentials: {
          username: 'testuser',
          password: 'secret123',
        },
      };

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(encrypted.host).toBe('example.com');
      expect(encrypted.port).toBe(443);
      expect(encrypted.credentials?.username).toBe('testuser');
      expect(encrypted.credentials?.password).not.toBe('secret123');
    });

    it('should handle config without credentials', async () => {
      const config = {
        host: 'example.com',
        port: 443,
      };

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toEqual(config);
    });

    it('should handle null config', async () => {
      const config = null;

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toBeNull();
    });

    it('should handle undefined config', async () => {
      const config = undefined;

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toBeUndefined();
    });

    it('should handle config with empty credentials object', async () => {
      const config = {
        host: 'example.com',
        credentials: {},
      };

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toEqual(config);
    });
  });

  describe('decryptConfigCredentials', () => {
    it('should decrypt credentials in config object', async () => {
      const config = {
        host: 'example.com',
        port: 443,
        credentials: {
          username: 'testuser',
          password: 'secret123',
        },
      };

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptConfigCredentials(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(config);
    });

    it('should handle config without credentials', async () => {
      const config = {
        host: 'example.com',
        port: 443,
      };

      const decrypted = await decryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(config);
    });

    it('should handle null config', async () => {
      const config = null;

      const decrypted = await decryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBeNull();
    });

    it('should handle undefined config', async () => {
      const config = undefined;

      const decrypted = await decryptConfigCredentials(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBeUndefined();
    });
  });

  describe('encryptDatabaseConfig', () => {
    it('should encrypt password in database config', async () => {
      const config = {
        host: 'localhost',
        port: 5432,
        database: 'testdb',
        username: 'testuser',
        password: 'dbpassword123',
      };

      const encrypted = await encryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(encrypted.host).toBe('localhost');
      expect(encrypted.port).toBe(5432);
      expect(encrypted.database).toBe('testdb');
      expect(encrypted.username).toBe('testuser');
      expect(encrypted.password).not.toBe('dbpassword123');
      expect((encrypted.password as string).split(':')).toHaveLength(3);
    });

    it('should handle config without password', async () => {
      const config = {
        host: 'localhost',
        port: 5432,
        database: 'testdb',
      };

      const encrypted = await encryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toEqual(config);
    });

    it('should handle null config', async () => {
      const config = null;

      const encrypted = await encryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toBeNull();
    });

    it('should handle undefined config', async () => {
      const config = undefined;

      const encrypted = await encryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(encrypted).toBeUndefined();
    });
  });

  describe('decryptDatabaseConfig', () => {
    it('should decrypt password in database config', async () => {
      const config = {
        host: 'localhost',
        port: 5432,
        database: 'testdb',
        username: 'testuser',
        password: 'dbpassword123',
      };

      const encrypted = await encryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptDatabaseConfig(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(config);
    });

    it('should not decrypt plaintext password without colons', async () => {
      const config = {
        host: 'localhost',
        password: 'plaintextpassword',
      };

      const decrypted = await decryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(decrypted.password).toBe('plaintextpassword');
    });

    it('should handle config without password', async () => {
      const config = {
        host: 'localhost',
        port: 5432,
      };

      const decrypted = await decryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(config);
    });

    it('should handle null config', async () => {
      const config = null;

      const decrypted = await decryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBeNull();
    });

    it('should handle undefined config', async () => {
      const config = undefined;

      const decrypted = await decryptDatabaseConfig(config, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('should handle empty string encryption/decryption', () => {
      const encrypted = encrypt('', TEST_ENCRYPTION_KEY);
      const decrypted = decrypt(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBe('');
    });

    it('should handle special characters in text', () => {
      const specialText = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`"\' \n\t';
      const encrypted = encrypt(specialText, TEST_ENCRYPTION_KEY);
      const decrypted = decrypt(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBe(specialText);
    });

    it('should handle unicode characters', () => {
      const unicodeText = '你好世界 🌍 مرحبا العالم';
      const encrypted = encrypt(unicodeText, TEST_ENCRYPTION_KEY);
      const decrypted = decrypt(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toBe(unicodeText);
    });

    it('should use different derived keys for different encryption keys', () => {
      const text = 'test';
      const encrypted1 = encrypt(text, 'key1');
      const encrypted2 = encrypt(text, 'key2');

      // Should not be able to decrypt with wrong key
      expect(() => decrypt(encrypted1, 'key2')).toThrow();
      expect(() => decrypt(encrypted2, 'key1')).toThrow();
    });
  });

  describe('round-trip encryption', () => {
    it('should successfully encrypt and decrypt complex credentials object', async () => {
      const credentials = {
        username: 'admin',
        password: 'super-secret-password',
        token: 'bearer-token-12345',
        apiKey: 'api-key-abcdef',
        clientSecret: 'oauth-client-secret',
        secretAccessKey: 'aws-secret-access-key',
        accountKey: 'azure-account-key',
        sasToken: 'azure-sas-token',
        connectionString: 'Server=localhost;Database=test;User=sa;Password=pass;',
        privateKey: '-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBg...\n-----END PRIVATE KEY-----',
        nonSensitive: 'this should not be encrypted',
        email: 'user@example.com',
      };

      const encrypted = await encryptCredentials(credentials, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptCredentials(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(credentials);
    });

    it('should successfully encrypt and decrypt complex config object', async () => {
      const config = {
        type: 'database',
        host: 'localhost',
        port: 5432,
        database: 'production',
        credentials: {
          username: 'dbuser',
          password: 'dbpassword123',
          connectionString: 'Server=localhost;Database=prod;User=admin;Password=secret;',
        },
        options: {
          ssl: true,
          timeout: 30000,
        },
      };

      const encrypted = await encryptConfigCredentials(config, TEST_ENCRYPTION_KEY);
      const decrypted = await decryptConfigCredentials(encrypted, TEST_ENCRYPTION_KEY);

      expect(decrypted).toEqual(config);
    });
  });
});
