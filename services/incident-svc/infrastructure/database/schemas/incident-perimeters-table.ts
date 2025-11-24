import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';
import type { Polygon } from 'geojson';

export interface IncidentPerimetersTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  active: Generated<boolean>;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: Polygon | null;
  name: string | null;
  description: string | null;
}
