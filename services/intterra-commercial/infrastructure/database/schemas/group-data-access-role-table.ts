import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface GroupDataAccessRoleTable extends EntityTable {
  accessRoleId: Generated<string>;
  groupId: string;
  roleName: string;
  permissions: Generated<Record<string, any>>;
  accessScope: Generated<string>;
  createdBy: string;
  active: Generated<boolean>;
}