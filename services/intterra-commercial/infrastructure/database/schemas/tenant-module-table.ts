import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface TenantModuleTable extends EntityTable {
  tenantId: string;
  moduleId: string;
  enabledAt: Generated<Date>;
  active: Generated<boolean>;
  configuration: Generated<Record<string, any>>;
  enabledBy: string;
}