import type { Principal } from '@intterra/authz';

export interface IncidentTypeListResponse {
  incidentTypes: {
    id: string;
    value: string;
    description: string | null;
  }[];
}

export interface IIncidentTypeService {
  getIncidentTypes(tenantId: string, principal: Principal): Promise<IncidentTypeListResponse>;
}
