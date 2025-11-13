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

  // Event Hubs
  eventHubConnectionString: string;
  incidentsEventHubName: string;
  locationsEventHubName: string;
  eventHubConsumerGroup: string;
  eventHubMaxBatchSize: number;
  eventHubMaxWaitTimeSec: number;

  // Service Bus (Notification)
  notificationServiceBusConnectionString?: string;
  notificationServiceBusTopicName?: string;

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
    if (process.env.EH_CONN == null || process.env.EH_CONN.trim() === '') {
      process.env.EH_CONN =
        'Endpoint=sb://local/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=local;EntityPath=events';
    }
    if (process.env.REDIS_URL == null || process.env.REDIS_URL.trim() === '') {
      process.env.REDIS_URL = 'redis://localhost:6379';
    }
    // Quieter logs in tests
    if (process.env.LOG_LEVEL == null || process.env.LOG_LEVEL.trim() === '') {
      process.env.LOG_LEVEL = 'warn';
    }
    // Service Bus test defaults
    if (
      process.env.NOTIFICATION_SERVICE_BUS_CONNECTION_STRING == null ||
      process.env.NOTIFICATION_SERVICE_BUS_CONNECTION_STRING.trim() === ''
    ) {
      process.env.NOTIFICATION_SERVICE_BUS_CONNECTION_STRING =
        'Endpoint=sb://local/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=local';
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
  const redisUrl = (process.env.REDIS_URL ?? 'redis://localhost:6379').trim();
  const redisReconnectMultiplier = parseIntWithDefault(process.env.REDIS_RECONNECT_MULTIPLIER, 50, {
    min: 1,
  });
  const redisReconnectMaxDelayMs = parseIntWithDefault(process.env.REDIS_RECONNECT_MAX_DELAY_MS, 500, { min: 0 });

  // Notification Job Sharding
  const notificationJobShards = parseIntWithDefault(
    process.env.NOTIFICATION_JOB_SHARDS ?? process.env.COSMOS_JOB_SHARDS,
    10,
    {
      min: 1,
    },
  );

  // Event Hubs
  const eventHubConnectionString = process.env.EH_CONN?.trim();
  if (eventHubConnectionString == null || eventHubConnectionString === '') {
    throw new ConfigurationError('EH_CONN must be set');
  }
  const incidentsEventHubName = (process.env.EH_INCIDENTS ?? 'incidents-eh').trim();
  const locationsEventHubName = (process.env.EH_LOCATIONS ?? 'locations-eh').trim();
  const eventHubConsumerGroup = (process.env.EH_CONSUMER_GROUP ?? 'af2-cg').trim();
  const eventHubMaxBatchSize = parseIntWithDefault(process.env.EH_MAX_BATCH_SIZE, 10, { min: 1 });
  const eventHubMaxWaitTimeSec = parseIntWithDefault(process.env.EH_MAX_WAIT_TIME_SEC, 5, {
    min: 0,
  });

  // Service Bus (Notification)
  const notificationServiceBusConnectionString = process.env.NOTIFICATION_SERVICE_BUS_CONNECTION_STRING?.trim();
  const notificationServiceBusTopicName = process.env.NOTIFICATION_SERVICE_BUS_TOPIC_NAME?.trim() ?? 'notification';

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
    eventHubConnectionString,
    incidentsEventHubName,
    locationsEventHubName,
    eventHubConsumerGroup,
    eventHubMaxBatchSize,
    eventHubMaxWaitTimeSec,
    notificationServiceBusConnectionString,
    notificationServiceBusTopicName,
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
