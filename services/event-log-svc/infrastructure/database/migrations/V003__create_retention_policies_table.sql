-- Create retention_policies table for data retention rules
CREATE TABLE "event_log"."retention_policies" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  policy_name VARCHAR(255) NOT NULL,
  description TEXT,
  retention_period_days INTEGER NOT NULL CHECK (retention_period_days > 0),
  pii_retention_period_days INTEGER CHECK (pii_retention_period_days > 0),
  legal_basis VARCHAR(100), -- GDPR legal basis: consent, contract, legal_obligation, vital_interests, public_task, legitimate_interests
  applies_to_services JSONB, -- Array of service names this policy applies to
  applies_to_event_types JSONB, -- Array of event types this policy applies to
  auto_delete_enabled BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by VARCHAR(100) NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false
);

-- Indexes
CREATE UNIQUE INDEX idx_retention_policies_tenant_name ON event_log.retention_policies (tenant_id, policy_name) WHERE is_deleted = false;
CREATE INDEX idx_retention_policies_tenant ON event_log.retention_policies (tenant_id);
CREATE INDEX idx_retention_policies_default ON event_log.retention_policies (tenant_id, is_default) WHERE is_default = true AND is_deleted = false;
CREATE INDEX idx_retention_policies_active ON event_log.retention_policies (is_active);

-- Ensure only one default policy per tenant
CREATE UNIQUE INDEX idx_retention_policies_tenant_default ON event_log.retention_policies (tenant_id) 
  WHERE is_default = true AND is_active = true AND is_deleted = false;

-- Add comments
COMMENT ON TABLE event_log.retention_policies IS 'Data retention policies for event logs with GDPR compliance';
COMMENT ON COLUMN event_log.retention_policies.tenant_id IS 'Tenant that owns this retention policy';
COMMENT ON COLUMN event_log.retention_policies.retention_period_days IS 'General retention period in days';
COMMENT ON COLUMN event_log.retention_policies.pii_retention_period_days IS 'PII-specific retention period in days (can be shorter)';
COMMENT ON COLUMN event_log.retention_policies.legal_basis IS 'GDPR Article 6 legal basis for processing';
COMMENT ON COLUMN event_log.retention_policies.applies_to_services IS 'JSON array of service names this policy applies to (null = all services)';
COMMENT ON COLUMN event_log.retention_policies.applies_to_event_types IS 'JSON array of event types this policy applies to (null = all event types)';
COMMENT ON COLUMN event_log.retention_policies.auto_delete_enabled IS 'Whether to automatically delete data when retention period expires';
COMMENT ON COLUMN event_log.retention_policies.is_default IS 'Whether this is the default policy for the tenant';