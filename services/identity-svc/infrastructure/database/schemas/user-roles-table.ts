import type { MappingTable } from './base-mapping-table';

export interface UserRolesTable extends MappingTable {
  userId: string;
  roleId: string;
  isActive: boolean;
}
