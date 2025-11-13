-- Create incidents table for proximity notifications
-- This table stores incident data needed for proximity calculations

CREATE TABLE IF NOT EXISTS proximity.incidents (
    incident_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters INTEGER NOT NULL CHECK (radius_meters > 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','resolved')),
    incident_creation_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL
);

-- Create indexes for incidents
CREATE INDEX IF NOT EXISTS idx_incidents_tenant_id ON proximity.incidents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_incidents_geom ON proximity.incidents USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON proximity.incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_creation_timestamp ON proximity.incidents(incident_creation_timestamp);
CREATE INDEX IF NOT EXISTS idx_incidents_ended_at ON proximity.incidents(ended_at);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON proximity.incidents(created_at);

-- Create trigger for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_incidents_updated_at') THEN
        CREATE TRIGGER trigger_incidents_updated_at
            BEFORE UPDATE ON proximity.incidents
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON TABLE proximity.incidents IS 'Stores incident data for proximity notification calculations';
COMMENT ON COLUMN proximity.incidents.location IS 'PostGIS GEOGRAPHY point for incident location';
COMMENT ON COLUMN proximity.incidents.radius_meters IS 'Notification radius in meters for this incident';
COMMENT ON COLUMN proximity.incidents.incident_creation_timestamp IS 'Timestamp from incident for partitioning and cleanup purposes';
COMMENT ON COLUMN proximity.incidents.created_by IS 'Actor that created the row';
COMMENT ON COLUMN proximity.incidents.updated_by IS 'Actor that last updated the row';
