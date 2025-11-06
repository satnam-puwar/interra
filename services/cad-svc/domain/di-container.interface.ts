import type { CadDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import type { Kysely } from 'kysely';

export interface CadDiContainer {
  authorizationService: IAuthorizationService;
  db: Kysely<CadDatabase>;
}
