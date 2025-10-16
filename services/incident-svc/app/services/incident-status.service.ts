import type {
  IIncidentStatusRepository,
  IIncidentStatusService,
  IncidentStatusListResponse,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class IncidentStatusService implements IIncidentStatusService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly incidentStatusRepo: IIncidentStatusRepository,
  ) {}

  async getIncidentStatuses(
    tenantId: UUID,
    principal: Principal,
  ): Promise<IncidentStatusListResponse> {
    await this.authz.enforceOrThrow(principal, 'incident-status:read', {
      kind: 'incident-status',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident-status`,
    });

    const incidentStatuses = await this.incidentStatusRepo.getByTenantId(tenantId);

    return {
      incidentStatuses: incidentStatuses.map(incidentStatus => ({
        id: incidentStatus.id,
        value: incidentStatus.attributes.value,
      })),
    };
  }
}
