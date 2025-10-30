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

  // Cosmos
  cosmosEndpoint?: string;
  cosmosKey?: string;
  cosmosConnectionString?: string;
  cosmosDb: string;
  cosmosAutoProvision: boolean;
  cosmosJobShards: number;
  cosmosRequestTimeoutMs: number;
  cosmosMaxWaitTimeSec: number;
  skipCosmosVerify: boolean;

  // Event Hubs
  eventHubConnectionString: string;
  incidentsEventHubName: string;
  locationsEventHubName: string;
  eventHubConsumerGroup: string;
  eventHubMaxBatchSize: number;
  eventHubMaxWaitTimeSec: number;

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

function parseIntWithDefault(
  raw: string | undefined,
  def: number,
  opts?: { min?: number },
): number {
  const n = parseInt(raw ?? '', 10);
  if (!Number.isFinite(n)) return def;
  if (opts?.min != null && n < opts.min) return def;
  return n;
}

function parseFloatWithDefault(
  raw: string | undefined,
  def: number,
  opts?: { min?: number },
): number {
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
    process.env.VITEST_WORKER_ID != null ||
    process.env.VITEST === 'true' ||
    process.env.NODE_ENV === 'test';
  if (isTestRun) {
    if (
      process.env.PG_CONNECTION_STRING == null ||
      process.env.PG_CONNECTION_STRING.trim() === ''
    ) {
      process.env.PG_CONNECTION_STRING =
        'postgres://postgres:postgres@localhost:5432/proximity_alerts';
    }
    if (
      process.env.PG_RO_CONNECTION_STRING == null ||
      process.env.PG_RO_CONNECTION_STRING.trim() === ''
    ) {
      process.env.PG_RO_CONNECTION_STRING = process.env.PG_CONNECTION_STRING;
    }
    if (process.env.EH_CONN == null || process.env.EH_CONN.trim() === '') {
      process.env.EH_CONN =
        'Endpoint=sb://local/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=local;EntityPath=events';
    }
    if (process.env.REDIS_URL == null || process.env.REDIS_URL.trim() === '') {
      process.env.REDIS_URL = 'redis://localhost:6379';
    }
    // Avoid provisioning in unit tests
    if (
      process.env.COSMOS_AUTO_PROVISION == null ||
      process.env.COSMOS_AUTO_PROVISION.trim() === ''
    ) {
      process.env.COSMOS_AUTO_PROVISION = 'false';
    }
    // Provide a valid, local Cosmos endpoint/key to satisfy SDK URL validation without making network calls
    if (process.env.COSMOS_ENDPOINT == null || process.env.COSMOS_ENDPOINT.trim() === '') {
      process.env.COSMOS_ENDPOINT = 'https://localhost:8081';
    }
    if (process.env.COSMOS_KEY == null || process.env.COSMOS_KEY.trim() === '') {
      process.env.COSMOS_KEY = 'local-test-key';
    }
    // Ensure any optional verification logic is skipped in tests
    if (process.env.SKIP_COSMOS_VERIFY == null || process.env.SKIP_COSMOS_VERIFY.trim() === '') {
      process.env.SKIP_COSMOS_VERIFY = 'true';
    }
    // Quieter logs in tests
    if (process.env.LOG_LEVEL == null || process.env.LOG_LEVEL.trim() === '') {
      process.env.LOG_LEVEL = 'warn';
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
  const redisReconnectMaxDelayMs = parseIntWithDefault(
    process.env.REDIS_RECONNECT_MAX_DELAY_MS,
    500,
    { min: 0 },
  );

  // Cosmos
  let cosmosEndpoint = process.env.COSMOS_ENDPOINT?.trim();
  let cosmosKey = process.env.COSMOS_KEY?.trim();
  const cosmosConnectionString = process.env.COSMOS_CONNECTION_STRING?.trim();
  const hasCosmosEndpoint = typeof cosmosEndpoint === 'string' && cosmosEndpoint !== '';
  const hasCosmosKey = typeof cosmosKey === 'string' && cosmosKey !== '';
  const hasCosmosConnStr =
    typeof cosmosConnectionString === 'string' && cosmosConnectionString !== '';
  if ((!hasCosmosEndpoint || !hasCosmosKey) && hasCosmosConnStr) {
    const parts = cosmosConnectionString
      .split(';')
      .map(p => p.trim())
      .filter(Boolean);
    const map: Record<string, string> = {};
    for (const p of parts) {
      const eq = p.indexOf('=');
      if (eq > 0) map[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    }
    cosmosEndpoint = cosmosEndpoint ?? map.AccountEndpoint ?? map.Endpoint;
    cosmosKey = cosmosKey ?? map.AccountKey ?? map.Key;
  }
  // Final safety net for tests: ensure valid defaults if still missing
  if (isTestRun) {
    if (cosmosEndpoint == null || cosmosEndpoint === '') {
      cosmosEndpoint = 'https://localhost:8081';
    }
    if (cosmosKey == null || cosmosKey === '') {
      cosmosKey = 'local-test-key';
    }
  }
  const cosmosDb = (process.env.COSMOS_DB ?? 'cosnodb-pub').trim();
  const cosmosAutoProvision = parseBool(process.env.COSMOS_AUTO_PROVISION, true);
  const cosmosJobShards = parseIntWithDefault(process.env.COSMOS_JOB_SHARDS, 10, { min: 1 });
  const cosmosRequestTimeoutMs = parseIntWithDefault(process.env.COSMOS_REQUEST_TIMEOUT_MS, 10000, {
    min: 0,
  });
  const cosmosMaxWaitTimeSec = parseIntWithDefault(process.env.COSMOS_MAX_WAIT_TIME_SEC, 30, {
    min: 0,
  });
  const skipCosmosVerify = parseBool(process.env.SKIP_COSMOS_VERIFY, false);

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

  // Processor tuning
  const catchupMinDistanceMeters = parseIntWithDefault(
    process.env.CATCHUP_MIN_DISTANCE_METERS,
    200,
    { min: 0 },
  );
  const catchupMinIntervalMs = parseIntWithDefault(process.env.CATCHUP_MIN_INTERVAL_MS, 300000, {
    min: 0,
  });
  const userLocationsGeohashPrecision = parseIntWithDefault(
    process.env.USER_LOCATIONS_GEOHASH_PRECISION,
    5,
    { min: 1 },
  );
  const enableLoiEventsInLocationStream = parseBool(
    process.env.ENABLE_LOI_EVENTS_IN_LOCATION_STREAM,
    false,
  );
  const perimeterReminderIntervalMsRaw = process.env.PERIMETER_REMINDER_INTERVAL_MS;

  // Domain validators
  const eventMetadataMaxBytes = parseIntWithDefault(process.env.EVENT_METADATA_MAX_BYTES, 16384, {
    min: 1,
  });
  const eventCoordinateMaxDecimals = parseIntWithDefault(
    process.env.EVENT_COORDINATE_MAX_DECIMALS,
    6,
    { min: 0 },
  );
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
    cosmosEndpoint,
    cosmosKey,
    cosmosConnectionString,
    cosmosDb,
    cosmosAutoProvision,
    cosmosJobShards,
    cosmosRequestTimeoutMs,
    cosmosMaxWaitTimeSec,
    skipCosmosVerify,
    eventHubConnectionString,
    incidentsEventHubName,
    locationsEventHubName,
    eventHubConsumerGroup,
    eventHubMaxBatchSize,
    eventHubMaxWaitTimeSec,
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
    pgRoConnectionString != null && pgRoConnectionString !== ''
      ? { ...baseConfig, pgRoConnectionString }
      : baseConfig;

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
