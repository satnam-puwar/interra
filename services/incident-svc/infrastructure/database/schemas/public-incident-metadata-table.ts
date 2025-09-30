import type { EntityTable } from './base-entity-table';

export interface PublicIncidentMetadataTable extends EntityTable {
  tenantId: string;
  incidentId: string;
  description: string | null;
  hyperlinks: unknown[] | null; // JSONB array
}
