import { ConfigurationError } from '@intterra/errors';

/**
 * Environment configuration module for Attachment Service.
 * Consolidates all environment variable access into a single testable module.
 */

interface EnvironmentConfig {
  // Server Configuration
  port: number;
  nodeEnv: string;

  // Database Configuration
  pgConnectionString: string;

  // JWT Configuration
  jwtSecret: string;

  // Azure Blob Storage Configuration
  azureStorageAccountName?: string;
  azureStorageContainerName: string;
  azureStorageConnectionString?: string;

  // Authorization Configuration
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string;

  // File Upload Configuration
  maxFileSize: number;
  allowedFileTypes: string[];

  // Download URL Configuration
  defaultDownloadUrlExpiry: number;
  maxDownloadUrlExpiry: number;

  // CORS Configuration
  allowedOrigins: string[];

  // Logging
  logLevel: string;
}

/**
 * Loads and validates environment variables.
 * Throws ConfigurationError if required variables are missing or invalid.
 */
export function loadEnvironment(): EnvironmentConfig {
  // Required variables
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    throw new ConfigurationError('JWT_SECRET must be set');
  }

  const pgConnectionString = process.env.PG_CONNECTION_STRING?.trim();
  if (!pgConnectionString) {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }

  const azureStorageContainerName = process.env.AZURE_STORAGE_CONTAINER_NAME?.trim() || 'attachments';

  // Parse port with validation
  const port = parseInt(process.env.PORT || '3004', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT: ${process.env.PORT}`);
  }

  // Parse file size with validation
  const maxFileSize = parseInt(process.env.MAX_FILE_SIZE || '104857600', 10);
  if (isNaN(maxFileSize) || maxFileSize < 1) {
    throw new ConfigurationError(`Invalid MAX_FILE_SIZE: ${process.env.MAX_FILE_SIZE}`);
  }

  // Parse allowed file types
  const allowedFileTypesRaw = process.env.ALLOWED_FILE_TYPES?.trim();
  const allowedFileTypes = allowedFileTypesRaw
    ? allowedFileTypesRaw.split(',').map((t) => t.trim()).filter(Boolean)
    : [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/gif',
        'text/plain',
        'application/json',
      ];

  // Parse download URL expiry settings
  const defaultDownloadUrlExpiry = parseInt(
    process.env.DEFAULT_DOWNLOAD_URL_EXPIRY || '3600',
    10,
  );
  if (isNaN(defaultDownloadUrlExpiry) || defaultDownloadUrlExpiry < 60) {
    throw new ConfigurationError(
      `Invalid DEFAULT_DOWNLOAD_URL_EXPIRY: ${process.env.DEFAULT_DOWNLOAD_URL_EXPIRY}`,
    );
  }

  const maxDownloadUrlExpiry = parseInt(process.env.MAX_DOWNLOAD_URL_EXPIRY || '86400', 10);
  if (isNaN(maxDownloadUrlExpiry) || maxDownloadUrlExpiry < defaultDownloadUrlExpiry) {
    throw new ConfigurationError(
      `Invalid MAX_DOWNLOAD_URL_EXPIRY: ${process.env.MAX_DOWNLOAD_URL_EXPIRY}`,
    );
  }

  // Parse CORS origins
  const rawOrigins = process.env.ALLOWED_ORIGINS?.trim() ?? '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  // Parse authorization settings
  const casbinIgnoreAuthorization =
    (process.env.CASBIN_IGNORE_AUTHORIZATION?.trim() ?? 'true') === 'true';

  return {
    // Server Configuration
    port,
    nodeEnv: process.env.NODE_ENV?.trim() || 'development',

    // Database Configuration
    pgConnectionString,

    // JWT Configuration
    jwtSecret,

    // Azure Blob Storage Configuration
    azureStorageAccountName: process.env.AZURE_STORAGE_ACCOUNT_NAME?.trim(),
    azureStorageContainerName,
    azureStorageConnectionString: process.env.AZURE_STORAGE_CONNECTION_STRING?.trim(),

    // Authorization Configuration
    casbinIgnoreAuthorization,
    casbinRedis: process.env.CASBIN_REDIS?.trim(),

    // File Upload Configuration
    maxFileSize,
    allowedFileTypes,

    // Download URL Configuration
    defaultDownloadUrlExpiry,
    maxDownloadUrlExpiry,

    // CORS Configuration
    allowedOrigins,

    // Logging
    logLevel: process.env.LOG_LEVEL?.trim() || 'info',
  };
}

// Create a singleton instance for use throughout the application
let environmentInstance: EnvironmentConfig | null = null;

/**
 * Get the environment configuration.
 * Loads configuration on first call and caches for subsequent calls.
 */
export function getEnvironment(): EnvironmentConfig {
  if (!environmentInstance) {
    environmentInstance = loadEnvironment();
  }
  return environmentInstance;
}

/**
 * Reset the environment configuration cache.
 * Useful for testing to reload configuration between tests.
 */
export function resetEnvironment(): void {
  environmentInstance = null;
}
