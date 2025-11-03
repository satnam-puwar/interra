import type { StationAndUnitDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import type { Kysely } from 'kysely';

export interface StationAndUnitsDiContainer {
  authorizationService: IAuthorizationService;
  db: Kysely<StationAndUnitDatabase>;
}
