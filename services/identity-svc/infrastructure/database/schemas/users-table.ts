import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export type UserTwoFactorMethod = 'email' | 'sms' | 'authenticator';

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
  twoFactorEnabled: Generated<boolean>;
  twoFactorMethod: Generated<UserTwoFactorMethod>;
  isEmailVerified: Generated<boolean>;
  accountExpiry: Date | null;
  isLocked: Generated<boolean>;
  lockReason: string | null;
}
