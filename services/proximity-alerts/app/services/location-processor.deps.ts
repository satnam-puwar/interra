import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IReverseGeofenceService } from '../../domain/interfaces/reverse-geofence.interface.js';
import type { IRGIIndexService } from '../../domain/interfaces/rgi-index.interface.js';

export interface IRedisClientLike {
  expire(key: string, seconds: number): Promise<number | boolean | void>;
}

export interface IRedisServiceLike {
  hGetAll(key: string): Promise<Record<string, string>>;
  geoAdd(key: string, lon: number, lat: number, member: string): Promise<number> | Promise<void>;
  hSet(key: string, field: string, value: string): Promise<number> | Promise<void>;
  client: IRedisClientLike;
}

export interface ICosmosServiceLike {
  shouldEnqueue(userId: string, incidentId: unknown): Promise<boolean>;
  enqueueNotification(userId: string, incidentId: unknown, notificationType: string): Promise<void>;
}

export interface IIncidentPerimeterServiceLike {
  findIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<Array<{ incidentId: unknown; distanceMeters: number }>>;
  findRecentIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
    since: Date,
  ): Promise<Array<{ incidentId: unknown; distanceMeters: number }>>;
}

export interface IPerimeterStateServiceLike {
  checkPerimeterTransition(
    userId: string,
    incidentsWithRadius: Array<{ incident: unknown; distanceMeters: number }>,
  ): Promise<
    Array<{
      shouldNotify: boolean;
      notificationType?: string | undefined;
      incidentId: unknown;
    }>
  >;
}

export interface IIncidentRepositoryLike {
  getById(id: unknown): Promise<unknown | null | undefined>;
}

export interface INotificationQueueServiceLike {
  enqueueTransitions(
    items: Array<{
      userId: UUID;
      incidentId: UUID;
      notificationType: string;
    }>,
  ): Promise<{ attempted: number; enqueued: number } | void>;
}

export interface ILoiUpdateProcessorServiceLike {
  processLoiUpdate(event: unknown): Promise<void>;
}

export interface LocationProcessorDeps {
  redisService: IRedisServiceLike;
  cosmosService: ICosmosServiceLike;
  incidentPerimeterService: IIncidentPerimeterServiceLike;
  reverseGeofenceService: IReverseGeofenceService;
  rgiIndexService: IRGIIndexService;
  perimeterStateService: IPerimeterStateServiceLike;
  incidentRepository: IIncidentRepositoryLike;
  notificationQueueService: INotificationQueueServiceLike;
  loiUpdateProcessorService?: ILoiUpdateProcessorServiceLike;
}
