import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface IncidentPerimetersTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  active: Generated<boolean>;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: unknown | null; // PostGIS geometry
}
