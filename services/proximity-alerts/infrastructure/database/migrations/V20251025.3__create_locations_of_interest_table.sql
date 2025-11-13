-- Create locations_of_interest table
-- This table stores user locations that should be monitored for proximity notifications
-- Includes description and incident_creation_timestamp fields from previous migrations

CREATE TABLE IF NOT EXISTS proximity.locations_of_interest (
    loi_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    radius_meters INTEGER NOT NULL DEFAULT 1000 CHECK (radius_meters > 0),
    enabled BOOLEAN NOT NULL DEFAULT true,
    incident_creation_timestamp TIMESTAMPTZ,
    notification_methods TEXT[] NOT NULL DEFAULT ARRAY['push']::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL
);

-- Create indexes for locations_of_interest
CREATE INDEX IF NOT EXISTS idx_loi_user_id ON proximity.locations_of_interest(user_id);
CREATE INDEX IF NOT EXISTS idx_loi_geom ON proximity.locations_of_interest USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_loi_enabled ON proximity.locations_of_interest(enabled);
CREATE INDEX IF NOT EXISTS idx_loi_created_at ON proximity.locations_of_interest(created_at);

-- Create trigger for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_loi_updated_at') THEN
        CREATE TRIGGER trigger_loi_updated_at
            BEFORE UPDATE ON proximity.locations_of_interest
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON TABLE proximity.locations_of_interest IS 'Stores user locations of interest for proximity notifications with PostGIS spatial indexing';
COMMENT ON COLUMN proximity.locations_of_interest.location IS 'PostGIS GEOGRAPHY point for spatial proximity queries';
COMMENT ON COLUMN proximity.locations_of_interest.radius_meters IS 'Notification radius in meters for this location of interest';
COMMENT ON COLUMN proximity.locations_of_interest.notification_methods IS 'Array of notification methods: push, email, sms';
COMMENT ON COLUMN proximity.locations_of_interest.created_by IS 'Actor that created the row';
COMMENT ON COLUMN proximity.locations_of_interest.updated_by IS 'Actor that last updated the row';
