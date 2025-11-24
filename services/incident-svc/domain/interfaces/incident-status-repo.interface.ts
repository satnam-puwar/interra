import type { IncidentStatus } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IIncidentStatusRepository {
  getByTenantId(tenantId: UUID): Promise<IncidentStatus[]>;
  getById(id: UUID): Promise<IncidentStatus | null>;
}
