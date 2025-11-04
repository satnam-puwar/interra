import type { EntityTable } from './base-entity-table';

export interface RetentionPoliciesTable extends EntityTable {
  tenantId: string;
  policyName: string;
  description: string | null;
  retentionPeriodDays: number;
  piiRetentionPeriodDays: number | null;
  legalBasis: string | null;
  appliesToServices: string[] | null; // JSONB array of service names
  appliesToEventTypes: string[] | null; // JSONB array of event types
  autoDeleteEnabled: boolean;
  isDefault: boolean;
  isActive: boolean;
}
