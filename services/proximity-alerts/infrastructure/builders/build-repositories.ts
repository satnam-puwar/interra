import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type { IDatabaseService } from '@domain/interfaces/database.interface';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  INotificationJobRepository,
  INotificationHistoryRepository,
} from '@domain/repositories';
import type { CosmosService } from '@infrastructure/services/cosmos.service';
import {
  PgIncidentRepository,
  PgLocationOfInterestRepository,
  PgReverseGeofenceIndexRepository,
  PgUserPerimeterStateRepository,
  CosmosNotificationJobRepository,
  CosmosNotificationHistoryRepository,
} from '@infrastructure/repositories';

export interface Repositories {
  incidentRepository: IIncidentRepository;
  locationOfInterestRepository: ILocationOfInterestRepository;
  reverseGeofenceIndexRepository: IReverseGeofenceIndexRepository;
  userPerimeterStateRepository: IUserPerimeterStateRepository;
  notificationJobRepository: INotificationJobRepository;
  notificationHistoryRepository: INotificationHistoryRepository;
}

export function buildRepositories(databaseService: IDatabaseService, cosmosService: CosmosService): Repositories {
  const db = databaseService.db as Kysely<ProximityDatabase>;
  const incidentRepository = new PgIncidentRepository(db);
  const locationOfInterestRepository = new PgLocationOfInterestRepository(db);
  const reverseGeofenceIndexRepository = new PgReverseGeofenceIndexRepository(db);
  const userPerimeterStateRepository = new PgUserPerimeterStateRepository(db);
  const notificationJobRepository = new CosmosNotificationJobRepository(cosmosService);
  const notificationHistoryRepository = new CosmosNotificationHistoryRepository(cosmosService);

  return {
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
    notificationJobRepository,
    notificationHistoryRepository,
  };
}
