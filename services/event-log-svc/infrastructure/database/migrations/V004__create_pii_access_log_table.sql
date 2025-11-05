-- Create pii_access_log table for PII access audit trail
CREATE TABLE "event_log"."pii_access_log" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_log_id UUID NOT NULL,
  principal_id UUID NOT NULL, -- User/service that accessed the PII
  tenant_id UUID NOT NULL,
  access_type VARCHAR(50) NOT NULL, -- 'view', 'decrypt', 'export', 'modify', 'delete'
  pii_fields JSONB NOT NULL, -- Array of PII field paths that were accessed
  access_reason VARCHAR(500), -- Business justification for access
  ip_address INET,
  user_agent TEXT,
  session_id VARCHAR(255),
  correlation_id UUID,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  risk_score INTEGER CHECK (risk_score >= 0 AND risk_score <= 100), -- 0-100 risk assessment
  compliance_flags JSONB, -- GDPR/CCPA compliance metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Foreign key to event_logs table
ALTER TABLE "event_log"."pii_access_log" 
ADD CONSTRAINT fk_pii_access_log_event_log_id 
FOREIGN KEY (event_log_id) REFERENCES "event_log"."event_logs"(id) 
ON DELETE CASCADE;

-- Indexes for efficient querying
CREATE INDEX idx_pii_access_log_event_log_id ON event_log.pii_access_log (event_log_id);
CREATE INDEX idx_pii_access_log_principal_date ON event_log.pii_access_log (principal_id, accessed_at DESC);
CREATE INDEX idx_pii_access_log_tenant_date ON event_log.pii_access_log (tenant_id, accessed_at DESC);
CREATE INDEX idx_pii_access_log_access_type ON event_log.pii_access_log (access_type);
CREATE INDEX idx_pii_access_log_accessed_at ON event_log.pii_access_log (accessed_at);
CREATE INDEX idx_pii_access_log_risk_score ON event_log.pii_access_log (risk_score) WHERE risk_score >= 70; -- High-risk access
CREATE INDEX idx_pii_access_log_correlation_id ON event_log.pii_access_log (correlation_id) WHERE correlation_id IS NOT NULL;

-- JSONB indexes for PII fields and compliance flags
CREATE INDEX idx_pii_access_log_pii_fields_gin ON event_log.pii_access_log USING GIN (pii_fields);
CREATE INDEX idx_pii_access_log_compliance_flags_gin ON event_log.pii_access_log USING GIN (compliance_flags);

-- Partitioning by month (for high-volume PII access logs)
-- This table should be partitioned in production
-- CREATE TABLE pii_access_log_y2025m01 PARTITION OF event_log.pii_access_log
-- FOR VALUES FROM ('2025-01-01') TO ('2025-02-01');

-- Add comments
COMMENT ON TABLE event_log.pii_access_log IS 'Audit trail for all PII data access with compliance tracking';
COMMENT ON COLUMN event_log.pii_access_log.event_log_id IS 'Reference to the event log entry containing PII';
COMMENT ON COLUMN event_log.pii_access_log.principal_id IS 'User or service ID that accessed the PII data';
COMMENT ON COLUMN event_log.pii_access_log.access_type IS 'Type of access: view, decrypt, export, modify, delete';
COMMENT ON COLUMN event_log.pii_access_log.pii_fields IS 'JSON array of PII field paths that were accessed';
COMMENT ON COLUMN event_log.pii_access_log.access_reason IS 'Business justification for accessing PII data';
COMMENT ON COLUMN event_log.pii_access_log.risk_score IS 'Risk assessment score (0-100) for this access';
COMMENT ON COLUMN event_log.pii_access_log.compliance_flags IS 'GDPR/CCPA compliance metadata and flags';