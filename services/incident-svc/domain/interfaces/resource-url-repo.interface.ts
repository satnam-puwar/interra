import type { UUID } from '@intterra/shared-domain/value-objects';
import type { ResourceUrl } from '@domain/entities';

export interface IResourceUrlRepository {
  save(resourceUrl: ResourceUrl): Promise<ResourceUrl>;
  getByIncidentId(incidentId: UUID, tenantId?: UUID): Promise<ResourceUrl[]>;
  deleteByIncidentId(incidentId: UUID, tenantId?: UUID): Promise<void>;
}
