import type {
  IIncidentPerimeterService,
  IIncidentRepository,
  IncidentWithinPerimeter,
} from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';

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
