import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface ResourceUrlTable extends EntityTable {
  incidentId: string;
  name: string;
  link: string;
}
