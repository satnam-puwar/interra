import { ConfigurationError } from '@intterra/errors';
import type { IntterraOpenAPIOptions } from '@intterra/http';
import { getOpenApiInfoFromEnv } from '@intterra/http';
import type { ServiceBusConfiguration } from '@intterra/message-bus';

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

  // Incident Service Bus Configuration
  /** Azure Service Bus connection string for Incident Service Bus (required) */
  INCIDENT_SB_CONNECTION_STRING: string;
  /** Azure Service Bus topic name for Incident events (required) */
  INCIDENT_SB_TOPIC_NAME: string;
  INCIDENT_SB_DISABLE_PUBLISHING?: string;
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

  // Incident Service Bus Configuration
  incidentServiceBus: ServiceBusConfiguration;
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

  // Parse incident service bus configuration
  const incidentPublishingDisabled = (env.INCIDENT_SB_DISABLE_PUBLISHING?.trim() ?? 'false') === 'true';
  const incidentServiceBusConnectionString = env.INCIDENT_SB_CONNECTION_STRING?.trim() ?? '';
  if (incidentServiceBusConnectionString === '') {
    throw new ConfigurationError('INCIDENT_SB_CONNECTION_STRING must be set for Incident Service Bus');
  }
  const incidentTopicName = env.INCIDENT_SB_TOPIC_NAME?.trim() ?? '';
  if (incidentTopicName === '') {
    throw new ConfigurationError('INCIDENT_SB_TOPIC_NAME must be set for Incident Service Bus');
  }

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

    // Incident Service Bus Configuration
    incidentServiceBus: {
      connectionString: incidentServiceBusConnectionString,
      topicName: incidentTopicName,
      ...(incidentPublishingDisabled && { disablePublishing: incidentPublishingDisabled }),
    },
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
    title: 'Incident Service API',
    description: 'Manages incidents and related metadata for the Horizon Platform',
  };

  return openApi;
}
