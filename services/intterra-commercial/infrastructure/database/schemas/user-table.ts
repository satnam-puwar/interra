import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface UserTable extends EntityTable {
  authId: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  email: string;
  username: string;
  mfaName: string | null;
  mfaEnable: Generated<boolean>;
  isSystemApplicationUser: Generated<boolean>;
  isActive: Generated<boolean>;
}
