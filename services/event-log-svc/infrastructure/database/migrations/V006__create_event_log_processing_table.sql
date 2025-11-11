-- Create event_log_processing table for Azure Service Bus message processing tracking
CREATE TABLE "event_log"."event_log_processing" (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id VARCHAR(255) NOT NULL, -- Azure Service Bus message ID
  correlation_id UUID, -- Correlation ID from the message
  tenant_id UUID NOT NULL,
  service VARCHAR(100) NOT NULL,
  event_type VARCHAR(200) NOT NULL,
  processing_status VARCHAR(50) NOT NULL DEFAULT 'received', -- 'received', 'processing', 'completed', 'failed', 'retrying'
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 5,
  error_message TEXT, -- Error details if processing failed
  error_details JSONB, -- Structured error information
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ, -- When processing started
  completed_at TIMESTAMPTZ, -- When processing completed/failed
  next_retry_at TIMESTAMPTZ, -- When next retry should occur
  created_event_id UUID, -- Reference to created event log entry (if successful)
  message_size INTEGER, -- Size of the message in bytes
  processing_duration_ms INTEGER -- Processing time in milliseconds
);

-- Foreign key to event_logs table (nullable for failed messages)
ALTER TABLE "event_log"."event_log_processing" 
ADD CONSTRAINT fk_event_log_processing_event_id 
FOREIGN KEY (created_event_id) REFERENCES "event_log"."event_logs"(id) 
ON DELETE SET NULL;

-- Indexes for efficient querying and monitoring
CREATE UNIQUE INDEX idx_event_log_processing_message_id ON event_log.event_log_processing (message_id);
CREATE INDEX idx_event_log_processing_status ON event_log.event_log_processing (processing_status);
CREATE INDEX idx_event_log_processing_tenant_status ON event_log.event_log_processing (tenant_id, processing_status);
CREATE INDEX idx_event_log_processing_received_at ON event_log.event_log_processing (received_at);
CREATE INDEX idx_event_log_processing_retry ON event_log.event_log_processing (processing_status, next_retry_at) WHERE processing_status = 'retrying';
CREATE INDEX idx_event_log_processing_failed ON event_log.event_log_processing (processing_status, received_at) WHERE processing_status = 'failed';
CREATE INDEX idx_event_log_processing_correlation_id ON event_log.event_log_processing (correlation_id) WHERE correlation_id IS NOT NULL;

-- Partial index for active processing
CREATE INDEX idx_event_log_processing_active ON event_log.event_log_processing (received_at) 
WHERE processing_status IN ('received', 'processing', 'retrying');

-- Add comments
COMMENT ON TABLE event_log.event_log_processing IS 'Tracking table for Azure Service Bus message processing with retry logic';
COMMENT ON COLUMN event_log.event_log_processing.message_id IS 'Azure Service Bus message ID for tracking';
COMMENT ON COLUMN event_log.event_log_processing.processing_status IS 'Current status: received, processing, completed, failed, retrying';
COMMENT ON COLUMN event_log.event_log_processing.retry_count IS 'Number of retry attempts made';
COMMENT ON COLUMN event_log.event_log_processing.error_message IS 'Human-readable error message';
COMMENT ON COLUMN event_log.event_log_processing.error_details IS 'Structured error details and stack traces';
COMMENT ON COLUMN event_log.event_log_processing.created_event_id IS 'ID of successfully created event log entry';
COMMENT ON COLUMN event_log.event_log_processing.processing_duration_ms IS 'Total processing time in milliseconds';