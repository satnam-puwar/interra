import type { IncidentStatus } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IIncidentStatusService {
  getIncidentStatuses(tenantId: UUID, principal: Principal): Promise<IncidentStatus[]>;
}
