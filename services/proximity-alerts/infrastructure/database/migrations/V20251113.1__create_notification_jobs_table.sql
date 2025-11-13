-- Create notification_jobs table for queuing notification processing
-- This table stores jobs for processing proximity notifications with sharding support

DROP TABLE IF EXISTS proximity.notification_jobs CASCADE;

CREATE TABLE proximity.notification_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    incident_id UUID NOT NULL,
    shard_id INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'DONE', 'FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INTEGER NOT NULL DEFAULT 1,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    metadata JSONB
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_notification_jobs_user_id ON proximity.notification_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_notification_jobs_incident_id ON proximity.notification_jobs(incident_id);
CREATE INDEX IF NOT EXISTS idx_notification_jobs_shard_id ON proximity.notification_jobs(shard_id);
CREATE INDEX IF NOT EXISTS idx_notification_jobs_status ON proximity.notification_jobs(status);
CREATE INDEX IF NOT EXISTS idx_notification_jobs_shard_status_created ON proximity.notification_jobs(shard_id, status, created_at);

-- Add foreign key constraint
ALTER TABLE proximity.notification_jobs 
ADD CONSTRAINT fk_notification_jobs_incident_id 
FOREIGN KEY (incident_id) REFERENCES proximity.incidents(incident_id) ON DELETE CASCADE;

-- Create trigger for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_notification_jobs_updated_at') THEN
        CREATE TRIGGER trigger_notification_jobs_updated_at
            BEFORE UPDATE ON proximity.notification_jobs
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON TABLE proximity.notification_jobs IS 'Stores notification jobs for processing with sharding support';
COMMENT ON COLUMN proximity.notification_jobs.shard_id IS 'Shard ID for partitioning jobs across workers';
COMMENT ON COLUMN proximity.notification_jobs.version IS 'Version number for optimistic concurrency control';
COMMENT ON COLUMN proximity.notification_jobs.status IS 'Job status: PENDING, PROCESSING, DONE, or FAILED';

