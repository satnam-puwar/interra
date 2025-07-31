import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface ModulesTable extends EntityTable {
  name: string;
  description: string | null;
  isCoreModule: Generated<boolean>;
  isActive: Generated<boolean>;
}