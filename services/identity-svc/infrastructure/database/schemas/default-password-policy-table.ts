import type { EntityTable } from './base-entity-table';

export interface DefaultPasswordPolicyTable extends EntityTable {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSpecialChar: boolean;
  enforceHistory: boolean;
  historyCount: number | undefined;
  enableMaxAge: boolean;
  maxAgeDays: number | undefined;
  enableMinAge: boolean;
  minAgeDays: number | undefined;
  requireChangeOnFirstLogin: boolean;
}
