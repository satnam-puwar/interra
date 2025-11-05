export interface PIIClassificationRule {
  id: string;
  tenantId: string;
  ruleName: string;
  description?: string;
  fieldPattern: string; // Regex or JSON path pattern
  valuePattern?: string | null; // Regex pattern for value validation
  piiType: PIIType;
  sensitivityLevel: number; // 1-5 scale
  detectionMethod: PIIDetectionMethod;
  maskingStrategy: PIIMaskingStrategy;
  appliesToServices?: string[]; // null means all services
  appliesToEventTypes?: string[]; // null means all event types
  confidenceThreshold?: number; // 0.00-1.00 for ML models
  isActive: boolean;
  priority: number; // Lower = higher priority
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  isDeleted: boolean;
}

export interface CreatePIIClassificationRuleRequest {
  tenantId: string;
  ruleName: string;
  description?: string;
  fieldPattern: string;
  valuePattern?: string;
  piiType: PIIType;
  sensitivityLevel: number;
  detectionMethod?: PIIDetectionMethod;
  maskingStrategy?: PIIMaskingStrategy;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  confidenceThreshold?: number;
  priority?: number;
  createdBy: string;
}

export interface UpdatePIIClassificationRuleRequest {
  ruleName?: string;
  description?: string;
  fieldPattern?: string;
  valuePattern?: string;
  piiType?: PIIType;
  sensitivityLevel?: number;
  detectionMethod?: PIIDetectionMethod;
  maskingStrategy?: PIIMaskingStrategy;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  confidenceThreshold?: number;
  isActive?: boolean;
  priority?: number;
  updatedBy: string;
}

export interface PIIClassificationRuleSearchCriteria {
  ruleName?: string;
  piiType?: PIIType;
  detectionMethod?: PIIDetectionMethod;
  maskingStrategy?: PIIMaskingStrategy;
  sensitivityLevel?: number;
  isActive?: boolean;
  appliesToService?: string;
  appliesToEventType?: string;
  limit?: number;
  cursor?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedPIIClassificationRuleResult {
  items: PIIClassificationRule[];
  totalCount: number;
  hasNextPage: boolean;
  nextCursor?: string;
}

// PII Classification Result
export interface PIIClassificationResult {
  eventLogId: string;
  classifications: PIIFieldClassification[];
  totalPIIFields: number;
  highestSensitivityLevel: number;
  complianceFlags: Record<string, unknown>;
  classifiedAt: Date;
}

export interface PIIFieldClassification {
  fieldPath: string; // JSON path to the field
  fieldValue?: string; // Original value (may be masked)
  piiType: PIIType;
  sensitivityLevel: number;
  confidence: number; // 0.00-1.00
  detectionMethod: PIIDetectionMethod;
  maskingStrategy: PIIMaskingStrategy;
  ruleId: string; // Rule that triggered this classification
  ruleName: string;
  maskedValue?: string; // Masked version of the value
  encryptionKeyId?: string; // For encrypted fields
}

// Enums and types
export type PIIType =
  | 'email'
  | 'phone'
  | 'ssn'
  | 'credit_card'
  | 'address'
  | 'name'
  | 'date_of_birth'
  | 'government_id'
  | 'financial_account'
  | 'health_record'
  | 'biometric'
  | 'ip_address'
  | 'device_id'
  | 'location'
  | 'other';

export const PII_TYPES: PIIType[] = [
  'email',
  'phone',
  'ssn',
  'credit_card',
  'address',
  'name',
  'date_of_birth',
  'government_id',
  'financial_account',
  'health_record',
  'biometric',
  'ip_address',
  'device_id',
  'location',
  'other',
];

export type PIIDetectionMethod = 'regex' | 'ml_model' | 'keyword' | 'format';

export const PII_DETECTION_METHODS: PIIDetectionMethod[] = [
  'regex',
  'ml_model',
  'keyword',
  'format',
];

export type PIIMaskingStrategy = 'redact' | 'hash' | 'tokenize' | 'encrypt' | 'anonymize';

export const PII_MASKING_STRATEGIES: PIIMaskingStrategy[] = [
  'redact',
  'hash',
  'tokenize',
  'encrypt',
  'anonymize',
];

// Sensitivity levels with descriptions
export const PII_SENSITIVITY_LEVELS = {
  1: { name: 'Low', description: 'Public or low-risk information' },
  2: { name: 'Moderate', description: 'Internal use information' },
  3: { name: 'Sensitive', description: 'Restricted information' },
  4: { name: 'Highly Sensitive', description: 'Confidential information' },
  5: { name: 'Critical', description: 'Highly regulated or critical information' },
};

// Classification request for processing
export interface PIIClassificationRequest {
  eventData?: Record<string, unknown> | undefined;
  service: string;
  eventType: string;
  tenantId: string;
  correlationId?: string;
}
