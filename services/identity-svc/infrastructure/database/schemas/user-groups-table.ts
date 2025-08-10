import type { MappingTable } from './base-mapping-table';

export interface UserGroupsTable extends MappingTable {
  userId: string;
  groupId: string;
  isActive: boolean;
}