import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface TemporaryUserTable extends EntityTable {
  tempUserId: Generated<string>;
  email: string;
  firstName: string;
  lastName: string;
  tempUsername: string;
  tempPasswordHash: string;
  workspaceId: string;
  expiresAt: Date;
  createdBy: string;
  active: Generated<boolean>;
  accessRestrictions: Generated<Record<string, any>>;
}