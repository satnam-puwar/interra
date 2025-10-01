import type { EntityTable } from './base-entity-table';

export interface IncidentAssignedResourcesTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  type: string;
  quantity: number | null;
}
