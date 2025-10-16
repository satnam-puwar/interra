import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CauseOfFireListResponse {
  causeOfFires: {
    id: UUID;
    value: string;
    description: string | null;
    active: boolean;
  }[];
}

export interface ICauseOfFireService {
  getCauseOfFires(tenantId: UUID, principal: Principal): Promise<CauseOfFireListResponse>;
}
