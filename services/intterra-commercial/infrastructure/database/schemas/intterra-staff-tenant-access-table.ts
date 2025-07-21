import type { Generated } from 'kysely';
import type { StaffAccessLevelEnum } from './types';
import type { EntityTable } from './entity-table';

export interface IntterraStaffTenantAccessTable extends EntityTable {
  accessId: Generated<string>;
  staffAdminId: string;
  tenantId: string;
  accessLevel: StaffAccessLevelEnum;
  grantedAt: Generated<Date>;
  grantedBy: string;
  expiresAt: Date | null;
  active: Generated<boolean>;
  accessReason: string | null;
  accessRestrictions: Generated<Record<string, any>>;
}