CREATE TABLE IF NOT EXISTS "etl"."transformations" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_mapping_id UUID NOT NULL,
    "order" INT NOT NULL,
    transformation TEXT NOT NULL CHECK (transformation IN (
        'Trim', 'Concatenate', 'Split', 'Substring', 'Replace', 'CaseTransform',
        'ToString', 'ToInteger', 'ToFloat', 'ToBoolean',
        'ToDate', 'DateOffset', 'DateFormat', 'TimezoneConvert',
        'GeocodeAddress', 'ReverseGeocode', 'DeriveDistrict',
        'DefaultValue', 'Coalesce'
    )),
    transformation_args JSONB NOT NULL,
    
    -- Standard entity fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    
    CONSTRAINT fk_transformations_field_mapping
        FOREIGN KEY (field_mapping_id)
        REFERENCES "etl"."field_mappings" (id)
        ON DELETE CASCADE
);

-- Indexes for optimal query performance
CREATE INDEX idx_transformations_field_mapping ON "etl"."transformations" (field_mapping_id, "order", is_deleted);
CREATE INDEX idx_transformations_transformation ON "etl"."transformations" (transformation);

-- GIN index for JSONB transformation_args queries
CREATE INDEX idx_transformations_args ON "etl"."transformations" USING GIN (transformation_args);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION "etl".trigger_transformations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_transformations_updated_at
    BEFORE UPDATE ON "etl"."transformations"
    FOR EACH ROW
    EXECUTE FUNCTION "etl".trigger_transformations_updated_at();
