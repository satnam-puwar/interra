import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface AssignedResourceTypesTable extends EntityTable {
  tenantId: string;
  value: string;
  description: string | null;
  active: Generated<boolean>;
}
