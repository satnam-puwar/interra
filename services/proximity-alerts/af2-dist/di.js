"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createProximityAlertsContainer = createProximityAlertsContainer;
const kysely_1 = require("kysely");
const pg_1 = require("pg");
const services_1 = require("./app/services");
const index_js_1 = require("./adapters/database/index.js");
// Create and configure the DI container
async function createProximityAlertsContainer() {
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
    if (cosmosEndpoint == null ||
        cosmosEndpoint.trim() === '' ||
        cosmosKey == null ||
        cosmosKey.trim() === '') {
        throw new Error('COSMOS_ENDPOINT and COSMOS_KEY environment variables must be set');
    }
    if (eventHubConnectionString == null || eventHubConnectionString.trim() === '') {
        throw new Error('EH_CONN environment variable must be set');
    }
    // Create database connection with PostgreSQL
    const db = new kysely_1.Kysely({
        dialect: new kysely_1.PostgresDialect({
            pool: new pg_1.Pool({
                connectionString,
                max: parseInt(process.env.PG_MAX_CONNECTIONS_WRITE ?? '20'),
                idleTimeoutMillis: parseInt(process.env.PG_IDLE_TIMEOUT_MS ?? '30000'),
                connectionTimeoutMillis: parseInt(process.env.PG_CONNECTION_TIMEOUT_MS ?? '10000'),
            }),
        }),
        plugins: [
            new kysely_1.CamelCasePlugin(), // Convert snake_case to camelCase automatically
        ],
    });
    // Test database connection
    try {
        await db.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
        console.log('✅ Database connection successful');
    }
    catch (error) {
        console.error('❌ Database connection failed:', error);
        throw error;
    }
    // Create infrastructure services
    const databaseService = new services_1.DatabaseService(connectionString, process.env.PG_RO_CONNECTION_STRING, parseInt(process.env.PG_MAX_CONNECTIONS_WRITE ?? '20'), parseInt(process.env.PG_MAX_CONNECTIONS_READ ?? '10'), parseInt(process.env.PG_IDLE_TIMEOUT_MS ?? '30000'), parseInt(process.env.PG_CONNECTION_TIMEOUT_MS ?? '10000'));
    const redisService = new services_1.RedisService(redisUrl, parseInt(process.env.REDIS_RECONNECT_MULTIPLIER ?? '50'), parseInt(process.env.REDIS_RECONNECT_MAX_DELAY_MS ?? '500'));
    const cosmosService = new services_1.CosmosService(cosmosEndpoint, cosmosKey, cosmosDb, parseInt(process.env.COSMOS_REQUEST_TIMEOUT_MS ?? '10000'), parseInt(process.env.COSMOS_MAX_WAIT_TIME_SEC ?? '30'));
    const eventHubService = new services_1.EventHubService(eventHubConnectionString, incidentsEventHubName, locationsEventHubName);
    // Create repositories
    const incidentRepository = new index_js_1.PgIncidentRepository(db);
    const locationOfInterestRepository = new index_js_1.PgLocationOfInterestRepository(db);
    const reverseGeofenceIndexRepository = new index_js_1.PgReverseGeofenceIndexRepository(db);
    const userPerimeterStateRepository = new index_js_1.PgUserPerimeterStateRepository(db);
    // Create business logic services
    const incidentPerimeterService = new services_1.IncidentPerimeterService(db);
    const reverseGeofenceService = new services_1.ReverseGeofenceService(db);
    const rgiIndexService = new services_1.RGIIndexService(db);
    const incidentRGIReindexService = new services_1.IncidentRGIReindexService(db);
    const perimeterStateService = new services_1.PerimeterStateService(redisService, userPerimeterStateRepository);
    // Create location processor service
    const locationProcessorService = new services_1.LocationProcessorService({
        connectionString: eventHubConnectionString,
        eventHubName: locationsEventHubName,
        consumerGroup: process.env.EH_CONSUMER_GROUP ?? 'af2-cg',
        maxBatchSize: parseInt(process.env.EH_MAX_BATCH_SIZE ?? '10'),
        maxWaitTimeInSeconds: parseInt(process.env.EH_MAX_WAIT_TIME_SEC ?? '5'),
    }, {
        redisService,
        cosmosService,
        databaseService,
        incidentPerimeterService,
        reverseGeofenceService,
        rgiIndexService,
        perimeterStateService,
        incidentRepository,
    });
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
    };
}
