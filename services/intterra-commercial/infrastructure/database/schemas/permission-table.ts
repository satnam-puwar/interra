import type { Generated } from 'kysely';
import type { PermissionCategoryEnum, PermissionScopeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface PermissionTable extends EntityTable {
  permissionId: Generated<string>;
  permissionKey: string;
  name: string;
  description: string | null;
  moduleId: string | null;
  permissionCategory: PermissionCategoryEnum;
  isCorePermission: Generated<boolean>;
  scope: PermissionScopeEnum | null;
}