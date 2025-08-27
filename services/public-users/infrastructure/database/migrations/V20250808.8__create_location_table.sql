CREATE TABLE IF NOT EXISTS "public_users"."location" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Foreign key to user
    user_id UUID NOT NULL REFERENCES "public_users"."users"(id) ON DELETE CASCADE,
    
    -- Location details
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    radius_miles DOUBLE PRECISION NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    
    -- Audit fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for common search patterns
CREATE INDEX idx_location_user_id ON "public_users"."location"(user_id);
CREATE INDEX idx_location_name ON "public_users"."location"(name);
CREATE INDEX idx_location_address ON "public_users"."location"(address);
CREATE INDEX idx_location_coordinates ON "public_users"."location"(latitude, longitude);
CREATE INDEX idx_location_radius ON "public_users"."location"(radius_miles);
CREATE INDEX idx_location_is_primary ON "public_users"."location"(is_primary);

-- Reuse existing updated_at trigger function
CREATE TRIGGER trigger_location_updated_at
    BEFORE UPDATE ON "public_users"."location"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_otps_updated_at();
