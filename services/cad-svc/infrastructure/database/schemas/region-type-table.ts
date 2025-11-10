import type { EntityTable } from './entity-table';

export interface RegionTypeTable extends EntityTable {
  tenantId: string;
  title: string;
  description: string;
  active: boolean;
  regionTypeParent: string | null;
}
