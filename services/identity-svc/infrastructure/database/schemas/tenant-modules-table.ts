import type { MappingTable } from './base-mapping-table';

export interface TenantModulesTable extends MappingTable {
  tenantId: string;
  moduleId: string;
  isActive: boolean;
}
