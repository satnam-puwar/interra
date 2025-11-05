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
  // JSONB stored as string, parsed as string[]
  appliesToServices: string | null;
  // JSONB stored as string, parsed as string[]
  appliesToEventTypes: string | null;
  confidenceThreshold: number | null;
  isActive: boolean;
  priority: number;
}
