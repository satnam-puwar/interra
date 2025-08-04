import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface RolesTable extends EntityTable {
  name: string;
  description: string | null;
  isSystemRole: Generated<boolean>;
  isDefaultRole: Generated<boolean>;
  isCustomRole: Generated<boolean>;
  isActive: Generated<boolean>;
}