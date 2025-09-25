import type { Generated } from 'kysely';
import type { MappingTable } from './base-mapping-table';

export interface IncidentTenantsTable extends MappingTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
}
