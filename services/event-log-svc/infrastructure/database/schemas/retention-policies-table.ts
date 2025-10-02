import type { Generated } from 'kysely';

export interface RetentionPoliciesTable {
  id: Generated<string>;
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
  createdAt: Generated<Date>;
  createdBy: string;
  updatedAt: Generated<Date>;
  updatedBy: string;
  isDeleted: boolean;
}
