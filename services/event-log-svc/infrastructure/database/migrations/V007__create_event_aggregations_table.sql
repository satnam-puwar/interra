-- Create event_aggregations table for pre-computed analytics and reporting
CREATE TABLE "event_log"."event_aggregations" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  aggregation_type VARCHAR(50) NOT NULL, -- 'hourly', 'daily', 'weekly', 'monthly', 'service_summary', 'pii_summary'
  aggregation_key VARCHAR(500) NOT NULL, -- Composite key for the aggregation (e.g., 'tenant:service:event_type:2025-10-02')
  time_period TIMESTAMPTZ NOT NULL, -- Start of the time period being aggregated
  service VARCHAR(100), -- Service name (null for cross-service aggregations)
  event_type VARCHAR(200), -- Event type (null for cross-event aggregations)
  pii_type VARCHAR(100), -- PII type for PII-specific aggregations
  
  -- Aggregated metrics
  event_count BIGINT NOT NULL DEFAULT 0,
  unique_users BIGINT NOT NULL DEFAULT 0,
  pii_events_count BIGINT DEFAULT 0,
  avg_processing_time_ms DECIMAL(10,2),
  error_count BIGINT DEFAULT 0,
  high_risk_pii_accesses BIGINT DEFAULT 0,
  
  -- Additional metrics stored as JSONB for flexibility
  metrics JSONB, -- Additional metrics like percentiles, custom counters, etc.
  
  -- Metadata
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ, -- When this aggregation should be cleaned up
  is_complete BOOLEAN NOT NULL DEFAULT true, -- False for partial/ongoing aggregations
  version INTEGER NOT NULL DEFAULT 1 -- For handling schema evolution
);

-- Indexes for efficient querying
CREATE UNIQUE INDEX idx_event_aggregations_key_period ON event_log.event_aggregations (tenant_id, aggregation_type, aggregation_key, time_period);
CREATE INDEX idx_event_aggregations_tenant_type_period ON event_log.event_aggregations (tenant_id, aggregation_type, time_period DESC);
CREATE INDEX idx_event_aggregations_service_period ON event_log.event_aggregations (tenant_id, service, time_period DESC) WHERE service IS NOT NULL;
CREATE INDEX idx_event_aggregations_event_type_period ON event_log.event_aggregations (tenant_id, event_type, time_period DESC) WHERE event_type IS NOT NULL;
CREATE INDEX idx_event_aggregations_pii_type_period ON event_log.event_aggregations (tenant_id, pii_type, time_period DESC) WHERE pii_type IS NOT NULL;
CREATE INDEX idx_event_aggregations_expires_at ON event_log.event_aggregations (expires_at) WHERE expires_at IS NOT NULL;

-- JSONB index for metrics
CREATE INDEX idx_event_aggregations_metrics_gin ON event_log.event_aggregations USING GIN (metrics);

-- Partitioning by time_period (recommended for production)
-- CREATE TABLE event_aggregations_y2025m10 PARTITION OF event_log.event_aggregations
-- FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');

-- Add comments
COMMENT ON TABLE event_log.event_aggregations IS 'Pre-computed aggregations for analytics and reporting performance';
COMMENT ON COLUMN event_log.event_aggregations.aggregation_type IS 'Type of aggregation: hourly, daily, weekly, monthly, service_summary, pii_summary';
COMMENT ON COLUMN event_log.event_aggregations.aggregation_key IS 'Composite key identifying the specific aggregation';
COMMENT ON COLUMN event_log.event_aggregations.time_period IS 'Start timestamp of the aggregated time period';
COMMENT ON COLUMN event_log.event_aggregations.event_count IS 'Total number of events in this aggregation';
COMMENT ON COLUMN event_log.event_aggregations.unique_users IS 'Number of unique users in this aggregation';
COMMENT ON COLUMN event_log.event_aggregations.pii_events_count IS 'Number of events containing PII';
COMMENT ON COLUMN event_log.event_aggregations.metrics IS 'Additional metrics as JSON for flexibility';
COMMENT ON COLUMN event_log.event_aggregations.expires_at IS 'When this aggregation should be cleaned up (null = keep forever)';

-- Create a function to update aggregations (can be called by triggers or scheduled jobs)
CREATE OR REPLACE FUNCTION update_event_aggregation(
  p_tenant_id UUID,
  p_aggregation_type VARCHAR,
  p_time_period TIMESTAMPTZ,
  p_service VARCHAR DEFAULT NULL,
  p_event_type VARCHAR DEFAULT NULL,
  p_pii_type VARCHAR DEFAULT NULL
) RETURNS VOID AS $$
DECLARE
  v_aggregation_key VARCHAR;
  v_event_count BIGINT;
  v_unique_users BIGINT;
  v_pii_events_count BIGINT;
BEGIN
  -- Build aggregation key
  v_aggregation_key := p_tenant_id::text;
  IF p_service IS NOT NULL THEN
    v_aggregation_key := v_aggregation_key || ':' || p_service;
  END IF;
  IF p_event_type IS NOT NULL THEN
    v_aggregation_key := v_aggregation_key || ':' || p_event_type;
  END IF;
  IF p_pii_type IS NOT NULL THEN
    v_aggregation_key := v_aggregation_key || ':' || p_pii_type;
  END IF;
  v_aggregation_key := v_aggregation_key || ':' || p_time_period::date;

  -- Calculate metrics based on aggregation type
  IF p_aggregation_type = 'daily' THEN
    SELECT 
      COUNT(*),
      COUNT(DISTINCT user_id),
      COUNT(*) FILTER (WHERE pii_classification IS NOT NULL)
    INTO v_event_count, v_unique_users, v_pii_events_count
    FROM event_log.event_logs
    WHERE tenant_id = p_tenant_id
      AND created_at >= p_time_period
      AND created_at < p_time_period + INTERVAL '1 day'
      AND (p_service IS NULL OR service = p_service)
      AND (p_event_type IS NULL OR event_type = p_event_type);
  END IF;

  -- Upsert the aggregation
  INSERT INTO event_log.event_aggregations (
    tenant_id, aggregation_type, aggregation_key, time_period,
    service, event_type, pii_type,
    event_count, unique_users, pii_events_count,
    computed_at
  ) VALUES (
    p_tenant_id, p_aggregation_type, v_aggregation_key, p_time_period,
    p_service, p_event_type, p_pii_type,
    v_event_count, v_unique_users, v_pii_events_count,
    now()
  )
  ON CONFLICT (tenant_id, aggregation_type, aggregation_key, time_period)
  DO UPDATE SET
    event_count = EXCLUDED.event_count,
    unique_users = EXCLUDED.unique_users,
    pii_events_count = EXCLUDED.pii_events_count,
    computed_at = EXCLUDED.computed_at;
END;
$$ LANGUAGE plpgsql;