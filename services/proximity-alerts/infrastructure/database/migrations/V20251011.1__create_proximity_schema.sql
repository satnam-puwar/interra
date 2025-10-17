-- Create proximity notification system database schema
-- This migration creates all tables needed for the proximity notification system
-- including locations of interest, incidents, and the reverse geofence index

-- Create the extensions, handling various environments
-- including those without superuser privileges (e.g., Azure Cosmos DB for PostgreSQL).
DO $$
BEGIN
    -- Works on local Docker, self-hosted, RDS, etc.
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pgcrypto';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS pg_stat_statements';
    EXECUTE 'CREATE EXTENSION IF NOT EXISTS postgis';

EXCEPTION
    WHEN insufficient_privilege THEN
        -- On Azure Cosmos DB for PostgreSQL (no superuser), use the helper:
        BEGIN
            PERFORM create_extension('uuid-ossp');
            PERFORM create_extension('pgcrypto');
            PERFORM create_extension('pg_stat_statements');
            PERFORM create_extension('postgis');
        EXCEPTION
            WHEN undefined_function THEN
                RAISE EXCEPTION
                    'CREATE EXTENSION failed (no superuser) and create_extension() helper was not found. Are you on Cosmos DB for PostgreSQL?';
        END;
END$$;

-- Create schema for proximity notification system
CREATE SCHEMA IF NOT EXISTS proximity;

-- Create locations_of_interest table
-- This table stores user locations that should be monitored for proximity notifications
CREATE TABLE IF NOT EXISTS proximity.locations_of_interest (
    loi_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    name TEXT NOT NULL,
    radius_meters INTEGER NOT NULL DEFAULT 1000 CHECK (radius_meters > 0),
    enabled BOOLEAN NOT NULL DEFAULT true,
    notification_methods TEXT[] NOT NULL DEFAULT ARRAY['push']::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for locations_of_interest
CREATE INDEX IF NOT EXISTS idx_loi_user_id ON proximity.locations_of_interest(user_id);
CREATE INDEX IF NOT EXISTS idx_loi_geom ON proximity.locations_of_interest USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_loi_enabled ON proximity.locations_of_interest(enabled);
CREATE INDEX IF NOT EXISTS idx_loi_created_at ON proximity.locations_of_interest(created_at);

-- Create incidents table for proximity notifications
-- This table stores incident data needed for proximity calculations
CREATE TABLE IF NOT EXISTS proximity.incidents (
    incident_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters INTEGER NOT NULL CHECK (radius_meters > 0),
    status TEXT NOT NULL DEFAULT 'active',
    incident_creation_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    ended_at TIMESTAMPTZ,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for incidents
CREATE INDEX IF NOT EXISTS idx_incidents_tenant_id ON proximity.incidents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_incidents_geom ON proximity.incidents USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON proximity.incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_creation_timestamp ON proximity.incidents(incident_creation_timestamp);
CREATE INDEX IF NOT EXISTS idx_incidents_ended_at ON proximity.incidents(ended_at);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON proximity.incidents(created_at);

-- Create reverse_geofence_index (RGI) table
-- This table stores precomputed incident-location relationships for fast proximity lookups
-- Partitioned by incident_creation_timestamp for efficient cleanup and querying
CREATE TABLE IF NOT EXISTS proximity.reverse_geofence_index (
    incident_id UUID NOT NULL,
    loi_id UUID NOT NULL,
    user_id UUID NOT NULL,
    incident_creation_timestamp TIMESTAMPTZ NOT NULL,
    distance_meters DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (incident_id, loi_id, user_id, incident_creation_timestamp)
) PARTITION BY RANGE (incident_creation_timestamp);

-- Create indexes on the partitioned RGI table
CREATE INDEX IF NOT EXISTS idx_rgi_user_id ON proximity.reverse_geofence_index(user_id);
CREATE INDEX IF NOT EXISTS idx_rgi_loi_id ON proximity.reverse_geofence_index(loi_id);
CREATE INDEX IF NOT EXISTS idx_rgi_incident_creation_timestamp ON proximity.reverse_geofence_index(incident_creation_timestamp);
CREATE INDEX IF NOT EXISTS idx_rgi_created_at ON proximity.reverse_geofence_index(created_at);

-- Create initial partitions for RGI table
-- These will be managed by a separate migration or cron job
CREATE TABLE IF NOT EXISTS proximity.rgi_2025_10 PARTITION OF proximity.reverse_geofence_index
    FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');

CREATE TABLE IF NOT EXISTS proximity.rgi_2025_11 PARTITION OF proximity.reverse_geofence_index
    FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');

CREATE TABLE IF NOT EXISTS proximity.rgi_2025_12 PARTITION OF proximity.reverse_geofence_index
    FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');

-- Create updated_at trigger functions
CREATE OR REPLACE FUNCTION proximity.trigger_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_loi_updated_at') THEN
        CREATE TRIGGER trigger_loi_updated_at
            BEFORE UPDATE ON proximity.locations_of_interest
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trigger_incidents_updated_at') THEN
        CREATE TRIGGER trigger_incidents_updated_at
            BEFORE UPDATE ON proximity.incidents
            FOR EACH ROW
            EXECUTE FUNCTION proximity.trigger_updated_at();
    END IF;
END $$;

-- Add comments for documentation
COMMENT ON SCHEMA proximity IS 'Schema for proximity notification system tables and functions';
COMMENT ON TABLE proximity.locations_of_interest IS 'Stores user locations of interest for proximity notifications with PostGIS spatial indexing';
COMMENT ON TABLE proximity.incidents IS 'Stores incident data for proximity notification calculations';
COMMENT ON TABLE proximity.reverse_geofence_index IS 'Precomputed incident-location relationships for proximity notifications. Partitioned by incident_creation_timestamp for efficient cleanup.';

COMMENT ON COLUMN proximity.locations_of_interest.location IS 'PostGIS GEOGRAPHY point for spatial proximity queries';
COMMENT ON COLUMN proximity.locations_of_interest.radius_meters IS 'Notification radius in meters for this location of interest';
COMMENT ON COLUMN proximity.locations_of_interest.notification_methods IS 'Array of notification methods: push, email, sms';

COMMENT ON COLUMN proximity.incidents.location IS 'PostGIS GEOGRAPHY point for incident location';
COMMENT ON COLUMN proximity.incidents.radius_meters IS 'Notification radius in meters for this incident';
COMMENT ON COLUMN proximity.incidents.incident_creation_timestamp IS 'Timestamp from incident for partitioning and cleanup purposes';

COMMENT ON COLUMN proximity.reverse_geofence_index.distance_meters IS 'Calculated distance between incident and location of interest in meters';
COMMENT ON COLUMN proximity.reverse_geofence_index.incident_creation_timestamp IS 'Timestamp from incident for partitioning and cleanup purposes';
