import type { Generated } from 'kysely';

export interface EventLogsTable {
  id: Generated<string>;
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData: Record<string, unknown> | null;
  correlationId: string | null;
  sessionId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  occurredAt: Date;
  createdAt: Generated<Date>;
  createdBy: string;
  // PII-related fields
  piiClassification: Record<string, unknown>[] | null;
  encryptionMetadata: Record<string, unknown> | null;
  dataRetentionPolicyId: string | null;
}
