import type { IncidentType } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IIncidentTypeService {
  getIncidentTypes(tenantId: UUID, principal: Principal): Promise<IncidentType[]>;
}
