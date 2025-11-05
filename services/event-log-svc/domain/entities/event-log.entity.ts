export interface PIIClassification {
  field: string;
  level: 'direct' | 'quasi' | 'sensitive';
  category: string;
  maskingStrategy: 'hash' | 'tokenize' | 'redact' | 'anonymize';
  confidence: number;
  autoEncrypted: boolean;
}

export interface EncryptionMetadata {
  encryptedFields: string[];
  keyVersion: string;
  algorithm: 'A256GCM';
  tenantId: string;
  encryptedAt: Date;
}

export interface EventLog {
  id: string;
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData?: Record<string, unknown> | undefined;
  correlationId?: string | undefined;
  sessionId?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  occurredAt: Date;
  createdAt: Date;
  createdBy: string;
  // PII-related fields
  piiClassification?: PIIClassification[] | undefined;
  encryptionMetadata?: EncryptionMetadata | undefined;
  dataRetentionPolicyId?: string | undefined;
}

export interface CreateEventLogRequest {
  userId: string;
  tenantId: string;
  service: string;
  eventType: string;
  eventData?: Record<string, unknown> | undefined;
  correlationId?: string | undefined;
  sessionId?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  occurredAt: Date;
  createdBy: string;
}

export interface EventSearchCriteria {
  tenantId: string;
  userId?: string;
  service?: string;
  eventType?: string;
  fromDate?: Date;
  toDate?: Date;
  correlationId?: string;
  limit: number;
  cursor?: string;
  sortOrder: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor?: string;
    totalCount?: number;
  };
}

export interface AggregationCriteria {
  tenantId: string;
  aggregationType: 'daily_counts' | 'hourly_counts' | 'service_summary' | 'event_type_summary';
  service?: string;
  eventType?: string;
  fromDate: Date;
  toDate: Date;
  groupBy?: string;
}

export interface AggregationResult {
  aggregationType: string;
  period: {
    from: Date;
    to: Date;
  };
  results: Array<{
    date?: string;
    totalEvents: number;
    breakdown?: Record<string, number>;
  }>;
  summary: {
    totalEvents: number;
    averagePerDay?: number;
    peakDay?: string;
    peakEvents?: number;
  };
}
