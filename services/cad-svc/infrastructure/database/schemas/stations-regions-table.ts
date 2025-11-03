import type { EntityTable } from './base-entity-table';

export interface StationRegion extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  stationId: string;
  regionId: string;
}
