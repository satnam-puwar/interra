import type { Generated } from 'kysely';

export interface EventAggregationsTable {
  id: Generated<string>;
  tenantId: string;
  aggregationType: string;
  aggregationKey: string;
  timePeriod: Date;
  service: string | null;
  eventType: string | null;
  piiType: string | null;
  eventCount: number;
  uniqueUsers: number;
  piiEventsCount: number | null;
  avgProcessingTimeMs: number | null;
  errorCount: number | null;
  highRiskPiiAccesses: number | null;
  metrics: Record<string, unknown> | null; // JSONB
  computedAt: Generated<Date>;
  expiresAt: Date | null;
  isComplete: boolean;
  version: number;
}
