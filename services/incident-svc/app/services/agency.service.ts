import type { IAgencyRepository, AgencyListResponse, IAgencyService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class AgencyService implements IAgencyService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly agencyRepo: IAgencyRepository,
  ) {}

  async getAgencies(principal: Principal): Promise<AgencyListResponse> {
    const tenantId = principal.tenantId.attributes.value;

    await this.authz.enforceOrThrow(principal, 'agency:read', {
      kind: 'agency',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId}/agency`,
    });

    const agencies = await this.agencyRepo.getByTenantId(principal.tenantId);

    return {
      agencies: agencies.map(agency => ({
        id: agency.id,
        name: agency.attributes.name,
        description: agency.attributes.description ?? null,
      })),
    };
  }
}
