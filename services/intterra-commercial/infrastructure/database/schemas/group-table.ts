import type { Generated } from 'kysely';
import type { GroupTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface GroupTable extends EntityTable {
  groupId: Generated<string>;
  name: string;
  description: string | null;
  tenantId: string;
  groupType: GroupTypeEnum | null;
  createdBy: string;
  allowExternalMembers: Generated<boolean>;
  groupSettings: Generated<Record<string, any>>;
}