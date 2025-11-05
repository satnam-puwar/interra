import type { Generated } from 'kysely';

export interface PIIAccessLogTable {
  id: Generated<string>;
  eventLogId: string;
  principalId: string;
  tenantId: string;
  accessType: string;
  piiFields: string; // JSONB stored as string, parsed as string[]
  accessReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  sessionId: string | null;
  correlationId: string | null;
  accessedAt: Generated<Date>;
  riskScore: number | null;
  complianceFlags: Record<string, unknown> | null; // JSONB
  createdAt: Generated<Date>;
}
