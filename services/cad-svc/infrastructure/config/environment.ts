import { ConfigurationError } from '@intterra/errors';

/**
 * Environment configuration module for Station and Unit Service.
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

  // Authorization Configuration
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string | undefined;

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
  const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  if (jwtSecret === '') {
    throw new ConfigurationError('JWT_SECRET must be set');
  }

  const pgConnectionString = process.env.PG_CONNECTION_STRING?.trim() ?? '';
  if (pgConnectionString === '') {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }

  // Parse port with validation
  const port = parseInt(process.env.PORT ?? '3005', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new ConfigurationError(`Invalid PORT: ${process.env.PORT}`);
  }

  // Parse CORS origins
  const rawOrigins = process.env.ALLOWED_ORIGINS?.trim() ?? '';
  const allowedOrigins = rawOrigins
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

  // Parse authorization settings
  const casbinIgnoreAuthorization =
    (process.env.CASBIN_IGNORE_AUTHORIZATION?.trim() ?? 'true') === 'true';

  let nodeEnv = process.env.NODE_ENV?.trim() ?? '';
  if (nodeEnv === '') {
    nodeEnv = 'development';
  }

  return {
    // Server Configuration
    port,
    nodeEnv,

    // Database Configuration
    pgConnectionString,

    // JWT Configuration
    jwtSecret,

    // Authorization Configuration
    casbinIgnoreAuthorization,
    casbinRedis: process.env.CASBIN_REDIS?.trim(),

    // CORS Configuration
    allowedOrigins,

    // Logging
    logLevel: process.env.LOG_LEVEL?.trim() != null ? process.env.LOG_LEVEL.trim() : 'info',
  };
}

// Create a singleton instance for use throughout the application
let environmentInstance: EnvironmentConfig | null = null;

/**
 * Get the environment configuration.
 * Loads configuration on first call and caches for subsequent calls.
 */
export function getEnvironment(): EnvironmentConfig {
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
