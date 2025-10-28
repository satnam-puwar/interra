import type { County } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICountyRepository {
  getAll(): Promise<County[]>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<County[]>;
}
