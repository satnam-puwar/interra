import type { EntityTable } from './base-entity-table';

export interface PIIClassificationRulesTable extends EntityTable {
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
}
