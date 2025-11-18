import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IRegionRepository {
  regionExists(regionId: UUID, tenantId: UUID): Promise<boolean>;
}
