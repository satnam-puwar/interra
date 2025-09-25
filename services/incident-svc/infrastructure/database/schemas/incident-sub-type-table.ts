import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface IncidentSubTypeTable extends EntityTable {
  tenantId: string;
  incidentTypeId: string;
  value: string;
  description: string | null;
  active: Generated<boolean>;
}
