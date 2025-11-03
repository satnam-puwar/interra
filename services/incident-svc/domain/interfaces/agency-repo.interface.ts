import type { Agency } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAgencyRepository {
  getByTenantId(tenantId: UUID): Promise<Agency[]>;
  getByIncidentId(incidentId: UUID, tenantId: UUID): Promise<Agency[]>;
  addAgenciesToIncident(
    incidentId: UUID,
    agencyIds: UUID[],
    tenantId: UUID,
    createdBy: UUID,
  ): Promise<void>;
  removeAllAgenciesFromIncident(incidentId: UUID, tenantId: UUID): Promise<void>;
  replaceIncidentAgencies(
    incidentId: UUID,
    agencyIds: UUID[],
    tenantId: UUID,
    createdBy: UUID,
  ): Promise<void>;
}
