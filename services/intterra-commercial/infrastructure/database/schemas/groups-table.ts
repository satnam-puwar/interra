import type { EntityTable } from './entity-table';

export interface GroupsTable extends EntityTable {
  tenantId: string;
  groupName: string;
  groupDescription: string | null;
  groupSettings: object | null;
}