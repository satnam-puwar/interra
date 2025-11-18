-- V2__add_integration_profiles.sql: Add integration profiles and related tables

-- Integration profiles table
CREATE TABLE etl.integration_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    type VARCHAR(50) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    credentials JSONB NOT NULL DEFAULT '{}'::jsonb,
    connection_settings JSONB,
    destination VARCHAR(50),
    trigger_interval_seconds INTEGER,
    trigger_cron_schedule VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_integration_profile_type CHECK (type IN ('configurable', 'OLEG', 'Geotab', 'Skymira')),
    CONSTRAINT chk_configurable_destination CHECK (destination IS NULL OR destination IN ('incident', 'map_object', 'fire_hydrant', 'building_perimeter'))
);

-- Field mappings table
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

-- Transformations table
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

-- Add integration_profile_id to workflow_configs and make tenant_id nullable (will be derived from profile)
ALTER TABLE etl.workflow_configs ADD COLUMN integration_profile_id UUID REFERENCES etl.integration_profiles(id) ON DELETE CASCADE;
ALTER TABLE etl.workflow_configs ALTER COLUMN tenant_id DROP NOT NULL;

-- Update constraint to allow name uniqueness per integration profile instead of tenant
ALTER TABLE etl.workflow_configs DROP CONSTRAINT IF EXISTS uq_workflow_configs_tenant_name;
ALTER TABLE etl.workflow_configs ADD CONSTRAINT uq_workflow_configs_profile_name UNIQUE (integration_profile_id, name);

-- Indexes for integration profiles
CREATE INDEX idx_integration_profiles_tenant_id ON etl.integration_profiles(tenant_id);
CREATE INDEX idx_integration_profiles_type ON etl.integration_profiles(type);
CREATE INDEX idx_integration_profiles_is_active ON etl.integration_profiles(is_active);

-- Indexes for field mappings
CREATE INDEX idx_field_mappings_integration_profile_id ON etl.field_mappings(integration_profile_id);

-- Indexes for transformations
CREATE INDEX idx_transformations_field_mapping_id ON etl.transformations(field_mapping_id);
CREATE INDEX idx_transformations_order ON etl.transformations(field_mapping_id, "order");

-- Index for workflow configs integration profile reference
CREATE INDEX idx_workflow_configs_integration_profile_id ON etl.workflow_configs(integration_profile_id);
