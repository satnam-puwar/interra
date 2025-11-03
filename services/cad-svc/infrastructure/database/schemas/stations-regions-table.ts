import type { EntityTable } from './base-entity-table';

export interface StationRegion extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  station_id: string;
  region_id: string;
  deleted: boolean;
}