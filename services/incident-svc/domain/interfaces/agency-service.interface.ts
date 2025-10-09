import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface AgencyListResponse {
  agencies: {
    id: UUID;
    name: string;
    description: string | null;
  }[];
}

export interface IAgencyService {
  getAgencies(tenantId: UUID, principal: Principal): Promise<AgencyListResponse>;
}
