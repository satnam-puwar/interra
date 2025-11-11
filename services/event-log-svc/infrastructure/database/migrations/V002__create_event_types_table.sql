-- Create event_types table for event type registry
CREATE TABLE "event_log"."event_types" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  service VARCHAR(100) NOT NULL,
  event_type VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  schema_version VARCHAR(20) NOT NULL DEFAULT '1.0',
  json_schema JSONB,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by VARCHAR(100) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by VARCHAR(100) NOT NULL,
  is_deleted BOOLEAN NOT NULL DEFAULT false
);

-- Indexes
CREATE UNIQUE INDEX idx_event_types_tenant_name ON event_log.event_types (tenant_id, event_type) WHERE is_deleted = false;
CREATE INDEX idx_event_types_tenant_service ON event_log.event_types (tenant_id, service);
CREATE INDEX idx_event_types_tenant ON event_log.event_types (tenant_id);
CREATE INDEX idx_event_types_service ON event_log.event_types (service);
CREATE INDEX idx_event_types_active ON event_log.event_types (is_active);

-- Add comments
COMMENT ON TABLE event_log.event_types IS 'Registry of valid event types per tenant and service';
COMMENT ON COLUMN event_log.event_types.tenant_id IS 'Tenant that owns this event type definition';
COMMENT ON COLUMN event_log.event_types.service IS 'Service that owns this event type';
COMMENT ON COLUMN event_log.event_types.event_type IS 'Full event type name (service.action)';
COMMENT ON COLUMN event_log.event_types.json_schema IS 'JSON schema for event_data validation';