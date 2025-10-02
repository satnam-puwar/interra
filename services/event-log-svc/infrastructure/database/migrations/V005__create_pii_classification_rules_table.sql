-- Create pii_classification_rules table for PII detection and classification
CREATE TABLE "event_log"."pii_classification_rules" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  rule_name VARCHAR(255) NOT NULL,
  description TEXT,
  field_pattern VARCHAR(500) NOT NULL, -- Regex or JSON path pattern to match field names
  value_pattern VARCHAR(500), -- Regex pattern to match field values (optional)
  pii_type VARCHAR(100) NOT NULL, -- 'email', 'phone', 'ssn', 'credit_card', 'address', etc.
  sensitivity_level INTEGER NOT NULL CHECK (sensitivity_level >= 1 AND sensitivity_level <= 5), -- 1=low, 5=high
  detection_method VARCHAR(50) NOT NULL DEFAULT 'regex', -- 'regex', 'ml_model', 'keyword', 'format'
  masking_strategy VARCHAR(50) NOT NULL DEFAULT 'redact', -- 'redact', 'hash', 'tokenize', 'encrypt'
  applies_to_services JSONB, -- Array of service names this rule applies to (null = all services)
  applies_to_event_types JSONB, -- Array of event types this rule applies to (null = all event types)
  confidence_threshold DECIMAL(3,2) DEFAULT 0.80, -- Confidence threshold for ML-based detection (0.00-1.00)
  is_active BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 100, -- Rule execution priority (lower = higher priority)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by VARCHAR(100) NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false
);

-- Indexes
CREATE UNIQUE INDEX idx_pii_classification_rules_tenant_name ON event_log.pii_classification_rules (tenant_id, rule_name) WHERE is_deleted = false;
CREATE INDEX idx_pii_classification_rules_tenant ON event_log.pii_classification_rules (tenant_id);
CREATE INDEX idx_pii_classification_rules_pii_type ON event_log.pii_classification_rules (pii_type);
CREATE INDEX idx_pii_classification_rules_active ON event_log.pii_classification_rules (is_active, priority);
CREATE INDEX idx_pii_classification_rules_priority ON event_log.pii_classification_rules (priority) WHERE is_active = true AND is_deleted = false;

-- JSONB indexes for service and event type filtering
CREATE INDEX idx_pii_classification_rules_services_gin ON event_log.pii_classification_rules USING GIN (applies_to_services);
CREATE INDEX idx_pii_classification_rules_event_types_gin ON event_log.pii_classification_rules USING GIN (applies_to_event_types);

-- Add comments
COMMENT ON TABLE event_log.pii_classification_rules IS 'Rules for automatic PII detection and classification in event data';
COMMENT ON COLUMN event_log.pii_classification_rules.tenant_id IS 'Tenant that owns this classification rule';
COMMENT ON COLUMN event_log.pii_classification_rules.field_pattern IS 'Regex or JSON path pattern to match field names in event_data';
COMMENT ON COLUMN event_log.pii_classification_rules.value_pattern IS 'Regex pattern to validate field values (optional)';
COMMENT ON COLUMN event_log.pii_classification_rules.pii_type IS 'Type of PII: email, phone, ssn, credit_card, address, etc.';
COMMENT ON COLUMN event_log.pii_classification_rules.sensitivity_level IS 'Sensitivity level 1-5 (1=low, 5=high)';
COMMENT ON COLUMN event_log.pii_classification_rules.detection_method IS 'Detection method: regex, ml_model, keyword, format';
COMMENT ON COLUMN event_log.pii_classification_rules.masking_strategy IS 'Default masking strategy: redact, hash, tokenize, encrypt';
COMMENT ON COLUMN event_log.pii_classification_rules.confidence_threshold IS 'Confidence threshold for ML-based detection (0.00-1.00)';
COMMENT ON COLUMN event_log.pii_classification_rules.priority IS 'Rule execution priority (lower number = higher priority)';

-- Insert some default PII classification rules
INSERT INTO "event_log"."pii_classification_rules" (
  tenant_id, rule_name, description, field_pattern, value_pattern, 
  pii_type, sensitivity_level, detection_method, masking_strategy, 
  priority, created_by, updated_by
) VALUES 
  -- Email detection
  (
    '00000000-0000-0000-0000-000000000000', -- Default tenant (can be overridden)
    'Email Address Detection',
    'Detects email addresses in field names and values',
    '(?i).*(email|e-mail|mail).*',
    '^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$',
    'email',
    3,
    'regex',
    'hash',
    10,
    'system',
    'system'
  ),
  -- Phone number detection
  (
    '00000000-0000-0000-0000-000000000000',
    'Phone Number Detection',
    'Detects phone numbers in various formats',
    '(?i).*(phone|tel|mobile|cell).*',
    '^(\+?1-?)?(\([0-9]{3}\)|[0-9]{3})-?[0-9]{3}-?[0-9]{4}$',
    'phone',
    3,
    'regex',
    'redact',
    20,
    'system',
    'system'
  ),
  -- SSN detection
  (
    '00000000-0000-0000-0000-000000000000',
    'SSN Detection',
    'Detects US Social Security Numbers',
    '(?i).*(ssn|social.*security|tax.*id).*',
    '^[0-9]{3}-?[0-9]{2}-?[0-9]{4}$',
    'ssn',
    5,
    'regex',
    'encrypt',
    5,
    'system',
    'system'
  ),
  -- Credit card detection
  (
    '00000000-0000-0000-0000-000000000000',
    'Credit Card Detection',
    'Detects credit card numbers',
    '(?i).*(card|credit|payment).*',
    '^[0-9]{4}-?[0-9]{4}-?[0-9]{4}-?[0-9]{4}$',
    'credit_card',
    5,
    'regex',
    'tokenize',
    5,
    'system',
    'system'
  );