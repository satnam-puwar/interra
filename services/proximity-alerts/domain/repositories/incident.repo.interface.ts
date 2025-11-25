import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Incident } from '@domain/entities/incident.entity';
import type { CreateIncidentPayload, UpdateIncidentPayload } from '@domain/interfaces/incident-service';

export interface IIncidentRepository {
  create(incident: CreateIncidentPayload, actorId: UUID): Promise<Incident>;
  getById(incidentId: UUID): Promise<Incident | null>;
  getByTenantId(tenantId: UUID): Promise<Incident[]>;
  getActiveByTenantId(tenantId: UUID): Promise<Incident[]>;
  update(incidentId: UUID, updates: UpdateIncidentPayload, actorId: UUID): Promise<Incident | null>;
  delete(incidentId: UUID): Promise<boolean>;
  findActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>>;
  findRecentActiveWithinPerimeter(
    pointWkt: string,
    radiusMeters: number,
    since: Date,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; incidentCreationTimestamp: Date }>>;
}
