import type { County } from '@domain/entities';
import type { ICountyRepository, ICountyService } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class CountyService implements ICountyService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly countyRepo: ICountyRepository,
  ) {}

  async getCounties(principal: Principal): Promise<County[]> {
    await this.authz.enforceOrThrow(principal, 'county:read', {
      kind: 'county',
      tenant: principal.tenantId,
      service: SERVICE_NAME,
      uri: `county`,
    });

    const counties = await this.countyRepo.getAll();

    return counties;
  }
}
