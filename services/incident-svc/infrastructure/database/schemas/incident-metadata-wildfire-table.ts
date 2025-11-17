import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface IncidentMetadataWildfireTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  cause: string | null;
  acresBurned: number | null;
  fuelType: string | null;
  containmentPercentage: Generated<number>;
  expectedFullContainmentDate: Date | null;
  controlDate: Date | null;
}
