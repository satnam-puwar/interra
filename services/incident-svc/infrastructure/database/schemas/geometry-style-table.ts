import type { EntityTable } from './base-entity-table';

export interface GeometryTable extends EntityTable {
  tenantId: string;
  version: number;
  name: string;
  description: string | null;
  styleJson: object;
  deleted: boolean;
}
