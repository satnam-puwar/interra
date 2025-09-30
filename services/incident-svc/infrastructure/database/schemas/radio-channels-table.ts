import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface RadioChannelsTable extends EntityTable {
  tenantId: string;
  agencyId: string;
  value: string;
  description: string | null;
  active: Generated<boolean>;
}
