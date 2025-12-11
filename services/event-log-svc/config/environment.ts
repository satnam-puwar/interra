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

  // Logging
  /** Log level: error, warn, info, debug, trace (default: info) */
  LOG_LEVEL?: string;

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

  // System User Details
  /** System user ID (required) */
  SYSTEM_USER_ID: string;
  /** System tenant ID (required) */
  SYSTEM_TENANT_ID: string;

  // Service Bus Configuration
  /** Azure Service Bus connection string (optional) */
  AZURE_SERVICE_BUS_CONNECTION_STRING?: string;
  /** Azure Service Bus topic name (default: eventlog.createLogRequest) */
  AZURE_SERVICE_BUS_TOPIC_NAME?: string;
  /** Azure Service Bus subscription name (default: event-log-svc) */
  AZURE_SERVICE_BUS_SUBSCRIPTION_NAME?: string;
  /** Max concurrent calls for Service Bus message processing (default: 5) */
  AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS?: string;
  /** Max auto lock renewal duration in ms (default: 30000) */
  AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS?: string;
  /** Auto-create Service Bus entities if they do not exist (default: false) */
  AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES?: string;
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

export interface SystemUserConfig {
  userId: string;
  tenantId: string;
}

export interface ServiceBusEnvironmentConfig {
  connectionString?: string;
  topicName: string;
  subscriptionName: string;
  maxConcurrentCalls: number;
  maxAutoLockRenewalDurationMs: number;
  autoCreateEntities: boolean;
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

  // System User Details
  systemUser: SystemUserConfig;

  // Service Bus Configuration
  serviceBus: ServiceBusEnvironmentConfig | null;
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

  return {
    // Server Configuration
    server: {
      port,
      nodeEnv,
    },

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

    systemUser: getSystemUserConfig(),

    serviceBus: getServiceBusConfig(),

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

function getServiceBusConfig(): ServiceBusEnvironmentConfig | null {
  // Type-safe access to environment variables
  const env = process.env as unknown as Partial<EnvironmentVariables>;
  const connectionString = env.AZURE_SERVICE_BUS_CONNECTION_STRING;

  if (connectionString == null || connectionString.length === 0) {
    return null;
  }

  return {
    connectionString,
    topicName: env.AZURE_SERVICE_BUS_TOPIC_NAME ?? 'eventlog.createLogRequest',
    subscriptionName: env.AZURE_SERVICE_BUS_SUBSCRIPTION_NAME ?? 'event-log-svc',
    maxConcurrentCalls: parseInt(env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS ?? '5'),
    maxAutoLockRenewalDurationMs: parseInt(env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS ?? '30000'),
    autoCreateEntities: env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES === 'true',
  };
}

function getSystemUserConfig(): SystemUserConfig {
  // Type-safe access to environment variables
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  const userId = env.SYSTEM_USER_ID?.trim();
  const tenantId = env.SYSTEM_TENANT_ID?.trim();

  if (userId == null || userId.length === 0) {
    throw new ConfigurationError('SYSTEM_USER_ID environment variable is required');
  }

  if (tenantId == null || tenantId.length === 0) {
    throw new ConfigurationError('SYSTEM_TENANT_ID environment variable is required');
  }

  return {
    userId,
    tenantId,
  };
}

export function getOpenApiInfo(): IntterraOpenAPIOptions {
  // Open Api Configuration
  const openApi = {
    ...getOpenApiInfoFromEnv(),
  };

  openApi.info = {
    ...openApi.info,
    title: 'Horizon Event Log',
    description: 'Manages event logs and metadata for the Horizon Platform',
  };

  return openApi;
}
