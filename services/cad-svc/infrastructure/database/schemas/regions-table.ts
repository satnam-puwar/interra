import type { EntityTable } from './entity-table';

export interface RegionTable extends EntityTable {
  tenantId: string;
  version: number;
  status: boolean;
  regionType: string;
  value: string;
  description?: string | null;
  geom?: object | null;
  geometryStyle: string;
}
