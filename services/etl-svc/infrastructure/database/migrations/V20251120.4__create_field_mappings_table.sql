CREATE TABLE IF NOT EXISTS "etl"."field_mappings" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_profile_id UUID NOT NULL,
    source_path TEXT NOT NULL,
    destination_path TEXT NOT NULL,
    
    -- Standard entity fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    
    CONSTRAINT fk_field_mappings_integration_profile
        FOREIGN KEY (integration_profile_id)
        REFERENCES "etl"."integration_profiles" (id)
        ON DELETE CASCADE
);

-- Indexes for optimal query performance
CREATE INDEX idx_field_mappings_integration_profile ON "etl"."field_mappings" (integration_profile_id, is_deleted);
CREATE INDEX idx_field_mappings_source_path ON "etl"."field_mappings" (source_path);
CREATE INDEX idx_field_mappings_destination_path ON "etl"."field_mappings" (destination_path);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION "etl".trigger_field_mappings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_field_mappings_updated_at
    BEFORE UPDATE ON "etl"."field_mappings"
    FOR EACH ROW
    EXECUTE FUNCTION "etl".trigger_field_mappings_updated_at();
