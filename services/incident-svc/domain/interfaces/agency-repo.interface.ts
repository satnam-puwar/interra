import type { Agency } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAgencyRepository {
  getByTenantId(tenantId: UUID): Promise<Agency[]>;
}
