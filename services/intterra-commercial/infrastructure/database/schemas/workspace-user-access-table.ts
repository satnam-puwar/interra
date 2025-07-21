import type { Generated } from 'kysely';
import type { WorkspaceAccessTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface WorkspaceUserAccessTable extends EntityTable {
  accessId: Generated<string>;
  workspaceId: string;
  userId: string;
  accessType: WorkspaceAccessTypeEnum;
  grantedAt: Generated<Date>;
  expiresAt: Date | null;
  grantedBy: string;
  active: Generated<boolean>;
  accessContext: Generated<Record<string, any>>;
}