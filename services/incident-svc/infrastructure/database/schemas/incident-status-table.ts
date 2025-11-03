import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface IncidentStatusTable extends EntityTable {
  // TODO: why does this have a tenant id?
  tenantId: string;
  value: string;
  active: Generated<boolean>;
}
