import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface ModulesTable extends EntityTable {
  name: string;
  description: string | null;
  isActive: Generated<boolean>;
}
