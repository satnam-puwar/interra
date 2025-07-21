import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface WorkspaceRoleTable extends EntityTable {
  roleId: Generated<string>;
  workspaceId: string;
  roleName: string;
  description: string | null;
  permissions: Generated<Record<string, any>>;
  scope: Generated<string>;
  createdBy: string;
  active: Generated<boolean>;
}