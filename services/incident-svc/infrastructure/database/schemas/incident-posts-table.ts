import type { EntityTable } from './base-entity-table';

export interface IncidentPostsTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  type: string | null;
  description: string | null;
}
