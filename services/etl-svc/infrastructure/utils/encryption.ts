/**
 * Encryption/Decryption Utility
 *
 * Provides secure encryption for sensitive data like credentials.
 * Uses AES-256-GCM for encryption.
 */

import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SENSITIVE_FIELDS = [
  'password',
  'token',
  'apiKey',
  'clientSecret',
  'secretAccessKey',
  'accountKey',
  'sasToken',
  'connectionString',
  'privateKey',
];

/**
 * Derive a key from the encryption key using SHA-256
 */
function deriveKey(key: string): Buffer {
  return createHash('sha256').update(key).digest();
}

/**
 * Encrypt a string value
 */
export function encrypt(text: string, encryptionKey: string): string {
  try {
    const key = deriveKey(encryptionKey);
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    // Format: iv:authTag:encrypted
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  } catch (error) {
    throw new Error(`Encryption failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Decrypt an encrypted string value
 */
export function decrypt(encryptedText: string, encryptionKey: string): string {
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted data format');
    }

    const [ivHex, authTagHex, encrypted] = parts;
    const key = deriveKey(encryptionKey);
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch (error) {
    throw new Error(`Decryption failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Encrypt credentials object - encrypts password fields
 */
export function encryptCredentials<T extends Record<string, unknown>>(credentials: T, encryptionKey: string): T {
  try {
    const encrypted: Record<string, unknown> = { ...credentials };

    for (const field of SENSITIVE_FIELDS) {
      if (field in encrypted && typeof encrypted[field] === 'string') {
        const value = encrypted[field] as string;
        encrypted[field] = encrypt(value, encryptionKey);
      }
    }

    return encrypted as T;
  } catch (error) {
    throw new Error(`Failed to encrypt credentials: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Decrypt credentials object - decrypts password fields
 */
export function decryptCredentials<T extends Record<string, unknown>>(
  encryptedCredentials: T,
  encryptionKey: string,
): T {
  try {
    const decrypted: Record<string, unknown> = { ...encryptedCredentials };

    for (const field of SENSITIVE_FIELDS) {
      if (field in decrypted && typeof decrypted[field] === 'string') {
        const value = decrypted[field] as string;
        // Only decrypt if it looks like encrypted data (has : separators)
        if (value.includes(':')) {
          decrypted[field] = decrypt(value, encryptionKey);
        }
      }
    }

    return decrypted as T;
  } catch (error) {
    throw new Error(`Failed to decrypt credentials: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Encrypt data source config credentials
 */
export function encryptConfigCredentials<T extends Record<string, unknown> | null | undefined>(
  config: T,
  encryptionKey: string,
): T {
  if (config == null || typeof config !== 'object' || !('credentials' in config) || config.credentials == null) {
    return config;
  }

  const encryptedCreds = encryptCredentials(config.credentials as Record<string, unknown>, encryptionKey);
  return {
    ...config,
    credentials: encryptedCreds,
  } as T;
}

/**
 * Decrypt data source config credentials
 */
export function decryptConfigCredentials<T extends Record<string, unknown> | null | undefined>(
  config: T,
  encryptionKey: string,
): T {
  if (config == null || typeof config !== 'object' || !('credentials' in config) || config.credentials == null) {
    return config;
  }

  const decryptedCreds = decryptCredentials(config.credentials as Record<string, unknown>, encryptionKey);
  return {
    ...config,
    credentials: decryptedCreds,
  } as T;
}

/**
 * Encrypt database config (password is a direct field, not in credentials object)
 */
export function encryptDatabaseConfig<T extends Record<string, unknown> | null | undefined>(
  config: T,
  encryptionKey: string,
): T {
  if (config == null || typeof config !== 'object' || !('password' in config) || typeof config.password !== 'string') {
    return config;
  }

  const encryptedPassword = encrypt(config.password, encryptionKey);
  return {
    ...config,
    password: encryptedPassword,
  } as T;
}

/**
 * Decrypt database config (password is a direct field, not in credentials object)
 */
export function decryptDatabaseConfig<T extends Record<string, unknown> | null | undefined>(
  config: T,
  encryptionKey: string,
): T {
  if (config == null || typeof config !== 'object' || !('password' in config) || typeof config.password !== 'string') {
    return config;
  }

  // Only decrypt if it looks like encrypted data
  if (!config.password.includes(':')) {
    return config;
  }

  const decryptedPassword = decrypt(config.password, encryptionKey);
  return {
    ...config,
    password: decryptedPassword,
  } as T;
}
