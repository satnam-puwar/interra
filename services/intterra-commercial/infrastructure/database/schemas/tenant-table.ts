import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface TenantTable extends EntityTable {
  tenantId: Generated<string>;
  name: string;
  description: string | null;
  domain: string | null;
  active: Generated<boolean>;
  createdByAdmin: string;
  configurationSettings: Generated<Record<string, any>>;
}