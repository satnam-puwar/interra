import type { Agency } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { AgencyDetails } from './incident-repo.interface';

export interface IAgencyRepository {
  getByTenantId(tenantId: UUID): Promise<Agency[]>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<AgencyDetails[]>;
}
