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
  phoneNumber: string | null;
  isActive: Generated<boolean>;
  isTwoFactor: Generated<boolean>;
}
