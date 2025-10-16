import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IncidentTypeListResponse {
  incidentTypes: {
    id: UUID;
    value: string;
    description: string | null;
  }[];
}

export interface IIncidentTypeService {
  getIncidentTypes(tenantId: UUID, principal: Principal): Promise<IncidentTypeListResponse>;
}
