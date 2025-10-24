import type {
  ICosmosService,
  IDatabaseService,
  IEventHubService,
  IIncidentPerimeterService,
  IIncidentRepository,
  IIncidentRGIReindexService,
  ILocationOfInterestRepository,
  ILocationProcessorService,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IRedisService,
  IReverseGeofenceIndexRepository,
  IReverseGeofenceService,
  IRGIIndexService,
  IUserPerimeterStateRepository,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database/database';
import {
  PgIncidentRepository,
  PgLocationOfInterestRepository,
  PgReverseGeofenceIndexRepository,
  PgUserPerimeterStateRepository,
} from '@infrastructure/repositories';
import { ConfigurationError } from '@intterra/errors';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import {
  CosmosService,
  DatabaseService,
  EventHubService,
  IncidentPerimeterService,
  IncidentRGIReindexService,
  LocationProcessorService,
  LoiUpdateProcessorService,
  NotificationQueueService,
  PerimeterStateService,
  RedisService,
  ReverseGeofenceService,
  RGIIndexService,
} from './services';

export interface ProximityAlertsDIContainer {
  // Database
  db: Kysely<ProximityDatabase>;

  // Infrastructure Services
  databaseService: IDatabaseService;
  redisService: IRedisService;
  cosmosService: ICosmosService;
  eventHubService: IEventHubService;

  // Repository Services
  incidentRepository: IIncidentRepository;
  locationOfInterestRepository: ILocationOfInterestRepository;
  reverseGeofenceIndexRepository: IReverseGeofenceIndexRepository;
  userPerimeterStateRepository: IUserPerimeterStateRepository;

  // Business Logic Services
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  incidentRGIReindexService: IIncidentRGIReindexService;
  perimeterStateService: IPerimeterStateService;
  locationProcessorService: ILocationProcessorService;
  loiUpdateProcessorService: ILoiUpdateProcessorService;
  notificationQueueService: INotificationQueueService;
}

// Create and configure the DI container
export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  // Validate required environment variables
  const connectionString = process.env.PG_CONNECTION_STRING;
  if (connectionString == null || connectionString.trim() === '') {
    throw new ConfigurationError(
      'PG_CONNECTION_STRING environment variable must be set and non-empty',
    );
  }

  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';

  // Allow either separate endpoint/key or a single connection string
  let cosmosEndpoint = process.env.COSMOS_ENDPOINT;
  let cosmosKey = process.env.COSMOS_KEY;
  const cosmosConnectionString = process.env.COSMOS_CONNECTION_STRING;
  if (
    (cosmosEndpoint == null || cosmosEndpoint === '' || cosmosKey == null || cosmosKey === '') &&
    cosmosConnectionString != null &&
    cosmosConnectionString !== ''
  ) {
    // Typical formats:
    // AccountEndpoint=https://<acct>.documents.azure.com:443/;AccountKey=<key>;
    // Endpoint=https://<acct>.documents.azure.com:443/;Key=<key>;
    const parts = cosmosConnectionString
      .split(';')
      .map(p => p.trim())
      .filter(Boolean);
    const map: Record<string, string> = {};
    for (const p of parts) {
      const eq = p.indexOf('=');
      if (eq > 0) {
        const k = p.slice(0, eq).trim();
        const v = p.slice(eq + 1).trim();
        map[k] = v;
      }
    }
    cosmosEndpoint = cosmosEndpoint ?? map.AccountEndpoint ?? map.Endpoint;
    cosmosKey = cosmosKey ?? map.AccountKey ?? map.Key;
  }
  const cosmosDb = process.env.COSMOS_DB ?? 'cosnodb-pub';
  const eventHubConnectionString = process.env.EH_CONN;
  const incidentsEventHubName = process.env.EH_INCIDENTS ?? 'incidents-eh';
  const locationsEventHubName = process.env.EH_LOCATIONS ?? 'locations-eh';

  if (
    cosmosEndpoint == null ||
    cosmosEndpoint.trim() === '' ||
    cosmosKey == null ||
    cosmosKey.trim() === ''
  ) {
    throw new ConfigurationError(
      'COSMOS_ENDPOINT and COSMOS_KEY environment variables must be set',
    );
  }

  if (eventHubConnectionString == null || eventHubConnectionString.trim() === '') {
    throw new ConfigurationError('EH_CONN environment variable must be set');
  }

  // Create database connection with PostgreSQL
  const db = new Kysely<ProximityDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString,
        max: parseInt(process.env.PG_MAX_CONNECTIONS_WRITE ?? '20'),
        idleTimeoutMillis: parseInt(process.env.PG_IDLE_TIMEOUT_MS ?? '30000'),
        connectionTimeoutMillis: parseInt(process.env.PG_CONNECTION_TIMEOUT_MS ?? '10000'),
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create infrastructure services
  const databaseService = new DatabaseService(
    connectionString,
    process.env.PG_RO_CONNECTION_STRING,
    parseInt(process.env.PG_MAX_CONNECTIONS_WRITE ?? '20'),
    parseInt(process.env.PG_MAX_CONNECTIONS_READ ?? '10'),
    parseInt(process.env.PG_IDLE_TIMEOUT_MS ?? '30000'),
    parseInt(process.env.PG_CONNECTION_TIMEOUT_MS ?? '10000'),
  );

  const redisService = new RedisService(
    redisUrl,
    parseInt(process.env.REDIS_RECONNECT_MULTIPLIER ?? '50'),
    parseInt(process.env.REDIS_RECONNECT_MAX_DELAY_MS ?? '500'),
  );

  // Connect to Redis
  try {
    await redisService.connect();
    console.log('✅ Redis connection successful');
  } catch (error) {
    console.error('❌ Redis connection failed:', error);
    throw error;
  }

  const cosmosService = new CosmosService(
    cosmosEndpoint,
    cosmosKey,
    cosmosDb,
    parseInt(process.env.COSMOS_REQUEST_TIMEOUT_MS ?? '10000'),
    parseInt(process.env.COSMOS_MAX_WAIT_TIME_SEC ?? '30'),
  );
  // Log cosmos DB and container presence (non-fatal if missing)
  if ((process.env.SKIP_COSMOS_VERIFY ?? 'false') !== 'true') {
    try {
      await cosmosService.verifyInfrastructure();
    } catch {
      // ignore – tests or local runs may not have Cosmos available
    }
  }

  const eventHubService = new EventHubService(
    eventHubConnectionString,
    incidentsEventHubName,
    locationsEventHubName,
  );

  // Create notification queue service early so other services can use it
  const notificationQueueService = new NotificationQueueService(cosmosService);

  // Create repositories
  const incidentRepository = new PgIncidentRepository(db);
  const locationOfInterestRepository = new PgLocationOfInterestRepository(db);
  const reverseGeofenceIndexRepository = new PgReverseGeofenceIndexRepository(db);
  const userPerimeterStateRepository = new PgUserPerimeterStateRepository(db);

  // Create business logic services
  const incidentPerimeterService = new IncidentPerimeterService(incidentRepository);
  const reverseGeofenceService: IReverseGeofenceService = new ReverseGeofenceService(
    reverseGeofenceIndexRepository,
  );
  const rgiIndexService: IRGIIndexService = new RGIIndexService(
    incidentRepository,
    reverseGeofenceIndexRepository,
  );
  const incidentRGIReindexService = new IncidentRGIReindexService(
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
  );
  const perimeterStateService = new PerimeterStateService(
    redisService,
    userPerimeterStateRepository,
  );

  // Create location processor service
  const locationProcessorService = new LocationProcessorService(
    {
      connectionString: eventHubConnectionString,
      eventHubName: locationsEventHubName,
      consumerGroup: process.env.EH_CONSUMER_GROUP ?? 'af2-cg',
      maxBatchSize: parseInt(process.env.EH_MAX_BATCH_SIZE ?? '10'),
      maxWaitTimeInSeconds: parseInt(process.env.EH_MAX_WAIT_TIME_SEC ?? '5'),
      catchupMinDistanceMeters: parseInt(process.env.CATCHUP_MIN_DISTANCE_METERS ?? '200'),
      catchupMinIntervalMs: parseInt(process.env.CATCHUP_MIN_INTERVAL_MS ?? '300000'),
      userLocationsGeohashPrecision: parseInt(process.env.USER_LOCATIONS_GEOHASH_PRECISION ?? '5'),
      enableLoiEventsInLocationStream:
        (process.env.ENABLE_LOI_EVENTS_IN_LOCATION_STREAM ?? 'false') === 'true',
    },
    {
      redisService,
      cosmosService,
      incidentPerimeterService,
      reverseGeofenceService,
      rgiIndexService,
      perimeterStateService,
      incidentRepository,
      notificationQueueService,
      // loiUpdateProcessorService will be attached after it is created
    },
  );

  // Create LOI update processor service
  const loiUpdateProcessorService = new LoiUpdateProcessorService({
    db,
    databaseService,
    redisService,
    cosmosService,
    eventHubService,
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
    incidentPerimeterService,
    reverseGeofenceService,
    rgiIndexService,
    incidentRGIReindexService,
    perimeterStateService,
    locationProcessorService,
    notificationQueueService,
    loiUpdateProcessorService: undefined, // Will be set after creation
  } as ProximityAlertsDIContainer);

  // Wire the loiUpdateProcessorService into the location processor deps now that it exists
  locationProcessorService.setLoiUpdateProcessorService(loiUpdateProcessorService);

  return {
    db,
    databaseService,
    redisService,
    cosmosService,
    eventHubService,
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
    incidentPerimeterService,
    reverseGeofenceService,
    rgiIndexService,
    incidentRGIReindexService,
    perimeterStateService,
    locationProcessorService,
    loiUpdateProcessorService,
    notificationQueueService,
  };
}
