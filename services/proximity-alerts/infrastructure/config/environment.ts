import { ConfigurationError } from '@intterra/errors';

export interface EnvironmentConfig {
  // Common
  nodeEnv: string;
  logLevel: string;

  // Postgres
  pgConnectionString: string;
  pgMaxConnections: number;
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

function isTestEnv(env: NodeJS.ProcessEnv): boolean {
  return env.VITEST_WORKER_ID != null || env.VITEST === 'true' || env.NODE_ENV === 'test';
}

function validatePostgresConnectionString(value: string, name: string): string {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    const scheme = url.protocol.replace(':', '');
    if (scheme !== 'postgres' && scheme !== 'postgresql') {
      throw new Error(`invalid scheme "${scheme}"`);
    }
    if (!url.hostname) throw new Error('missing host');
    if (!url.pathname || url.pathname === '/' || url.pathname.length <= 1) {
      throw new Error('missing database name in path');
    }
    return trimmed;
  } catch {
    throw new ConfigurationError(`${name} must be a valid postgres URI like postgres://user:pass@host:port/dbname`);
  }
}

function validateRedisUrl(value: string, name: string): string {
  const trimmed = value.trim();
  try {
    const url = new URL(trimmed);
    const scheme = url.protocol.replace(':', '');
    if (scheme !== 'redis' && scheme !== 'rediss') {
      throw new Error(`invalid scheme "${scheme}"`);
    }
    if (!url.hostname) throw new Error('missing host');
    return trimmed;
  } catch {
    throw new ConfigurationError(`${name} must be a valid redis URI like redis://host:port`);
  }
}

function validateServiceBusConnectionString(value: string, name: string): string {
  const trimmed = value.trim();
  // Basic validation: Endpoint=sb://<host>/;SharedAccessKeyName=...;SharedAccessKey=...
  const endpointMatch = /Endpoint=sb:\/\/([^/;]+)\/;/.exec(trimmed);
  const hasSasKeyName = /(?:^|;)SharedAccessKeyName=[^;]+(;|$)/.test(trimmed);
  const hasSasKey = /(?:^|;)SharedAccessKey=[^;]+(;|$)/.test(trimmed);
  if (!endpointMatch || !hasSasKeyName || !hasSasKey) {
    throw new ConfigurationError(
      `${name} must include Endpoint=sb://<host>/;SharedAccessKeyName=...;SharedAccessKey=...`,
    );
  }
  return trimmed;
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

export function loadEnvironment(env: NodeJS.ProcessEnv = process.env): EnvironmentConfig {
  const testRun = isTestEnv(env);

  // Common
  const nodeEnv = (env.NODE_ENV ?? 'development').trim();
  const logLevel = (env.LOG_LEVEL ?? (testRun ? 'warn' : 'info')).trim();

  // Postgres
  const pgConnectionStringRaw =
    env.PG_CONNECTION_STRING?.trim() ?? (testRun ? 'postgres://postgres:postgres@localhost:5432/proximity_alerts' : '');
  if (pgConnectionStringRaw == null || pgConnectionStringRaw === '') {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }
  const pgConnectionString = validatePostgresConnectionString(pgConnectionStringRaw, 'PG_CONNECTION_STRING');
  const pgMaxConnections = parseIntWithDefault(env.PG_MAX_CONNECTIONS, 20, {
    min: 1,
  });
  const pgIdleTimeoutMs = parseIntWithDefault(env.PG_IDLE_TIMEOUT_MS, 30000, { min: 0 });
  const pgConnectionTimeoutMs = parseIntWithDefault(env.PG_CONNECTION_TIMEOUT_MS, 10000, {
    min: 0,
  });

  // Redis
  const redisUrlRaw = env.REDIS_URL?.trim() ?? (testRun ? 'redis://localhost:6379' : '');
  if (redisUrlRaw == null || redisUrlRaw === '') {
    throw new ConfigurationError('REDIS_URL must be set');
  }
  const redisUrl = validateRedisUrl(redisUrlRaw, 'REDIS_URL');
  const redisReconnectMultiplier = parseIntWithDefault(env.REDIS_RECONNECT_MULTIPLIER, 50, {
    min: 1,
  });
  const redisReconnectMaxDelayMs = parseIntWithDefault(env.REDIS_RECONNECT_MAX_DELAY_MS, 500, { min: 0 });

  // Notification Job Sharding
  const notificationJobShards = parseIntWithDefault(env.NOTIFICATION_JOB_SHARDS, 1, {
    min: 1,
  });

  // Service Bus (shared connection for both notifications and locations)
  const serviceBusConnectionStringRaw =
    env.SB_CONN?.trim() ??
    (testRun ? 'Endpoint=sb://local/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=local' : '');
  if (serviceBusConnectionStringRaw == null || serviceBusConnectionStringRaw === '') {
    throw new ConfigurationError('SB_CONN must be set');
  }
  const serviceBusConnectionString = validateServiceBusConnectionString(serviceBusConnectionStringRaw, 'SB_CONN');
  const notificationServiceBusQueueName = env.SB_NOTIFICATIONS_QUEUE?.trim() ?? (testRun ? 'notification' : undefined);
  if (notificationServiceBusQueueName == null || notificationServiceBusQueueName === '') {
    throw new ConfigurationError('SB_NOTIFICATIONS_QUEUE must be set');
  }
  const locationsServiceBusQueueName = env.SB_LOCATIONS_QUEUE?.trim() ?? (testRun ? 'location-processor' : undefined);
  if (locationsServiceBusQueueName == null || locationsServiceBusQueueName === '') {
    throw new ConfigurationError('SB_LOCATIONS_QUEUE must be set');
  }

  // Processor tuning
  const catchupMinDistanceMeters = parseIntWithDefault(env.CATCHUP_MIN_DISTANCE_METERS, 200, { min: 0 });
  const catchupMinIntervalMs = parseIntWithDefault(env.CATCHUP_MIN_INTERVAL_MS, 300000, {
    min: 0,
  });
  const userLocationsGeohashPrecision = parseIntWithDefault(env.USER_LOCATIONS_GEOHASH_PRECISION, 5, {
    min: 1,
  });
  const enableLoiEventsInLocationStream = parseBool(env.ENABLE_LOI_EVENTS_IN_LOCATION_STREAM, false);
  const perimeterReminderIntervalMsRaw = env.PERIMETER_REMINDER_INTERVAL_MS;

  // Domain validators
  const eventMetadataMaxBytes = parseIntWithDefault(env.EVENT_METADATA_MAX_BYTES, 16384, {
    min: 1,
  });
  const eventCoordinateMaxDecimals = parseIntWithDefault(env.EVENT_COORDINATE_MAX_DECIMALS, 6, { min: 0 });
  const eventMaxRadiusMeters = parseFloatWithDefault(env.EVENT_MAX_RADIUS_METERS, 50000, {
    min: 0,
  });
  const eventMaxProximityKm = parseFloatWithDefault(env.EVENT_MAX_PROXIMITY_KM, 1000, {
    min: 0,
  });

  const baseConfig = {
    nodeEnv,
    logLevel,
    pgConnectionString,
    pgMaxConnections,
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

  return baseConfig as EnvironmentConfig;
}

let environmentInstance: EnvironmentConfig | null = null;

export function getEnvironment(): EnvironmentConfig {
  environmentInstance ??= loadEnvironment();
  return environmentInstance;
}

export function resetEnvironment(): void {
  environmentInstance = null;
}
