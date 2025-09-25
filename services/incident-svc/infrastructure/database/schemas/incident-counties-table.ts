import type { Generated } from 'kysely';
import type { MappingTable } from './base-mapping-table';

export interface IncidentCountiesTable extends MappingTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
  countyId: string;
}
