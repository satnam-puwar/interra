import type { UUID } from '@intterra/shared-domain/value-objects';
export interface IncidentWithinPerimeter {
  incidentId: UUID;
  distanceMeters: number;
}

export interface IIncidentPerimeterService {
  findIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<IncidentWithinPerimeter[]>;

  findRecentIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
    since: Date,
  ): Promise<IncidentWithinPerimeter[]>;
}
