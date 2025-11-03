import type { EntityTable } from './base-entity-table';

export interface RegionTypeTable extends EntityTable {
  tenantId: string;
  title: string;
  description: string | null;
  active: boolean;
  regionTypeParent: string | null;
}
