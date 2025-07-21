import type { Generated } from 'kysely';
import type { PageAccessLevelEnum } from './types';
import type { EntityTable } from './entity-table';

export interface PageUserAccessTable extends EntityTable {
  accessId: Generated<string>;
  pageId: string;
  userId: string;
  accessLevel: PageAccessLevelEnum;
  grantedAt: Generated<Date>;
  expiresAt: Date | null;
  grantedBy: string;
  active: Generated<boolean>;
  accessRestrictions: Generated<Record<string, any>>;
}