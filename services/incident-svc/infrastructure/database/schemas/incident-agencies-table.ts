import type { Generated } from 'kysely';
import type { MappingTable } from './base-mapping-table';

export interface IncidentAgenciesTable extends MappingTable {
  id: Generated<string>;
  tenantId: string;
  incidentId: string;
  agencyId: string;
}
