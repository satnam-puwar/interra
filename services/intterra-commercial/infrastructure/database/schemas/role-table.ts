import type { Generated } from 'kysely';
import type { RoleTypeEnum, PermissionScopeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface RoleTable extends EntityTable {
  roleId: Generated<string>;
  name: string;
  description: string | null;
  roleType: RoleTypeEnum;
  isDefault: Generated<boolean>;
  isSystemRole: Generated<boolean>;
  tenantId: string | null;
  scope: PermissionScopeEnum | null;
  createdBy: string | null;
}