import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface WorkspaceDataSharingTable extends EntityTable {
  ruleId: Generated<string>;
  sourceWorkspaceId: string;
  sharedWithWorkspaceId: string | null;
  sharedWithTenantId: string | null;
  accessPermissions: Generated<Record<string, any>>;
  sharedAt: Generated<Date>;
  expiresAt: Date | null;
  sharedBy: string;
  active: Generated<boolean>;
  sharingContext: string | null;
}