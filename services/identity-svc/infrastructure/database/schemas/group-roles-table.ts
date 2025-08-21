import type { MappingTable } from './base-mapping-table';

export interface GroupRolesTable extends MappingTable {
  groupId: string;
  roleId: string;
  isActive: boolean;
}
