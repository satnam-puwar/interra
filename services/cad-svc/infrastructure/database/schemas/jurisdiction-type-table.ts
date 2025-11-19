import type { EntityTable } from './entity-table';

export interface JurisdictionTypeTable extends EntityTable {
  tenantId: string;
  title: string;
  description: string;
  active: boolean;
  jurisdictionTypeParent: string | null;
}
