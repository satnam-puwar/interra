import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ReverseGeofenceIndex } from '@domain/entities/reverse-geofence-index.entity';
import type { CreateReverseGeofenceIndexPayload } from '@domain/interfaces/reverse-geofence-service';

export interface IReverseGeofenceIndexRepository {
  create(rgi: CreateReverseGeofenceIndexPayload): Promise<ReverseGeofenceIndex>;
  getByUserId(userId: UUID): Promise<ReverseGeofenceIndex[]>;
  getByIncidentId(incidentId: UUID): Promise<ReverseGeofenceIndex[]>;
  getByLoiId(loiId: UUID): Promise<ReverseGeofenceIndex[]>;
  deleteByIncidentId(incidentId: UUID): Promise<number>;
  deleteByLoiId(loiId: UUID): Promise<number>;
  deleteByUserId(userId: UUID): Promise<number>;
  deleteByLoiAndUser(loiId: UUID, userId: UUID): Promise<number>;
  getActiveIncidentsForUser(userId: UUID): Promise<Array<{ incidentId: UUID; distanceMeters: number; loiId: UUID }>>;
  getIncidentsForLoi(loiId: UUID, userId: UUID): Promise<Array<{ incidentId: UUID; distanceMeters: number }>>;
  replaceForLoiUser(
    loiId: UUID,
    userId: UUID,
    entries: Array<{
      incidentId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void>;
  replaceForIncident(
    incidentId: UUID,
    entries: Array<{
      loiId: UUID;
      userId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void>;
}
