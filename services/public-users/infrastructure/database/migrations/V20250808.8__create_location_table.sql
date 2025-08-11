CREATE TABLE IF NOT EXISTS "public_users"."location" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Location details
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    radius_miles DOUBLE PRECISION NOT NULL,
    
    -- Audit fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for common search patterns
CREATE INDEX idx_location_name ON "public_users"."location"(name);
CREATE INDEX idx_location_address ON "public_users"."location"(address);
CREATE INDEX idx_location_coordinates ON "public_users"."location"(latitude, longitude);
CREATE INDEX idx_location_radius ON "public_users"."location"(radius_miles);

-- Reuse existing updated_at trigger function
CREATE TRIGGER trigger_location_updated_at
    BEFORE UPDATE ON "public_users"."location"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_otps_updated_at();