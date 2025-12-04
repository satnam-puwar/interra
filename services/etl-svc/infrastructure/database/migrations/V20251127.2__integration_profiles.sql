-- ====================================================================
-- Integration Profiles Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS "etl"."integration_profiles" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    type TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    target_entity_type TEXT,
    should_batch_entities BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Cloud Pull Configuration
    profile_name TEXT,
    data_source_type TEXT,
    db_config JSONB,
    web_service_config JSONB,
    esri_config JSONB,
    file_location_config JSONB,
    schedule_type TEXT,
    schedule_config JSONB,
    
    -- Field Mappings with Transformations (stored as JSONB array)
    field_mappings JSONB,
    
    -- Workflow Integration
    workflow_id TEXT,
    schedule_id TEXT,
    
    -- Standard entity fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Indexes for optimal query performance
CREATE INDEX idx_integration_profiles_tenant ON "etl"."integration_profiles" (tenant_id, is_deleted);
CREATE INDEX idx_integration_profiles_active ON "etl"."integration_profiles" (is_active, is_deleted) WHERE is_active = TRUE AND is_deleted = FALSE;
CREATE INDEX idx_integration_profiles_type ON "etl"."integration_profiles" (type, tenant_id);
CREATE INDEX idx_integration_profiles_target_entity_type ON "etl"."integration_profiles" (target_entity_type);
CREATE INDEX idx_integration_profiles_workflow ON "etl"."integration_profiles" (workflow_id) WHERE workflow_id IS NOT NULL;
CREATE INDEX idx_integration_profiles_schedule ON "etl"."integration_profiles" (schedule_id) WHERE schedule_id IS NOT NULL;

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION "etl".trigger_integration_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_integration_profiles_updated_at
    BEFORE UPDATE ON "etl"."integration_profiles"
    FOR EACH ROW
    EXECUTE FUNCTION "etl".trigger_integration_profiles_updated_at();
