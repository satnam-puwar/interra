import type { EntityTable } from './base-entity-table';

export interface RegionTable extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  station_id: string;
  region_id: string;
  deleted: boolean;
}