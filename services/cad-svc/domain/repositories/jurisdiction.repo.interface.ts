import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Jurisdiction } from '../entities/jurisdiction.entity';

export interface IJurisdictionRepository {
  jurisdictionExists(jurisdictionId: UUID, tenantId: UUID): Promise<boolean>;
  getJurisdictionByIds(ids: UUID[], tenantId: UUID): Promise<Jurisdiction[]>;
}
