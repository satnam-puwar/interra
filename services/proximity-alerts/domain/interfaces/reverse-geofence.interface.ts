import type { UUID } from '@intterra/shared-domain/value-objects';
export interface ReverseGeofenceIncident {
  incidentId: UUID;
  distanceMeters: number;
}

export interface ReverseGeofenceIncidentForLoi {
  incidentId: UUID;
  distanceMeters: number;
}

export interface IReverseGeofenceService {
  findActiveIncidentsForUser(userId: UUID): Promise<
    Array<{ incidentId: UUID; distanceMeters: number; loiId: UUID }>
  >;

  findIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<ReverseGeofenceIncidentForLoi[]>;
}
