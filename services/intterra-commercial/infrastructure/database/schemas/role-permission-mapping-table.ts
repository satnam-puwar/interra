import type { Generated } from 'kysely';
import type { RelationshipTable } from './relationship-table';

export interface RolePermissionMappingTable extends RelationshipTable {
  roleId: string;
  permissionId: string;
  assignedAt: Generated<Date>;
  assignBy: string | null;
}