import type { County } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { CountyDetails } from './incident-repo.interface';

export interface ICountyRepository {
  getAll(): Promise<County[]>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<CountyDetails[]>;
}
