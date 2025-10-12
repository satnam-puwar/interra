import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CountyListResponse {
  counties: {
    id: UUID;
    stateId: UUID;
    fipsCounty: string;
    fipsCode: string;
    name: string;
  }[];
}

export interface ICountyService {
  getCounties(principal: Principal): Promise<CountyListResponse>;
}
