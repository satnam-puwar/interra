import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface UsersTable extends EntityTable {
  tenantId: string;
  authId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  username: string;
  mfaName: string | null;
  mfaEnabled: Generated<boolean>;
  isSystemApplicationUser: Generated<boolean>;
  isActive: Generated<boolean>;
}
