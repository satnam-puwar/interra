import type { EntityTable } from './base-entity-table';

export interface RegionTable extends EntityTable {
  tenantId: string;
  version: number;
  status: boolean;
  regionType: string;
  value: string;
  description: string | null;
  geom: unknown[] | null;
  geometryStyle: string;
}
