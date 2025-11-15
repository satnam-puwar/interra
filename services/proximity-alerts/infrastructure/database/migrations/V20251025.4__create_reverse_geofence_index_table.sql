-- Create reverse_geofence_index (RGI) table
-- This table stores precomputed incident-location relationships for fast proximity lookups
-- Partitioned by incident_creation_timestamp for efficient cleanup and querying
-- Includes default partition from previous migration

CREATE TABLE IF NOT EXISTS proximity.reverse_geofence_index (
    incident_id UUID NOT NULL,
    loi_id UUID NOT NULL,
    user_id UUID NOT NULL,
    incident_creation_timestamp TIMESTAMPTZ NOT NULL,
    distance_meters DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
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

-- Create default partition for future dates
CREATE TABLE IF NOT EXISTS proximity.rgi_default PARTITION OF proximity.reverse_geofence_index DEFAULT;

-- Add comments for documentation
COMMENT ON TABLE proximity.reverse_geofence_index IS 'Precomputed incident-location relationships for proximity notifications. Partitioned by incident_creation_timestamp for efficient cleanup.';
COMMENT ON COLUMN proximity.reverse_geofence_index.distance_meters IS 'Calculated distance between incident and location of interest in meters';
COMMENT ON COLUMN proximity.reverse_geofence_index.incident_creation_timestamp IS 'Timestamp from incident for partitioning and cleanup purposes';
COMMENT ON COLUMN proximity.reverse_geofence_index.created_by IS 'Actor that created the row';
COMMENT ON COLUMN proximity.reverse_geofence_index.updated_by IS 'Actor that last updated the row';
