import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface PasswordPolicyTable extends EntityTable {
  policyId: Generated<string>;
  tenantId: string;
  minLength: Generated<number>;
  maxLength: Generated<number>;
  requireUppercase: Generated<boolean>;
  requireLowercase: Generated<boolean>;
  requireNumbers: Generated<boolean>;
  requireSpecialChars: Generated<boolean>;
  passwordHistoryCount: Generated<number>;
  maxAgeDays: Generated<number>;
  minAgeDays: Generated<number>;
  updatedBy: string;
}