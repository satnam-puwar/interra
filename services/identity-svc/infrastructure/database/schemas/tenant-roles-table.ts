import type { MappingTable } from './base-mapping-table';

export interface TenantRolesTable extends MappingTable {
  tenantId: string;
  roleId: string;
  isActive: boolean;
}