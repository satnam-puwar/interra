import type {
  IIncidentPerimeterService,
  IReverseGeofenceService,
  IRGIIndexService,
  IIncidentRGIReindexService,
  IPerimeterStateService,
  ILocationProcessorService,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  ICosmosService,
  IEventHubService,
  IRedisService,
  IDatabaseService,
} from '@domain/interfaces';
import {
  IncidentPerimeterService,
  ReverseGeofenceService,
  RGIIndexService,
  IncidentRGIReindexService,
  PerimeterStateService,
  LocationProcessorService,
  LoiUpdateProcessorService,
  NotificationQueueService,
} from '@app/services';
import type { EnvironmentConfig } from '@infrastructure/config/environment';
import type { ProximityAlertsDIContainer } from '@src/di';
import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';

export interface ApplicationServices {
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  incidentRGIReindexService: IIncidentRGIReindexService;
  perimeterStateService: IPerimeterStateService;
  locationProcessorService: ILocationProcessorService;
  loiUpdateProcessorService: ILoiUpdateProcessorService;
  notificationQueueService: INotificationQueueService;
}

export function buildApplicationServices(
  env: EnvironmentConfig,
  repos: {
    incidentRepository: IIncidentRepository;
    locationOfInterestRepository: ILocationOfInterestRepository;
    reverseGeofenceIndexRepository: IReverseGeofenceIndexRepository;
    userPerimeterStateRepository: IUserPerimeterStateRepository;
  },
  infra: {
    redisService: IRedisService;
    cosmosService: ICosmosService;
    eventHubService: IEventHubService;
    databaseService: IDatabaseService;
  },
): ApplicationServices {
  const {
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
  } = repos;
  const { redisService, cosmosService } = infra;

  const notificationQueueService = new NotificationQueueService(cosmosService);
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

  const locationProcessorService = new LocationProcessorService(
    {
      connectionString: env.eventHubConnectionString,
      eventHubName: env.locationsEventHubName,
      consumerGroup: env.eventHubConsumerGroup,
      maxBatchSize: env.eventHubMaxBatchSize,
      maxWaitTimeInSeconds: env.eventHubMaxWaitTimeSec,
      catchupMinDistanceMeters: env.catchupMinDistanceMeters,
      catchupMinIntervalMs: env.catchupMinIntervalMs,
      userLocationsGeohashPrecision: env.userLocationsGeohashPrecision,
      enableLoiEventsInLocationStream: env.enableLoiEventsInLocationStream,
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

  const containerForLoi: ProximityAlertsDIContainer = {
    db: undefined as unknown as Kysely<ProximityDatabase>,
    databaseService: infra.databaseService,
    redisService,
    cosmosService,
    eventHubService: infra.eventHubService,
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
    loiUpdateProcessorService: undefined as unknown as ILoiUpdateProcessorService,
  };

  const loiUpdateProcessorService = new LoiUpdateProcessorService(containerForLoi);
  // Back-reference now that instance exists
  containerForLoi.loiUpdateProcessorService = loiUpdateProcessorService;

  locationProcessorService.setLoiUpdateProcessorService(loiUpdateProcessorService);

  return {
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
