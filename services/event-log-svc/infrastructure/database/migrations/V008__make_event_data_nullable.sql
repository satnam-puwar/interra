-- Make event_data column nullable to support events without data payloads
-- Some events (e.g., user.logout, session.expired) may not require event_data

ALTER TABLE "event_log"."event_logs"
  ALTER COLUMN event_data DROP NOT NULL;

-- Update comment to reflect optional nature
COMMENT ON COLUMN event_log.event_logs.event_data IS 'Optional event-specific metadata and context (max 64KB). Null for events without data payload.';
