import { BadValueError } from '@intterra/errors';
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface PIIClassificationRuleAttributes {
  tenantId: UUID;
  ruleName: string;
  description: string | null;
  fieldPattern: string; // Regex or JSON path pattern
  valuePattern: string | null; // Regex pattern for value validation
  piiType: PIIType;
  sensitivityLevel: number; // 1-5 scale
  detectionMethod: PIIDetectionMethod;
  maskingStrategy: PIIMaskingStrategy;
  appliesToServices: string[] | null; // null means all services
  appliesToEventTypes: string[] | null; // null means all event types
  confidenceThreshold: number | null; // 0.00-1.00 for ML models
  isActive: boolean;
  priority: number; // Lower = higher priority
}

export class PIIClassificationRule extends Entity<PIIClassificationRuleAttributes> {
  static create(attributes: PIIClassificationRuleAttributes, entityMetadata: EntityMetadata): PIIClassificationRule {
    // Validate required fields
    if (!attributes.ruleName || attributes.ruleName.trim().length === 0) {
      throw new BadValueError('Rule name is required');
    }

    if (!attributes.fieldPattern || attributes.fieldPattern.trim().length === 0) {
      throw new BadValueError('Field pattern is required');
    }

    // Validate sensitivity level
    if (attributes.sensitivityLevel < 1 || attributes.sensitivityLevel > 5) {
      throw new BadValueError('Sensitivity level must be between 1 and 5');
    }

    // Validate priority
    if (attributes.priority < 0) {
      throw new BadValueError('Priority must be a non-negative number');
    }

    // Validate confidence threshold if present
    if (attributes.confidenceThreshold !== null) {
      if (attributes.confidenceThreshold < 0 || attributes.confidenceThreshold > 1) {
        throw new BadValueError('Confidence threshold must be between 0 and 1');
      }
    }

    return new PIIClassificationRule(attributes, entityMetadata);
  }

  updateRule(updates: UpdatePIIClassificationRuleRequest, actorId: UUID): void {
    // Validate updates before applying
    if (updates.ruleName !== undefined) {
      if (!updates.ruleName || updates.ruleName.trim().length === 0) {
        throw new BadValueError('Rule name cannot be empty');
      }
      this.attributes.ruleName = updates.ruleName;
    }
    if (updates.fieldPattern !== undefined) {
      if (!updates.fieldPattern || updates.fieldPattern.trim().length === 0) {
        throw new BadValueError('Field pattern cannot be empty');
      }
      this.attributes.fieldPattern = updates.fieldPattern;
    }
    if (updates.sensitivityLevel !== undefined) {
      if (updates.sensitivityLevel < 1 || updates.sensitivityLevel > 5) {
        throw new BadValueError('Sensitivity level must be between 1 and 5');
      }
      this.attributes.sensitivityLevel = updates.sensitivityLevel;
    }
    if (updates.priority !== undefined) {
      if (updates.priority < 0) {
        throw new BadValueError('Priority must be a non-negative number');
      }
      this.attributes.priority = updates.priority;
    }
    if (updates.confidenceThreshold !== undefined) {
      if (updates.confidenceThreshold !== null) {
        if (updates.confidenceThreshold < 0 || updates.confidenceThreshold > 1) {
          throw new BadValueError('Confidence threshold must be between 0 and 1');
        }
      }
      this.attributes.confidenceThreshold = updates.confidenceThreshold;
    }
    if (updates.description !== undefined) {
      this.attributes.description = updates.description;
    }
    if (updates.valuePattern !== undefined) {
      this.attributes.valuePattern = updates.valuePattern;
    }
    if (updates.piiType !== undefined) {
      this.attributes.piiType = updates.piiType;
    }
    if (updates.detectionMethod !== undefined) {
      this.attributes.detectionMethod = updates.detectionMethod;
    }
    if (updates.maskingStrategy !== undefined) {
      this.attributes.maskingStrategy = updates.maskingStrategy;
    }
    if (updates.appliesToServices !== undefined) {
      this.attributes.appliesToServices = updates.appliesToServices;
    }
    if (updates.appliesToEventTypes !== undefined) {
      this.attributes.appliesToEventTypes = updates.appliesToEventTypes;
    }
    if (updates.isActive !== undefined) {
      this.attributes.isActive = updates.isActive;
    }

    this.touch(actorId);
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  setPriority(priority: number, actorId: UUID): void {
    if (priority < 0) {
      throw new BadValueError('Priority must be a non-negative number');
    }
    this.attributes.priority = priority;
    this.touch(actorId);
  }
}

export interface CreatePIIClassificationRuleRequest {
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
}

export interface UpdatePIIClassificationRuleRequest {
  ruleName?: string | undefined;
  description?: string | undefined;
  fieldPattern?: string | undefined;
  valuePattern?: string | undefined;
  piiType?: PIIType | undefined;
  sensitivityLevel?: number | undefined;
  detectionMethod?: PIIDetectionMethod | undefined;
  maskingStrategy?: PIIMaskingStrategy | undefined;
  appliesToServices?: string[] | undefined;
  appliesToEventTypes?: string[] | undefined;
  confidenceThreshold?: number | undefined;
  isActive?: boolean | undefined;
  priority?: number | undefined;
}

export interface PIIClassificationRuleSearchCriteria {
  ruleName?: string | undefined;
  piiType?: PIIType;
  detectionMethod?: PIIDetectionMethod;
  maskingStrategy?: PIIMaskingStrategy;
  sensitivityLevel?: number;
  isActive?: boolean;
  appliesToService?: string | undefined;
  appliesToEventType?: string | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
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

export const PII_DETECTION_METHODS: PIIDetectionMethod[] = ['regex', 'ml_model', 'keyword', 'format'];

export type PIIMaskingStrategy = 'redact' | 'hash' | 'tokenize' | 'encrypt' | 'anonymize';

export const PII_MASKING_STRATEGIES: PIIMaskingStrategy[] = ['redact', 'hash', 'tokenize', 'encrypt', 'anonymize'];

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
  correlationId?: string | undefined;
}
