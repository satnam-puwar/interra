import type { EntityTable } from './entity-table';

export interface PermissionsTable extends EntityTable {
  moduleId: string;
  permissionKey: string;
  permissionName: string;
  description: string | null;
}