import type { IncidentType } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IIncidentTypeRepository {
  getByTenantId(tenantId: UUID): Promise<IncidentType[]>;
  getById(id: UUID): Promise<IncidentType | null>;
}
