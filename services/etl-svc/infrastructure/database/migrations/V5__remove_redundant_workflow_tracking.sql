-- V5__remove_redundant_workflow_tracking.sql
-- Remove workflow status fields that should be queried from Temporal instead
-- Remove warehouse.sync_log table in favor of event-log-svc

-- Drop warehouse.sync_log table and its indexes
DROP INDEX IF EXISTS warehouse.idx_sync_log_entity_id;
DROP INDEX IF EXISTS warehouse.idx_sync_log_sync_status;
DROP INDEX IF EXISTS warehouse.idx_sync_log_attempted_at;
DROP TABLE IF EXISTS warehouse.sync_log;

-- Drop workflow status tracking columns from integration_profiles
-- These should be queried from Temporal service instead
ALTER TABLE etl.integration_profiles 
    DROP COLUMN IF EXISTS workflow_status,
    DROP COLUMN IF EXISTS last_run_at,
    DROP COLUMN IF EXISTS next_run_at;

-- Drop related indexes if they exist
DROP INDEX IF EXISTS etl.idx_integration_profiles_workflow_status;
DROP INDEX IF EXISTS etl.idx_integration_profiles_next_run_at;

-- Update comments
COMMENT ON TABLE etl.integration_profiles IS 'Integration profiles for both configurable and Cloud Pull integrations. Temporal workflow IDs stored for execution tracking; query Temporal for status/timing.';
COMMENT ON COLUMN etl.integration_profiles.temporal_workflow_id IS 'Temporal workflow ID - query Temporal for execution status and history';
COMMENT ON COLUMN etl.integration_profiles.temporal_schedule_id IS 'Temporal schedule ID - query Temporal for schedule status and next run time';

-- Note: Use event-log-svc for audit logging of sync operations instead of sync_log table
