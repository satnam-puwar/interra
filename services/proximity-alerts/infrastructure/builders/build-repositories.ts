import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type {
  IDatabaseService,
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  ICosmosService,
  INotificationJobRepository,
  INotificationHistoryRepository,
} from '@domain/interfaces';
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

export function buildRepositories(
  databaseService: IDatabaseService,
  cosmosService: ICosmosService,
): Repositories {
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
