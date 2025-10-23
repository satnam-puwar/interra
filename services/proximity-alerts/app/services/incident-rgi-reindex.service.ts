import type {
  IIncidentRepository,
  IIncidentRGIReindexService,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
} from '@domain/interfaces';
import { NotFoundError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class IncidentRGIReindexService implements IIncidentRGIReindexService {
  constructor(
    private readonly incidentRepository: IIncidentRepository,
    private readonly loiRepository: ILocationOfInterestRepository,
    private readonly rgiRepository: IReverseGeofenceIndexRepository,
  ) {}

  async rebuildRGIForIncident(incidentId: UUID): Promise<void> {
    // Get incident details
    const incident = await this.incidentRepository.getById(incidentId);

    if (incident === null) {
      throw new NotFoundError(`Incident not found: ${incidentId.attributes.value}`);
    }

    // Remove existing RGI entries
    await this.rgiRepository.deleteByIncidentId(incidentId);

    // Use incident.location WKT directly to compute distances against LOIs
    const incidentPointWkt = incident.location as unknown as string;

    const lois = await this.loiRepository.findEnabledWithinDistanceOfPoint(
      incidentPointWkt,
      incident.radiusMeters,
    );

    // Create new RGI entries
    for (const loi of lois) {
      if (loi.distance <= loi.radiusMeters) {
        await this.rgiRepository.create({
          incidentId: incident.incidentId,
          loiId: loi.loiId,
          userId: loi.userId,
          distanceMeters: Math.round(loi.distance),
          // Persist the incident creation timestamp for partitioning/deduplication
          incidentCreationTimestamp: incident.incidentCreationTimestamp ?? incident.createdAt,
        });
      }
    }
  }
}
