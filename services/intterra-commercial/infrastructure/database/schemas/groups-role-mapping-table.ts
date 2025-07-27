import type { RelationshipTable } from './relationship-table';

export interface GroupsRoleMappingTable extends RelationshipTable {
  groupId: string;
  roleId: string;
}