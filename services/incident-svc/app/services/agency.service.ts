import type { IAgencyRepository, AgencyListResponse, IAgencyService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class AgencyService implements IAgencyService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly agencyRepo: IAgencyRepository,
  ) {}

  async getAgencies(tenantId: UUID, principal: Principal): Promise<AgencyListResponse> {
    await this.authz.enforceOrThrow(principal, 'agency:read', {
      kind: 'agency',
      tenant: tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/agency`,
    });

    const agencies = await this.agencyRepo.getByTenantId(tenantId);

    return {
      agencies: agencies.map(agency => ({
        id: agency.id,
        name: agency.attributes.name,
        description: agency.attributes.description ?? null,
      })),
    };
  }
}
