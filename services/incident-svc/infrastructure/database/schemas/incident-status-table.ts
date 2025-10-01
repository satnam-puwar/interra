import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface IncidentStatusTable extends EntityTable {
  tenantId: string;
  value: string;
  active: Generated<boolean>;
}
