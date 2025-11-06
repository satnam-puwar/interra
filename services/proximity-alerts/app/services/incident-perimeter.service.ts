import type { IIncidentPerimeterService, IncidentWithinPerimeter } from '@domain/interfaces';
import type { IIncidentRepository } from '@domain/repositories';
// UUID no longer needed; repository now returns UUID in results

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
          incidentId: incident.incidentId,
          distanceMeters: Math.round(incident.distanceMeters),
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

    const incidents = await this.incidentRepository.findRecentActiveWithinPerimeter(point, radiusMeters, since);

    return incidents.map(
      incident =>
        ({
          incidentId: incident.incidentId,
          distanceMeters: Math.round(incident.distanceMeters),
        }) satisfies IncidentWithinPerimeter,
    );
  }
}
