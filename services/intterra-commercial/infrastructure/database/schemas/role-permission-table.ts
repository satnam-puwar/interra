import type { Generated } from 'kysely';
import type { GrantSourceEnum } from './types';
import type { EntityTable } from './entity-table';

export interface RolePermissionTable extends EntityTable {
  roleId: string;
  permissionId: string;
  grantedAt: Generated<Date>;
  grantedBy: string | null;
  isModuleGranted: Generated<boolean>;
  grantSource: GrantSourceEnum;
}