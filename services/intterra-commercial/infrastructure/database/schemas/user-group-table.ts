import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface UserGroupTable extends EntityTable {
  userId: string;
  groupId: string;
  joinedAt: Generated<Date>;
  addedBy: string;
}