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

  // Authorization Configuration
  /** Ignore authorization checks (default: true) */
  CASBIN_IGNORE_AUTHORIZATION?: string;
  /** Redis connection string for Casbin policy caching (optional) */
  CASBIN_REDIS?: string;

  // CORS Configuration
  /** Comma-separated list of allowed origins for CORS (optional) */
  ALLOWED_ORIGINS?: string;

  // Logging
  /** Log level: error, warn, info, debug, trace (default: info) */
  LOG_LEVEL?: string;
  /** Android Asset Links SHA256 certificate fingerprints (comma-separated). Default: FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C */
  ANDROID_ASSETLINKS_SHA256_FINGERPRINTS: string;
  /** Android Asset Links package name. Default: com.intterra.app.staging */
  ANDROID_ASSETLINKS_PACKAGE_NAME: string;
  /** Apple App Site Association app IDs (comma-separated). Default: EFDLFD34RW.com.intterra.app.staging */
  APPLE_APP_SITE_ASSOCIATION_APP_IDS: string;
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

export type AuthorizationConfiguration = {
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string | undefined;
};

export type CorsConfiguration = {
  allowedOrigins: string[];
};

export type LoggingConfiguration = {
  logLevel: string;
};

export type AndroidAssetLinksConfig = {
  sha256CertFingerprints: string[];
  packageName: string;
};

export type AppleAppSiteAssociationConfig = {
  appIDs: string[];
};

export function getAndroidAssetLinksConfig(): AndroidAssetLinksConfig {
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  return {
    sha256CertFingerprints:
      env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS != null
        ? env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS.split(',').map(s => s.trim())
        : ['FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C'],
    packageName: env.ANDROID_ASSETLINKS_PACKAGE_NAME?.trim() ?? 'com.intterra.app.staging',
  };
}

export function getAppleAppSiteAssociationConfig(): AppleAppSiteAssociationConfig {
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  return {
    appIDs:
      env.APPLE_APP_SITE_ASSOCIATION_APP_IDS != null
        ? env.APPLE_APP_SITE_ASSOCIATION_APP_IDS.split(',').map(s => s.trim())
        : ['EFDLFD34RW.com.intterra.app.staging'],
  };
}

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

  // Authorization Configuration
  auth: AuthorizationConfiguration;

  // CORS Configuration
  cors: CorsConfiguration;

  // Logging
  logging: LoggingConfiguration;

  // OpenAPI Configuration
  openApi: IntterraOpenAPIOptions;

  // Mobile App Configuration
  androidAssetLinks: AndroidAssetLinksConfig;

  appleAppSiteAssociation: AppleAppSiteAssociationConfig;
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
  // Parse port with validation
  const port = parseInt(env.PORT ?? '3000', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT: ${env.PORT}`);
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

    // Authorization Configuration
    auth: {
      casbinIgnoreAuthorization,
      casbinRedis: env.CASBIN_REDIS?.trim(),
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

    // Mobile App Configuration
    androidAssetLinks: getAndroidAssetLinksConfig(),
    appleAppSiteAssociation: getAppleAppSiteAssociationConfig(),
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
    title: 'Public Users Service API',
    description: 'Manages public users and metadata for the Horizon Platform',
  };

  return openApi;
}
