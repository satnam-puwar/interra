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

  /** Nodemailer service name (required) */
  NODEMAILER_SERVICE?: string;
  /** Nodemailer email address (required) */
  NODEMAILER_EMAIL?: string;
  /** Nodemailer email password (required) */
  NODEMAILER_PASSWORD?: string;

  // FusionAuth Configuration
  /** FusionAuth user action ID for account lockouts due to failed login attempts (required) */
  USER_ACTION_ID: string;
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

export type NodeMailerConfiguration = {
  service: string;
  email: string;
  password: string;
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

  // Authorization Configuration
  auth: AuthorizationConfiguration;

  // CORS Configuration
  cors: CorsConfiguration;

  // Node Mailer Configuration
  nodeMailer: NodeMailerConfiguration;

  // FusionAuth Configuration
  /** FusionAuth user action ID for account lockouts */
  userActionId: string;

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

  // Node Mailer

  // Get nodemailer configuration from environment
  const nodemailerService = env.NODEMAILER_SERVICE;
  const nodemailerEmail = env.NODEMAILER_EMAIL;
  const nodemailerPassword = env.NODEMAILER_PASSWORD;

  if (
    nodemailerService == null ||
    nodemailerService === '' ||
    nodemailerEmail == null ||
    nodemailerEmail === '' ||
    nodemailerPassword == null ||
    nodemailerPassword === ''
  ) {
    throw new Error(
      'Nodemailer environment variables (NODEMAILER_SERVICE, NODEMAILER_EMAIL, NODEMAILER_PASSWORD) are required',
    );
  }

  const nodeMailer = {
    service: nodemailerService,
    email: nodemailerEmail,
    password: nodemailerPassword,
  };

  // FusionAuth Configuration
  const userActionId = env.USER_ACTION_ID?.trim() ?? '';
  if (userActionId === '') {
    throw new ConfigurationError('USER_ACTION_ID must be set');
  }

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

    // Node Mailer Configuration
    nodeMailer,

    // FusionAuth Configuration
    userActionId,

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
    title: 'Identity Service API',
    description: 'Manages user identities and authentication for the Horizon Platform',
  };

  return openApi;
}
