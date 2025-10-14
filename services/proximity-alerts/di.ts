import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import type { ProximityDatabase } from './infrastructure/database/database.js';
import {
  DatabaseService,
  RedisService,
  CosmosService,
  EventHubService,
  IncidentPerimeterService,
  ReverseGeofenceService,
  RGIIndexService,
  IncidentRGIReindexService,
  LocationProcessorService,
  PerimeterStateService,
  LoiUpdateProcessorService,
  NotificationQueueService,
} from './app/services';
import {
  PgIncidentRepository,
  PgLocationOfInterestRepository,
  PgReverseGeofenceIndexRepository,
  PgUserPerimeterStateRepository,
} from './adapters/database/index.js';

export interface ProximityAlertsDIContainer {
  // Database
  db: Kysely<ProximityDatabase>;

  // Infrastructure Services
  databaseService: DatabaseService;
  redisService: RedisService;
  cosmosService: CosmosService;
  eventHubService: EventHubService;

  // Repository Services
  incidentRepository: PgIncidentRepository;
  locationOfInterestRepository: PgLocationOfInterestRepository;
  reverseGeofenceIndexRepository: PgReverseGeofenceIndexRepository;
  userPerimeterStateRepository: PgUserPerimeterStateRepository;

  // Business Logic Services
  incidentPerimeterService: IncidentPerimeterService;
  reverseGeofenceService: ReverseGeofenceService;
  rgiIndexService: RGIIndexService;
  incidentRGIReindexService: IncidentRGIReindexService;
  perimeterStateService: PerimeterStateService;
  locationProcessorService: LocationProcessorService;
  loiUpdateProcessorService: LoiUpdateProcessorService;
  notificationQueueService: NotificationQueueService;
}

// Create and configure the DI container
export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  // Validate required environment variables
  const connectionString = process.env.PG_CONNECTION_STRING;
  if (connectionString == null || connectionString.trim() === '') {
    throw new Error('PG_CONNECTION_STRING environment variable must be set and non-empty');
  }

  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const cosmosEndpoint = process.env.COSMOS_ENDPOINT;
  const cosmosKey = process.env.COSMOS_KEY;
  const cosmosDb = process.env.COSMOS_DB ?? 'prox';
  const eventHubConnectionString = process.env.EH_CONN;
  const incidentsEventHubName = process.env.EH_INCIDENTS ?? 'incidents-eh';
  const locationsEventHubName = process.env.EH_LOCATIONS ?? 'locations-eh';

  if (
    cosmosEndpoint == null ||
    cosmosEndpoint.trim() === '' ||
    cosmosKey == null ||
    cosmosKey.trim() === ''
  ) {
    throw new Error('COSMOS_ENDPOINT and COSMOS_KEY environment variables must be set');
  }

  if (eventHubConnectionString == null || eventHubConnectionString.trim() === '') {
    throw new Error('EH_CONN environment variable must be set');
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

  const eventHubService = new EventHubService(
    eventHubConnectionString,
    incidentsEventHubName,
    locationsEventHubName,
  );

  // Create repositories
  const incidentRepository = new PgIncidentRepository(db);
  const locationOfInterestRepository = new PgLocationOfInterestRepository(db);
  const reverseGeofenceIndexRepository = new PgReverseGeofenceIndexRepository(db);
  const userPerimeterStateRepository = new PgUserPerimeterStateRepository(db);

  // Create business logic services
  const incidentPerimeterService = new IncidentPerimeterService(db);
  const reverseGeofenceService = new ReverseGeofenceService(db);
  const rgiIndexService = new RGIIndexService(db);
  const incidentRGIReindexService = new IncidentRGIReindexService(db);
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
      databaseService,
      incidentPerimeterService,
      reverseGeofenceService,
      rgiIndexService,
      perimeterStateService,
      incidentRepository,
    } as ProximityAlertsDIContainer,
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
  } as ProximityAlertsDIContainer);

  // Create notification queue service
  const notificationQueueService = new NotificationQueueService(cosmosService);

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
