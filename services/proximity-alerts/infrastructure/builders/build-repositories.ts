import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
  INotificationJobRepository,
  INotificationHistoryRepository,
} from '@domain/repositories';
import type { INotificationPublisher } from '@domain/interfaces/notification-publisher.interface';
import {
  PgIncidentRepository,
  PgLocationOfInterestRepository,
  PgReverseGeofenceIndexRepository,
  PgUserPerimeterStateRepository,
  PgNotificationJobRepository,
  PgNotificationHistoryRepository,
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
  db: Kysely<ProximityDatabase>,
  notificationPublisher?: INotificationPublisher,
): Repositories {
  const incidentRepository = new PgIncidentRepository(db);
  const locationOfInterestRepository = new PgLocationOfInterestRepository(db);
  const reverseGeofenceIndexRepository = new PgReverseGeofenceIndexRepository(db);
  const userPerimeterStateRepository = new PgUserPerimeterStateRepository(db);
  const notificationJobRepository = new PgNotificationJobRepository(db, notificationPublisher);
  const notificationHistoryRepository = new PgNotificationHistoryRepository(db);

  return {
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
    notificationJobRepository,
    notificationHistoryRepository,
  };
}
