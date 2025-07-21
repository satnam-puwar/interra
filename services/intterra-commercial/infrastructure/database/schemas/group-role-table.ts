import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface GroupRoleTable extends EntityTable {
  groupId: string;
  roleId: string;
  assignedAt: Generated<Date>;
  assignedBy: string;
}