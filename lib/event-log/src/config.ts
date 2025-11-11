import { ConfigurationError } from '@intterra/errors';

/**
 * Environment configuration for Event Log Client.
 * Allows services to publish events to the event-log-svc via Azure Service Bus.
 */

/**
 * Strongly typed interface for Event Log Client environment variables.
 */
export interface EventLogClientEnvironmentVariables {
  /** Azure Service Bus connection string (optional) */
  EVENT_LOG_SERVICE_BUS_CONNECTION_STRING?: string;
  /** Azure Service Bus topic name (default: eventlog.createLogRequest) */
  EVENT_LOG_SERVICE_BUS_TOPIC_NAME?: string;
  /** Use mock publisher instead of Service Bus (default: false) */
  EVENT_LOG_USE_MOCK?: string;
  /** Default retry attempts for failed publishes (default: 3) */
  EVENT_LOG_MAX_RETRIES?: string;
  /** Retry delay in milliseconds (default: 1000) */
  EVENT_LOG_RETRY_DELAY_MS?: string;
  /** Maximum retry delay in milliseconds (default: 30000) */
  EVENT_LOG_MAX_RETRY_DELAY_MS?: string;
  /** Batch publishing enabled (default: false) */
  EVENT_LOG_BATCH_ENABLED?: string;
  /** Maximum batch size for batch publishing (default: 100) */
  EVENT_LOG_BATCH_MAX_SIZE?: string;
  /** Maximum wait time in ms before flushing batch (default: 5000) */
  EVENT_LOG_BATCH_MAX_WAIT_MS?: string;
}

/**
 * Service Bus connection configuration
 */
export type ServiceBusConfiguration = {
  connectionString: string;
  topicName: string;
};

/**
 * Retry configuration for failed publishes
 */
export type RetryConfiguration = {
  maxRetries: number;
  retryDelayMs: number;
  maxRetryDelayMs: number;
};

/**
 * Batch publishing configuration
 */
export type BatchConfiguration = {
  enabled: boolean;
  maxSize: number;
  maxWaitMs: number;
};

/**
 * Complete Event Log Client configuration
 */
export interface EventLogClientConfig {
  /** Whether to use mock publisher instead of Service Bus */
  useMock: boolean;
  /** Service Bus connection details (optional, not needed when useMock is true) */
  serviceBus?: ServiceBusConfiguration;
  /** Retry configuration */
  retry: RetryConfiguration;
  /** Batch publishing configuration */
  batch: BatchConfiguration;
}

/**
 * Loads and validates Event Log Client environment variables.
 * Throws ConfigurationError if required variables are missing or invalid.
 */
export function loadEventLogClientConfig(): EventLogClientConfig {
  const env = process.env as unknown as Partial<EventLogClientEnvironmentVariables>;

  // Check if mock publisher should be used
  const useMock = (env.EVENT_LOG_USE_MOCK?.trim() ?? 'false') === 'true';

  // Service Bus configuration (only required if not using mock)
  const connectionString = env.EVENT_LOG_SERVICE_BUS_CONNECTION_STRING?.trim() ?? '';
  const topicName = env.EVENT_LOG_SERVICE_BUS_TOPIC_NAME?.trim() ?? 'eventlog.createLogRequest';

  if (!useMock && connectionString === '') {
    throw new ConfigurationError('EVENT_LOG_SERVICE_BUS_CONNECTION_STRING must be set when not using mock publisher');
  }

  if (!useMock && topicName === '') {
    throw new ConfigurationError('EVENT_LOG_SERVICE_BUS_TOPIC_NAME cannot be empty');
  }

  // Parse retry configuration
  const maxRetries = parseInt(env.EVENT_LOG_MAX_RETRIES ?? '3', 10);
  if (isNaN(maxRetries) || maxRetries < 0) {
    throw new ConfigurationError(`Invalid EVENT_LOG_MAX_RETRIES: ${env.EVENT_LOG_MAX_RETRIES}`);
  }

  const retryDelayMs = parseInt(env.EVENT_LOG_RETRY_DELAY_MS ?? '1000', 10);
  if (isNaN(retryDelayMs) || retryDelayMs < 0) {
    throw new ConfigurationError(`Invalid EVENT_LOG_RETRY_DELAY_MS: ${env.EVENT_LOG_RETRY_DELAY_MS}`);
  }

  const maxRetryDelayMs = parseInt(env.EVENT_LOG_MAX_RETRY_DELAY_MS ?? '30000', 10);
  if (isNaN(maxRetryDelayMs) || maxRetryDelayMs < retryDelayMs) {
    throw new ConfigurationError(`Invalid EVENT_LOG_MAX_RETRY_DELAY_MS: ${env.EVENT_LOG_MAX_RETRY_DELAY_MS}`);
  }

  // Parse batch configuration
  const batchEnabled = (env.EVENT_LOG_BATCH_ENABLED?.trim() ?? 'false') === 'true';

  const batchMaxSize = parseInt(env.EVENT_LOG_BATCH_MAX_SIZE ?? '100', 10);
  if (isNaN(batchMaxSize) || batchMaxSize < 1 || batchMaxSize > 1000) {
    throw new ConfigurationError(`Invalid EVENT_LOG_BATCH_MAX_SIZE: ${env.EVENT_LOG_BATCH_MAX_SIZE}`);
  }

  const batchMaxWaitMs = parseInt(env.EVENT_LOG_BATCH_MAX_WAIT_MS ?? '5000', 10);
  if (isNaN(batchMaxWaitMs) || batchMaxWaitMs < 100) {
    throw new ConfigurationError(`Invalid EVENT_LOG_BATCH_MAX_WAIT_MS: ${env.EVENT_LOG_BATCH_MAX_WAIT_MS}`);
  }

  return {
    useMock,
    ...(useMock
      ? {}
      : {
          serviceBus: {
            connectionString,
            topicName,
          },
        }),
    retry: {
      maxRetries,
      retryDelayMs,
      maxRetryDelayMs,
    },
    batch: {
      enabled: batchEnabled,
      maxSize: batchMaxSize,
      maxWaitMs: batchMaxWaitMs,
    },
  };
}

// Singleton instance
let configInstance: EventLogClientConfig | null = null;

/**
 * Get the Event Log Client configuration.
 * Loads configuration on first call and caches for subsequent calls.
 */
export function getEventLogClientConfig(): EventLogClientConfig {
  configInstance ??= loadEventLogClientConfig();
  return configInstance;
}

/**
 * Reset the configuration cache.
 * Useful for testing to reload configuration between tests.
 */
export function resetEventLogClientConfig(): void {
  configInstance = null;
}
