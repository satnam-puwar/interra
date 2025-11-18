import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAgencyRepository {
  agencyExists(agencyId: UUID, tenantId: UUID): Promise<boolean>;
}
