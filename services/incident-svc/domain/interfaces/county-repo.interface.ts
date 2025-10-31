import type { County } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICountyRepository {
  getAll(): Promise<County[]>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<County[]>;
  addCountiesToIncident(
    incidentId: UUID,
    countyIds: UUID[],
    tenantId: UUID,
    createdBy: UUID,
  ): Promise<void>;
  removeAllCountiesFromIncident(incidentId: UUID, tenantId: UUID): Promise<void>;
  replaceIncidentCounties(
    incidentId: UUID,
    countyIds: UUID[],
    tenantId: UUID,
    userId: UUID,
  ): Promise<void>;
}
