import type { CauseOfFire } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICauseOfFireRepository {
  getByTenantId(tenantId: UUID): Promise<CauseOfFire[]>;
}
