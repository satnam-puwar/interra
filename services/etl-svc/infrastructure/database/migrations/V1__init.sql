-- V1__init.sql: Initial schema for ETL service with Cloud Pull support

-- Create schemas
CREATE SCHEMA IF NOT EXISTS etl;
CREATE SCHEMA IF NOT EXISTS warehouse;

-- Integration profiles table with workflow tracking
CREATE TABLE etl.integration_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    type VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    credentials JSONB DEFAULT '{}'::jsonb,
    connection_settings JSONB,
    destination VARCHAR(50),
    trigger_interval_seconds INTEGER,
    trigger_cron_schedule VARCHAR(255),
    
    -- Cloud Pull fields
    profile_name VARCHAR(255),
    data_source_type VARCHAR(50),
    db_config JSONB,
    web_service_config JSONB,
    esri_config JSONB,
    file_location_config JSONB,
    schedule_type VARCHAR(50),
    schedule_config JSONB,
    
    -- Workflow tracking fields (consolidated from workflow_configs)
    temporal_workflow_id VARCHAR(255),
    temporal_schedule_id VARCHAR(255),
    workflow_status VARCHAR(20),
    last_run_at TIMESTAMPTZ,
    next_run_at TIMESTAMPTZ,
    
    -- Audit fields
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Constraints
    CONSTRAINT chk_integration_profile_type CHECK (type IN ('configurable', 'cloud_pull')),
    CONSTRAINT chk_configurable_destination CHECK (destination IS NULL OR destination IN ('incident', 'map_object', 'fire_hydrant', 'building_perimeter')),
    CONSTRAINT chk_cloud_pull_data_source CHECK (data_source_type IS NULL OR data_source_type IN ('database', 'web_service', 'esri_service', 'file_location')),
    CONSTRAINT chk_cloud_pull_schedule_type CHECK (schedule_type IS NULL OR schedule_type IN ('interval', 'specific_time', 'one_time')),
    CONSTRAINT chk_workflow_status CHECK (workflow_status IS NULL OR workflow_status IN ('active', 'paused', 'failed'))
);

-- Field mappings table (for configurable integrations)
CREATE TABLE etl.field_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_profile_id UUID NOT NULL REFERENCES etl.integration_profiles(id) ON DELETE CASCADE,
    source_path VARCHAR(500) NOT NULL,
    destination_path VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- Transformations table (for configurable integrations)
CREATE TABLE etl.transformations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_mapping_id UUID NOT NULL REFERENCES etl.field_mappings(id) ON DELETE CASCADE,
    "order" INTEGER NOT NULL,
    transformation VARCHAR(50) NOT NULL,
    transformation_args JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_transformation_type CHECK (transformation IN (
        'Trim', 'Concatenate', 'Split', 'Substring', 'Replace', 'CaseTransform',
        'ToString', 'ToInteger', 'ToFloat', 'ToBoolean', 'ToDate',
        'DateOffset', 'DateFormat', 'TimezoneConvert',
        'GeocodeAddress', 'ReverseGeocode', 'DeriveDistrict',
        'DefaultValue', 'Coalesce'
    ))
);

-- Generic warehouse entities table
CREATE TABLE warehouse.entities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    integration_id UUID NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    external_id VARCHAR(255) NOT NULL,
    external_source VARCHAR(100) NOT NULL,
    entity_data JSONB NOT NULL,
    sync_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    synced_to_target_svc BOOLEAN NOT NULL DEFAULT FALSE,
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_warehouse_entities_external UNIQUE (tenant_id, integration_id, entity_type, external_id)
);

-- Sync log table for tracking synchronization to target services
CREATE TABLE warehouse.sync_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    target_service VARCHAR(100) NOT NULL,
    sync_status VARCHAR(50) NOT NULL,
    error_message TEXT,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for integration_profiles
CREATE INDEX idx_integration_profiles_tenant_id ON etl.integration_profiles(tenant_id);
CREATE INDEX idx_integration_profiles_type ON etl.integration_profiles(type);
CREATE INDEX idx_integration_profiles_is_active ON etl.integration_profiles(is_active);
CREATE INDEX idx_integration_profiles_temporal_schedule_id ON etl.integration_profiles(temporal_schedule_id) WHERE temporal_schedule_id IS NOT NULL;
CREATE INDEX idx_integration_profiles_workflow_status ON etl.integration_profiles(workflow_status) WHERE workflow_status IS NOT NULL;
CREATE INDEX idx_integration_profiles_next_run_at ON etl.integration_profiles(next_run_at) WHERE next_run_at IS NOT NULL;

-- Indexes for field_mappings
CREATE INDEX idx_field_mappings_profile_id ON etl.field_mappings(integration_profile_id);

-- Indexes for transformations
CREATE INDEX idx_transformations_field_mapping_id ON etl.transformations(field_mapping_id);

-- Indexes for warehouse.entities
CREATE INDEX idx_warehouse_entities_tenant_id ON warehouse.entities(tenant_id);
CREATE INDEX idx_warehouse_entities_integration_id ON warehouse.entities(integration_id);
CREATE INDEX idx_warehouse_entities_entity_type ON warehouse.entities(entity_type);
CREATE INDEX idx_warehouse_entities_external_id ON warehouse.entities(external_id);
CREATE INDEX idx_warehouse_entities_synced_to_target ON warehouse.entities(synced_to_target_svc);
CREATE INDEX idx_warehouse_entities_created_at ON warehouse.entities(created_at);

-- Indexes for warehouse.sync_log
CREATE INDEX idx_sync_log_entity_id ON warehouse.sync_log(entity_id);
CREATE INDEX idx_sync_log_sync_status ON warehouse.sync_log(sync_status);
CREATE INDEX idx_sync_log_attempted_at ON warehouse.sync_log(attempted_at);

-- Comments for documentation
COMMENT ON TABLE etl.integration_profiles IS 'Integration profiles for both configurable and Cloud Pull integrations. Workflow tracking consolidated here.';
COMMENT ON COLUMN etl.integration_profiles.temporal_workflow_id IS 'Temporal workflow ID for executing this integration';
COMMENT ON COLUMN etl.integration_profiles.temporal_schedule_id IS 'Temporal schedule ID for automated execution';
COMMENT ON COLUMN etl.integration_profiles.workflow_status IS 'Current workflow status: active, paused, or failed';
COMMENT ON COLUMN etl.integration_profiles.last_run_at IS 'Timestamp of last workflow execution';
COMMENT ON COLUMN etl.integration_profiles.next_run_at IS 'Timestamp of next scheduled execution';

COMMENT ON TABLE warehouse.entities IS 'Generic storage for all fetched entities from integrations';
COMMENT ON TABLE warehouse.sync_log IS 'Audit log for entity synchronization to target services';
