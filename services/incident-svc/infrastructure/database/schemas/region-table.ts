import type { EntityTable } from './base-entity-table';

export interface RegionTable extends EntityTable {
  tenantId: string;
  version: number;
  status: boolean;
  region_type: string;
  value: string;
  description: string | null;
  geom: unknown[] | null;
  geometry_style: string;
  deleted: boolean;
}