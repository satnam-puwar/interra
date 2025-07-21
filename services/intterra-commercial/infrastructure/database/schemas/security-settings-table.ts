import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface SecuritySettingsTable extends EntityTable {
  settingsId: Generated<string>;
  tenantId: string;
  maxFailedAttempts: Generated<number>;
  lockoutDurationMinutes: Generated<number>;
  requireMfa: Generated<boolean>;
  enforceSingleSession: Generated<boolean>;
  sessionTimeoutMinutes: Generated<number>;
  requireTermsAcceptance: Generated<boolean>;
  termsContent: string | null;
  updatedBy: string;
}