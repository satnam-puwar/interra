-- Create the event_log schema
CREATE SCHEMA IF NOT EXISTS event_log;

-- Create event_logs table for audit trail storage
CREATE TABLE "event_log"."event_logs" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  service VARCHAR(100) NOT NULL,
  event_type VARCHAR(200) NOT NULL,
  event_data JSONB NOT NULL,
  correlation_id UUID,
  session_id VARCHAR(255),
  ip_address INET,
  user_agent TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by VARCHAR(100) NOT NULL,
  -- PII-related fields
  pii_classification JSONB,
  encryption_metadata JSONB,
  data_retention_policy_id UUID
);

-- Primary indexes for optimal query performance
CREATE INDEX idx_event_logs_tenant_date ON event_log.event_logs (tenant_id, created_at DESC);
CREATE INDEX idx_event_logs_user_date ON event_log.event_logs (user_id, created_at DESC);
CREATE INDEX idx_event_logs_service ON event_log.event_logs (service);
CREATE INDEX idx_event_logs_event_type ON event_log.event_logs (event_type);
CREATE INDEX idx_event_logs_correlation_id ON event_log.event_logs (correlation_id) WHERE correlation_id IS NOT NULL;
CREATE INDEX idx_event_logs_occurred_at ON event_log.event_logs (occurred_at);
CREATE INDEX idx_event_logs_tenant_service_type ON event_log.event_logs (tenant_id, service, event_type);

-- JSONB indexes for event_data queries
CREATE INDEX idx_event_logs_event_data_gin ON event_log.event_logs USING GIN (event_data);

-- PII-specific indexes
CREATE INDEX idx_event_logs_pii_classification_gin ON event_log.event_logs USING GIN (pii_classification);

-- Add comments for documentation
COMMENT ON TABLE event_log.event_logs IS 'Immutable audit trail events with PII protection';
COMMENT ON COLUMN event_log.event_logs.user_id IS 'User who triggered the event';
COMMENT ON COLUMN event_log.event_logs.tenant_id IS 'Tenant context for the event';
COMMENT ON COLUMN event_log.event_logs.service IS 'Originating service name';
COMMENT ON COLUMN event_log.event_logs.event_type IS 'Event category (dot notation: service.action)';
COMMENT ON COLUMN event_log.event_logs.event_data IS 'Event-specific metadata and context (max 64KB)';
COMMENT ON COLUMN event_log.event_logs.correlation_id IS 'UUID for tracing related events across services';
COMMENT ON COLUMN event_log.event_logs.occurred_at IS 'When the actual event occurred (from source)';
COMMENT ON COLUMN event_log.event_logs.pii_classification IS 'PII field classification metadata';
COMMENT ON COLUMN event_log.event_logs.encryption_metadata IS 'Field-level encryption information';