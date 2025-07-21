import type { Generated } from 'kysely';
import type { AdminLevelEnum } from './types';
import type { EntityTable } from './entity-table';

export interface IntterraAdminTable extends EntityTable {
  adminId: Generated<string>;
  fusionAuthUserId: string;
  email: string;
  firstName: string;
  lastName: string
  adminLevel: AdminLevelEnum;
  active: Generated<boolean>;
  createdBy: string | null;
  notes: string | null;
}