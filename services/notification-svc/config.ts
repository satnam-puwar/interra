import { ConfigurationError } from '@intterra/errors';
import type { IntterraOpenAPIOptions } from '@intterra/http';
import { getOpenApiInfoFromEnv } from '@intterra/http';

export interface EnvironmentVariables {
  // Server Configuration
  PORT?: string;
  NODE_ENV?: string;

  // Database Configuration
  PG_CONNECTION_STRING: string;

  // JWT Configuration
  JWT_SECRET: string;

  // Authorization Configuration
  CASBIN_IGNORE_AUTHORIZATION?: string;
  CASBIN_REDIS?: string;

  // Azure Service Bus
  AZURE_SERVICE_BUS_CONNECTION_STRING?: string;
  SERVICE_BUS_NOTIFICATION_EVENTS_QUEUE?: string;
  SERVICE_BUS_DISPATCHER_QUEUE?: string;

  // Event Log Publisher
  EVENT_LOG_SERVICE_BUS_CONNECTION_STRING?: string;
  EVENT_LOG_TOPIC_NAME?: string;

  // CORS Configuration
  ALLOWED_ORIGINS?: string;

  // Logging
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

export type AuthorizationConfiguration = {
  casbinIgnoreAuthorization: boolean;
  casbinRedis?: string | undefined;
};

export type ServiceBusConfiguration = {
  connectionString?: string | undefined;
  notificationEventsTopic: string;
  dispatcherQueue: string;
};

export type CorsConfiguration = {
  allowedOrigins: string[];
};

export type LoggingConfiguration = {
  logLevel: string;
};

export interface ServiceConfig {
  server: ServerConfiguration;
  db: DatabaseConfiguration;
  jwt: JwtConfiguration;
  auth: AuthorizationConfiguration;
  serviceBus: ServiceBusConfiguration;
  cors: CorsConfiguration;
  logging: LoggingConfiguration;
  openApi: IntterraOpenAPIOptions;
}

export function loadEnvironment(): ServiceConfig {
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
  const port = parseInt(env.PORT ?? '3005', 10);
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
    server,
    db: {
      pgConnectionString,
    },
    jwt: {
      jwtSecret,
    },
    auth: {
      casbinIgnoreAuthorization,
      casbinRedis: env.CASBIN_REDIS?.trim(),
    },
    serviceBus: {
      connectionString: env.AZURE_SERVICE_BUS_CONNECTION_STRING?.trim(),
      notificationEventsTopic: env.SERVICE_BUS_NOTIFICATION_EVENTS_QUEUE?.trim() ?? 'notification',
      dispatcherQueue: env.SERVICE_BUS_DISPATCHER_QUEUE?.trim() ?? 'notification-dispatcher',
    },
    cors: {
      allowedOrigins,
    },
    logging: {
      logLevel: env.LOG_LEVEL?.trim() != null ? env.LOG_LEVEL.trim() : 'info',
    },
    openApi: getOpenApiInfo(),
  };
}

// Create a singleton instance
let environmentInstance: ServiceConfig | null = null;

export function getConfigFromEnvironment(): ServiceConfig {
  environmentInstance ??= loadEnvironment();
  return environmentInstance;
}

export function resetEnvironment(): void {
  environmentInstance = null;
}

export function getOpenApiInfo(): IntterraOpenAPIOptions {
  const openApi = {
    ...getOpenApiInfoFromEnv(),
  };

  openApi.info = {
    ...openApi.info,
    title: 'Notification Service API',
    description: 'Multi-channel notification management for the Horizon Platform',
  };

  return openApi;
}
