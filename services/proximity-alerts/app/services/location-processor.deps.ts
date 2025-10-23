import type {
  ICosmosService,
  IIncidentPerimeterService,
  IIncidentRepository,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IRedisService,
  IReverseGeofenceService,
  IRGIIndexService,
} from '@domain/interfaces';

export interface LocationProcessorDeps {
  redisService: IRedisService;
  cosmosService: ICosmosService;
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  perimeterStateService: IPerimeterStateService;
  incidentRepository: IIncidentRepository;
  notificationQueueService: INotificationQueueService;
  loiUpdateProcessorService?: ILoiUpdateProcessorService;
}
