import type { IReverseGeofenceService, ReverseGeofenceIncidentForLoi } from '@domain/interfaces';
import type { IReverseGeofenceIndexRepository } from '@domain/repositories';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class ReverseGeofenceService implements IReverseGeofenceService {
  constructor(private readonly rgiRepository: IReverseGeofenceIndexRepository) {}

  async findActiveIncidentsForUser(userId: UUID): Promise<
    Array<{
      incidentId: UUID;
      distanceMeters: number;
      loiId: UUID;
    }>
  > {
    const incidents = await this.rgiRepository.getActiveIncidentsForUser(userId);

    return incidents.map(row => ({
      incidentId: row.incidentId,
      distanceMeters: row.distanceMeters,
      loiId: row.loiId,
    }));
  }

  async findIncidentsForLoi(loiId: UUID, userId: UUID): Promise<ReverseGeofenceIncidentForLoi[]> {
    const incidents = await this.rgiRepository.getIncidentsForLoi(loiId, userId);

    return incidents.map(row => ({
      incidentId: row.incidentId,
      distanceMeters: row.distanceMeters,
    })) as ReverseGeofenceIncidentForLoi[];
  }
}
