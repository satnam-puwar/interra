import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface SessionManagementTable extends EntityTable {
  sessionId: Generated<string>;
  userId: string | null;
  adminId: string | null;
  sessionToken: string;
  ipAddress: string;
  userAgent: string | null;
  lastActivity: Generated<Date>;
  expiresAt: Date;
  active: Generated<boolean>;
  deviceFingerprint: string | null;
}