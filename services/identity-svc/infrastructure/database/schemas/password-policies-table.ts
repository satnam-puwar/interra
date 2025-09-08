import type { EntityTable } from './base-entity-table';

export interface RolesTable extends EntityTable {
  tenantId: string;
  minLength: string | null;
  maxLength: string;
  requireUppercase: string | null;
  requireLowercase: string | null;
  requireNumber: string | null;
  requireSpecialChar: string | null;
  enforceHistory: string | null;
  historyCount: string | null;
  enableMaxAge: string | null;
  maxAgeDays: string | null;
  enableMinAge: string | null;
  minAgeDays: string | null;
  requireChangeOnFirstLogin: string | null;
  tempPassMinLength: string | null;
  tempPassRequireUppercase: string | null;
  tempPassRequireLowercase: string | null;
  tempPassRequireNumber: string | null;
  tempPassRequireSpecialChar: string | null;
}
