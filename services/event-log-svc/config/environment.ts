import { ConfigurationError } from '@intterra/errors';

export interface ServiceBusEnvironmentConfig {
  connectionString?: string;
  topicName: string;
  subscriptionName: string;
  maxConcurrentCalls: number;
  maxAutoLockRenewalDurationMs: number;
  autoCreateEntities: boolean;
}

export function getServiceBusConfig(): ServiceBusEnvironmentConfig | null {
  const connectionString = process.env.AZURE_SERVICE_BUS_CONNECTION_STRING;

  if (connectionString == null || connectionString.length === 0) {
    return null;
  }

  return {
    connectionString,
    topicName: process.env.AZURE_SERVICE_BUS_TOPIC_NAME ?? 'eventlog.createLogRequest',
    subscriptionName: process.env.AZURE_SERVICE_BUS_SUBSCRIPTION_NAME ?? 'event-log-svc',
    maxConcurrentCalls: parseInt(process.env.AZURE_SERVICE_BUS_MAX_CONCURRENT_CALLS ?? '5'),
    maxAutoLockRenewalDurationMs: parseInt(
      process.env.AZURE_SERVICE_BUS_MAX_AUTO_LOCK_RENEWAL_MS ?? '30000',
    ),
    autoCreateEntities: process.env.AZURE_SERVICE_BUS_AUTO_CREATE_ENTITIES === 'true',
  };
}

export interface DatabaseEnvironmentConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  maxConnections: number;
}

export function getDatabaseConfig(): DatabaseEnvironmentConfig {
  return {
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432'),
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'password',
    database: process.env.DB_NAME ?? 'event_log',
    maxConnections: parseInt(process.env.DB_POOL_MAX ?? '10'),
  };
}

export interface SystemUserConfig {
  userId: string;
  tenantId: string;
}

export function getSystemUserConfig(): SystemUserConfig {
  const userId = process.env.SYSTEM_USER_ID?.trim();
  const tenantId = process.env.SYSTEM_TENANT_ID?.trim();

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
