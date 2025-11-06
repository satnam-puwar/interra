import type { IIncidentRGIReindexService } from '@domain/interfaces';
import type {
  IIncidentRepository,
  ILocationOfInterestRepository,
  IReverseGeofenceIndexRepository,
} from '@domain/repositories';
import { NotFoundError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { extractEventDataValue } from '@app/utils/event-helpers';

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

    // Use incident.location WKT directly to compute distances against LOIs
    const incidentPointWkt = extractEventDataValue(incident.location);

    const lois = await this.loiRepository.findEnabledWithinDistanceOfPoint(incidentPointWkt, incident.radiusMeters);

    // Build entries array for atomic replace operation
    const entries = lois
      .filter(loi => loi.distanceMeters <= loi.radiusMeters)
      .map(loi => ({
        loiId: loi.loiId,
        userId: loi.userId,
        distanceMeters: Math.round(loi.distanceMeters),
        incidentCreationTimestamp: incident.incidentCreationTimestamp ?? incident.createdAt,
      }));

    // Atomically replace all RGI entries for this incident (delete + batched inserts in transaction)
    await this.rgiRepository.replaceForIncident(incident.incidentId, entries);
  }
}
