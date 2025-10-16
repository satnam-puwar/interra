import type { EntityTable } from './base-entity-table';

export interface AgenciesTable extends EntityTable {
  tenantId: string;
  name: string;
  description: string | null;
}
