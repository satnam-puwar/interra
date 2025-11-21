import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IJurisdictionRepository {
  jurisdictionExists(jurisdictionId: UUID, tenantId: UUID): Promise<boolean>;
  getJurisdictionByIds(ids: UUID[], tenantId: UUID): Promise<{ id: UUID; parentId: UUID | null }[]>;
}
