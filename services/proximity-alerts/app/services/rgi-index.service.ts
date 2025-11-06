import type { IRGIIndexService } from '@domain/interfaces';
import type { IIncidentRepository, IReverseGeofenceIndexRepository } from '@domain/repositories';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class RGIIndexService implements IRGIIndexService {
  constructor(
    private readonly incidentRepository: IIncidentRepository,
    private readonly rgiRepository: IReverseGeofenceIndexRepository,
  ) {}

  async computeIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<void> {
    const loiPoint = `POINT(${lon} ${lat})`;

    // Find all active incidents within the LOI radius
    const incidents = await this.incidentRepository.findActiveWithinPerimeter(loiPoint, radiusMeters);

    // Wrap the rebuild in a transaction to ensure atomicity
    const filtered = incidents.filter(i => i.distanceMeters <= radiusMeters);
    await this.rgiRepository.replaceForLoiUser(
      loiId,
      userId,
      filtered.map(i => ({
        incidentId: i.incidentId,
        distanceMeters: Math.round(i.distanceMeters),
        incidentCreationTimestamp: i.incidentCreationTimestamp,
      })),
    );
  }
}
