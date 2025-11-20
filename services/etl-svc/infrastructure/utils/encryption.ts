/**
 * Encryption/Decryption Utility
 *
 * Provides secure encryption for sensitive data like credentials.
 * Uses AES-256-GCM for encryption.
 */

import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';
import { Effect } from 'effect';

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
export function encrypt(text: string, encryptionKey: string): Effect.Effect<string, Error> {
  return Effect.try({
    try: () => {
      const key = deriveKey(encryptionKey);
      const iv = randomBytes(IV_LENGTH);
      const cipher = createCipheriv(ALGORITHM, key, iv);

      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      const authTag = cipher.getAuthTag();

      // Format: iv:authTag:encrypted
      return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
    },
    catch: error => new Error(`Encryption failed: ${error}`),
  });
}

/**
 * Decrypt an encrypted string value
 */
export function decrypt(encryptedText: string, encryptionKey: string): Effect.Effect<string, Error> {
  return Effect.try({
    try: () => {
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
    },
    catch: error => new Error(`Decryption failed: ${error}`),
  });
}

/**
 * Encrypt credentials object - encrypts password fields
 */
export function encryptCredentials<T extends Record<string, unknown>>(
  credentials: T,
  encryptionKey: string,
): Effect.Effect<T, Error> {
  return Effect.promise(async () => {
    const encrypted: any = { ...credentials };

    for (const field of SENSITIVE_FIELDS) {
      if (field in encrypted && typeof encrypted[field] === 'string') {
        const value = encrypted[field] as string;
        encrypted[field] = await Effect.runPromise(encrypt(value, encryptionKey));
      }
    }

    return encrypted as T;
  }).pipe(Effect.mapError(error => new Error(`Failed to encrypt credentials: ${error}`)));
}

/**
 * Decrypt credentials object - decrypts password fields
 */
export function decryptCredentials<T extends Record<string, unknown>>(
  encryptedCredentials: T,
  encryptionKey: string,
): Effect.Effect<T, Error> {
  return Effect.promise(async () => {
    const decrypted: any = { ...encryptedCredentials };

    for (const field of SENSITIVE_FIELDS) {
      if (field in decrypted && typeof decrypted[field] === 'string') {
        const value = decrypted[field] as string;
        // Only decrypt if it looks like encrypted data (has : separators)
        if (value.includes(':')) {
          decrypted[field] = await Effect.runPromise(decrypt(value, encryptionKey));
        }
      }
    }

    return decrypted as T;
  }).pipe(Effect.mapError(error => new Error(`Failed to decrypt credentials: ${error}`)));
}

/**
 * Encrypt data source config credentials
 */
export function encryptConfigCredentials(
  config:
    | {
        credentials?: Record<string, unknown>;
      }
    | null
    | undefined,
  encryptionKey: string,
): Effect.Effect<typeof config, Error> {
  if (!config?.credentials) {
    return Effect.succeed(config);
  }

  return Effect.gen(function* (_) {
    const encryptedCreds = yield* _(encryptCredentials(config.credentials!, encryptionKey));
    return {
      ...config,
      credentials: encryptedCreds,
    };
  });
}

/**
 * Decrypt data source config credentials
 */
export function decryptConfigCredentials(
  config:
    | {
        credentials?: Record<string, unknown>;
      }
    | null
    | undefined,
  encryptionKey: string,
): Effect.Effect<typeof config, Error> {
  if (!config?.credentials) {
    return Effect.succeed(config);
  }

  return Effect.gen(function* (_) {
    const decryptedCreds = yield* _(decryptCredentials(config.credentials!, encryptionKey));
    return {
      ...config,
      credentials: decryptedCreds,
    };
  });
}

/**
 * Async version for direct config encryption (for repository use)
 * Handles configs with a credentials sub-object
 */
export async function encryptConfigCredentialsAsync<T extends { credentials?: Record<string, unknown> } | null | undefined>(
  config: T,
  encryptionKey: string,
): Promise<T> {
  if (!config || !config.credentials) {
    return config;
  }

  const result = await Effect.runPromise(encryptConfigCredentials(config as any, encryptionKey));
  return result as T;
}

/**
 * Async version for direct config decryption (for repository use)
 * Handles configs with a credentials sub-object
 */
export async function decryptConfigCredentialsAsync<T extends { credentials?: Record<string, unknown> } | null | undefined>(
  config: T,
  encryptionKey: string,
): Promise<T> {
  if (!config || !config.credentials) {
    return config;
  }

  const result = await Effect.runPromise(decryptConfigCredentials(config as any, encryptionKey));
  return result as T;
}

/**
 * Encrypt database config (password is a direct field, not in credentials object)
 */
export async function encryptDatabaseConfigAsync<T extends { password?: string } | null | undefined>(
  config: T,
  encryptionKey: string,
): Promise<T> {
  if (!config || !config.password) {
    return config;
  }

  const encryptedPassword = await Effect.runPromise(encrypt(config.password, encryptionKey));
  return {
    ...config,
    password: encryptedPassword,
  };
}

/**
 * Decrypt database config (password is a direct field, not in credentials object)
 */
export async function decryptDatabaseConfigAsync<T extends { password?: string } | null | undefined>(
  config: T,
  encryptionKey: string,
): Promise<T> {
  if (!config || !config.password) {
    return config;
  }

  // Only decrypt if it looks like encrypted data
  if (!config.password.includes(':')) {
    return config;
  }

  const decryptedPassword = await Effect.runPromise(decrypt(config.password, encryptionKey));
  return {
    ...config,
    password: decryptedPassword,
  };
}
