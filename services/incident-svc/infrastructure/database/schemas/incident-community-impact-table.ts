import type { EntityTable } from './base-entity-table';

export interface IncidentCommunityImpactTable extends EntityTable {
  tenantId: string;
  incidentId: string | null;
  structuresThreatened: number | null;
  structuresDamaged: number | null;
  structuresDestroyed: number | null;
  civilianInjuries: number | null;
  civilianFatalities: number | null;
  firefighterInjuries: number | null;
  firefighterFatalities: number | null;
  impactedPopulation: number | null;
}
