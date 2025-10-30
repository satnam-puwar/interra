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
import { getEnvironment } from '@infrastructure/config/environment';
import { buildDb } from '@infrastructure/builders/build-db';
import { buildRedis } from '@infrastructure/builders/build-redis';
import { buildCosmos } from '@infrastructure/builders/build-cosmos';
import { buildEventHub } from '@infrastructure/builders/build-eventhub';
import { buildRepositories } from '@infrastructure/builders/build-repositories';
import { buildApplicationServices } from '@app/builders/build-application-services';
import { DatabaseService } from '@infrastructure/services/database.service';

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

export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  const env = getEnvironment();

  // Database
  const db = buildDb(env);

  // Infra
  const databaseService = new DatabaseService(
    env.pgConnectionString,
    env.pgRoConnectionString,
    env.pgMaxConnectionsWrite,
    env.pgMaxConnectionsRead,
    env.pgIdleTimeoutMs,
    env.pgConnectionTimeoutMs,
  );
  const redisService = buildRedis(env);
  await redisService.connect();
  const cosmosService = buildCosmos(env);
  if (!env.skipCosmosVerify) {
    try {
      await cosmosService.verifyInfrastructure();
    } catch {
      // ignore optional verification failures in some environments
    }
  }
  const eventHubService = buildEventHub(env);

  // Repositories
  const repos = buildRepositories(db);

  // App services
  const services = buildApplicationServices(env, repos, {
    redisService,
    cosmosService,
    eventHubService,
    databaseService,
  });

  // Patch db into LOI update processor service context if needed
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (services.loiUpdateProcessorService as any).db = db;

  return {
    db,
    databaseService,
    redisService,
    cosmosService,
    eventHubService,
    ...repos,
    ...services,
  };
}
