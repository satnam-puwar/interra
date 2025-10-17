import type {
  IIncidentPerimeterService,
  IncidentWithinPerimeter,
} from '../../domain/interfaces/incident-perimeter.interface.js';
import type {
  IReverseGeofenceService,
  ReverseGeofenceIncidentForLoi,
} from '../../domain/interfaces/reverse-geofence.interface.js';
import type { IRGIIndexService } from '../../domain/interfaces/rgi-index.interface.js';
import type { IIncidentRGIReindexService } from '../../domain/interfaces/incident-rgi-reindex.interface.js';
import type {
  IIncidentRepository,
  IReverseGeofenceIndexRepository,
  ILocationOfInterestRepository,
} from '../../domain/interfaces/index.js';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

export class IncidentPerimeterService implements IIncidentPerimeterService {
  constructor(private readonly incidentRepository: IIncidentRepository) {}

  async findIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<IncidentWithinPerimeter[]> {
    const point = `POINT(${lon} ${lat})`;

    const incidents = await this.incidentRepository.findActiveWithinPerimeter(point, radiusMeters);

    return incidents.map(
      incident =>
        ({
          incidentId: new UUID(incident.incidentId),
          distanceMeters: Math.round(incident.distance),
        }) satisfies IncidentWithinPerimeter,
    );
  }

  async findRecentIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
    since: Date,
  ): Promise<IncidentWithinPerimeter[]> {
    const point = `POINT(${lon} ${lat})`;

    const incidents = await this.incidentRepository.findRecentActiveWithinPerimeter(
      point,
      radiusMeters,
      since,
    );

    return incidents.map(
      incident =>
        ({
          incidentId: new UUID(incident.incidentId),
          distanceMeters: Math.round(incident.distance),
        }) satisfies IncidentWithinPerimeter,
    );
  }
}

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
    const incidents = await this.incidentRepository.findActiveWithinPerimeter(
      loiPoint,
      radiusMeters,
    );

    // Wrap the rebuild in a transaction to ensure atomicity
    const filtered = incidents.filter(i => i.distance <= radiusMeters);
    await this.rgiRepository.replaceForLoiUser(
      loiId,
      userId,
      filtered.map(i => ({
        incidentId: new UUID(i.incidentId),
        distanceMeters: Math.round(i.distance),
        incidentCreationTimestamp: i.incidentCreationTimestamp ?? null,
      })),
    );
  }
}

export class IncidentRGIReindexService implements IIncidentRGIReindexService {
  constructor(
    private readonly incidentRepository: IIncidentRepository,
    private readonly loiRepository: ILocationOfInterestRepository,
    private readonly rgiRepository: IReverseGeofenceIndexRepository,
  ) {}

  async rebuildRGIForIncident(incidentId: UUID): Promise<void> {
    // Get incident details
    const incident = await this.incidentRepository.getById(incidentId);

    if (!incident) {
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
