import type { Generated } from 'kysely';
import type { MfaTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface MfaSettingsTable extends EntityTable {
  mfaId: Generated<string>;
  userId: string;
  mfaType: MfaTypeEnum;
  secretKey: string | null;
  isActive: Generated<boolean>;
  setupAt: Generated<Date>;
  backupCodes: string | null;
  lastUsed: Date | null;
}