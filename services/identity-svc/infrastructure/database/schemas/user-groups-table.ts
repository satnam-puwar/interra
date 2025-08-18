import type { MappingTable } from './base-mapping-table';
import type { Generated } from 'kysely';


export interface UserGroupsTable extends MappingTable {
  userId: string;
  groupId: string;
  isActive: Generated<boolean>;
}