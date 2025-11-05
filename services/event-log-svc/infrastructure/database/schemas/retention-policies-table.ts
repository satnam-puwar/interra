import type { EntityTable } from './base-entity-table';

export interface RetentionPoliciesTable extends EntityTable {
  tenantId: string;
  policyName: string;
  description: string | null;
  retentionPeriodDays: number;
  piiRetentionPeriodDays: number | null;
  legalBasis: string | null;
  // JSONB stored as string, parsed as string[]
  appliesToServices: string | null;
  // JSONB stored as string, parsed as string[]
  appliesToEventTypes: string | null;
  autoDeleteEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
}
