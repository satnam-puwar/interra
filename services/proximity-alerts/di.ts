import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type {
  ICosmosService,
  IDatabaseService,
  IEventHubService,
  IIncidentPerimeterService,
  IIncidentRepository,
  IIncidentRGIReindexService,
  ILocationOfInterestRepository,
  ILocationProcessorCoreService,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IRedisService,
  IReverseGeofenceIndexRepository,
  IReverseGeofenceService,
  IRGIIndexService,
  IUserPerimeterStateRepository,
  INotificationJobRepository,
  INotificationHistoryRepository,
} from '@domain/interfaces';
import { getEnvironment } from '@infrastructure/config/environment';
import { buildRedis } from '@infrastructure/builders/build-redis';
import { buildCosmos } from '@infrastructure/builders/build-cosmos';
import { buildEventHub } from '@infrastructure/builders/build-eventhub';
import { buildRepositories } from '@infrastructure/builders/build-repositories';
import { buildApplicationServices } from '@app/builders/build-application-services';
import { DatabaseService } from '@infrastructure/services/database.service';
import pino from 'pino';

const logger = pino({
  level: getEnvironment().logLevel ?? 'info',
  base: { service: 'proximity-alerts-di' },
});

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
  notificationJobRepository: INotificationJobRepository;
  notificationHistoryRepository: INotificationHistoryRepository;

  // Business Logic Services
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  incidentRGIReindexService: IIncidentRGIReindexService;
  perimeterStateService: IPerimeterStateService;
  locationProcessorService: ILocationProcessorCoreService;
  loiUpdateProcessorService: ILoiUpdateProcessorService;
  notificationQueueService: INotificationQueueService;
}

export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  const env = getEnvironment();

  // Track partially initialized services for cleanup if a later step fails
  let databaseService: IDatabaseService | undefined;
  let redisService: IRedisService | undefined;
  let eventHubService: IEventHubService | undefined;
  let db: Kysely<ProximityDatabase> | undefined;

  try {
    // Infra - Database Service (single source of truth for DB connections)
    databaseService = new DatabaseService(
      env.pgConnectionString,
      env.pgRoConnectionString,
      env.pgMaxConnectionsWrite,
      env.pgMaxConnectionsRead,
      env.pgIdleTimeoutMs,
      env.pgConnectionTimeoutMs,
    );

    // Verify database connection
    const isHealthy = await databaseService.healthCheck();
    if (isHealthy) {
      logger.info('✅ Database connection successful');
    } else {
      logger.error('❌ Database connection failed');
      throw new Error('Database health check failed during container initialization');
    }

    db = databaseService.db as Kysely<ProximityDatabase>;

    // Redis
    redisService = buildRedis(env);
    await redisService.connect();

    // Cosmos (no close method; best-effort verify)
    const cosmosService = buildCosmos(env);
    if (!env.skipCosmosVerify) {
      try {
        await cosmosService.verifyInfrastructure();
      } catch {
        // ignore optional verification failures in some environments
      }
    }

    // Event Hub
    eventHubService = buildEventHub(env);

    // Repositories
    const repos = buildRepositories(databaseService, cosmosService);

    // App services
    const services = buildApplicationServices(env, repos, {
      redisService,
      cosmosService,
      eventHubService,
      databaseService,
    });

    return {
      db: db!,
      databaseService,
      redisService,
      cosmosService,
      eventHubService,
      ...repos,
      ...services,
    };
  } catch (error) {
    // Clean up any resources that may have been initialized before the failure
    logger.error(
      { error },
      '❌ Error during container initialization; cleaning up partial resources',
    );
    try {
      await eventHubService?.close();
    } catch (ehErr) {
      logger.warn({ error: ehErr }, '⚠️ Error closing event hub service during cleanup');
    }
    try {
      await redisService?.close();
    } catch (rErr) {
      logger.warn({ error: rErr }, '⚠️ Error closing redis service during cleanup');
    }
    try {
      await databaseService?.close();
    } catch (dbErr) {
      logger.warn({ error: dbErr }, '⚠️ Error closing database service during cleanup');
    }
    throw error;
  }
}

/**
 * Dispose of the DI container and close all connections
 */
export async function disposeContainer(container: ProximityAlertsDIContainer): Promise<void> {
  logger.info('Disposing proximity alerts container...');
  try {
    await container.databaseService.close();
    await container.redisService.close();
    await container.eventHubService.close();
    logger.info('✅ Container disposed successfully');
  } catch (error) {
    logger.error({ error }, '❌ Error disposing container');
    throw error;
  }
}
