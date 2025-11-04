import type {
  ICosmosService,
  IIncidentPerimeterService,
  IIncidentRepository,
  ILoiUpdateProcessorService,
  INotificationQueueService,
  IPerimeterStateService,
  IKeyValueService,
  IReverseGeofenceService,
  IRGIIndexService,
} from '@domain/interfaces';

export interface LocationProcessorDeps {
  redisService: IKeyValueService;
  cosmosService: ICosmosService;
  incidentPerimeterService: IIncidentPerimeterService;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  perimeterStateService: IPerimeterStateService;
  incidentRepository: IIncidentRepository;
  notificationQueueService: INotificationQueueService;
  loiUpdateProcessorService?: ILoiUpdateProcessorService;
}
