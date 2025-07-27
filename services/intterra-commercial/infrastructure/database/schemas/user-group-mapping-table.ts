import type { Generated } from 'kysely';
import type { RelationshipTable } from './relationship-table';

export interface UserGroupMappingTable extends RelationshipTable {
  userId: string;
  groupId: string;
  joinedAt: Generated<Date>;
  assignedBy: string | null;
}