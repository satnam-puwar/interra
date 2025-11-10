import type { EntityTable } from './entity-table';

export interface StationRegionMapTable extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  stationId: string;
  regionId: string;
}
