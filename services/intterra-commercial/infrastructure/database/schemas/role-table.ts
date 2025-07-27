import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface RoleTable extends EntityTable {
  tenantId: string | null;
  roleName: string;
  description: string | null;
  isSystemApplicationRole: Generated<boolean>;
  isDefault: Generated<boolean>;
  isCustom: Generated<boolean>;

}