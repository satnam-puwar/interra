import type { EntityTable } from './entity-table';

export interface JurisdictionTable extends EntityTable {
  tenantId: string;
  version: number;
  status: boolean;
  jurisdictionType: string;
  value: string;
  description: string | null;
  geom: object | null;
  geometryStyle: string;
}
