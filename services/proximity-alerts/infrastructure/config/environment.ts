import { ConfigurationError } from '@intterra/errors';

export interface EnvironmentConfig {
  // Common
  nodeEnv: string;
  logLevel: string;

  // Postgres
  pgConnectionString: string;
  pgRoConnectionString?: string;
  pgMaxConnectionsWrite: number;
  pgMaxConnectionsRead: number;
  pgIdleTimeoutMs: number;
  pgConnectionTimeoutMs: number;

  // Redis
  redisUrl: string;
  redisReconnectMultiplier: number;
  redisReconnectMaxDelayMs: number;

  // Notification Job Sharding
  notificationJobShards: number;

  // Service Bus (shared connection for both notifications and locations)
  serviceBusConnectionString: string;
  notificationServiceBusQueueName: string;
  locationsServiceBusQueueName: string;

  // Processor tuning
  catchupMinDistanceMeters: number;
  catchupMinIntervalMs: number;
  userLocationsGeohashPrecision: number;
  enableLoiEventsInLocationStream: boolean;
  perimeterReminderIntervalMsRaw?: string;

  // Domain validators
  eventMetadataMaxBytes: number;
  eventCoordinateMaxDecimals: number;
  eventMaxRadiusMeters: number;
  eventMaxProximityKm: number;
}

function parseIntWithDefault(raw: string | undefined, def: number, opts?: { min?: number }): number {
  const n = parseInt(raw ?? '', 10);
  if (!Number.isFinite(n)) return def;
  if (opts?.min != null && n < opts.min) return def;
  return n;
}

function parseFloatWithDefault(raw: string | undefined, def: number, opts?: { min?: number }): number {
  const n = Number.parseFloat(raw ?? '');
  if (!Number.isFinite(n)) return def;
  if (opts?.min != null && n < opts.min) return def;
  return n;
}

function parseBool(raw: string | undefined, def: boolean): boolean {
  if (raw == null) return def;
  const v = raw.trim().toLowerCase();
  if (v === 'true') return true;
  if (v === 'false') return false;
  return def;
}

export function loadEnvironment(): EnvironmentConfig {
  // Provide safe defaults during unit tests to avoid flakiness and reduce env setup.
  // Guarded to only affect Vitest or explicit test runs.
  const isTestRun =
    process.env.VITEST_WORKER_ID != null || process.env.VITEST === 'true' || process.env.NODE_ENV === 'test';
  if (isTestRun) {
    if (process.env.PG_CONNECTION_STRING == null || process.env.PG_CONNECTION_STRING.trim() === '') {
      process.env.PG_CONNECTION_STRING = 'postgres://postgres:postgres@localhost:5432/proximity_alerts';
    }
    if (process.env.PG_RO_CONNECTION_STRING == null || process.env.PG_RO_CONNECTION_STRING.trim() === '') {
      process.env.PG_RO_CONNECTION_STRING = process.env.PG_CONNECTION_STRING;
    }
    if (process.env.REDIS_URL == null || process.env.REDIS_URL.trim() === '') {
      process.env.REDIS_URL = 'redis://localhost:6379';
    }
    // Quieter logs in tests
    if (process.env.LOG_LEVEL == null || process.env.LOG_LEVEL.trim() === '') {
      process.env.LOG_LEVEL = 'warn';
    }
    // Service Bus test defaults
    if (process.env.SB_CONN == null || process.env.SB_CONN.trim() === '') {
      process.env.SB_CONN = 'Endpoint=sb://local/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=local';
    }
    if (process.env.SB_NOTIFICATIONS_QUEUE == null || process.env.SB_NOTIFICATIONS_QUEUE.trim() === '') {
      process.env.SB_NOTIFICATIONS_QUEUE = 'notification';
    }
    if (process.env.SB_LOCATIONS_QUEUE == null || process.env.SB_LOCATIONS_QUEUE.trim() === '') {
      process.env.SB_LOCATIONS_QUEUE = 'location-processor';
    }
  }

  // Common
  const nodeEnv = (process.env.NODE_ENV ?? 'development').trim();
  const logLevel = (process.env.LOG_LEVEL ?? 'info').trim();

  // Postgres
  const pgConnectionString = process.env.PG_CONNECTION_STRING?.trim();
  if (pgConnectionString == null || pgConnectionString === '') {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }
  const pgRoConnectionString = process.env.PG_RO_CONNECTION_STRING?.trim();
  const pgMaxConnectionsWrite = parseIntWithDefault(process.env.PG_MAX_CONNECTIONS_WRITE, 20, {
    min: 1,
  });
  const pgMaxConnectionsRead = parseIntWithDefault(process.env.PG_MAX_CONNECTIONS_READ, 10, {
    min: 1,
  });
  const pgIdleTimeoutMs = parseIntWithDefault(process.env.PG_IDLE_TIMEOUT_MS, 30000, { min: 0 });
  const pgConnectionTimeoutMs = parseIntWithDefault(process.env.PG_CONNECTION_TIMEOUT_MS, 10000, {
    min: 0,
  });

  // Redis
  const redisUrl = process.env.REDIS_URL?.trim();
  if (redisUrl == null || redisUrl === '') {
    throw new ConfigurationError('REDIS_URL must be set');
  }
  const redisReconnectMultiplier = parseIntWithDefault(process.env.REDIS_RECONNECT_MULTIPLIER, 50, {
    min: 1,
  });
  const redisReconnectMaxDelayMs = parseIntWithDefault(process.env.REDIS_RECONNECT_MAX_DELAY_MS, 500, { min: 0 });

  // Notification Job Sharding
  const notificationJobShards = parseIntWithDefault(process.env.NOTIFICATION_JOB_SHARDS, 1, {
    min: 1,
  });

  // Service Bus (shared connection for both notifications and locations)
  const serviceBusConnectionString = process.env.SB_CONN?.trim();
  if (serviceBusConnectionString == null || serviceBusConnectionString === '') {
    throw new ConfigurationError('SB_CONN must be set');
  }
  const notificationServiceBusQueueName = process.env.SB_NOTIFICATIONS_QUEUE?.trim();
  if (notificationServiceBusQueueName == null || notificationServiceBusQueueName === '') {
    throw new ConfigurationError('SB_NOTIFICATIONS_QUEUE must be set');
  }
  const locationsServiceBusQueueName = process.env.SB_LOCATIONS_QUEUE?.trim();
  if (locationsServiceBusQueueName == null || locationsServiceBusQueueName === '') {
    throw new ConfigurationError('SB_LOCATIONS_QUEUE must be set');
  }

  // Processor tuning
  const catchupMinDistanceMeters = parseIntWithDefault(process.env.CATCHUP_MIN_DISTANCE_METERS, 200, { min: 0 });
  const catchupMinIntervalMs = parseIntWithDefault(process.env.CATCHUP_MIN_INTERVAL_MS, 300000, {
    min: 0,
  });
  const userLocationsGeohashPrecision = parseIntWithDefault(process.env.USER_LOCATIONS_GEOHASH_PRECISION, 5, {
    min: 1,
  });
  const enableLoiEventsInLocationStream = parseBool(process.env.ENABLE_LOI_EVENTS_IN_LOCATION_STREAM, false);
  const perimeterReminderIntervalMsRaw = process.env.PERIMETER_REMINDER_INTERVAL_MS;

  // Domain validators
  const eventMetadataMaxBytes = parseIntWithDefault(process.env.EVENT_METADATA_MAX_BYTES, 16384, {
    min: 1,
  });
  const eventCoordinateMaxDecimals = parseIntWithDefault(process.env.EVENT_COORDINATE_MAX_DECIMALS, 6, { min: 0 });
  const eventMaxRadiusMeters = parseFloatWithDefault(process.env.EVENT_MAX_RADIUS_METERS, 50000, {
    min: 0,
  });
  const eventMaxProximityKm = parseFloatWithDefault(process.env.EVENT_MAX_PROXIMITY_KM, 1000, {
    min: 0,
  });

  const baseConfig = {
    nodeEnv,
    logLevel,
    pgConnectionString,
    pgMaxConnectionsWrite,
    pgMaxConnectionsRead,
    pgIdleTimeoutMs,
    pgConnectionTimeoutMs,
    redisUrl,
    redisReconnectMultiplier,
    redisReconnectMaxDelayMs,
    notificationJobShards,
    serviceBusConnectionString,
    notificationServiceBusQueueName,
    locationsServiceBusQueueName,
    catchupMinDistanceMeters,
    catchupMinIntervalMs,
    userLocationsGeohashPrecision,
    enableLoiEventsInLocationStream,
    perimeterReminderIntervalMsRaw,
    eventMetadataMaxBytes,
    eventCoordinateMaxDecimals,
    eventMaxRadiusMeters,
    eventMaxProximityKm,
  };

  const withOptionalRo =
    pgRoConnectionString != null && pgRoConnectionString !== '' ? { ...baseConfig, pgRoConnectionString } : baseConfig;

  return withOptionalRo as EnvironmentConfig;
}

let environmentInstance: EnvironmentConfig | null = null;

export function getEnvironment(): EnvironmentConfig {
  environmentInstance ??= loadEnvironment();
  return environmentInstance;
}

export function resetEnvironment(): void {
  environmentInstance = null;
}
