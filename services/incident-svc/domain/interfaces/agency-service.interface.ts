import type { Agency } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IAgencyService {
  getAgencies(tenantId: UUID, principal: Principal): Promise<Agency[]>;
}
