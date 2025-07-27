import type { Generated } from 'kysely';
import type { RelationshipTable } from './relationship-table';

export interface TenantModuleMappingTable extends RelationshipTable {
  tenantId: string;
  moduleId: string;
  enableAt: Generated<Date>;
  isActive: Generated<boolean>;
  enableBy: string | null;
}