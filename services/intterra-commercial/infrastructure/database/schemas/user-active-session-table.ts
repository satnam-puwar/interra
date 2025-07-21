import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface UserActiveSessionTable extends EntityTable {
  sessionId: Generated<string>;
  userId: string | null;
  adminId: string | null;
  activeTenantId: string;
  activeWorkspaceId: string | null;
  activePageId: string | null;
  sessionToken: string;
  ipAddress: string;
  lastActivity: Generated<Date>;
  active: Generated<boolean>;
  contextStack: Generated<Record<string, any>>;
}