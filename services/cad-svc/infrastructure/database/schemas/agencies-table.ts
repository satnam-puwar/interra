import type { EntityTable } from './entity-table';

export interface AgenciesTable extends EntityTable {
  tenantId: string;
  name: string;
  description: string | null;
}
