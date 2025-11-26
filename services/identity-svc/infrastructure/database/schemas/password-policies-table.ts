import type { EntityTable } from './base-entity-table';

export interface PasswordPoliciesTable extends EntityTable {
  tenantId: string;
  minLength: number;
  maxLength: number | undefined;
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
