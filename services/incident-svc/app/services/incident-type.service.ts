import type {
  IIncidentTypeRepository,
  IncidentTypeListResponse,
  IIncidentTypeService,
} from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class IncidentTypeService implements IIncidentTypeService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly incidentTypeRepo: IIncidentTypeRepository,
  ) {}

  async getIncidentTypes(principal: Principal): Promise<IncidentTypeListResponse> {
    const tenantId = principal.tenantId.attributes.value;

    await this.authz.enforceOrThrow(principal, 'incident-type:read', {
      kind: 'incident-type',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/incident-type`,
    });

    const incidentTypes = await this.incidentTypeRepo.getByTenantId(principal.tenantId);

    return {
      incidentTypes: incidentTypes.map(incidentType => ({
        id: incidentType.id,
        value: incidentType.attributes.value,
        description: incidentType.attributes.description ?? null,
      })),
    };
  }
}
