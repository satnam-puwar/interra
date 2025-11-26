import type { EntityTable } from './entity-table';

export interface GeometryStyleTable extends EntityTable {
  tenantId: string;
  name: string;
  version: number;
  description: string | null;
  styleJson: object;
}
