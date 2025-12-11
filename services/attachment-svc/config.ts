import { ConfigurationError } from '@intterra/errors';
import type { IntterraOpenAPIOptions } from '@intterra/http';
import { getOpenApiInfoFromEnv } from '@intterra/http';

/**
 * Environment configuration module for Attachment Service.
 * Consolidates all environment variable access into a single testable module.
 */

/**
 * Strongly typed interface representing all supported environment variables.
 * This provides a clear reference for all environment variables the service expects.
 */
export interface EnvironmentVariables {
  // Server Configuration
  /** Server port (default: 3000) */
  PORT?: string;
  /** Node environment: development, production, test (default: development) */
  NODE_ENV?: string;

  // Database Configuration
  /** PostgreSQL connection string (required) */
  PG_CONNECTION_STRING: string;

  // JWT Configuration
  /** JWT secret for token validation (required) */
  JWT_SECRET: string;

  // Azure Blob Storage Configuration
  /** Azure Storage account name (required) */
  AZURE_STORAGE_ACCOUNT_NAME: string;
  /** Azure Storage container name (default: attachments) */
  AZURE_STORAGE_CONTAINER_NAME?: string;
  /** Azure Storage connection string (optional, for local development) */
  AZURE_STORAGE_CONNECTION_STRING?: string;
  /** Use mock Azure Storage for testing (default: false) */
  AZURE_STORAGE_USE_MOCK?: string;

  // Authorization Configuration
  /** Ignore authorization checks (default: true) */
  CASBIN_IGNORE_AUTHORIZATION?: string;
  /** Redis connection string for Casbin policy caching (optional) */
  CASBIN_REDIS?: string;

  // File Upload Configuration
  /** Maximum file size in bytes (default: 104857600 = 100MB) */
  MAX_FILE_SIZE?: string;
  /** Comma-separated list of allowed MIME types (default: pdf,jpeg,png,gif,txt,json) */
  ALLOWED_FILE_TYPES?: string;
  /** Comma-separated list of allowed file extensions (default: pdf,jpeg,jpg,png,gif,webp,txt,csv,json,xml,doc,docx,xls,xlsx,zip) */
  ALLOWED_FILE_EXTENSIONS?: string;

  // Download URL Configuration
  /** Default expiry time for download URLs in seconds (default: 3600 = 1 hour) */
  DEFAULT_DOWNLOAD_URL_EXPIRY?: string;
  /** Maximum expiry time for download URLs in seconds (default: 86400 = 24 hours) */
  MAX_DOWNLOAD_URL_EXPIRY?: string;

  // CORS Configuration
  /** Comma-separated list of allowed origins for CORS (optional) */
  ALLOWED_ORIGINS?: string;

  // Logging
  /** Log level: error, warn, info, debug, trace (default: info) */
  LOG_LEVEL?: string;
}

export type ServerConfiguration = {
  port: number;
  nodeEnv: string;
};

export type DatabaseConfiguration = {
  pgConnectionString: string;
};

export type JwtConfiguration = {
  jwtSecret: string;
};

export type AzureStorageConfiguration = {
  azureStorageAccountName?: string;
  azureStorageContainerName: string;
  azureStorageConnectionString?: string | undefined;
};

export type MockStorageConfiguration = {
  isMock: boolean;
};

export type StorageConfiguration =
  | { azure: AzureStorageConfiguration; mock?: never }
  | { azure?: never; mock: MockStorageConfiguration };

export type AuthorizationConfiguration = {
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string | undefined;
};

export type FileUploadConfiguration = {
  maxFileSize: number;
  allowedFileTypes: string[];
  allowedFileExtensions: string[];
};

export type DownloadUrlConfiguration = {
  defaultDownloadUrlExpiry: number;
  maxDownloadUrlExpiry: number;
};

export type CorsConfiguration = {
  allowedOrigins: string[];
};

export type LoggingConfiguration = {
  logLevel: string;
};

/**
 * Parsed and validated environment configuration used throughout the application.
 */
export interface ServiceConfig {
  // Server Configuration
  server: ServerConfiguration;

  // Database Configuration
  db: DatabaseConfiguration;

  // JWT Configuration
  jwt: JwtConfiguration;

  storage: StorageConfiguration;

  // Authorization Configuration
  auth: AuthorizationConfiguration;

  // File Upload Configuration
  fileUploads: FileUploadConfiguration;

  // Download URL Configuration
  downloadUrls: DownloadUrlConfiguration;

  // CORS Configuration
  cors: CorsConfiguration;

  // Logging
  logging: LoggingConfiguration;

  // OpenAPI Configuration
  openApi: IntterraOpenAPIOptions;
}

/**
 * Loads and validates environment variables.
 * Throws ConfigurationError if required variables are missing or invalid.
 */
export function loadEnvironment(): ServiceConfig {
  // Type-safe access to environment variables
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  // Required variables
  const jwtSecret = env.JWT_SECRET?.trim() ?? '';
  if (jwtSecret === '') {
    throw new ConfigurationError('JWT_SECRET must be set');
  }

  const pgConnectionString = env.PG_CONNECTION_STRING?.trim() ?? '';
  if (pgConnectionString === '') {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }

  const azureStorageContainerName = env.AZURE_STORAGE_CONTAINER_NAME?.trim() ?? 'attachments';
  if (azureStorageContainerName === '') {
    throw new ConfigurationError('AZURE_STORAGE_CONTAINER_NAME must be set');
  }

  const azureStorageAccountName = env.AZURE_STORAGE_ACCOUNT_NAME?.trim() ?? '';
  if (azureStorageAccountName === '') {
    throw new ConfigurationError('AZURE_STORAGE_ACCOUNT_NAME must be set');
  }

  const azureStorageUseMock = env.AZURE_STORAGE_USE_MOCK?.trim() === 'true';
  const storage =
    azureStorageUseMock === true
      ? { mock: { isMock: true } }
      : {
          azure: {
            azureStorageAccountName,
            azureStorageContainerName,
            azureStorageConnectionString: env.AZURE_STORAGE_CONNECTION_STRING?.trim(),
          },
        };

  // Parse port with validation
  const port = parseInt(env.PORT ?? '3000', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT: ${env.PORT}`);
  }

  // Parse file size with validation
  const maxFileSize = parseInt(env.MAX_FILE_SIZE ?? '104857600', 10);
  if (isNaN(maxFileSize) || maxFileSize < 1) {
    throw new ConfigurationError(`Invalid MAX_FILE_SIZE: ${env.MAX_FILE_SIZE}`);
  }

  // Parse allowed file types
  const allowedFileTypesRaw = env.ALLOWED_FILE_TYPES?.trim();
  const allowedFileTypes =
    allowedFileTypesRaw != null
      ? allowedFileTypesRaw
          .split(',')
          .map(t => t.trim())
          .filter(Boolean)
      : ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'text/plain', 'application/json'];

  // Parse allowed file extensions
  const allowedFileExtensionsRaw = env.ALLOWED_FILE_EXTENSIONS?.trim();
  const allowedFileExtensions =
    allowedFileExtensionsRaw != null
      ? allowedFileExtensionsRaw
          .split(',')
          .map(e => e.trim().toLowerCase())
          .filter(Boolean)
      : ['pdf', 'jpeg', 'jpg', 'png', 'gif', 'webp', 'txt', 'csv', 'json', 'xml', 'doc', 'docx', 'xls', 'xlsx', 'zip'];

  // Parse download URL expiry settings
  const defaultDownloadUrlExpiry = parseInt(env.DEFAULT_DOWNLOAD_URL_EXPIRY ?? '3600', 10);
  if (isNaN(defaultDownloadUrlExpiry) || defaultDownloadUrlExpiry < 60) {
    throw new ConfigurationError(`Invalid DEFAULT_DOWNLOAD_URL_EXPIRY: ${env.DEFAULT_DOWNLOAD_URL_EXPIRY}`);
  }

  const maxDownloadUrlExpiry = parseInt(env.MAX_DOWNLOAD_URL_EXPIRY ?? '86400', 10);
  if (isNaN(maxDownloadUrlExpiry) || maxDownloadUrlExpiry < defaultDownloadUrlExpiry) {
    throw new ConfigurationError(`Invalid MAX_DOWNLOAD_URL_EXPIRY: ${env.MAX_DOWNLOAD_URL_EXPIRY}`);
  }

  // Parse CORS origins
  const rawOrigins = env.ALLOWED_ORIGINS?.trim() ?? '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

  // Parse authorization settings
  const casbinIgnoreAuthorization = (env.CASBIN_IGNORE_AUTHORIZATION?.trim() ?? 'true') === 'true';

  let nodeEnv = env.NODE_ENV?.trim() ?? '';
  if (nodeEnv === '') {
    nodeEnv = 'development';
  }

  const server = {
    port,
    nodeEnv,
  };

  return {
    // Server Configuration
    server,

    // Database Configuration
    db: {
      pgConnectionString,
    },

    // JWT Configuration
    jwt: {
      jwtSecret,
    },

    // Azure Blob Storage Configuration
    storage,

    // Authorization Configuration
    auth: {
      casbinIgnoreAuthorization,
      casbinRedis: env.CASBIN_REDIS?.trim(),
    },

    // File Upload Configuration
    fileUploads: {
      maxFileSize,
      allowedFileTypes,
      allowedFileExtensions,
    },

    // Download URL Configuration
    downloadUrls: {
      defaultDownloadUrlExpiry,
      maxDownloadUrlExpiry,
    },

    // CORS Configuration
    cors: {
      allowedOrigins,
    },

    // Logging
    logging: {
      logLevel: env.LOG_LEVEL?.trim() != null ? env.LOG_LEVEL.trim() : 'info',
    },

    // OpenAPI Configuration
    openApi: getOpenApiInfo(),
  };
}

// Create a singleton instance for use throughout the application
let environmentInstance: ServiceConfig | null = null;

/**
 * Get the environment configuration.
 * Loads configuration on first call and caches for subsequent calls.
 */
export function getConfigFromEnvironment(): ServiceConfig {
  environmentInstance ??= loadEnvironment();
  return environmentInstance;
}

/**
 * Reset the environment configuration cache.
 * Useful for testing to reload configuration between tests.
 */
export function resetEnvironment(): void {
  environmentInstance = null;
}

export function getOpenApiInfo(): IntterraOpenAPIOptions {
  // Open Api Configuration
  const openApi = {
    ...getOpenApiInfoFromEnv(),
  };

  openApi.info = {
    ...openApi.info,
    title: 'Attachment Service API',
    description: 'Manages file attachments and metadata for the Horizon Platform',
  };

  return openApi;
}
