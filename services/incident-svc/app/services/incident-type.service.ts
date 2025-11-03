import type { IncidentType } from '@domain/entities';
import type { IIncidentTypeRepository, IIncidentTypeService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class IncidentTypeService implements IIncidentTypeService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly incidentTypeRepo: IIncidentTypeRepository,
  ) {}

  async getIncidentTypes(tenantId: UUID, principal: Principal): Promise<IncidentType[]> {
    await this.authz.enforceOrThrow(principal, 'incident-type:read', {
      kind: 'incident-type',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/incident-type`,
    });

    const incidentTypes = await this.incidentTypeRepo.getByTenantId(tenantId);

    return incidentTypes;
  }
}
