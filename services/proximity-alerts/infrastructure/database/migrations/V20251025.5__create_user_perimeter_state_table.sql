-- Create user perimeter state table for tracking user entry/exit from incident perimeters
-- This table stores the current state of users relative to incident perimeters
-- and tracks notification history for entry notifications and periodic reminders

CREATE TABLE IF NOT EXISTS proximity.user_perimeter_state (
    user_id UUID NOT NULL,
    incident_id UUID NOT NULL,
    is_inside BOOLEAN NOT NULL DEFAULT false,
    distance_meters DOUBLE PRECISION,
    entered_at TIMESTAMPTZ,
    last_notified_at TIMESTAMPTZ,
    notification_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, incident_id),
    CONSTRAINT chk_distance_nonneg CHECK (distance_meters >= 0),
    CONSTRAINT chk_notification_nonneg CHECK (notification_count >= 0)
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_ups_user_id ON proximity.user_perimeter_state(user_id);
CREATE INDEX IF NOT EXISTS idx_ups_incident_id ON proximity.user_perimeter_state(incident_id);
CREATE INDEX IF NOT EXISTS idx_ups_is_inside ON proximity.user_perimeter_state(is_inside);
CREATE INDEX IF NOT EXISTS idx_ups_last_notified ON proximity.user_perimeter_state(last_notified_at);

-- Add foreign key constraints
-- Note: auth.users reference removed as auth schema is not available in this database
-- User validation should be handled at the application level

ALTER TABLE proximity.user_perimeter_state 
ADD CONSTRAINT fk_ups_incident_id 
FOREIGN KEY (incident_id) REFERENCES proximity.incidents(incident_id) ON DELETE CASCADE;

-- Create trigger for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_ups_updated_at') THEN
        CREATE TRIGGER trigger_ups_updated_at
            BEFORE UPDATE ON proximity.user_perimeter_state
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON TABLE proximity.user_perimeter_state IS 'Tracks user perimeter state for incident notifications with entry/exit detection and reminder management';
COMMENT ON COLUMN proximity.user_perimeter_state.is_inside IS 'Whether user is currently inside the incident perimeter';
COMMENT ON COLUMN proximity.user_perimeter_state.distance_meters IS 'Current distance from user to incident center in meters';
COMMENT ON COLUMN proximity.user_perimeter_state.entered_at IS 'Timestamp when user first entered the perimeter';
COMMENT ON COLUMN proximity.user_perimeter_state.last_notified_at IS 'Timestamp of last notification sent to user for this incident';
COMMENT ON COLUMN proximity.user_perimeter_state.notification_count IS 'Number of notifications sent to user for this incident';
