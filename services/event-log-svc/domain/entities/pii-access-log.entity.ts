export interface PIIAccessLog {
  id: string;
  eventLogId: string;
  principalId: string;
  tenantId: string;
  accessType: PIIAccessType;
  piiFields: string[]; // Array of PII field paths that were accessed
  accessReason?: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  correlationId?: string;
  accessedAt: Date;
  riskScore?: number; // 0-100 risk assessment
  complianceFlags?: Record<string, unknown>;
  createdAt: Date;
}

export interface CreatePIIAccessLogRequest {
  eventLogId: string;
  principalId: string;
  tenantId: string;
  accessType: PIIAccessType;
  piiFields: string[];
  accessReason?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  sessionId?: string | undefined;
  correlationId?: string | undefined;
  riskScore?: number | undefined;
  complianceFlags?: Record<string, unknown> | undefined;
}

export interface PIIAccessLogSearchCriteria {
  eventLogId?: string;
  principalId?: string;
  accessType?: PIIAccessType;
  piiField?: string;
  dateFrom?: Date;
  dateTo?: Date;
  minRiskScore?: number;
  maxRiskScore?: number;
  complianceFlag?: string;
  limit?: number;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedPIIAccessLogResult {
  items: PIIAccessLog[];
  totalCount: number;
  hasNextPage: boolean;
  nextCursor?: string;
}

export type PIIAccessType =
  | 'view'
  | 'decrypt'
  | 'export'
  | 'modify'
  | 'delete'
  | 'classify'
  | 'anonymize';

export const PII_ACCESS_TYPES: PIIAccessType[] = [
  'view',
  'decrypt',
  'export',
  'modify',
  'delete',
  'classify',
  'anonymize',
];

export interface PIIAccessContext {
  principalId: string;
  tenantId: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  accessReason?: string;
  correlationId?: string;
}

// Risk scoring helpers
export interface PIIRiskFactors {
  sensitivityLevel: number; // 1-5 scale
  accessTime: number; // Hour of day (0-23)
  accessFrequency: number; // Recent access count
  dataVolume: number; // Number of PII fields accessed
  userRiskProfile: number; // User's historical risk score
  networkRisk: number; // IP/location risk assessment
}

export function calculatePIIRiskScore(factors: PIIRiskFactors): number {
  // Weighted risk calculation (0-100 scale)
  const weights = {
    sensitivityLevel: 0.25,
    accessTime: 0.1,
    accessFrequency: 0.15,
    dataVolume: 0.2,
    userRiskProfile: 0.2,
    networkRisk: 0.1,
  };

  const normalizedFactors = {
    sensitivityLevel: (factors.sensitivityLevel - 1) * 25, // 1-5 → 0-100
    accessTime: factors.accessTime > 22 || factors.accessTime < 6 ? 50 : 0, // After hours
    accessFrequency: Math.min(factors.accessFrequency * 10, 100), // Cap at 100
    dataVolume: Math.min(factors.dataVolume * 5, 100), // Cap at 100
    userRiskProfile: factors.userRiskProfile,
    networkRisk: factors.networkRisk,
  };

  const score = Object.entries(normalizedFactors).reduce(
    (total, [key, value]) => total + value * weights[key as keyof typeof weights],
    0,
  );

  return Math.round(Math.max(0, Math.min(100, score)));
}
