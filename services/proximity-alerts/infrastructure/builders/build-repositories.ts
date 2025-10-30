import type { Kysely } from 'kysely';
import type { ProximityDatabase } from '@infrastructure/database/database';
import type {
  IDatabaseService,
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
  IUserPerimeterStateRepository,
} from '@domain/interfaces';
import {
  PgIncidentRepository,
  PgLocationOfInterestRepository,
  PgReverseGeofenceIndexRepository,
  PgUserPerimeterStateRepository,
} from '@infrastructure/repositories';

export interface Repositories {
  incidentRepository: IIncidentRepository;
  locationOfInterestRepository: ILocationOfInterestRepository;
  reverseGeofenceIndexRepository: IReverseGeofenceIndexRepository;
  userPerimeterStateRepository: IUserPerimeterStateRepository;
}

export function buildRepositories(databaseService: IDatabaseService): Repositories {
  const db = databaseService.db as Kysely<ProximityDatabase>;
  const incidentRepository = new PgIncidentRepository(db);
  const locationOfInterestRepository = new PgLocationOfInterestRepository(db);
  const reverseGeofenceIndexRepository = new PgReverseGeofenceIndexRepository(db);
  const userPerimeterStateRepository = new PgUserPerimeterStateRepository(db);

  return {
    incidentRepository,
    locationOfInterestRepository,
    reverseGeofenceIndexRepository,
    userPerimeterStateRepository,
  };
}
