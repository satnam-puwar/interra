import type { MappingTable } from './base-mapping-table';

export interface RolePermissionsTable extends MappingTable {
  roleId: string;
  permissionId: string;
  isActive: boolean;
}
