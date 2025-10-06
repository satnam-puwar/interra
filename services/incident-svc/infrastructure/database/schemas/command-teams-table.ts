import type { EntityTable } from './base-entity-table';

export interface CommandTeamsTable extends EntityTable {
  tenantId: string;
  name: string;
  description: string | null;
}
