import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type {
  IDatabaseService,
  IEventPublisher,
  IIncidentPerimeterService,
  IIncidentRGIReindexService,
  IProcessorCoreService,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IKeyValueService,
  IReverseGeofenceService,
  IRGIIndexService,
} from '@domain/interfaces';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  INotificationJobRepository,
  INotificationHistoryRepository,
} from '@domain/repositories';
import type { LocationEvent } from '@domain/types/events';
import { getEnvironment } from '@infrastructure/config/environment';
import { ConfigurationError } from '@intterra/errors';
import { buildRedis } from '@infrastructure/builders/build-redis';
import { buildNotificationPublisher, buildLocationPublisher } from '@infrastructure/builders/build-service-bus';
import { buildRepositories } from '@infrastructure/builders/build-repositories';
import { buildApplicationServices } from '@app/builders/build-application-services';
import { buildDatabase } from '@infrastructure/builders/build-database';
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
  redisService: IKeyValueService;
  locationEventPublisher: IEventPublisher<LocationEvent>;
  notificationPublisher?: INotificationPublisher;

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
  locationProcessorService: IProcessorCoreService<LocationEvent>;
  loiUpdateProcessorService: ILoiUpdateProcessorService;
  notificationQueueService: INotificationQueueService;
}

export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  const env = getEnvironment();

  // Track partially initialized services for cleanup if a later step fails
  let databaseService: IDatabaseService | undefined;
  let redisService: IKeyValueService | undefined;
  let locationEventPublisher: IEventPublisher<LocationEvent> | undefined;
  let notificationPublisher: INotificationPublisher | undefined;
  let db: Kysely<ProximityDatabase> | undefined;

  try {
    // Build database connections directly
    const { db: builtDb } = buildDatabase({
      connectionString: env.pgConnectionString,
      maxConnections: env.pgMaxConnections,
      idleTimeoutMs: env.pgIdleTimeoutMs,
      connectionTimeoutMs: env.pgConnectionTimeoutMs,
    });
    db = builtDb;

    // Test database connection
    try {
      await db.selectNoFrom(eb => eb.val(1).as('ok')).executeTakeFirst();
      logger.info('✅ Database connection successful');
    } catch (error) {
      logger.error({ error }, '❌ Database connection failed');
      // If databaseService is not yet initialized, ensure we destroy the raw db to avoid leaking the pool.
      if (databaseService == null && db != null) {
        try {
          await db.destroy();
        } catch (destroyErr) {
          logger.warn({ error: destroyErr }, '⚠️ Error destroying raw db after failed connection test');
        }
      }
      throw error;
    }

    // Database Service (only for health checks and closing connections)
    databaseService = new DatabaseService(db);

    // Redis
    redisService = buildRedis(env);
    await redisService.connect();

    // Service Bus - Locations publisher (required). Validate configuration early for clarity.
    locationEventPublisher = await buildLocationPublisher(env);
    if (!locationEventPublisher) {
      throw new ConfigurationError(
        'Service Bus is not configured for location publisher: ensure SB_CONN and SB_LOCATIONS_QUEUE are set',
      );
    }

    // Service Bus - Notification publisher (optional)
    notificationPublisher = await buildNotificationPublisher(env);

    // Repositories
    const repos = buildRepositories(db, notificationPublisher);

    // App services
    const services = buildApplicationServices(env, repos, {
      redisService,
    });

    return {
      db: db!,
      databaseService,
      redisService,
      locationEventPublisher: locationEventPublisher!,
      ...(notificationPublisher ? { notificationPublisher } : {}),
      ...repos,
      ...services,
    };
  } catch (error) {
    // Clean up any resources that may have been initialized before the failure
    logger.error({ error }, '❌ Error during container initialization; cleaning up partial resources');
    try {
      await locationEventPublisher?.close();
    } catch (sbErr) {
      logger.warn({ error: sbErr }, '⚠️ Error closing service bus location publisher during cleanup');
    }
    try {
      await notificationPublisher?.close();
    } catch (sbErr) {
      logger.warn({ error: sbErr }, '⚠️ Error closing service bus publisher during cleanup');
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
    await container.locationEventPublisher.close();
    if (container.notificationPublisher) {
      await container.notificationPublisher.close();
    }
    logger.info('✅ Container disposed successfully');
  } catch (error) {
    logger.error({ error }, '❌ Error disposing container');
    throw error;
  }
}
