import type { MappingTable } from './base-mapping-table';
import type { Generated } from 'kysely';

export interface UsersGroupsTable extends MappingTable {
  userId: string;
  groupId: string;
  isActive: Generated<boolean>;
}
