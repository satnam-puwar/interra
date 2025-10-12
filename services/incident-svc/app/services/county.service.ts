import type { ICountyRepository, ICountyService, CountyListResponse } from '@domain/interfaces';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class CountyService implements ICountyService {
  constructor(
    private readonly authz: IAuthorizationService,
    private readonly countyRepo: ICountyRepository,
  ) {}

  async getCounties(principal: Principal): Promise<CountyListResponse> {
    await this.authz.enforceOrThrow(principal, 'county:read', {
      kind: 'county',
      tenant: principal.tenantId.attributes.value,
      service: SERVICE_NAME,
      uri: `county`,
    });

    const counties = await this.countyRepo.getAll();

    return {
      counties: counties.map(county => ({
        id: county.id,
        stateId: county.attributes.stateId,
        fipsCounty: county.attributes.fipsCounty,
        fipsCode: county.attributes.fipsCode,
        name: county.attributes.name,
      })),
    };
  }
}
