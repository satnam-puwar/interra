CREATE TABLE IF NOT EXISTS "etl"."integration_profiles" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('cloud_pull')),
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    destination_service TEXT CHECK (destination_service IN ('attachment', 'cad', 'incident')),
    
    -- Cloud Pull Configuration
    profile_name TEXT,
    data_source_type TEXT CHECK (data_source_type IN ('database', 'web_service', 'esri_service', 'file_location')),
    db_config JSONB,
    web_service_config JSONB,
    esri_config JSONB,
    file_location_config JSONB,
    schedule_type TEXT CHECK (schedule_type IN ('interval', 'specific_time', 'one_time')),
    schedule_config JSONB,
    
    -- Temporal Workflow Integration
    temporal_workflow_id TEXT,
    temporal_schedule_id TEXT,
    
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
CREATE INDEX idx_integration_profiles_destination ON "etl"."integration_profiles" (destination_service);
CREATE INDEX idx_integration_profiles_temporal_workflow ON "etl"."integration_profiles" (temporal_workflow_id) WHERE temporal_workflow_id IS NOT NULL;
CREATE INDEX idx_integration_profiles_temporal_schedule ON "etl"."integration_profiles" (temporal_schedule_id) WHERE temporal_schedule_id IS NOT NULL;

-- GIN indexes for JSONB config queries
CREATE INDEX idx_integration_profiles_db_config ON "etl"."integration_profiles" USING GIN (db_config) WHERE db_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_web_service_config ON "etl"."integration_profiles" USING GIN (web_service_config) WHERE web_service_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_esri_config ON "etl"."integration_profiles" USING GIN (esri_config) WHERE esri_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_file_location_config ON "etl"."integration_profiles" USING GIN (file_location_config) WHERE file_location_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_schedule_config ON "etl"."integration_profiles" USING GIN (schedule_config) WHERE schedule_config IS NOT NULL;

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
