/**
 * Environment configuration module for ETL Service.
 * Consolidates all environment variable access into a single testable module.
 */

import { ConfigurationError } from '@intterra/errors';
import type { IntterraOpenAPIOptions } from '@intterra/http';
import { getOpenApiInfoFromEnv } from '@intterra/http';

export interface EnvironmentVariables {
  // Server Configuration
  /** Server port (default: 3000) */
  PORT?: string;
  /** Node environment: development, production, test (default: development) */
  NODE_ENV?: string;
  /** Server host (default: 0.0.0.0) */
  HOST?: string;
  /** Comma-separated list of allowed origins for CORS (optional) */
  CORS_ORIGINS?: string;

  // Database Configuration
  /** PostgreSQL connection string (required) */
  DATABASE_URL?: string;

  // Temporal Configuration
  /** Temporal server address (default: localhost:7233) */
  TEMPORAL_ADDRESS?: string;
  /** Temporal namespace (default: default) */
  TEMPORAL_NAMESPACE?: string;

  // Authorization Configuration
  /** Enable authorization checks (default: false) */
  AUTH_ENABLED?: string;
  /** Comma-separated list of paths to skip Casbin checks (default: /health) */
  SKIP_CASBIN_FOR_PATHS?: string;

  // Redis Configuration
  /** Redis host (default: localhost) */
  REDIS_HOST?: string;
  /** Redis port (default: 6379) */
  REDIS_PORT?: string;
  /** Redis database number (default: 0) */
  REDIS_DB?: string;

  // Encryption Configuration
  /** Encryption key for sensitive data (required in production) */
  ENCRYPTION_KEY?: string;
}

export interface ServiceConfig {
  readonly server: {
    readonly port: number;
    readonly nodeEnv: string;
    readonly host: string;
    readonly corsOrigins: readonly string[];
  };
  readonly db: {
    readonly pgConnectionString: string;
  };
  readonly temporal: {
    readonly address: string;
    readonly namespace: string;
  };
  readonly auth: {
    readonly enabled: boolean;
    readonly skipCasbinForPaths: readonly string[];
    readonly redis: {
      readonly host: string;
      readonly port: number;
      readonly db: number;
    };
  };
  readonly encryption: {
    readonly key: string;
  };
  readonly openApi: IntterraOpenAPIOptions;
}

/**
 * Load configuration from environment variables
 * Returns a ServiceConfig object with all required settings
 */
export function loadConfig(): ServiceConfig {
  // Type-safe access to environment variables
  const env = process.env as Partial<EnvironmentVariables>;

  const nodeEnv = env.NODE_ENV ?? 'development';

  // Validate encryption key in production
  const encryptionKey = env.ENCRYPTION_KEY ?? 'default-key-change-in-production';
  if (nodeEnv === 'production') {
    const prodKey = env.ENCRYPTION_KEY;
    if (typeof prodKey !== 'string' || prodKey.trim() === '') {
      throw new ConfigurationError('ENCRYPTION_KEY environment variable must be non-empty in production');
    }
    if (prodKey.length < 32) {
      throw new ConfigurationError(
        'ENCRYPTION_KEY must be at least 32 characters long in production for adequate security',
      );
    }
  }

  // Parse CORS origins: trim each entry and filter out empty strings
  const corsOrigins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map(url => url.trim())
    .filter(url => url !== '');

  return {
    server: {
      port: parseInt(env.PORT ?? '3000', 10),
      nodeEnv,
      host: env.HOST ?? '0.0.0.0',
      corsOrigins,
    },
    db: {
      pgConnectionString: env.DATABASE_URL ?? '',
    },
    temporal: {
      address: env.TEMPORAL_ADDRESS ?? 'localhost:7233',
      namespace: env.TEMPORAL_NAMESPACE ?? 'default',
    },
    auth: {
      enabled: env.AUTH_ENABLED === 'true',
      skipCasbinForPaths: (env.SKIP_CASBIN_FOR_PATHS ?? '/health').split(','),
      redis: {
        host: env.REDIS_HOST ?? 'localhost',
        port: parseInt(env.REDIS_PORT ?? '6379', 10),
        db: parseInt(env.REDIS_DB ?? '0', 10),
      },
    },
    encryption: {
      key: encryptionKey,
    },
    openApi: getOpenApiInfo(),
  };
}

export function getOpenApiInfo(): IntterraOpenAPIOptions {
  // Open Api Configuration
  const openApi = {
    ...getOpenApiInfoFromEnv(),
  };

  openApi.info = {
    ...openApi.info,
    title: 'ETL Service API',
    description: 'Manages Temporal workflows for data integration in the Horizon Platform',
  };

  return openApi;
}
