import type { Generated } from 'kysely';

export interface PIIClassificationRulesTable {
  id: Generated<string>;
  tenantId: string;
  ruleName: string;
  description: string | null;
  fieldPattern: string;
  valuePattern: string | null;
  piiType: string;
  sensitivityLevel: number;
  detectionMethod: string;
  maskingStrategy: string;
  appliesToServices: string[] | null; // JSONB array
  appliesToEventTypes: string[] | null; // JSONB array
  confidenceThreshold: number | null;
  isActive: boolean;
  priority: number;
  createdAt: Generated<Date>;
  createdBy: string;
  updatedAt: Generated<Date>;
  updatedBy: string;
  isDeleted: boolean;
}
