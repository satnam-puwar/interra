import type {
  IIncidentPerimeterService,
  IReverseGeofenceService,
  IRGIIndexService,
  IIncidentRGIReindexService,
  IPerimeterStateService,
  IProcessorCoreService,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  INotificationJobRepository,
  INotificationHistoryRepository,
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  ICosmosService,
  IEventHubService,
  IKeyValueService,
  IDatabaseService,
} from '@domain/interfaces';
import type { LocationEvent } from '@domain/types/events';
import {
  IncidentPerimeterService,
  ReverseGeofenceService,
  RGIIndexService,
  IncidentRGIReindexService,
  PerimeterStateService,
  LocationProcessorCoreService,
  LoiUpdateProcessorService,
  NotificationQueueService,
} from '@app/services';
import type { EnvironmentConfig } from '@infrastructure/config/environment';

export interface ApplicationServices {
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  incidentRGIReindexService: IIncidentRGIReindexService;
  perimeterStateService: IPerimeterStateService;
  locationProcessorService: IProcessorCoreService<LocationEvent>;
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
    notificationJobRepository: INotificationJobRepository;
    notificationHistoryRepository: INotificationHistoryRepository;
  },
  infra: {
    redisService: IKeyValueService;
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
    notificationJobRepository,
    notificationHistoryRepository,
  } = repos;
  const { redisService, cosmosService } = infra;

  const notificationQueueService = new NotificationQueueService(
    notificationJobRepository,
    notificationHistoryRepository,
  );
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

  // Create LoiUpdateProcessorService with direct dependencies
  const loiUpdateProcessorService = new LoiUpdateProcessorService({
    reverseGeofenceService,
    incidentRepository,
    perimeterStateService,
    notificationQueueService,
  });

  // Use LocationProcessorCoreService for Azure Functions context (no EventHub consumer)
  // For standalone service with polling, use LocationProcessorService wrapper
  const locationProcessorService = new LocationProcessorCoreService(
    {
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
      loiUpdateProcessorService,
    },
  );

  // Attach LOI processor to location processor for mixed event streams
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
