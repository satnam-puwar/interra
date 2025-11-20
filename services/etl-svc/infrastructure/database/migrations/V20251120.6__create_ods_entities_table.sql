CREATE TABLE IF NOT EXISTS "ods"."entities" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_id UUID NOT NULL,
    external_id TEXT NOT NULL,
    raw_entity JSONB NOT NULL,
    transformed_entity JSONB NOT NULL,
    
    -- Standard entity fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    
    CONSTRAINT fk_ods_entities_integration
        FOREIGN KEY (integration_id)
        REFERENCES "etl"."integration_profiles" (id)
        ON DELETE RESTRICT
);

-- Indexes for optimal query performance
CREATE INDEX idx_ods_entities_integration ON "ods"."entities" (integration_id, is_deleted);
CREATE INDEX idx_ods_entities_external_id ON "ods"."entities" (external_id, integration_id);
CREATE INDEX idx_ods_entities_created_at ON "ods"."entities" (created_at DESC);

-- GIN indexes for JSONB entity queries
CREATE INDEX idx_ods_entities_raw_entity ON "ods"."entities" USING GIN (raw_entity);
CREATE INDEX idx_ods_entities_transformed_entity ON "ods"."entities" USING GIN (transformed_entity);

-- Unique constraint on integration_id + external_id to prevent duplicates
CREATE UNIQUE INDEX idx_ods_entities_integration_external_id_unique ON "ods"."entities" (integration_id, external_id) WHERE is_deleted = FALSE;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION "ods".trigger_entities_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_entities_updated_at
    BEFORE UPDATE ON "ods"."entities"
    FOR EACH ROW
    EXECUTE FUNCTION "ods".trigger_entities_updated_at();
