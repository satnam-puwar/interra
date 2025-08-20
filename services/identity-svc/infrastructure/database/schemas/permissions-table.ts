import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface PermissionsTable extends EntityTable {
  key: string;
  name: string;
  moduleId: string;
  description: string | null;
  isActive: Generated<boolean>;
}
