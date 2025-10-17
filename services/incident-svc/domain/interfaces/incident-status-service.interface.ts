import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IncidentStatusListResponse {
  incidentStatuses: {
    id: UUID;
    value: string;
  }[];
}

export interface IIncidentStatusService {
  getIncidentStatuses(tenantId: UUID, principal: Principal): Promise<IncidentStatusListResponse>;
}
