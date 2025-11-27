-- Create the ETL schema
CREATE SCHEMA IF NOT EXISTS etl;

-- Create the extensions, handling various environments
-- including those without superuser privileges (e.g., Azure Cosmos DB for PostgreSQL).
DO $$
BEGIN
  -- Works on local Docker, self-hosted, RDS, etc.
  EXECUTE 'CREATE EXTENSION IF NOT EXISTS "uuid-ossp"';
  EXECUTE 'CREATE EXTENSION IF NOT EXISTS pgcrypto';

EXCEPTION
  WHEN insufficient_privilege THEN
    -- On Azure Cosmos DB for PostgreSQL (no superuser), use the helper:
    BEGIN
      PERFORM create_extension('uuid-ossp');
      PERFORM create_extension('pgcrypto');
    EXCEPTION
      WHEN undefined_function THEN
        RAISE EXCEPTION
          'CREATE EXTENSION failed (no superuser) and create_extension() helper was not found. Are you on Cosmos DB for PostgreSQL?';
    END;
END$$;

-- ====================================================================
-- Integration Profiles Table
-- ====================================================================
CREATE TABLE IF NOT EXISTS "etl"."integration_profiles" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('cloud_pull')),
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    target_entity_type TEXT CHECK (target_entity_type IN ('incident')),
    should_batch_entities BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Cloud Pull Configuration
    profile_name TEXT,
    data_source_type TEXT CHECK (data_source_type IN ('database', 'web_service', 'esri_service', 'file_location')),
    db_config JSONB,
    web_service_config JSONB,
    esri_config JSONB,
    file_location_config JSONB,
    schedule_type TEXT CHECK (schedule_type IN ('interval', 'specific_time', 'one_time')),
    schedule_config JSONB,
    
    -- Field Mappings with Transformations (stored as JSONB array)
    field_mappings JSONB,
    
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
CREATE INDEX idx_integration_profiles_target_entity_type ON "etl"."integration_profiles" (target_entity_type);
CREATE INDEX idx_integration_profiles_temporal_workflow ON "etl"."integration_profiles" (temporal_workflow_id) WHERE temporal_workflow_id IS NOT NULL;
CREATE INDEX idx_integration_profiles_temporal_schedule ON "etl"."integration_profiles" (temporal_schedule_id) WHERE temporal_schedule_id IS NOT NULL;

-- GIN indexes for JSONB config queries
CREATE INDEX idx_integration_profiles_db_config ON "etl"."integration_profiles" USING GIN (db_config) WHERE db_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_web_service_config ON "etl"."integration_profiles" USING GIN (web_service_config) WHERE web_service_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_esri_config ON "etl"."integration_profiles" USING GIN (esri_config) WHERE esri_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_file_location_config ON "etl"."integration_profiles" USING GIN (file_location_config) WHERE file_location_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_schedule_config ON "etl"."integration_profiles" USING GIN (schedule_config) WHERE schedule_config IS NOT NULL;
CREATE INDEX idx_integration_profiles_field_mappings ON "etl"."integration_profiles" USING GIN (field_mappings) WHERE field_mappings IS NOT NULL;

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
