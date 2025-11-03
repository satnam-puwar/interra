import type { CauseOfFire } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface ICauseOfFireService {
  getCauseOfFires(tenantId: UUID, principal: Principal): Promise<CauseOfFire[]>;
}
