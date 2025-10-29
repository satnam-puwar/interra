import type { County } from '@domain/entities';
import type { Principal } from '@intterra/authz';

export interface ICountyService {
  getCounties(principal: Principal): Promise<County[]>;
}
